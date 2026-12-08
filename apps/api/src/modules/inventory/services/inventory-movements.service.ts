import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { PaginatedResultDto } from '../../../common/dto/paginated-result.dto';
import { InventoryMovementResponseDto } from '../dto/movement/inventory-movement-response.dto';
import { CreateInventoryMovementDto } from '../dto/movement/create-inventory-movement.dto';
import { QueryInventoryMovementsDto } from '../dto/movement/query-inventory-movements.dto';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryItemStock } from '../entities/inventory-item-stock.entity';
import { InventoryLocation } from '../entities/inventory-location.entity';
import {
  InventoryMovement,
  StockSnapshot,
} from '../entities/inventory-movement.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import {
  applyMovement,
  MOVEMENT_PLACES,
  MovementResult,
  MovementRuleError,
} from '../utils/movement-rules';
import { fitsUnit, roundQuantity } from '../utils/quantity';

/** Lo que cambia según quién registra el movimiento. */
export interface MovementOptions {
  /** Solo los administradores anotan y ven costos. */
  canSeeCost: boolean;
}

const NO_LOCATION = 'sin ubicación';

/** Solo se registran a través de un préstamo, para saber quién lo tiene. */
const LOAN_ONLY: InventoryMovementType[] = [
  InventoryMovementType.CHECKOUT,
  InventoryMovementType.CHECKIN,
  InventoryMovementType.LOST,
];

@Injectable()
export class InventoryMovementsService {
  constructor(
    @InjectRepository(InventoryMovement)
    private readonly movementRepo: Repository<InventoryMovement>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async findAll(
    businessId: string,
    query: QueryInventoryMovementsDto,
  ): Promise<PaginatedResultDto<InventoryMovementResponseDto>> {
    const qb = this.movementRepo
      .createQueryBuilder('mv')
      .leftJoinAndSelect('mv.item', 'item')
      .leftJoinAndSelect('mv.originLocation', 'origin')
      .leftJoinAndSelect('mv.destinationLocation', 'dest')
      .leftJoinAndSelect('mv.owner', 'owner')
      .leftJoinAndSelect('mv.loan', 'loan')
      .leftJoinAndSelect('mv.salesNote', 'salesNote')
      .where('mv.businessId = :businessId', { businessId });

    if (query.noteId) {
      qb.andWhere('mv.noteId = :noteId', { noteId: query.noteId });
    }

    if (query.userId) {
      qb.andWhere('mv.ownerId = :userId', { userId: query.userId });
    }

    if (query.itemId) {
      qb.andWhere('mv.itemId = :itemId', { itemId: query.itemId });
    }

    if (query.type) {
      qb.andWhere('mv.type = :type', { type: query.type });
    }

    if (query.startDate) {
      qb.andWhere('mv.createdAt >= :startDate', {
        startDate: new Date(query.startDate),
      });
    }

    if (query.endDate) {
      // Una fecha sola incluye el día completo; con hora, el cliente ya mandó el límite exacto
      const end = new Date(query.endDate);
      if (query.endDate.length <= 10) end.setUTCHours(23, 59, 59, 999);
      qb.andWhere('mv.createdAt <= :endDate', { endDate: end });
    }

    qb.orderBy('mv.createdAt', 'DESC')
      .addOrderBy('mv.id', 'DESC')
      .skip(query.skip)
      .take(query.limit);

    const [movements, totalItems] = await qb.getManyAndCount();

    return new PaginatedResultDto(
      movements.map(InventoryMovementResponseDto.fromEntity),
      query.page,
      query.limit,
      totalItems,
    );
  }

  /** Registra un movimiento en su propia transacción. */
  async create(
    businessId: string,
    userId: string,
    dto: CreateInventoryMovementDto,
    options: MovementOptions,
  ): Promise<InventoryMovementResponseDto> {
    if (LOAN_ONLY.includes(dto.type)) {
      throw new BadRequestException(
        'Para prestar, rentar o registrar un regreso usa "Prestar o rentar" y "Regresó".',
      );
    }
    const id = await this.dataSource.transaction(async (manager) => {
      const item = await this.lockItem(manager, businessId, dto.itemId);
      const movement = await this.record(
        manager,
        businessId,
        userId,
        item,
        dto,
        options,
      );
      return movement.id;
    });

    return this.findOneResponse(id);
  }

  async findOneResponse(id: string): Promise<InventoryMovementResponseDto> {
    const full = await this.movementRepo.findOne({
      where: { id },
      relations: [
        'item',
        'originLocation',
        'destinationLocation',
        'owner',
        'loan',
      ],
    });
    return InventoryMovementResponseDto.fromEntity(full!);
  }

  /** Bloquea el artículo para que dos movimientos a la vez no se pisen. */
  async lockItem(
    manager: EntityManager,
    businessId: string,
    itemId: string,
  ): Promise<InventoryItem> {
    const item = await manager
      .createQueryBuilder(InventoryItem, 'item')
      .setLock('pessimistic_write')
      .where(
        'item.id = :id AND item.businessId = :businessId AND item.isActive = true',
        {
          id: itemId,
          businessId,
        },
      )
      .getOne();
    if (!item) {
      throw new NotFoundException(
        `No se encontró el artículo con id "${itemId}".`,
      );
    }
    return item;
  }

  /**
   * Aplica un movimiento dentro de una transacción ya abierta, con el artículo
   * bloqueado: cambia lo que hay en cada ubicación, recalcula el resumen del
   * artículo y deja el registro con cómo estaba antes y cómo quedó.
   */
  async record(
    manager: EntityManager,
    businessId: string,
    userId: string,
    item: InventoryItem,
    dto: CreateInventoryMovementDto,
    options: MovementOptions,
    loanId: string | null = null,
    noteId: string | null = null,
  ): Promise<InventoryMovement> {
    const places = MOVEMENT_PLACES[dto.type];
    const originId = places.origin ? (dto.originLocationId ?? null) : null;
    const destinationId = places.destination
      ? (dto.destinationLocationId ?? null)
      : null;

    if (!fitsUnit(dto.quantity, item.unit)) {
      throw new BadRequestException(
        `"${item.name}" se cuenta en ${item.unit}: escribe una cantidad entera.`,
      );
    }
    if (
      LOAN_ONLY.includes(dto.type) &&
      item.kind !== InventoryItemKind.RETURN
    ) {
      throw new BadRequestException(
        `"${item.name}" no sale y regresa: registra una salida en su lugar.`,
      );
    }
    if (
      dto.type === InventoryMovementType.TRANSFER &&
      originId === destinationId
    ) {
      throw new BadRequestException(
        'Elige una ubicación de destino distinta al origen.',
      );
    }

    const [originLoc, destinationLoc] = await Promise.all([
      this.locationOrFail(manager, businessId, originId),
      this.locationOrFail(manager, businessId, destinationId),
    ]);
    const [originRow, destinationRow] = await Promise.all([
      places.origin
        ? this.stockRow(manager, businessId, item.id, originId)
        : null,
      places.destination
        ? this.stockRow(manager, businessId, item.id, destinationId)
        : null,
    ]);

    const before = this.snapshot(item);

    let result: MovementResult;
    try {
      result = applyMovement(dto.type, dto.quantity, {
        origin: originRow?.quantity ?? 0,
        destination: destinationRow?.quantity ?? 0,
        out: item.stockOut,
        available: item.stockAvailable,
        originName: originLoc?.name ?? NO_LOCATION,
        destinationName: destinationLoc?.name ?? NO_LOCATION,
        unit: item.unit,
      });
    } catch (error) {
      if (error instanceof MovementRuleError)
        throw new BadRequestException(error.message);
      throw error;
    }

    if (originRow && result.origin !== undefined) {
      originRow.quantity = result.origin;
      await manager.save(InventoryItemStock, originRow);
    }
    if (destinationRow && result.destination !== undefined) {
      destinationRow.quantity = result.destination;
      await manager.save(InventoryItemStock, destinationRow);
    }

    item.stockOut = result.out;
    await this.refreshTotals(manager, item);

    // El último costo de compra pasa a ser el costo del artículo
    const unitCost =
      options.canSeeCost &&
      dto.type === InventoryMovementType.IN &&
      dto.unitCost != null
        ? String(dto.unitCost)
        : null;
    if (unitCost != null) item.costPrice = unitCost;
    // Ya se contó: deja de pedir que se revise
    if (dto.type === InventoryMovementType.ADJUSTMENT) item.needsCount = false;

    await manager.save(InventoryItem, item);

    const movement = manager.create(InventoryMovement, {
      businessId,
      ownerId: userId,
      itemId: item.id,
      type: dto.type,
      quantity: roundQuantity(dto.quantity),
      unitCost,
      originLocationId: originId,
      destinationLocationId: destinationId,
      reason: dto.reason?.trim() || null,
      loanId,
      noteId,
      snapshotStockBefore: before,
      snapshotStockAfter: this.snapshot(item),
    });
    return manager.save(InventoryMovement, movement);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private snapshot(item: InventoryItem): StockSnapshot {
    return {
      total: item.stockTotal,
      available: item.stockAvailable,
      reserved: item.stockReserved,
      out: item.stockOut,
    };
  }

  /** El resumen del artículo sale siempre de sus ubicaciones: nunca se desfasa. */
  private async refreshTotals(
    manager: EntityManager,
    item: InventoryItem,
  ): Promise<void> {
    const raw = await manager
      .createQueryBuilder(InventoryItemStock, 's')
      .select('COALESCE(SUM(s.quantity), 0)', 'onHand')
      .where('s.itemId = :itemId', { itemId: item.id })
      .getRawOne<{ onHand: string }>();
    const onHand = Number(raw?.onHand ?? 0);
    item.stockTotal = roundQuantity(onHand + item.stockOut);
    item.stockAvailable = roundQuantity(
      Math.max(0, onHand - item.stockReserved),
    );
  }

  private async locationOrFail(
    manager: EntityManager,
    businessId: string,
    locationId: string | null,
  ): Promise<InventoryLocation | null> {
    if (!locationId) return null;
    const location = await manager.findOne(InventoryLocation, {
      where: { id: locationId, businessId, isActive: true },
    });
    if (!location) {
      throw new NotFoundException('No se encontró esa ubicación.');
    }
    return location;
  }

  /** El renglón de existencias de un artículo en una ubicación; si no hay, uno en cero. */
  private async stockRow(
    manager: EntityManager,
    businessId: string,
    itemId: string,
    locationId: string | null,
  ): Promise<InventoryItemStock> {
    const existing = await manager.findOne(InventoryItemStock, {
      where: { itemId, locationId: locationId ?? IsNull() },
    });
    return (
      existing ??
      manager.create(InventoryItemStock, {
        businessId,
        itemId,
        locationId,
        quantity: 0,
      })
    );
  }
}
