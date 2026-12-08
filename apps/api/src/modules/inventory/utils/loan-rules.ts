import { roundQuantity } from './quantity';

/** Lo que de un préstamo sigue fuera. */
export interface LoanCounts {
  quantity: number;
  returnedQuantity: number;
  lostQuantity: number;
}

export class LoanRuleError extends Error {}

export const pendingOf = (loan: LoanCounts) =>
  // Math.max también convierte -0 en 0
  Math.max(
    0,
    roundQuantity(loan.quantity - loan.returnedQuantity - loan.lostQuantity),
  );

/**
 * Valida un regreso: lo que regresó más lo que faltó no puede pasar de lo que
 * sigue fuera, y algo tiene que haber. Devuelve cómo queda el préstamo.
 */
export function applyReturn(
  loan: LoanCounts,
  returned: number,
  lost: number,
  unit: string,
): LoanCounts & { pending: number } {
  const r = roundQuantity(returned);
  const l = roundQuantity(lost);
  if (r < 0 || l < 0) {
    throw new LoanRuleError('Las cantidades no pueden ser negativas.');
  }
  if (r + l <= 0) {
    throw new LoanRuleError('Escribe cuántos regresaron o cuántos faltaron.');
  }
  const pending = pendingOf(loan);
  if (roundQuantity(r + l) > pending) {
    throw new LoanRuleError(
      `Solo faltan por regresar ${pending} ${unit} de este préstamo.`,
    );
  }
  const next = {
    quantity: loan.quantity,
    returnedQuantity: roundQuantity(loan.returnedQuantity + r),
    lostQuantity: roundQuantity(loan.lostQuantity + l),
  };
  return { ...next, pending: pendingOf(next) };
}

/** Vencido: tiene fecha de regreso y ya pasó (fechas locales YYYY-MM-DD). */
export const isOverdue = (dueDate: string | null, today: string) =>
  dueDate != null && dueDate < today;

/** "  maestra   ana " y "Maestra Ana" son la misma persona. */
export const normalizeParty = (party: string) =>
  party.trim().replace(/\s+/g, ' ');
