import {
  bookingOf,
  daysBetween,
  freeOverRange,
  occupiedOn,
  overlaps,
} from './availability';

const TODAY = '2026-12-08';

const loan = (over: Partial<Parameters<typeof bookingOf>[0]> = {}) => ({
  quantity: 20,
  returnedQuantity: 0,
  lostQuantity: 0,
  outDate: null,
  dueDate: null,
  deliveredOn: null,
  createdOn: TODAY,
  ...over,
});

describe('libres por fecha', () => {
  it('lo por entregar ocupa de su salida a su regreso', () => {
    expect(
      bookingOf(loan({ outDate: '2026-12-14', dueDate: '2026-12-15' }), TODAY),
    ).toEqual({ quantity: 20, from: '2026-12-14', to: '2026-12-15' });
  });

  it('lo que ya salió ocupa solo lo que falta por regresar', () => {
    expect(
      bookingOf(
        loan({
          returnedQuantity: 5,
          lostQuantity: 1,
          deliveredOn: '2026-12-07',
          dueDate: '2026-12-10',
        }),
        TODAY,
      ),
    ).toEqual({ quantity: 14, from: '2026-12-07', to: '2026-12-10' });
  });

  it('lo vencido sin regresar ocupa hasta que regrese', () => {
    expect(
      bookingOf(
        loan({ deliveredOn: '2026-12-01', dueDate: '2026-12-05' }),
        TODAY,
      ).to,
    ).toBeNull();
  });

  it('sin fecha de regreso no termina', () => {
    const b = bookingOf(loan({ outDate: '2026-12-10' }), TODAY);
    expect(occupiedOn([b], '2027-03-01')).toBe(20);
    expect(occupiedOn([b], '2026-12-09')).toBe(0);
  });

  it('el día que regresan sigue ocupado', () => {
    const b = bookingOf(
      loan({ outDate: '2026-12-14', dueDate: '2026-12-15' }),
      TODAY,
    );
    expect(occupiedOn([b], '2026-12-15')).toBe(20);
    expect(occupiedOn([b], '2026-12-16')).toBe(0);
  });

  it('en un rango cuenta el día con menos libres', () => {
    const a = bookingOf(
      loan({ quantity: 60, outDate: '2026-12-14', dueDate: '2026-12-14' }),
      TODAY,
    );
    const b = bookingOf(
      loan({ quantity: 31, outDate: '2026-12-15', dueDate: '2026-12-16' }),
      TODAY,
    );
    const r = freeOverRange(153, [a, b], '2026-12-13', '2026-12-15');
    expect(r.days.map((d) => d.free)).toEqual([153, 93, 122]);
    expect(r.free).toBe(93);
    expect(r.tightest).toBe('2026-12-14');
  });

  it('nunca da negativos', () => {
    const a = bookingOf(
      loan({ quantity: 200, outDate: '2026-12-14', dueDate: '2026-12-14' }),
      TODAY,
    );
    expect(freeOverRange(153, [a], '2026-12-14', '2026-12-14').free).toBe(0);
  });

  it('los días del rango cruzan el mes', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toHaveLength(4);
  });

  it('sabe si una renta toca el rango', () => {
    const b = { quantity: 1, from: '2026-12-14', to: '2026-12-15' };
    expect(overlaps(b, '2026-12-15', '2026-12-20')).toBe(true);
    expect(overlaps(b, '2026-12-16', '2026-12-20')).toBe(false);
    expect(overlaps({ ...b, to: null }, '2027-01-01', '2027-01-02')).toBe(true);
  });
});
