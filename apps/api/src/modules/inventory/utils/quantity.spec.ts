import { InventoryUnit } from '../enums/inventory-unit.enum';
import { fitsUnit, quantityTransformer, roundQuantity } from './quantity';

describe('quantity', () => {
  it('redondea a 3 decimales', () => {
    expect(roundQuantity(0.1 + 0.2)).toBe(0.3);
    expect(roundQuantity(1.23456)).toBe(1.235);
  });

  it('las piezas solo aceptan enteros; los kilos, decimales', () => {
    expect(fitsUnit(2, InventoryUnit.PIECE)).toBe(true);
    expect(fitsUnit(2.5, InventoryUnit.PIECE)).toBe(false);
    expect(fitsUnit(2.5, InventoryUnit.KILOGRAM)).toBe(true);
    expect(fitsUnit(1.25, InventoryUnit.METER)).toBe(true);
  });

  it('convierte el texto de Postgres en número', () => {
    expect(quantityTransformer.from('12.500')).toBe(12.5);
    expect(quantityTransformer.from(null)).toBeNull();
  });
});
