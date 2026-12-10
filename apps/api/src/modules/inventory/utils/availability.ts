import { roundQuantity } from './quantity';

/**
 * Cuántos quedan libres de lo que sale y regresa, por día. Sin base de datos: recibe
 * las rentas abiertas y contesta.
 *
 * - Una renta ocupa desde que sale hasta el día que regresa, inclusive (ese día
 *   regresan tarde o sucias).
 * - Sin fecha de regreso, o vencida sin regresar: ocupa hasta que regrese.
 */

export interface Booking {
  /** Lo que ocupa: por entregar, todo; ya salió, lo que falta por regresar. */
  quantity: number;
  /** Primer día que ocupa (YYYY-MM-DD). */
  from: string;
  /** Último día que ocupa; null = hasta que regrese. */
  to: string | null;
}

export interface LoanLike {
  quantity: number;
  returnedQuantity: number;
  lostQuantity: number;
  outDate: string | null;
  dueDate: string | null;
  /** Día local en que salió, si ya salió. */
  deliveredOn: string | null;
  /** Día local en que se anotó, por si no tiene otra fecha. */
  createdOn: string;
}

/** Cómo ocupa una renta abierta; `today` decide si ya está vencida. */
export function bookingOf(loan: LoanLike, today: string): Booking {
  const delivered = loan.deliveredOn != null;
  const quantity = delivered
    ? roundQuantity(loan.quantity - loan.returnedQuantity - loan.lostQuantity)
    : loan.quantity;
  const from = delivered
    ? loan.outDate && loan.outDate < loan.deliveredOn!
      ? loan.outDate
      : loan.deliveredOn!
    : (loan.outDate ?? loan.createdOn);
  // Ya salió y pasó su fecha sin regresar: sigue ocupando
  const overdue = delivered && loan.dueDate != null && loan.dueDate < today;
  return { quantity, from, to: overdue ? null : loan.dueDate };
}

export function covers(booking: Booking, day: string): boolean {
  return booking.from <= day && (booking.to == null || day <= booking.to);
}

/** Si la renta toca algún día del rango. */
export function overlaps(booking: Booking, from: string, to: string): boolean {
  return booking.from <= to && (booking.to == null || booking.to >= from);
}

export function occupiedOn(bookings: Booking[], day: string): number {
  return roundQuantity(
    bookings.reduce((sum, b) => (covers(b, day) ? sum + b.quantity : sum), 0),
  );
}

/** Los días del rango, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = nextDay(day)) days.push(day);
  return days;
}

export interface DayFree {
  date: string;
  free: number;
}

/** Libres cada día del rango, y el día con menos. */
export function freeOverRange(
  total: number,
  bookings: Booking[],
  from: string,
  to: string,
): { days: DayFree[]; free: number; tightest: string } {
  const days = daysBetween(from, to).map((date) => ({
    date,
    free: roundQuantity(Math.max(0, total - occupiedOn(bookings, date))),
  }));
  const tightest = days.reduce(
    (min, d) => (d.free < min.free ? d : min),
    days[0],
  );
  return { days, free: tightest.free, tightest: tightest.date };
}

/** El día siguiente a una fecha local (YYYY-MM-DD). */
export function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
