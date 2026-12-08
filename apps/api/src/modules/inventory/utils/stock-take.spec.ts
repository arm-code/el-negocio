import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import {
  countTarget,
  needsRestock,
  RestockInput,
  suggestRestock,
} from './stock-take';

const item = (over: Partial<RestockInput> = {}): RestockInput => ({
  kind: InventoryItemKind.SELL,
  unit: InventoryUnit.PIECE,
  minStock: 10,
  available: 3,
  total: 3,
  ...over,
});

describe('needsRestock', () => {
  it('pide surtir al llegar al aviso', () => {
    expect(needsRestock(item({ available: 10 }))).toBe(true);
    expect(needsRestock(item({ available: 11 }))).toBe(false);
  });

  it('lo agotado se pide aunque no tenga aviso', () => {
    expect(needsRestock(item({ minStock: null, available: 0 }))).toBe(true);
    expect(needsRestock(item({ minStock: null, available: 4 }))).toBe(false);
  });

  it('lo que se renta cuenta todo lo que se tiene, no lo que está en bodega', () => {
    const chairs = item({
      kind: InventoryItemKind.RETURN,
      minStock: 50,
      available: 0,
      total: 200,
    });
    expect(needsRestock(chairs)).toBe(false);
    expect(needsRestock({ ...chairs, minStock: null })).toBe(false);
    expect(needsRestock({ ...chairs, total: 40 })).toBe(true);
  });
});

describe('suggestRestock', () => {
  it('sugiere llegar al doble del aviso', () => {
    expect(suggestRestock(item())).toBe(17);
  });

  it('sin aviso no sugiere', () => {
    expect(suggestRestock(item({ minStock: null }))).toBeNull();
  });

  it('las piezas se redondean hacia arriba; el peso no', () => {
    expect(suggestRestock(item({ minStock: 2.5, available: 1 }))).toBe(4);
    expect(
      suggestRestock(
        item({ unit: InventoryUnit.KILOGRAM, minStock: 2.5, available: 1 }),
      ),
    ).toBe(4);
    expect(
      suggestRestock(
        item({ unit: InventoryUnit.KILOGRAM, minStock: 2.5, available: 1.2 }),
      ),
    ).toBe(3.8);
  });
});

describe('countTarget', () => {
  it('si nadie movió nada, queda lo contado', () => {
    expect(countTarget(20, 20, 17)).toBe(17);
  });

  it('una venta durante el conteo no se pisa', () => {
    // Contó 17 cuando el sistema decía 20; luego se vendieron 2 (quedan 18 en sistema)
    expect(countTarget(18, 20, 17)).toBe(15);
  });

  it('nunca queda negativo', () => {
    expect(countTarget(1, 20, 0)).toBe(0);
  });
});
