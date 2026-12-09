import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResultDto } from '../../../common/dto/paginated-result.dto';
import { StorageService } from '../../../common/services/storage.service';
import { sortColumn } from '../../../common/utils/sort-column';
import { InventoryItemResponseDto } from '../dto/item/inventory-item-response.dto';
import { CreateInventoryItemDto } from '../dto/item/create-inventory-item.dto';
import { QueryInventoryItemsDto } from '../dto/item/query-inventory-items.dto';
import { UpdateInventoryItemDto } from '../dto/item/update-inventory-item.dto';
import { InventoryCategory } from '../entities/inventory-category.entity';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryLoan } from '../entities/inventory-loan.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import { businessToday } from '../utils/business-today';
import { fitsUnit } from '../utils/quantity';
import { RESTOCK_SQL } from '../utils/stock-take';
import {
  InventoryMovementsService,
  MovementOptions,
} from './inventory-movements.service';

/** Ya llegó a "avísame cuando queden", pero todavía hay. */
const LOW_STOCK =
  'item.minStock IS NOT NULL AND item.stockAvailable > 0 AND item.stockAvailable <= item.minStock';
/** No queda nada disponible. */
const EMPTY_STOCK = 'item.stockAvailable <= 0';

export interface InventorySummary {
  total: number;
  low: number;
  empty: number;
  /** Si el negocio tiene artículos que salen y regresan (para mostrar "Fuera"). */
  hasReturnItems: boolean;
  /** Préstamos abiertos y los que ya pasaron su fecha de regreso. */
  out: number;
  overdue: number;
  /** Rentas apartadas en una nota que todavía no salen. */
  pending: number;
  /** Se vendió más de lo que había: hay que contar. */
  review: number;
  /** Lo que hay que comprar (Por surtir). */
  restock: number;
  /** Lo que vale el inventario a costo; solo administradores. */
  value?: number;
}

const price = (value: number | null | undefined): string | null =>
  value != null ? String(value) : null;

@Injectable()
export class InventoryItemsService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly itemRepo: Repository<InventoryItem>,
    @InjectRepository(InventoryCategory)
    private readonly categoryRepo: Repository<InventoryCategory>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly movements: InventoryMovementsService,
    private readonly config: ConfigService,
    private readonly storage: StorageService,
  ) {}

  /** Los números de los accesos rápidos de la lista. */
  async summary(
    businessId: string,
    options: MovementOptions,
  ): Promise<InventorySummary> {
    const items = await this.itemRepo
      .createQueryBuilder('item')
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE ${LOW_STOCK})`, 'low')
      .addSelect(`COUNT(*) FILTER (WHERE ${EMPTY_STOCK})`, 'empty')
      .addSelect('COUNT(*) FILTER (WHERE item.needsCount = true)', 'review')
      .addSelect(`COUNT(*) FILTER (WHERE ${RESTOCK_SQL})`, 'restock')
      .addSelect(
        `COUNT(*) FILTER (WHERE item.kind = :returnKind)`,
        'returnItems',
      )
      .addSelect('COALESCE(SUM(item.costPrice * item.stockTotal), 0)', 'value')
      .where('item.businessId = :businessId AND item.isActive = true', {
        businessId,
      })
      .setParameter('returnKind', InventoryItemKind.RETURN)
      .getRawOne<Record<string, string>>();

    const loans = await this.dataSource
      .getRepository(InventoryLoan)
      .createQueryBuilder('loan')
      .select('COUNT(*) FILTER (WHERE loan.deliveredAt IS NOT NULL)', 'out')
      .addSelect(
        'COUNT(*) FILTER (WHERE loan.deliveredAt IS NOT NULL AND loan.dueDate < :today)',
        'overdue',
      )
      .addSelect('COUNT(*) FILTER (WHERE loan.deliveredAt IS NULL)', 'pending')
      .where('loan.businessId = :businessId AND loan.closedAt IS NULL', {
        businessId,
      })
      .setParameter('today', businessToday(this.config))
      .getRawOne<Record<string, string>>();

    const out = Number(loans?.out ?? 0);
    const pending = Number(loans?.pending ?? 0);
    const summary: InventorySummary = {
      total: Number(items?.total ?? 0),
      low: Number(items?.low ?? 0),
      empty: Number(items?.empty ?? 0),
      hasReturnItems:
        Number(items?.returnItems ?? 0) > 0 || out > 0 || pending > 0,
      out,
      overdue: Number(loans?.overdue ?? 0),
      pending,
      review: Number(items?.review ?? 0),
      restock: Number(items?.restock ?? 0),
    };
    if (options.canSeeCost) {
      summary.value = Math.round(Number(items?.value ?? 0) * 100) / 100;
    }
    return summary;
  }

  async findAll(
    businessId: string,
    query: QueryInventoryItemsDto,
    options: MovementOptions,
  ): Promise<PaginatedResultDto<InventoryItemResponseDto>> {
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.category', 'category')
      .leftJoinAndSelect('item.stocks', 'stock')
      .leftJoinAndSelect('stock.location', 'location')
      .where('item.businessId = :businessId', { businessId });

    const isActive = query.isActive !== undefined ? query.isActive : true;
    qb.andWhere('item.isActive = :isActive', { isActive });

    if (query.categoryId) {
      qb.andWhere('item.categoryId = :categoryId', {
        categoryId: query.categoryId,
      });
    }
    if (query.status) {
      qb.andWhere('item.status = :status', { status: query.status });
    }
    if (query.stock === 'low') {
      qb.andWhere(LOW_STOCK);
    }
    if (query.stock === 'review') {
      qb.andWhere('item.needsCount = true');
    }
    if (query.stock === 'empty') {
      qb.andWhere(EMPTY_STOCK);
    }
    if (query.kind) {
      qb.andWhere('item.kind = :kind', { kind: query.kind });
    }
    if (query.sku) {
      qb.andWhere('UPPER(item.sku) = UPPER(:sku)', { sku: query.sku.trim() });
    }
    if (query.search) {
      qb.andWhere('(item.name ILIKE :search OR item.sku ILIKE :search OR item.description ILIKE :search)', {
        search: `%${query.search.trim()}%`,
      });
    }

    const sortBy = sortColumn(query.sortBy, [
      'createdAt',
      'updatedAt',
      'id',
      'name',
      'sku',
      'kind',
      'status',
      'stockTotal',
      'stockAvailable',
    ]);
    // Con el join a existencias, skip/take de TypeORM pagina por artículo, no por renglón
    qb.orderBy(`item.${sortBy}`, query.sortOrder)
      .addOrderBy('item.id', 'ASC')
      .skip(query.skip)
      .take(query.limit);

    const [items, totalItems] = await qb.getManyAndCount();

    return new PaginatedResultDto(
      items.map((i) => this.toResponse(i, options)),
      query.page,
      query.limit,
      totalItems,
    );
  }

  async findOne(
    businessId: string,
    id: string,
    options: MovementOptions,
  ): Promise<InventoryItemResponseDto> {
    const entity = await this.itemRepo.findOne({
      where: { id, businessId },
      relations: ['category', 'stocks', 'stocks.location', 'serials'],
    });
    if (!entity) {
      throw new NotFoundException(`No se encontró el artículo con id "${id}".`);
    }
    return this.toResponse(entity, options, entity.hasSerials);
  }

  async create(
    businessId: string,
    userId: string,
    dto: CreateInventoryItemDto,
    options: MovementOptions,
  ): Promise<InventoryItemResponseDto> {
    if (dto.categoryId)
      await this.verifyCategoryOrFail(businessId, dto.categoryId);
    const sku = this.normalizeSku(dto.sku);
    if (sku) await this.verifySkuUnique(businessId, sku);

    const unit = dto.unit ?? InventoryUnit.PIECE;
    const kind = dto.kind ?? InventoryItemKind.SELL;
    this.checkUnit(dto.minStock, unit);
    this.checkUnit(dto.initialStock, unit);

    const id = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        InventoryItem,
        manager.create(InventoryItem, {
          businessId,
          ownerId: businessId,
          name: dto.name.trim(),
          sku,
          description: dto.description?.trim() || null,
          kind,
          hasSerials: dto.hasSerials ?? false,
          unit,
          status: dto.status ?? InventoryItemStatus.AVAILABLE,
          categoryId: dto.categoryId ?? null,
          costPrice: options.canSeeCost ? price(dto.costPrice) : null,
          salePrice: price(dto.salePrice),
          rentPrice:
            kind === InventoryItemKind.RETURN ? price(dto.rentPrice) : null,
          minStock: dto.minStock ?? null,
          stockTotal: 0,
          stockAvailable: 0,
          stockReserved: 0,
          stockOut: 0,
          isActive: true,
        }),
      );

      // Lo que hay al darlo de alta entra como cualquier otra entrada: queda en el historial
      if (dto.initialStock && dto.initialStock > 0) {
        await this.movements.record(
          manager,
          businessId,
          userId,
          saved,
          {
            itemId: saved.id,
            type: InventoryMovementType.IN,
            quantity: dto.initialStock,
            destinationLocationId: dto.initialLocationId,
            unitCost: dto.costPrice ?? undefined,
            reason: 'Lo que había al darlo de alta',
          },
          options,
        );
      }
      return saved.id;
    });

    return this.findOne(businessId, id, options);
  }

  async update(
    businessId: string,
    id: string,
    dto: UpdateInventoryItemDto,
    options: MovementOptions,
  ): Promise<InventoryItemResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);

    if (dto.name !== undefined) entity.name = dto.name.trim();
    if (dto.sku !== undefined) {
      const sku = this.normalizeSku(dto.sku);
      if (sku && sku !== entity.sku)
        await this.verifySkuUnique(businessId, sku, id);
      entity.sku = sku;
    }
    if (dto.description !== undefined)
      entity.description = dto.description?.trim() || null;
    if (dto.kind !== undefined && dto.kind !== entity.kind) {
      if (entity.stockOut > 0 && dto.kind !== InventoryItemKind.RETURN) {
        throw new ConflictException(
          `Hay ${entity.stockOut} ${entity.unit} fuera. Registra su regreso antes de cambiar qué pasa con este artículo.`,
        );
      }
      entity.kind = dto.kind;
    }
    if (dto.unit !== undefined && dto.unit !== entity.unit) {
      if (!fitsUnit(entity.stockTotal, dto.unit)) {
        throw new BadRequestException(
          `Hay ${entity.stockTotal} ${entity.unit}: con ${dto.unit} solo caben cantidades enteras. Haz un conteo primero.`,
        );
      }
      entity.unit = dto.unit;
    }
    if (dto.hasSerials !== undefined) entity.hasSerials = dto.hasSerials;
    if (dto.status !== undefined) entity.status = dto.status;
    if (dto.categoryId !== undefined) {
      if (dto.categoryId)
        await this.verifyCategoryOrFail(businessId, dto.categoryId);
      entity.categoryId = dto.categoryId ?? null;
    }
    if (dto.costPrice !== undefined && options.canSeeCost)
      entity.costPrice = price(dto.costPrice);
    if (dto.salePrice !== undefined) entity.salePrice = price(dto.salePrice);
    if (dto.rentPrice !== undefined) entity.rentPrice = price(dto.rentPrice);
    if (entity.kind !== InventoryItemKind.RETURN) entity.rentPrice = null;
    if (dto.minStock !== undefined) {
      this.checkUnit(dto.minStock, entity.unit);
      entity.minStock = dto.minStock ?? null;
    }

    // La relación cargada pisaría el id nuevo al guardar
    delete (entity as Partial<InventoryItem>).category;
    await this.itemRepo.save(entity);
    return this.findOne(businessId, id, options);
  }

  /** Soft-delete: preserva el historial de movimientos. */
  async remove(
    businessId: string,
    id: string,
    options: MovementOptions,
  ): Promise<InventoryItemResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);
    entity.isActive = false;
    await this.itemRepo.save(entity);
    return this.toResponse(entity, options);
  }

  // ── Foto ──────────────────────────────────────────────────────────────────

  async setPhoto(
    businessId: string,
    id: string,
    file: { buffer: Buffer; originalname: string } | undefined,
    options: MovementOptions,
  ): Promise<InventoryItemResponseDto> {
    if (!file?.buffer) throw new BadRequestException('Elige una foto.');
    const entity = await this.getEntityOrFail(businessId, id);

    const { url } = await this.storage.uploadImage(
      file.buffer,
      file.originalname,
      businessId,
      'inventario',
    );
    const previous = entity.photoUrl;
    entity.photoUrl = url;
    await this.itemRepo.save(entity);
    await this.deleteStoredPhoto(previous);

    return this.findOne(businessId, id, options);
  }

  async removePhoto(
    businessId: string,
    id: string,
    options: MovementOptions,
  ): Promise<InventoryItemResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);
    const previous = entity.photoUrl;
    entity.photoUrl = null;
    await this.itemRepo.save(entity);
    await this.deleteStoredPhoto(previous);
    return this.findOne(businessId, id, options);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Respuesta según quién pregunta: el costo es solo para administradores. */
  toResponse(
    entity: InventoryItem,
    options: MovementOptions,
    includeSerials = false,
  ): InventoryItemResponseDto {
    const dto = InventoryItemResponseDto.fromEntity(entity, includeSerials);
    if (!options.canSeeCost) delete dto.costPrice;
    return dto;
  }

  async getEntityOrFail(
    businessId: string,
    id: string,
    manager?: EntityManager,
  ): Promise<InventoryItem> {
    const repo = manager ? manager.getRepository(InventoryItem) : this.itemRepo;
    const entity = await repo.findOne({
      where: { id, businessId, isActive: true },
    });
    if (!entity) {
      throw new NotFoundException(`No se encontró el artículo con id "${id}".`);
    }
    return entity;
  }

  private async deleteStoredPhoto(url: string | null): Promise<void> {
    if (!url) return;
    const path = this.storage.extractPath(url);
    if (path) await this.storage.deleteFile(path);
  }

  private checkUnit(
    quantity: number | null | undefined,
    unit: InventoryUnit,
  ): void {
    if (quantity != null && !fitsUnit(quantity, unit)) {
      throw new BadRequestException(
        `En ${unit} solo caben cantidades enteras.`,
      );
    }
  }

  /** El código se guarda en mayúsculas y sin espacios a los lados; vacío = sin código. */
  normalizeSku(sku: string | null | undefined): string | null {
    const clean = sku?.trim().toUpperCase();
    return clean ? clean : null;
  }

  async verifyCategoryOrFail(
    businessId: string,
    categoryId: string,
  ): Promise<void> {
    const exists = await this.categoryRepo.existsBy({
      id: categoryId,
      businessId,
      isActive: true,
    });
    if (!exists) {
      throw new NotFoundException('No se encontró esa categoría.');
    }
  }

  async verifySkuUnique(
    businessId: string,
    sku: string,
    excludeId?: string,
  ): Promise<void> {
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .where('item.businessId = :businessId', { businessId })
      .andWhere('UPPER(item.sku) = UPPER(:sku)', { sku });

    if (excludeId) {
      qb.andWhere('item.id != :excludeId', { excludeId });
    }

    if (await qb.getExists()) {
      throw new ConflictException(
        `Ya tienes un artículo con el código "${sku}".`,
      );
    }
  }
}
