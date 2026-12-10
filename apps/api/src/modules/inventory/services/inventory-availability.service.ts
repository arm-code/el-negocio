import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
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

/** El rango más largo que se consulta de una vez. */
const MAX_DAYS = 92;

export interface BookingView extends Booking {
  loanId: string;
  party: string;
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
      .where('loan.businessId = :businessId', { businessId })
      .andWhere('loan.itemId IN (:...ids)', { ids: items.map((i) => i.id) })
      .andWhere('loan.closedAt IS NULL');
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
        delivered: deliveredOn != null,
        overdue:
          deliveredOn != null && booking.to == null && loan.dueDate != null,
        dueDate: loan.dueDate,
      },
    };
  }
}
