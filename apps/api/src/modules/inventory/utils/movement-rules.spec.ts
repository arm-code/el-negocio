import { InventoryMovementType as T } from '../enums/inventory-movement-type.enum';
import {
  applyMovement,
  MovementRuleError,
  MovementState,
} from './movement-rules';

const state = (over: Partial<MovementState> = {}): MovementState => ({
  origin: 10,
  destination: 2,
  out: 0,
  available: 12,
  originName: 'Bodega',
  destinationName: 'Mostrador',
  unit: 'pz',
  ...over,
});

describe('applyMovement', () => {
  it('una entrada suma en el destino', () => {
    expect(applyMovement(T.IN, 5, state())).toEqual({ destination: 7, out: 0 });
  });

  it('una salida resta del origen y no deja vender lo que no hay', () => {
    expect(applyMovement(T.OUT, 4, state())).toEqual({ origin: 6, out: 0 });
    expect(() => applyMovement(T.OUT, 11, state())).toThrow(
      'Solo hay 10 pz en Bodega.',
    );
  });

  it('no deja sacar lo apartado', () => {
    expect(() => applyMovement(T.OUT, 5, state({ available: 3 }))).toThrow(
      'Solo hay 3 pz sin apartar.',
    );
  });

  it('un traspaso mueve sin cambiar el total', () => {
    expect(applyMovement(T.TRANSFER, 3, state())).toEqual({
      origin: 7,
      destination: 5,
      out: 0,
    });
  });

  it('un conteo reemplaza lo que había, incluso con 0', () => {
    expect(applyMovement(T.ADJUSTMENT, 0, state())).toEqual({
      origin: 0,
      out: 0,
    });
    expect(applyMovement(T.ADJUSTMENT, 8.5, state({ unit: 'kg' }))).toEqual({
      origin: 8.5,
      out: 0,
    });
  });

  it('lo que sale y regresa pasa a "fuera" y vuelve', () => {
    const lent = applyMovement(T.CHECKOUT, 4, state());
    expect(lent).toEqual({ origin: 6, out: 4 });
    expect(
      applyMovement(T.CHECKIN, 4, state({ out: 4, destination: 6 })),
    ).toEqual({
      destination: 10,
      out: 0,
    });
    expect(() => applyMovement(T.CHECKIN, 5, state({ out: 4 }))).toThrow(
      'Solo hay 4 pz fuera.',
    );
  });

  it('lo que no regresó deja de estar fuera y no vuelve a ningún lugar', () => {
    expect(applyMovement(T.LOST, 1, state({ out: 4 }))).toEqual({ out: 3 });
    expect(() => applyMovement(T.LOST, 5, state({ out: 4 }))).toThrow(
      'Solo hay 4 pz fuera.',
    );
  });

  it('las cantidades con decimales no acumulan errores', () => {
    expect(
      applyMovement(T.OUT, 0.2, state({ origin: 0.3, unit: 'kg' })),
    ).toEqual({ origin: 0.1, out: 0 });
  });

  it('rechaza cantidades en cero fuera de un conteo', () => {
    expect(() => applyMovement(T.IN, 0, state())).toThrow(MovementRuleError);
  });
});
