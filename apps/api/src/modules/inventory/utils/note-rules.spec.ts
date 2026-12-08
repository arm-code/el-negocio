import {
  isDueToGo,
  nextDay,
  NoteRuleError,
  rentalStep,
  wantedByItem,
} from './note-rules';

const out = (over: Partial<Parameters<typeof rentalStep>[0]> = {}) => ({
  quantity: 10,
  returnedQuantity: 0,
  lostQuantity: 0,
  delivered: true,
  closed: false,
  ...over,
});

describe('reglas de notas e inventario', () => {
  it('suma los conceptos del mismo artículo y omite los libres', () => {
    const wanted = wantedByItem([
      { inventoryItemId: 'a', quantity: '2.00' },
      { inventoryItemId: null, quantity: 5 },
      { inventoryItemId: 'a', quantity: 3 },
      { inventoryItemId: 'b', quantity: 0 },
    ]);
    expect([...wanted]).toEqual([['a', 5]]);
  });

  it('sale al guardar si es hoy, ya pasó o no tiene fecha', () => {
    expect(isDueToGo(null, '2026-12-08')).toBe(true);
    expect(isDueToGo('2026-12-08', '2026-12-08')).toBe(true);
    expect(isDueToGo('2026-12-12', '2026-12-08')).toBe(false);
  });

  it('el día siguiente cruza meses', () => {
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
  });

  it('crea la renta solo si la nota lleva algo', () => {
    expect(rentalStep(null, 4, 'Silla', 'pz')).toEqual({ action: 'create' });
    expect(rentalStep(null, 0, 'Silla', 'pz')).toEqual({ action: 'none' });
  });

  it('lo que está por entregar se ajusta o se borra', () => {
    const pending = out({ delivered: false });
    expect(rentalStep(pending, 0, 'Silla', 'pz')).toEqual({ action: 'delete' });
    expect(rentalStep(pending, 12, 'Silla', 'pz')).toEqual({
      action: 'resize',
    });
    expect(rentalStep(pending, 10, 'Silla', 'pz')).toEqual({ action: 'none' });
  });

  it('si ya salió, salen más o regresan los que se quitaron', () => {
    expect(rentalStep(out(), 14, 'Silla', 'pz')).toEqual({
      action: 'checkout',
      quantity: 4,
    });
    expect(rentalStep(out(), 6, 'Silla', 'pz')).toEqual({
      action: 'checkin',
      quantity: 4,
      close: false,
    });
  });

  it('cancelar regresa solo lo que sigue fuera', () => {
    expect(rentalStep(out({ returnedQuantity: 7 }), 0, 'Silla', 'pz')).toEqual({
      action: 'checkin',
      quantity: 3,
      close: true,
    });
    expect(
      rentalStep(
        out({ returnedQuantity: 8, lostQuantity: 2 }),
        0,
        'Silla',
        'pz',
      ),
    ).toEqual({ action: 'none' });
  });

  it('no deja bajar de lo que ya regresó', () => {
    expect(() =>
      rentalStep(
        out({ returnedQuantity: 5, lostQuantity: 1 }),
        4,
        'Silla',
        'pz',
      ),
    ).toThrow('Ya regresaron 6 pz de "Silla"');
    expect(
      rentalStep(
        out({ returnedQuantity: 5, lostQuantity: 1 }),
        6,
        'Silla',
        'pz',
      ),
    ).toEqual({ action: 'checkin', quantity: 4, close: true });
  });

  it('una renta que ya regresó no cambia de cantidad', () => {
    const closed = out({ returnedQuantity: 10, closed: true });
    expect(rentalStep(closed, 10, 'Silla', 'pz')).toEqual({ action: 'none' });
    expect(rentalStep(closed, 0, 'Silla', 'pz')).toEqual({ action: 'none' });
    expect(() => rentalStep(closed, 12, 'Silla', 'pz')).toThrow(NoteRuleError);
  });
});
