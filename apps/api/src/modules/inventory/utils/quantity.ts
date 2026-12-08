import type { ValueTransformer } from 'typeorm';
import { InventoryUnit, isCountedUnit } from '../enums/inventory-unit.enum';

/** Las cantidades se guardan con 3 decimales (1.250 kg, 3.5 m). */
export const QUANTITY_DECIMALS = 3;

/** Redondea a 3 decimales para no arrastrar errores de punto flotante (0.1 + 0.2). */
export function roundQuantity(value: number): number {
  const factor = 10 ** QUANTITY_DECIMALS;
  return Math.round(value * factor) / factor;
}

/** Postgres entrega `numeric` como texto; en el código se usa como número. */
export const quantityTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value == null ? null : Number(value)),
};

/** Una caja o una pieza no se parten: esas unidades solo aceptan enteros. */
export function fitsUnit(quantity: number, unit: InventoryUnit): boolean {
  return !isCountedUnit(unit) || Number.isInteger(quantity);
}
