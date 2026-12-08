/** Unidad en que se cuenta o se mide un artículo. */
export enum InventoryUnit {
  PIECE = 'pz',
  BOX = 'caja',
  PACK = 'paq',
  PAIR = 'par',
  KILOGRAM = 'kg',
  GRAM = 'g',
  LITER = 'l',
  MILLILITER = 'ml',
  METER = 'm',
  CENTIMETER = 'cm',
}

/** Estas se cuentan por piezas enteras; las demás aceptan decimales. */
const COUNTED: ReadonlySet<InventoryUnit> = new Set([
  InventoryUnit.PIECE,
  InventoryUnit.BOX,
  InventoryUnit.PACK,
  InventoryUnit.PAIR,
]);

export function isCountedUnit(unit: InventoryUnit): boolean {
  return COUNTED.has(unit);
}
