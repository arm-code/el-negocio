import { roundQuantity } from './quantity';

/**
 * Reglas de cómo una nota de venta mueve el inventario. Sin base de datos: dicen
 * qué hacer, el servicio lo hace.
 */

export class NoteRuleError extends Error {}

export interface NoteLine {
  inventoryItemId: string | null;
  quantity: number | string;
}

/** Cuánto pide la nota de cada artículo (varios conceptos del mismo se suman). */
export function wantedByItem(lines: NoteLine[]): Map<string, number> {
  const wanted = new Map<string, number>();
  for (const line of lines) {
    if (!line.inventoryItemId) continue;
    const quantity = Number(line.quantity);
    if (!(quantity > 0)) continue;
    wanted.set(
      line.inventoryItemId,
      roundQuantity((wanted.get(line.inventoryItemId) ?? 0) + quantity),
    );
  }
  return wanted;
}

/** Sale hoy o ya debió salir: se entrega al guardar. */
export function isDueToGo(outDate: string | null, today: string): boolean {
  return !outDate || outDate <= today;
}

export interface RentalState {
  quantity: number;
  returnedQuantity: number;
  lostQuantity: number;
  delivered: boolean;
  closed: boolean;
}

export type RentalStep =
  | { action: 'none' }
  | { action: 'create' }
  | { action: 'delete' }
  /** Por entregar: solo cambia la cantidad. */
  | { action: 'resize' }
  /** Ya salió: salen más. */
  | { action: 'checkout'; quantity: number }
  /** Ya salió: se quitaron de la nota y regresan. */
  | { action: 'checkin'; quantity: number; close: boolean };

/**
 * Qué hacer con la renta de un artículo cuando la nota ahora pide `wanted`
 * (0 = la nota ya no lo lleva, o se canceló).
 */
export function rentalStep(
  loan: RentalState | null,
  wanted: number,
  itemName: string,
  unit: string,
): RentalStep {
  if (!loan) return wanted > 0 ? { action: 'create' } : { action: 'none' };

  if (loan.closed) {
    if (wanted === 0 || wanted === loan.quantity) return { action: 'none' };
    throw new NoteRuleError(
      `La renta de "${itemName}" ya regresó. Para rentar más, haz otra nota.`,
    );
  }

  if (!loan.delivered) {
    if (wanted === 0) return { action: 'delete' };
    return wanted === loan.quantity ? { action: 'none' } : { action: 'resize' };
  }

  const settled = roundQuantity(loan.returnedQuantity + loan.lostQuantity);
  if (wanted === loan.quantity) return { action: 'none' };
  if (wanted > loan.quantity) {
    return {
      action: 'checkout',
      quantity: roundQuantity(wanted - loan.quantity),
    };
  }
  // La nota ya no lo lleva: regresa lo que sigue fuera
  if (wanted === 0) {
    const pending = roundQuantity(loan.quantity - settled);
    return pending > 0
      ? { action: 'checkin', quantity: pending, close: true }
      : { action: 'none' };
  }
  if (wanted < settled) {
    throw new NoteRuleError(
      `Ya regresaron ${settled} ${unit} de "${itemName}": la nota no puede llevar menos.`,
    );
  }
  return {
    action: 'checkin',
    quantity: roundQuantity(loan.quantity - wanted),
    close: wanted === settled,
  };
}

/** El día siguiente a una fecha local (YYYY-MM-DD). */
export function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
