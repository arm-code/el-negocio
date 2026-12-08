import {
  applyReturn,
  isOverdue,
  LoanRuleError,
  normalizeParty,
  pendingOf,
} from './loan-rules';

const loan = (returnedQuantity = 0, lostQuantity = 0) => ({
  quantity: 10,
  returnedQuantity,
  lostQuantity,
});

describe('reglas de préstamos', () => {
  it('lo pendiente es lo que salió menos lo que regresó y lo que faltó', () => {
    expect(pendingOf(loan(3, 1))).toBe(6);
  });

  it('un regreso parcial deja el resto pendiente', () => {
    expect(applyReturn(loan(), 4, 0, 'pz')).toEqual({
      quantity: 10,
      returnedQuantity: 4,
      lostQuantity: 0,
      pending: 6,
    });
  });

  it('lo que regresó más lo que faltó puede cerrar el préstamo', () => {
    expect(applyReturn(loan(4), 5, 1, 'pz').pending).toBe(0);
  });

  it('no deja regresar más de lo que falta', () => {
    expect(() => applyReturn(loan(8), 3, 0, 'pz')).toThrow(
      'Solo faltan por regresar 2 pz de este préstamo.',
    );
  });

  it('pide al menos una cantidad', () => {
    expect(() => applyReturn(loan(), 0, 0, 'pz')).toThrow(LoanRuleError);
    expect(() => applyReturn(loan(), -1, 2, 'pz')).toThrow(LoanRuleError);
  });

  it('decimales sin errores de redondeo', () => {
    const l = { quantity: 0.3, returnedQuantity: 0, lostQuantity: 0 };
    expect(applyReturn(l, 0.1, 0.2, 'm').pending).toBe(0);
  });

  it('vencido solo si tiene fecha y ya pasó', () => {
    expect(isOverdue('2026-12-07', '2026-12-08')).toBe(true);
    expect(isOverdue('2026-12-08', '2026-12-08')).toBe(false);
    expect(isOverdue(null, '2026-12-08')).toBe(false);
  });

  it('limpia espacios del nombre', () => {
    expect(normalizeParty('  Maestra   Ana ')).toBe('Maestra Ana');
  });
});
