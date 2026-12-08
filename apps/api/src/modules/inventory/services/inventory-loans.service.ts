import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResultDto } from '../../../common/dto/paginated-result.dto';
import { CreateInventoryLoanDto } from '../dto/loan/create-inventory-loan.dto';
import { InventoryLoanResponseDto } from '../dto/loan/inventory-loan-response.dto';
import { QueryInventoryLoansDto } from '../dto/loan/query-inventory-loans.dto';
import { ReturnInventoryLoanDto } from '../dto/loan/return-inventory-loan.dto';
import { InventoryItemStock } from '../entities/inventory-item-stock.entity';
import { InventoryLoan } from '../entities/inventory-loan.entity';
import { InventoryLocation } from '../entities/inventory-location.entity';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import { businessToday } from '../utils/business-today';
import {
  applyReturn,
  LoanRuleError,
  normalizeParty,
  pendingOf,
} from '../utils/loan-rules';
import {
  InventoryMovementsService,
  MovementOptions,
} from './inventory-movements.service';

const RELATIONS = ['item', 'location', 'createdBy', 'salesNote'];

@Injectable()
export class InventoryLoansService {
  constructor(
    @InjectRepository(InventoryLoan)
    private readonly loanRepo: Repository<InventoryLoan>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly movements: InventoryMovementsService,
    private readonly config: ConfigService,
  ) {}

  today(): string {
    return businessToday(this.config);
  }

  async findAll(
    businessId: string,
    query: QueryInventoryLoansDto,
  ): Promise<PaginatedResultDto<InventoryLoanResponseDto>> {
    const today = this.today();
    const qb = this.loanRepo
      .createQueryBuilder('loan')
      .leftJoinAndSelect('loan.item', 'item')
      .leftJoinAndSelect('loan.location', 'location')
      .leftJoinAndSelect('loan.createdBy', 'createdBy')
      .leftJoinAndSelect('loan.salesNote', 'salesNote')
      .where('loan.businessId = :businessId', { businessId });

    if (query.status === 'open') {
      qb.andWhere('loan.closedAt IS NULL AND loan.deliveredAt IS NOT NULL');
    }
    if (query.status === 'pending') {
      qb.andWhere('loan.closedAt IS NULL AND loan.deliveredAt IS NULL');
    }
    if (query.status === 'active') qb.andWhere('loan.closedAt IS NULL');
    if (query.status === 'closed') qb.andWhere('loan.closedAt IS NOT NULL');
    if (query.overdue) {
      qb.andWhere(
        'loan.closedAt IS NULL AND loan.deliveredAt IS NOT NULL AND loan.dueDate < :today',
        { today },
      );
    }
    if (query.noteId) {
      qb.andWhere('loan.noteId = :noteId', { noteId: query.noteId });
    }
    if (query.itemId) {
      qb.andWhere('loan.itemId = :itemId', { itemId: query.itemId });
    }
    if (query.search?.trim()) {
      qb.andWhere('(loan.party ILIKE :search OR item.name ILIKE :search)', {
        search: `%${query.search.trim()}%`,
      });
    }

    // Abiertos: agrupados por persona (la vista "Fuera" los junta así), y en cada
    // persona lo que vence primero. Cerrados: lo más reciente primero.
    if (query.status === 'closed') {
      qb.orderBy('loan.closedAt', 'DESC');
    } else if (query.status === 'pending') {
      qb.orderBy('loan.outDate', 'ASC', 'NULLS FIRST').addOrderBy(
        'LOWER(loan.party)',
        'ASC',
      );
    } else {
      qb.orderBy('LOWER(loan.party)', 'ASC')
        .addOrderBy('loan.dueDate', 'ASC', 'NULLS LAST')
        .addOrderBy('loan.createdAt', 'ASC');
    }
    // Solo se une a registros sueltos (artículo, lugar, persona): offset/limit pagina bien
    // y permite ordenar por una expresión, cosa que skip/take no deja.
    qb.addOrderBy('loan.id', 'ASC').offset(query.skip).limit(query.limit);

    const [loans, totalItems] = await qb.getManyAndCount();
    return new PaginatedResultDto(
      loans.map((l) => InventoryLoanResponseDto.fromEntity(l, today)),
      query.page,
      query.limit,
      totalItems,
    );
  }

  /** Los nombres ya usados, para sugerirlos al escribir "¿A quién?". */
  async parties(businessId: string, search?: string): Promise<string[]> {
    const qb = this.loanRepo
      .createQueryBuilder('loan')
      .select('MIN(loan.party)', 'party')
      .where('loan.businessId = :businessId', { businessId })
      .andWhere("loan.party <> 'Sin anotar'")
      .groupBy('LOWER(loan.party)')
      .orderBy('MAX(loan.createdAt)', 'DESC')
      .limit(8);
    if (search?.trim()) {
      qb.andWhere('loan.party ILIKE :search', { search: `%${search.trim()}%` });
    }
    const rows = await qb.getRawMany<{ party: string }>();
    return rows.map((r) => r.party);
  }

  /** Prestar o rentar: crea el préstamo y descuenta del lugar de donde sale. */
  async checkout(
    businessId: string,
    userId: string,
    dto: CreateInventoryLoanDto,
    options: MovementOptions,
  ): Promise<InventoryLoanResponseDto> {
    const party = normalizeParty(dto.party);
    if (!party) throw new BadRequestException('Escribe a quién se lo das.');

    const id = await this.dataSource.transaction(async (manager) => {
      const item = await this.movements.lockItem(
        manager,
        businessId,
        dto.itemId,
      );
      const locationId =
        dto.locationId ?? (await this.fullestLocation(manager, item.id));

      const loan = await manager.save(
        InventoryLoan,
        manager.create(InventoryLoan, {
          businessId,
          itemId: item.id,
          locationId,
          party,
          quantity: dto.quantity,
          dueDate: dto.dueDate ?? null,
          note: dto.note?.trim() || null,
          createdById: userId,
          deliveredAt: new Date(),
        }),
      );

      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.CHECKOUT,
          quantity: dto.quantity,
          originLocationId: locationId ?? undefined,
          reason: dto.note,
        },
        options,
        loan.id,
      );
      return loan.id;
    });

    return this.findOne(businessId, id);
  }

  /** Regresó todo o una parte; lo que faltó deja de contarse. */
  async returnLoan(
    businessId: string,
    userId: string,
    loanId: string,
    dto: ReturnInventoryLoanDto,
    options: MovementOptions,
  ): Promise<InventoryLoanResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const found = await manager.findOne(InventoryLoan, {
        where: { id: loanId, businessId },
      });
      if (!found) throw new NotFoundException('No se encontró ese préstamo.');
      await this.applyReturnTo(
        manager,
        businessId,
        userId,
        found.itemId,
        loanId,
        dto,
        options,
      );
    });
    return this.findOne(businessId, loanId);
  }

  /** "Regresó todo" de una persona: cierra todos sus préstamos abiertos. */
  async returnAll(
    businessId: string,
    userId: string,
    by: { party?: string; noteId?: string },
    options: MovementOptions,
  ): Promise<{ returned: number }> {
    const party = by.party ? normalizeParty(by.party) : null;
    return this.dataSource.transaction(async (manager) => {
      // Siempre en el mismo orden, para no trabarse con otro regreso al mismo tiempo
      const qb = manager
        .createQueryBuilder(InventoryLoan, 'loan')
        .where('loan.businessId = :businessId', { businessId })
        .andWhere('loan.closedAt IS NULL AND loan.deliveredAt IS NOT NULL');
      if (by.noteId)
        qb.andWhere('loan.noteId = :noteId', { noteId: by.noteId });
      if (party) qb.andWhere('LOWER(loan.party) = LOWER(:party)', { party });
      const open = await qb
        .orderBy('loan.itemId', 'ASC')
        .addOrderBy('loan.id', 'ASC')
        .getMany();
      if (open.length === 0) {
        throw new NotFoundException(
          party
            ? `${party} no tiene nada pendiente.`
            : 'No hay nada pendiente.',
        );
      }
      for (const loan of open) {
        await this.applyReturnTo(
          manager,
          businessId,
          userId,
          loan.itemId,
          loan.id,
          { returned: pendingOf(loan), lost: 0 },
          options,
        );
      }
      return { returned: open.length };
    });
  }

  async findOne(
    businessId: string,
    id: string,
  ): Promise<InventoryLoanResponseDto> {
    const loan = await this.loanRepo.findOne({
      where: { id, businessId },
      relations: RELATIONS,
    });
    if (!loan) throw new NotFoundException('No se encontró ese préstamo.');
    return InventoryLoanResponseDto.fromEntity(loan, this.today());
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Bloquea el artículo y luego relee el préstamo: así dos personas registrando el
   * mismo regreso a la vez no lo cuentan dos veces.
   */
  private async applyReturnTo(
    manager: EntityManager,
    businessId: string,
    userId: string,
    itemId: string,
    loanId: string,
    dto: ReturnInventoryLoanDto,
    options: MovementOptions,
  ) {
    const item = await this.movements.lockItem(manager, businessId, itemId);
    const loan = await manager.findOneOrFail(InventoryLoan, {
      where: { id: loanId, businessId },
    });
    if (loan.closedAt) {
      throw new BadRequestException('Este préstamo ya se había cerrado.');
    }
    if (!loan.deliveredAt) {
      throw new BadRequestException('Todavía no sale: está por entregar.');
    }

    let next: ReturnType<typeof applyReturn>;
    try {
      next = applyReturn(loan, dto.returned ?? 0, dto.lost ?? 0, item.unit);
    } catch (error) {
      if (error instanceof LoanRuleError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }

    const note = dto.note?.trim() || undefined;
    if (next.returnedQuantity > loan.returnedQuantity) {
      const destination =
        dto.locationId ??
        (await this.activeLocation(manager, businessId, loan));
      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.CHECKIN,
          quantity: next.returnedQuantity - loan.returnedQuantity,
          destinationLocationId: destination ?? undefined,
          reason: note,
        },
        options,
        loan.id,
      );
    }
    if (next.lostQuantity > loan.lostQuantity) {
      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.LOST,
          quantity: next.lostQuantity - loan.lostQuantity,
          reason: note ?? undefined,
        },
        options,
        loan.id,
      );
    }

    loan.returnedQuantity = next.returnedQuantity;
    loan.lostQuantity = next.lostQuantity;
    if (next.pending <= 0) loan.closedAt = new Date();
    await manager.save(InventoryLoan, loan);
  }

  /** Si no se dice de dónde sale, del lugar que más tiene. */
  async fullestLocation(
    manager: EntityManager,
    itemId: string,
  ): Promise<string | null> {
    const row = await manager
      .createQueryBuilder(InventoryItemStock, 's')
      .where('s.itemId = :itemId AND s.quantity > 0', { itemId })
      .orderBy('s.quantity', 'DESC')
      .getOne();
    return row?.locationId ?? null;
  }

  /** Regresa al lugar de donde salió, si ese lugar sigue existiendo. */
  async activeLocation(
    manager: EntityManager,
    businessId: string,
    loan: InventoryLoan,
  ): Promise<string | null> {
    if (!loan.locationId) return null;
    const location = await manager.findOne(InventoryLocation, {
      where: { id: loan.locationId, businessId, isActive: true },
    });
    return location?.id ?? null;
  }
}
