/**
 * Qué pasa con un artículo. Sirve para cualquier giro:
 * - `sell`:    se vende (abarrotes, ferretería).
 * - `consume`: se usa y se acaba (papelería de una escuela, insumos).
 * - `return`:  sale y regresa (mobiliario que se renta, equipo que se presta).
 */
export enum InventoryItemKind {
  SELL = 'sell',
  CONSUME = 'consume',
  RETURN = 'return',
}
