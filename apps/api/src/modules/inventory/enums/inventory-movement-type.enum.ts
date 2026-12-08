/**
 * - `in`:         llegó mercancía (suma en una ubicación).
 * - `out`:        se vendió, se usó, se dañó o se perdió (resta de una ubicación).
 * - `transfer`:   cambia de ubicación; el total no cambia.
 * - `adjustment`: conteo; la cantidad contada reemplaza lo que había en esa ubicación.
 * - `checkout`:   salió y debe regresar (renta o préstamo).
 * - `checkin`:    regresó lo que había salido.
 * - `lost`:       salió y no regresó (se perdió o regresó dañado); deja de contarse.
 *
 * `checkout`, `checkin` y `lost` solo se registran a través de un préstamo.
 */
export enum InventoryMovementType {
  IN = 'in',
  OUT = 'out',
  TRANSFER = 'transfer',
  ADJUSTMENT = 'adjustment',
  CHECKOUT = 'checkout',
  CHECKIN = 'checkin',
  LOST = 'lost',
}
