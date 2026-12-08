import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { SalesNote } from '../../sales-notes/entities/sales-note.entity';
import { SalesNoteStatus } from '../../sales-notes/enums/sales-note-status.enum';
import { InventoryItemStock } from '../entities/inventory-item-stock.entity';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryLoan } from '../entities/inventory-loan.entity';
import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import { normalizeParty } from '../utils/loan-rules';
import {
  isDueToGo,
  nextDay,
  NoteRuleError,
  rentalStep,
  wantedByItem,
} from '../utils/note-rules';
import { roundQuantity } from '../utils/quantity';
import { InventoryLoansService } from './inventory-loans.service';
import {
  InventoryMovementsService,
  MovementOptions,
} from './inventory-movements.service';

/** La nota no anota costos: quien la hace puede ser un empleado. */
const NOTE_OPTIONS: MovementOptions = { canSeeCost: false };

/**
 * Cómo una nota de venta mueve el inventario. Siempre deja el inventario como lo
 * pide la nota en ese momento: lo vendido se descuenta, lo rentado sale (o queda por
 * entregar) y, al editar o cancelar, solo se aplica la diferencia.
 */
@Injectable()
export class NoteInventoryService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly movements: InventoryMovementsService,
    private readonly loans: InventoryLoansService,
  ) {}

  /**
   * Aplica la nota (ya guardada, con sus conceptos y su folio) dentro de la
   * transacción en que se guardó. `cancel`: la nota se va a borrar.
   */
  async sync(
    manager: EntityManager,
    businessId: string,
    userId: string,
    note: SalesNote,
    cancel = false,
  ): Promise<void> {
    const counts =
      !cancel && note.isActive && note.status === SalesNoteStatus.NOTE;
    const wanted = counts
      ? wantedByItem(note.items ?? [])
      : new Map<string, number>();
    const applied: Record<string, number> = {
      ...(note.inventoryApplied ?? {}),
    };
    const loans = await manager.find(InventoryLoan, {
      where: { businessId, noteId: note.id },
    });

    // Siempre en el mismo orden, para no trabarse con otra nota al mismo tiempo
    const ids = [
      ...new Set([
        ...wanted.keys(),
        ...Object.keys(applied),
        ...loans.map((l) => l.itemId),
      ]),
    ].sort();

    for (const itemId of ids) {
      const want = wanted.get(itemId) ?? 0;
      const item = await this.lockItem(manager, businessId, itemId);
      if (!item) {
        if (want > 0) {
          throw new BadRequestException(
            'Uno de los artículos de la nota ya no existe en el inventario.',
          );
        }
        delete applied[itemId];
        continue;
      }
      if (!item.isActive && want > (applied[itemId] ?? 0)) {
        throw new BadRequestException(
          `"${item.name}" ya no está en el inventario: quítalo de la nota o déjalo como concepto libre.`,
        );
      }

      await this.withItemName(item, async () => {
        if (item.kind === InventoryItemKind.RETURN) {
          const loan =
            loans.find((l) => l.itemId === itemId && !l.closedAt) ??
            loans.find((l) => l.itemId === itemId) ??
            null;
          await this.syncRental(
            manager,
            businessId,
            userId,
            note,
            item,
            loan,
            want,
          );
          delete applied[itemId];
        } else {
          await this.syncSale(
            manager,
            businessId,
            userId,
            note,
            item,
            want,
            applied[itemId] ?? 0,
          );
          if (want > 0) applied[itemId] = want;
          else delete applied[itemId];
        }
      });
    }

    note.inventoryApplied = applied;
    await manager.update(
      SalesNote,
      { id: note.id },
      { inventoryApplied: applied },
    );
  }

  /** "Ya salieron": entrega lo que la nota tenía por entregar. */
  async deliverNote(
    businessId: string,
    userId: string,
    noteId: string,
  ): Promise<{ delivered: number }> {
    return this.dataSource.transaction(async (manager) => {
      const pending = await manager
        .createQueryBuilder(InventoryLoan, 'loan')
        .where('loan.businessId = :businessId', { businessId })
        .andWhere('loan.noteId = :noteId', { noteId })
        .andWhere('loan.closedAt IS NULL AND loan.deliveredAt IS NULL')
        .orderBy('loan.itemId', 'ASC')
        .getMany();
      if (pending.length === 0) {
        throw new NotFoundException('Esta nota no tiene nada por entregar.');
      }
      for (const loan of pending) {
        const item = await this.lockItem(manager, businessId, loan.itemId);
        if (!item) continue;
        await this.withItemName(item, () =>
          this.deliver(manager, businessId, userId, item, loan),
        );
      }
      return { delivered: pending.length };
    });
  }

  /**
   * La nota se ligó a un evento: si lo que renta todavía no sale, sus fechas pasan a
   * ser las del evento (sale ese día, regresa al siguiente).
   */
  async followEvent(
    businessId: string,
    userId: string,
    noteId: string,
    eventDate: string | null,
  ): Promise<void> {
    if (!eventDate || eventDate < this.loans.today()) return;
    await this.dataSource.transaction(async (manager) => {
      const note = await manager.findOne(SalesNote, {
        where: { id: noteId, businessId },
        relations: ['items'],
      });
      if (!note) return;

      const loans = await manager.find(InventoryLoan, {
        where: { businessId, noteId },
      });
      if (loans.some((l) => l.deliveredAt || l.closedAt)) return;

      const itemIds = [...wantedByItem(note.items).keys()];
      if (itemIds.length === 0) return;
      const rentals = await manager
        .createQueryBuilder(InventoryItem, 'item')
        .where('item.id IN (:...itemIds)', { itemIds })
        .andWhere('item.kind = :kind', { kind: InventoryItemKind.RETURN })
        .getCount();
      if (rentals === 0) return;

      if (note.rentOutDate === eventDate) return;
      note.rentOutDate = eventDate;
      note.rentReturnDate = nextDay(eventDate);
      await manager.update(
        SalesNote,
        { id: note.id },
        { rentOutDate: note.rentOutDate, rentReturnDate: note.rentReturnDate },
      );
      await this.sync(manager, businessId, userId, note);
    });
  }

  // ── Lo que se vende o se acaba ────────────────────────────────────────────

  private async syncSale(
    manager: EntityManager,
    businessId: string,
    userId: string,
    note: SalesNote,
    item: InventoryItem,
    want: number,
    had: number,
  ) {
    const diff = roundQuantity(want - had);
    if (diff === 0) return;

    if (diff < 0) {
      // Se quitó de la nota (o se canceló): regresa
      const destination = await this.loans.fullestLocation(manager, item.id);
      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.IN,
          quantity: -diff,
          destinationLocationId: destination ?? undefined,
          reason: `Se quitó de la nota ${note.folio}`,
        },
        NOTE_OPTIONS,
        null,
        note.id,
      );
      return;
    }

    // Sale de donde haya, empezando por el lugar que más tiene
    let missing = diff;
    const rows = await manager
      .createQueryBuilder(InventoryItemStock, 's')
      .where('s.itemId = :itemId AND s.quantity > 0', { itemId: item.id })
      .orderBy('s.quantity', 'DESC')
      .getMany();
    for (const row of rows) {
      const take = roundQuantity(
        Math.min(missing, row.quantity, item.stockAvailable),
      );
      if (take <= 0) break;
      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.OUT,
          quantity: take,
          originLocationId: row.locationId ?? undefined,
          reason: `Nota ${note.folio}`,
        },
        NOTE_OPTIONS,
        null,
        note.id,
      );
      missing = roundQuantity(missing - take);
      if (missing <= 0) break;
    }

    // Se vendió más de lo que decía el inventario: no se frena la venta, se pide contar
    if (missing > 0 && !item.needsCount) {
      item.needsCount = true;
      await manager.update(
        InventoryItem,
        { id: item.id },
        { needsCount: true },
      );
    }
  }

  // ── Lo que sale y regresa ─────────────────────────────────────────────────

  private async syncRental(
    manager: EntityManager,
    businessId: string,
    userId: string,
    note: SalesNote,
    item: InventoryItem,
    loan: InventoryLoan | null,
    want: number,
  ) {
    let step: ReturnType<typeof rentalStep>;
    try {
      step = rentalStep(
        loan && {
          quantity: loan.quantity,
          returnedQuantity: loan.returnedQuantity,
          lostQuantity: loan.lostQuantity,
          delivered: loan.deliveredAt != null,
          closed: loan.closedAt != null,
        },
        want,
        item.name,
        item.unit,
      );
    } catch (error) {
      if (error instanceof NoteRuleError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }

    const party = normalizeParty(note.customerName) || 'Cliente';
    const outDate = note.rentOutDate ?? this.loans.today();
    const dueToGo = isDueToGo(note.rentOutDate, this.loans.today());

    if (step.action === 'create') {
      const created = await manager.save(
        InventoryLoan,
        manager.create(InventoryLoan, {
          businessId,
          itemId: item.id,
          party,
          quantity: want,
          outDate,
          dueDate: note.rentReturnDate,
          noteId: note.id,
          createdById: userId,
          deliveredAt: null,
        }),
      );
      if (dueToGo)
        await this.deliver(manager, businessId, userId, item, created);
      return;
    }
    if (!loan) return;

    if (step.action === 'delete') {
      await manager.delete(InventoryLoan, { id: loan.id });
      return;
    }

    // Lo que no cambia de cantidad igual sigue a la nota: cliente y fechas
    if (!loan.closedAt) {
      loan.party = party;
      loan.dueDate = note.rentReturnDate;
      if (!loan.deliveredAt) loan.outDate = outDate;
    }
    if (step.action === 'resize') loan.quantity = want;

    if (step.action === 'checkout') {
      const origin =
        (await this.loans.activeLocation(manager, businessId, loan)) ??
        (await this.loans.fullestLocation(manager, item.id));
      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.CHECKOUT,
          quantity: step.quantity,
          originLocationId: origin ?? undefined,
          reason: `Nota ${note.folio}`,
        },
        NOTE_OPTIONS,
        loan.id,
        note.id,
      );
      loan.quantity = roundQuantity(loan.quantity + step.quantity);
    }

    if (step.action === 'checkin') {
      const destination = await this.loans.activeLocation(
        manager,
        businessId,
        loan,
      );
      await this.movements.record(
        manager,
        businessId,
        userId,
        item,
        {
          itemId: item.id,
          type: InventoryMovementType.CHECKIN,
          quantity: step.quantity,
          destinationLocationId: destination ?? undefined,
          reason: `Se quitó de la nota ${note.folio}`,
        },
        NOTE_OPTIONS,
        loan.id,
        note.id,
      );
      if (want === 0) {
        // Se canceló: lo que seguía fuera cuenta como regresado
        loan.returnedQuantity = roundQuantity(
          loan.returnedQuantity + step.quantity,
        );
      } else {
        loan.quantity = want;
      }
      if (step.close) loan.closedAt = new Date();
    }

    await manager.save(InventoryLoan, loan);

    if (!loan.deliveredAt && !loan.closedAt && want > 0 && dueToGo) {
      await this.deliver(manager, businessId, userId, item, loan);
    }
  }

  /** Sale lo que estaba por entregar. */
  private async deliver(
    manager: EntityManager,
    businessId: string,
    userId: string,
    item: InventoryItem,
    loan: InventoryLoan,
  ) {
    const origin =
      (await this.loans.activeLocation(manager, businessId, loan)) ??
      (await this.loans.fullestLocation(manager, item.id));
    const folio = loan.noteId
      ? (await manager.findOne(SalesNote, { where: { id: loan.noteId } }))
          ?.folio
      : undefined;
    await this.movements.record(
      manager,
      businessId,
      userId,
      item,
      {
        itemId: item.id,
        type: InventoryMovementType.CHECKOUT,
        quantity: loan.quantity,
        originLocationId: origin ?? undefined,
        reason: folio ? `Nota ${folio}` : undefined,
      },
      NOTE_OPTIONS,
      loan.id,
      loan.noteId,
    );
    loan.locationId = origin;
    loan.deliveredAt = new Date();
    await manager.save(InventoryLoan, loan);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Como `lockItem`, pero también encuentra los dados de baja, y no falla si no existe. */
  private async lockItem(
    manager: EntityManager,
    businessId: string,
    itemId: string,
  ): Promise<InventoryItem | null> {
    return manager
      .createQueryBuilder(InventoryItem, 'item')
      .setLock('pessimistic_write')
      .where('item.id = :id AND item.businessId = :businessId', {
        id: itemId,
        businessId,
      })
      .getOne();
  }

  /** En una nota con varios artículos, el error debe decir de cuál habla. */
  private async withItemName<T>(
    item: InventoryItem,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (
        error instanceof BadRequestException &&
        !error.message.includes(item.name)
      ) {
        throw new BadRequestException(`${item.name}: ${error.message}`);
      }
      if (error instanceof HttpException) throw error;
      throw error;
    }
  }
}
