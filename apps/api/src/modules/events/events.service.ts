import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaginatedResultDto } from '../../common/dto/paginated-result.dto';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { Transaction } from '../transactions/entities/transaction.entity';
import {
  BusinessEventBalanceResponseDto,
  BusinessEventResponseDto,
} from './dto/business-event-response.dto';
import { CreateBusinessEventDto } from './dto/create-business-event.dto';
import { QueryBusinessEventDto } from './dto/query-business-event.dto';
import { UpdateBusinessEventDto } from './dto/update-business-event.dto';
import { BusinessEvent } from './entities/business-event.entity';
import { EventStatus } from './enums/event-status.enum';
import { SalesNote } from '../sales-notes/entities/sales-note.entity';
import { sortColumn } from '../../common/utils/sort-column';
import { NotificationsService } from '../notifications/notifications.service';
import { NoteInventoryService } from '../inventory/services/note-inventory.service';

/** Cómo estaba antes de cambiarlo, para saber qué avisar. */
const snapshot = ({
  id,
  name,
  eventDate,
  eventTime,
  eventAddress,
  status,
  isActive,
}: BusinessEvent) => ({
  id,
  name,
  eventDate,
  eventTime,
  eventAddress,
  status,
  isActive,
});

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectRepository(BusinessEvent)
    private readonly eventRepository: Repository<BusinessEvent>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    @InjectRepository(SalesNote)
    private readonly salesNoteRepository: Repository<SalesNote>,
    private readonly notifications: NotificationsService,
    private readonly noteInventory: NoteInventoryService,
  ) {}

  /**
   * Lo que renta la nota ligada sale el día del evento, si todavía no sale. No frena
   * el evento: si no se puede (p. ej. no alcanza hoy), la nota conserva sus fechas.
   */
  private async followEvent(
    businessId: string,
    userId: string,
    event: BusinessEvent,
  ) {
    if (!event.noteId) return;
    try {
      await this.noteInventory.followEvent(
        businessId,
        userId,
        event.noteId,
        event.eventDate,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudieron pasar las fechas del evento ${event.id} a su nota: ${(error as Error).message}`,
      );
    }
  }

  async create(
    businessId: string,
    userId: string,
    dto: CreateBusinessEventDto,
  ): Promise<BusinessEventResponseDto> {
    if (dto.noteId) await this.noteFreeOrFail(businessId, dto.noteId, null);

    const entity = this.eventRepository.create({
      businessId,
      ownerId: userId,
      name: dto.name.trim(),
      eventDate: dto.eventDate,
      eventTime: dto.eventTime ?? null,
      needsReturn: dto.needsReturn ?? false,
      clientName: dto.clientName?.trim() || null,
      clientPhone: dto.clientPhone?.trim() ?? null,
      eventAddress: dto.eventAddress?.trim() || null,
      cost: (dto.cost ?? 0).toFixed(2),
      status: dto.status ?? EventStatus.PENDING,
      guaranteeDocument: dto.guaranteeDocument?.trim() ?? null,
      noteId: dto.noteId ?? null,
      notes: dto.notes?.trim() ?? null,
      isActive: true,
    });

    const saved = await this.eventRepository.save(entity);

    if (dto.noteId) {
      await this.salesNoteRepository.update(
        { id: dto.noteId },
        { eventId: saved.id },
      );
    }

    await this.followEvent(businessId, userId, saved);
    const reloaded = await this.getEntityOrFail(businessId, saved.id);
    this.notifications.agendaChanged(businessId, userId, null, reloaded);
    return this.toResponse(businessId, reloaded);
  }

  /** Una nota se liga a un solo evento: si ya está en otro, hay que quitarla de ahí. */
  private async noteFreeOrFail(
    businessId: string,
    noteId: string,
    eventId: string | null,
  ): Promise<void> {
    const note = await this.salesNoteRepository.findOne({
      where: { id: noteId, businessId },
      relations: ['event'],
    });
    if (!note) {
      throw new BadRequestException(
        `No se encontró la nota/cotización con id "${noteId}".`,
      );
    }
    if (note.eventId && note.eventId !== eventId) {
      throw new BadRequestException(
        `Esa nota ya está ligada a "${note.event?.name ?? 'otro evento'}". Quítala de ahí primero.`,
      );
    }
  }

  async findAll(
    businessId: string,
    query: QueryBusinessEventDto,
  ): Promise<PaginatedResultDto<BusinessEventResponseDto>> {
    const qb = this.eventRepository
      .createQueryBuilder('event')
      .where('event.businessId = :businessId', { businessId });

    if (query.isActive !== undefined) {
      qb.andWhere('event.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.tab) {
      if (query.tab === 'upcoming') {
        qb.andWhere('event.status IN (:...statuses)', {
          statuses: [EventStatus.PENDING, EventStatus.DELIVERED],
        });
      } else if (query.tab === 'finished') {
        qb.andWhere('event.status = :status', {
          status: EventStatus.COLLECTED,
        });
      } else if (query.tab === 'cancelled') {
        qb.andWhere('event.status = :status', {
          status: EventStatus.CANCELLED,
        });
      }
    } else if (query.status) {
      qb.andWhere('event.status = :status', { status: query.status });
    }

    if (query.search) {
      const cleanSearch = query.search.replace(/^EV-/i, '').trim();
      qb.andWhere(
        '(event.name ILIKE :search OR event.clientName ILIKE :search OR event.eventAddress ILIKE :search OR CAST(event.folioNumber AS TEXT) ILIKE :cleanSearch)',
        {
          search: `%${query.search.trim()}%`,
          cleanSearch: `%${cleanSearch}%`,
        },
      );
    }

    const sortBy = sortColumn(query.sortBy, [
      'createdAt',
      'updatedAt',
      'id',
      'folioNumber',
      'eventDate',
      'name',
      'clientName',
      'status',
      'cost',
    ]);
    qb.orderBy(`event.${sortBy}`, query.sortOrder)
      .skip(query.skip)
      .take(query.limit);

    const [items, totalItems] = await qb.getManyAndCount();

    const paid = await this.paidByEvent(
      businessId,
      items.map((item) => item.id),
    );

    return new PaginatedResultDto(
      items.map((item) =>
        BusinessEventResponseDto.fromEntity(item, paid.get(item.id)),
      ),
      query.page,
      query.limit,
      totalItems,
    );
  }

  async findOne(
    businessId: string,
    id: string,
  ): Promise<BusinessEventBalanceResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);

    const [incomeResult, expenseResult] = await Promise.all([
      this.transactionRepository
        .createQueryBuilder('t')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.business_event_id = :id AND t.type = :type', {
          id,
          type: TransactionType.INPUT,
        })
        .getRawOne<{ total: string }>(),
      this.transactionRepository
        .createQueryBuilder('t')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.business_event_id = :id AND t.type = :type', {
          id,
          type: TransactionType.OUTPUT,
        })
        .getRawOne<{ total: string }>(),
    ]);

    const totalIncome = Number(incomeResult?.total ?? 0);
    const totalExpenses = Number(expenseResult?.total ?? 0);

    const response = BusinessEventResponseDto.fromEntity(
      entity,
      totalIncome,
    ) as BusinessEventBalanceResponseDto;
    response.totalIncome = totalIncome;
    response.totalExpenses = totalExpenses;
    response.netBalance = totalIncome - totalExpenses;
    return response;
  }

  async update(
    businessId: string,
    id: string,
    dto: UpdateBusinessEventDto,
    userId: string,
  ): Promise<BusinessEventResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);
    const before = snapshot(entity);
    const noteBefore = entity.noteId;

    // Nombre y fecha no se pueden vaciar: un null se ignora
    if (dto.name != null) entity.name = dto.name.trim();
    if (dto.eventDate != null) entity.eventDate = dto.eventDate;
    if (dto.eventTime !== undefined) entity.eventTime = dto.eventTime ?? null;
    if (dto.needsReturn != null) entity.needsReturn = dto.needsReturn;
    if (dto.clientName !== undefined)
      entity.clientName = dto.clientName?.trim() ?? null;
    if (dto.clientPhone !== undefined)
      entity.clientPhone = dto.clientPhone?.trim() ?? null;
    if (dto.eventAddress !== undefined)
      entity.eventAddress = dto.eventAddress?.trim() ?? null;
    if (dto.cost !== undefined) entity.cost = (dto.cost ?? 0).toFixed(2);
    if (dto.status != null) entity.status = dto.status;
    if (dto.guaranteeDocument !== undefined)
      entity.guaranteeDocument = dto.guaranteeDocument?.trim() ?? null;

    if (dto.noteId !== undefined && dto.noteId !== entity.noteId) {
      const oldNoteId = entity.noteId;
      if (dto.noteId) {
        await this.noteFreeOrFail(businessId, dto.noteId, entity.id);
      }

      entity.noteId = dto.noteId ?? null;

      // Actualizar la antigua nota para quitarle el evento (si existía)
      if (oldNoteId) {
        await this.salesNoteRepository.update(
          { id: oldNoteId },
          { eventId: null },
        );
      }

      // Actualizar la nueva nota para asignarle este evento
      if (dto.noteId) {
        await this.salesNoteRepository.update(
          { id: dto.noteId },
          { eventId: entity.id },
        );
      }
    }

    if (dto.notes !== undefined) entity.notes = dto.notes?.trim() ?? null;
    if (dto.isActive != null) entity.isActive = dto.isActive;

    const saved = await this.eventRepository.save(entity);
    if (saved.noteId !== noteBefore || saved.eventDate !== before.eventDate) {
      await this.followEvent(businessId, userId, saved);
    }
    this.notifications.agendaChanged(businessId, userId, before, saved);
    return this.toResponse(businessId, saved);
  }

  async updateStatus(
    businessId: string,
    id: string,
    status: EventStatus,
    userId: string,
  ): Promise<BusinessEventResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);
    const before = snapshot(entity);
    entity.status = status;
    const saved = await this.eventRepository.save(entity);
    this.notifications.agendaChanged(businessId, userId, before, saved);
    return this.toResponse(businessId, saved);
  }

  async remove(
    businessId: string,
    id: string,
    userId: string,
  ): Promise<BusinessEventResponseDto> {
    const entity = await this.getEntityOrFail(businessId, id);
    const before = snapshot(entity);
    entity.status = EventStatus.CANCELLED;
    const saved = await this.eventRepository.save(entity);
    this.notifications.agendaChanged(businessId, userId, before, saved);
    return this.toResponse(businessId, saved);
  }

  private async toResponse(
    businessId: string,
    entity: BusinessEvent,
  ): Promise<BusinessEventResponseDto> {
    const paid = await this.paidByEvent(businessId, [entity.id]);
    return BusinessEventResponseDto.fromEntity(entity, paid.get(entity.id));
  }

  /** Lo cobrado de cada evento: la suma de sus entradas de dinero. */
  private async paidByEvent(
    businessId: string,
    ids: string[],
  ): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();

    const rows = await this.transactionRepository
      .createQueryBuilder('t')
      .select('t.business_event_id', 'eventId')
      .addSelect('SUM(t.amount)', 'total')
      .where('t.businessId = :businessId', { businessId })
      .andWhere('t.business_event_id IN (:...ids)', { ids })
      .andWhere('t.type = :type', { type: TransactionType.INPUT })
      .groupBy('t.business_event_id')
      .getRawMany<{ eventId: string; total: string }>();

    return new Map(rows.map((row) => [row.eventId, Number(row.total)]));
  }

  private async getEntityOrFail(
    businessId: string,
    id: string,
  ): Promise<BusinessEvent> {
    const entity = await this.eventRepository.findOne({
      where: { id, businessId },
    });
    if (!entity) {
      throw new NotFoundException(`No se encontró el evento con id "${id}".`);
    }
    return entity;
  }
}
