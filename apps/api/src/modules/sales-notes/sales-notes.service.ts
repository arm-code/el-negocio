import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResultDto } from '../../common/dto/paginated-result.dto';
import { BusinessEvent } from '../events/entities/business-event.entity';
import { NoteInventoryService } from '../inventory/services/note-inventory.service';
import { CreateSalesNoteDto } from './dto/create-sales-note.dto';
import { CreateSalesNoteItemDto } from './dto/create-sales-note-item.dto';
import { QuerySalesNotesDto } from './dto/query-sales-notes.dto';
import { SalesNoteResponseDto } from './dto/sales-note-response.dto';
import { UpdateSalesNoteDto } from './dto/update-sales-note.dto';
import { UpdateSalesNoteItemDto } from './dto/update-sales-note-item.dto';
import { SalesNoteItem } from './entities/sales-note-item.entity';
import { SalesNote } from './entities/sales-note.entity';
import { SalesNoteStatus } from './enums/sales-note-status.enum';
import { sortColumn } from '../../common/utils/sort-column';
import {
  NEAR_DAYS,
  plainPhone,
  RECENT_DAYS,
  scoreNote,
} from './note-suggestions';

/** Cuántas sugerencias se muestran. */
const SUGGESTIONS = 5;

@Injectable()
export class SalesNotesService {
  constructor(
    @InjectRepository(SalesNote)
    private readonly noteRepository: Repository<SalesNote>,
    @InjectRepository(BusinessEvent)
    private readonly eventRepository: Repository<BusinessEvent>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly inventory: NoteInventoryService,
  ) {}

  /** Guarda la nota y, si es nota (no cotización), mueve el inventario; todo o nada. */
  async create(
    businessId: string,
    userId: string,
    dto: CreateSalesNoteDto,
  ): Promise<SalesNoteResponseDto> {
    if (dto.eventId) {
      await this.verifyEventExists(businessId, dto.eventId);
    }
    this.checkRentDates(dto.rentOutDate, dto.rentReturnDate);

    const applyIva = dto.applyIva ?? false;
    const ivaRateNum = dto.ivaRate ?? 0.16;
    const items = dto.items.map((item) => this.buildItem(item));
    const totals = this.totals(items, applyIva, ivaRateNum);

    const id = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        SalesNote,
        manager.create(SalesNote, {
          businessId,
          ownerId: userId,
          status: dto.status ?? SalesNoteStatus.NOTE,
          customerName: dto.customerName.trim(),
          customerPhone: dto.customerPhone?.trim() ?? null,
          customerAddress: dto.customerAddress?.trim() ?? null,
          customerEmail: dto.customerEmail?.trim() ?? null,
          applyIva,
          ivaRate: ivaRateNum.toFixed(4),
          ...totals,
          eventId: dto.eventId ?? null,
          notes: dto.notes?.trim() ?? null,
          isActive: true,
          rentOutDate: dto.rentOutDate ?? null,
          rentReturnDate: dto.rentReturnDate ?? null,
          inventoryApplied: {},
          items,
        }),
      );
      await this.applyInventory(manager, businessId, userId, saved.id);
      return saved.id;
    });

    return this.findOne(businessId, id);
  }

  async findAll(
    businessId: string,
    query: QuerySalesNotesDto,
  ): Promise<PaginatedResultDto<SalesNoteResponseDto>> {
    const qb = this.noteRepository
      .createQueryBuilder('note')
      .leftJoinAndSelect('note.items', 'items')
      .leftJoinAndSelect('note.event', 'event')
      .where('note.businessId = :businessId', { businessId });

    if (query.isActive !== undefined) {
      qb.andWhere('note.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.status) {
      qb.andWhere('note.status = :status', { status: query.status });
    }

    if (query.eventId) {
      qb.andWhere('note.eventId = :eventId', { eventId: query.eventId });
    }

    if (query.search) {
      const cleanSearch = query.search.replace(/^(NV-|COT-)/i, '').trim();
      // También por teléfono, escrito como sea
      const digits = query.search.replace(/\D/g, '');
      qb.andWhere(
        '(note.customerName ILIKE :search OR CAST(note.folioNumber AS TEXT) ILIKE :cleanSearch' +
          (digits.length >= 4
            ? " OR regexp_replace(COALESCE(note.customerPhone, ''), '\\D', '', 'g') LIKE :digits"
            : '') +
          ')',
        {
          search: `%${query.search.trim()}%`,
          cleanSearch: `%${cleanSearch}%`,
          digits: `%${digits}%`,
        },
      );
    }

    const sortBy = sortColumn(query.sortBy, [
      'createdAt',
      'updatedAt',
      'id',
      'folioNumber',
      'customerName',
      'status',
      'total',
    ]);
    qb.orderBy(`note.${sortBy}`, query.sortOrder)
      .skip(query.skip)
      .take(query.limit);

    const [items, totalItems] = await qb.getManyAndCount();

    return new PaginatedResultDto(
      items.map((item) => SalesNoteResponseDto.fromEntity(item)),
      query.page,
      query.limit,
      totalItems,
    );
  }

  /**
   * Las notas que conviene ligar a algo agendado: del mismo cliente, con fechas de renta
   * cercanas o recientes. Solo las que no están ligadas a otro evento.
   */
  async suggestionsFor(
    businessId: string,
    eventId: string,
    now = new Date(),
  ): Promise<SalesNoteResponseDto[]> {
    const event = await this.eventRepository.findOneBy({
      id: eventId,
      businessId,
    });
    if (!event) {
      throw new NotFoundException(
        `No se encontró el evento con id "${eventId}".`,
      );
    }

    const qb = this.noteRepository
      .createQueryBuilder('note')
      .where('note.businessId = :businessId', { businessId })
      .andWhere('note.isActive = true AND note.eventId IS NULL');
    const reasons: string[] = ['note.createdAt >= :recent'];
    const params: Record<string, unknown> = {
      recent: new Date(now.getTime() - RECENT_DAYS * 86_400_000),
    };
    if (event.clientName && event.clientName.trim().length >= 3) {
      reasons.push('note.customerName ILIKE :name');
      params.name = `%${event.clientName.trim()}%`;
    }
    const phone = plainPhone(event.clientPhone);
    if (phone.length >= 7) {
      reasons.push(
        "regexp_replace(COALESCE(note.customerPhone, ''), '\\D', '', 'g') LIKE :phone",
      );
      params.phone = `%${phone}`;
    }
    if (event.eventDate) {
      reasons.push(
        `note.rentOutDate BETWEEN CAST(:day AS date) - ${NEAR_DAYS} AND CAST(:day AS date) + ${NEAR_DAYS}`,
      );
      params.day = event.eventDate;
    }
    const candidates = await qb
      .andWhere(`(${reasons.join(' OR ')})`, params)
      .orderBy('note.createdAt', 'DESC')
      .take(200)
      .getMany();

    return candidates
      .map((note) => ({ note, ...scoreNote(note, event, now) }))
      .filter((c) => c.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.note.createdAt.getTime() - a.note.createdAt.getTime(),
      )
      .slice(0, SUGGESTIONS)
      .map(({ note, reason }) => {
        const dto = SalesNoteResponseDto.fromEntity(note);
        dto.reason = reason ?? undefined;
        return dto;
      });
  }

  async findOne(businessId: string, id: string): Promise<SalesNoteResponseDto> {
    const entity = await this.getEntityOrFail(
      this.noteRepository.manager,
      businessId,
      id,
    );
    return SalesNoteResponseDto.fromEntity(entity);
  }

  async update(
    businessId: string,
    userId: string,
    id: string,
    dto: UpdateSalesNoteDto,
  ): Promise<SalesNoteResponseDto> {
    if (dto.eventId) {
      await this.verifyEventExists(businessId, dto.eventId);
    }

    await this.dataSource.transaction(async (manager) => {
      const entity = await this.getEntityOrFail(manager, businessId, id);

      if (dto.eventId !== undefined) entity.eventId = dto.eventId ?? null;
      if (dto.status !== undefined) entity.status = dto.status;
      if (dto.customerName !== undefined)
        entity.customerName = dto.customerName.trim();
      if (dto.customerPhone !== undefined)
        entity.customerPhone = dto.customerPhone?.trim() ?? null;
      if (dto.customerAddress !== undefined)
        entity.customerAddress = dto.customerAddress?.trim() ?? null;
      if (dto.customerEmail !== undefined)
        entity.customerEmail = dto.customerEmail?.trim() ?? null;
      if (dto.applyIva !== undefined) entity.applyIva = dto.applyIva;
      if (dto.ivaRate !== undefined) entity.ivaRate = dto.ivaRate.toFixed(4);
      if (dto.notes !== undefined) entity.notes = dto.notes?.trim() ?? null;
      if (dto.isActive !== undefined) entity.isActive = dto.isActive;
      if (dto.rentOutDate !== undefined)
        entity.rentOutDate = dto.rentOutDate ?? null;
      if (dto.rentReturnDate !== undefined)
        entity.rentReturnDate = dto.rentReturnDate ?? null;
      this.checkRentDates(entity.rentOutDate, entity.rentReturnDate);

      // Si se enviaron ítems, reemplazan a los anteriores
      if (dto.items && dto.items.length > 0) {
        await manager.delete(SalesNoteItem, { noteId: id });
        entity.items = dto.items.map((item) => ({
          ...this.buildItem(item),
          noteId: id,
        }));
      }

      Object.assign(
        entity,
        this.totals(
          entity.items || [],
          entity.applyIva,
          Number(entity.ivaRate),
        ),
      );
      await manager.save(SalesNote, entity);
      await this.applyInventory(manager, businessId, userId, id);
    });

    return this.findOne(businessId, id);
  }

  async updateStatus(
    businessId: string,
    userId: string,
    id: string,
    status: SalesNoteStatus,
  ): Promise<SalesNoteResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      const entity = await this.getEntityOrFail(manager, businessId, id);
      if (entity.status === status) return;
      await manager.update(SalesNote, { id }, { status });
      await this.applyInventory(manager, businessId, userId, id);
    });
    return this.findOne(businessId, id);
  }

  /** Borra la nota; lo que movió en el inventario se deshace antes. */
  async remove(
    businessId: string,
    userId: string,
    id: string,
  ): Promise<SalesNoteResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const entity = await this.getEntityOrFail(manager, businessId, id);
      await this.inventory.sync(manager, businessId, userId, entity, true);
      const response = SalesNoteResponseDto.fromEntity(entity);
      await manager.remove(SalesNote, entity);
      return response;
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Relee la nota (con su folio, que pone la base de datos) y la aplica. */
  private async applyInventory(
    manager: EntityManager,
    businessId: string,
    userId: string,
    id: string,
  ) {
    const note = await this.getEntityOrFail(manager, businessId, id);
    await this.inventory.sync(manager, businessId, userId, note);
  }

  private buildItem(
    item: CreateSalesNoteItemDto | UpdateSalesNoteItemDto,
  ): SalesNoteItem {
    const qty = item.quantity ?? 1;
    const price = item.unitPrice ?? 0;
    const amount = Number((qty * price).toFixed(2));
    return this.noteRepository.manager.create(SalesNoteItem, {
      concept: item.concept?.trim() ?? '',
      detail: item.detail?.trim() || null,
      quantity: qty.toFixed(2),
      unitPrice: price.toFixed(2),
      amount: amount.toFixed(2),
      inventoryItemId: item.inventoryItemId ?? null,
    });
  }

  private totals(items: SalesNoteItem[], applyIva: boolean, ivaRate: number) {
    const subtotalNum = items.reduce(
      (sum, item) => sum + Number(item.amount),
      0,
    );
    const ivaAmountNum = applyIva
      ? Number((subtotalNum * ivaRate).toFixed(2))
      : 0;
    const totalNum = Number((subtotalNum + ivaAmountNum).toFixed(2));
    return {
      subtotal: subtotalNum.toFixed(2),
      ivaAmount: ivaAmountNum.toFixed(2),
      total: totalNum.toFixed(2),
    };
  }

  private checkRentDates(out?: string | null, back?: string | null) {
    if (out && back && back < out) {
      throw new BadRequestException(
        'La fecha de regreso no puede ser antes de la de salida.',
      );
    }
  }

  private async getEntityOrFail(
    manager: EntityManager,
    businessId: string,
    id: string,
  ): Promise<SalesNote> {
    const entity = await manager.findOne(SalesNote, {
      where: { id, businessId },
      relations: ['items', 'event'],
    });
    if (!entity) {
      throw new NotFoundException(
        `No se encontró la nota/cotización con id "${id}".`,
      );
    }
    return entity;
  }

  private async verifyEventExists(
    businessId: string,
    eventId: string,
  ): Promise<void> {
    const exists = await this.eventRepository.existsBy({
      id: eventId,
      businessId,
    });
    if (!exists) {
      throw new NotFoundException(
        `No se encontró el evento con id "${eventId}".`,
      );
    }
  }
}
