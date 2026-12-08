import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { SalesNote } from '../../sales-notes/entities/sales-note.entity';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryLoan } from '../entities/inventory-loan.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import {
  Booking,
  bookingOf,
  DayFree,
  daysBetween,
  freeOverRange,
  overlaps,
} from '../utils/availability';
import { businessToday } from '../utils/business-today';
import { wantedByItem } from '../utils/note-rules';
import { roundQuantity } from '../utils/quantity';

/** El rango más largo que se consulta de una vez. */
const MAX_DAYS = 92;

export interface BookingView extends Booking {
  loanId: string;
  party: string;
  noteId: string | null;
  noteFolio: string | null;
  delivered: boolean;
  /** Ya salió, pasó su fecha y no ha regresado. */
  overdue: boolean;
  dueDate: string | null;
}

export interface ItemAvailability {
  itemId: string;
  itemName: string;
  unit: string;
  /** Todo lo que es del negocio. */
  total: number;
  /** Libres el día con menos del rango. */
  free: number;
  tightest: string;
  days: DayFree[];
  /** Las rentas que ocupan algún día del rango. */
  bookings: BookingView[];
}

export interface NoteAvailability {
  noteId: string;
  from: string;
  to: string;
  /** Ya pasó: no tiene caso revisar. */
  past: boolean;
  lines: (ItemAvailability & { wanted: number; shortage: number })[];
}

@Injectable()
export class InventoryAvailabilityService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  /** Libres por día de varios artículos que salen y regresan. */
  async forItems(
    businessId: string,
    itemIds: string[],
    from: string,
    to: string = from,
    excludeNoteId?: string,
  ): Promise<ItemAvailability[]> {
    if (to < from) {
      throw new BadRequestException(
        'La fecha final no puede ser antes de la inicial.',
      );
    }
    if (daysBetween(from, to).length > MAX_DAYS) {
      throw new BadRequestException(
        `Consulta a lo más ${MAX_DAYS} días a la vez.`,
      );
    }

    const items = await this.dataSource
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where('item.businessId = :businessId AND item.id IN (:...itemIds)', {
        businessId,
        itemIds,
      })
      .andWhere('item.kind = :kind', { kind: InventoryItemKind.RETURN })
      .getMany();
    if (items.length === 0) return [];

    const qb = this.dataSource
      .getRepository(InventoryLoan)
      .createQueryBuilder('loan')
      .leftJoinAndSelect('loan.salesNote', 'salesNote')
      .where('loan.businessId = :businessId', { businessId })
      .andWhere('loan.itemId IN (:...ids)', { ids: items.map((i) => i.id) })
      .andWhere('loan.closedAt IS NULL');
    if (excludeNoteId) {
      qb.andWhere('(loan.noteId IS NULL OR loan.noteId <> :excludeNoteId)', {
        excludeNoteId,
      });
    }
    const loans = await qb.getMany();

    const today = businessToday(this.config);
    const views = loans.map((loan) => this.view(loan, today));

    return items.map((item) => {
      const mine = views
        .filter((v) => v.itemId === item.id)
        .map((v) => v.booking)
        .filter((b) => b.quantity > 0);
      const range = freeOverRange(item.stockTotal, mine, from, to);
      return {
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        total: item.stockTotal,
        free: range.free,
        tightest: range.tightest,
        days: range.days,
        bookings: mine
          .filter((b) => overlaps(b, from, to))
          .sort((a, b) => a.from.localeCompare(b.from)),
      };
    });
  }

  /** ¿Le alcanza a esta nota en sus fechas? Sin contarse a sí misma. */
  async forNote(businessId: string, noteId: string): Promise<NoteAvailability> {
    const note = await this.dataSource.getRepository(SalesNote).findOne({
      where: { id: noteId, businessId },
      relations: ['items', 'event'],
    });
    if (!note) throw new NotFoundException('No se encontró esa nota.');

    const today = businessToday(this.config);
    const from = note.rentOutDate ?? note.event?.eventDate ?? today;
    const to =
      note.rentReturnDate && note.rentReturnDate >= from
        ? note.rentReturnDate
        : from;
    const result: NoteAvailability = {
      noteId,
      from,
      to,
      past: to < today,
      lines: [],
    };
    const wanted = wantedByItem(note.items ?? []);
    if (result.past || wanted.size === 0) return result;

    // Lo que ya salió de esta nota ya está apartado: solo se revisa lo que falta
    const own = await this.dataSource.getRepository(InventoryLoan).find({
      where: { businessId, noteId },
    });
    if (own.some((l) => l.deliveredAt != null || l.closedAt != null)) {
      return result;
    }

    const items = await this.forItems(
      businessId,
      [...wanted.keys()],
      from,
      to,
      noteId,
    );
    result.lines = items.map((a) => {
      const want = wanted.get(a.itemId) ?? 0;
      return {
        ...a,
        wanted: want,
        shortage: roundQuantity(Math.max(0, want - a.free)),
      };
    });
    return result;
  }

  private view(
    loan: InventoryLoan,
    today: string,
  ): { itemId: string; booking: BookingView } {
    const deliveredOn = loan.deliveredAt
      ? businessToday(this.config, loan.deliveredAt)
      : null;
    const booking = bookingOf(
      {
        quantity: loan.quantity,
        returnedQuantity: loan.returnedQuantity,
        lostQuantity: loan.lostQuantity,
        outDate: loan.outDate,
        dueDate: loan.dueDate,
        deliveredOn,
        createdOn: businessToday(this.config, loan.createdAt),
      },
      today,
    );
    return {
      itemId: loan.itemId,
      booking: {
        ...booking,
        loanId: loan.id,
        party: loan.party,
        noteId: loan.noteId,
        noteFolio: loan.salesNote?.folio || null,
        delivered: deliveredOn != null,
        overdue:
          deliveredOn != null && booking.to == null && loan.dueDate != null,
        dueDate: loan.dueDate,
      },
    };
  }
}
