// Reglas de "Por surtir" y del conteo. Sin base de datos: el servicio lee y guarda.

import { InventoryItemKind } from '../enums/inventory-item-kind.enum';
import { InventoryUnit } from '../enums/inventory-unit.enum';
import { fitsUnit, roundQuantity } from './quantity';

/** Lo que se necesita de un artículo para saber si hay que comprar. */
export interface RestockInput {
  kind: InventoryItemKind;
  unit: InventoryUnit;
  minStock: number | null;
  /** En sus ubicaciones y sin apartar. */
  available: number;
  /** Todo lo del negocio, incluido lo que está fuera. */
  total: number;
}

/**
 * Lo que cuenta para resurtir. Lo que se vende o se acaba: lo disponible. Lo que sale
 * y regresa: todo lo que se tiene, porque lo rentado vuelve.
 */
export const restockBase = (item: RestockInput): number =>
  item.kind === InventoryItemKind.RETURN ? item.total : item.available;

/** Ya llegó a su aviso o, si se vende o se acaba, ya no queda nada. */
export function needsRestock(item: RestockInput): boolean {
  const base = restockBase(item);
  if (item.minStock != null && base <= item.minStock) return true;
  return item.kind !== InventoryItemKind.RETURN && base <= 0;
}

/**
 * Cuánto comprar para tener el doble del aviso. Sin aviso no hay cómo saberlo: `null`
 * y lo escribe quien compra. Lo que se cuenta en piezas se redondea hacia arriba.
 */
export function suggestRestock(item: RestockInput): number | null {
  if (item.minStock == null || item.minStock <= 0) return null;
  const wanted = roundQuantity(item.minStock * 2 - restockBase(item));
  if (wanted <= 0) return null;
  return fitsUnit(wanted, item.unit) ? wanted : Math.ceil(wanted);
}

/**
 * Cómo queda un lugar después de contarlo. Si mientras se contaba hubo una venta o una
 * entrada, se corrige solo la diferencia que se encontró, no se pisa lo que pasó.
 */
export function countTarget(
  current: number,
  expected: number,
  counted: number,
): number {
  return Math.max(0, roundQuantity(current + counted - expected));
}

/** Lo mismo que `needsRestock`, en SQL, para listar y contar. */
export const RESTOCK_SQL = `(
  (item.kind <> 'return' AND (item.stockAvailable <= 0
    OR (item.minStock IS NOT NULL AND item.stockAvailable <= item.minStock)))
  OR (item.kind = 'return' AND item.minStock IS NOT NULL AND item.stockTotal <= item.minStock)
)`;
