import type { InventoryItem, InventoryItemKind, InventoryItemStatus, InventoryUnit } from './types'

/** Texto de cada estado de artículo, compartido por la lista y el detalle. */
export const ITEM_STATUS_LABEL: Record<InventoryItemStatus, string> = {
  available: 'Disponible',
  out: 'Fuera',
  maintenance: 'En mantenimiento',
  damaged: 'Dañado',
  lost: 'Perdido',
  retired: 'Retirado',
}

/** Solo estos estados se pintan como alerta; el resto va en gris. */
export const isAlertStatus = (status: InventoryItemStatus) => status === 'damaged' || status === 'lost'

/** La pregunta "¿Qué pasa con este artículo?" y sus respuestas. */
export const ITEM_KINDS: readonly { value: InventoryItemKind; label: string; hint: string }[] = [
  { value: 'sell', label: 'Se vende', hint: 'Como en una tienda o ferretería.' },
  { value: 'consume', label: 'Se usa y se acaba', hint: 'Papelería, limpieza, insumos.' },
  { value: 'return', label: 'Sale y regresa', hint: 'Lo que rentas o prestas.' },
]

export const ITEM_KIND_LABEL: Record<InventoryItemKind, string> = {
  sell: 'Se vende',
  consume: 'Se usa y se acaba',
  return: 'Sale y regresa',
}

/** Unidades en el orden en que se ofrecen; las primeras son las más comunes. */
export const UNITS: readonly { value: InventoryUnit; label: string; counted: boolean }[] = [
  { value: 'pz', label: 'Piezas', counted: true },
  { value: 'kg', label: 'Kilos', counted: false },
  { value: 'l', label: 'Litros', counted: false },
  { value: 'm', label: 'Metros', counted: false },
  { value: 'caja', label: 'Cajas', counted: true },
  { value: 'paq', label: 'Paquetes', counted: true },
  { value: 'par', label: 'Pares', counted: true },
  { value: 'g', label: 'Gramos', counted: false },
  { value: 'ml', label: 'Mililitros', counted: false },
  { value: 'cm', label: 'Centímetros', counted: false },
]

/** Las piezas, cajas y paquetes no se parten. */
export const isCountedUnit = (unit: InventoryUnit) => UNITS.find((u) => u.value === unit)?.counted ?? true

/** "12 pz", "1.5 kg". Sin ceros de más. */
export function formatQuantity(quantity: number, unit: InventoryUnit | null | undefined): string {
  const amount = Number(quantity ?? 0)
  const value = amount.toLocaleString('es-MX', { maximumFractionDigits: 3 })
  if (!unit) return value
  // Las abreviaturas (pz, kg, l) no cambian; las palabras completas sí: 1 caja, 5 cajas
  const word = amount !== 1 ? WORD_PLURAL[unit] : undefined
  return `${value} ${word ?? unit}`
}

const WORD_PLURAL: Partial<Record<InventoryUnit, string>> = { caja: 'cajas', par: 'pares' }

/** Lo que hay en sus ubicaciones (sin contar lo que está fuera). */
export const onHandOf = (item: InventoryItem) => item.stock.total - item.stock.out

/** El precio que importa según qué pasa con el artículo. */
export function mainPrice(item: InventoryItem): { label: string; amount: number } | null {
  if (item.kind === 'return' && item.rentPrice != null) return { label: 'Renta', amount: item.rentPrice }
  if (item.kind !== 'consume' && item.salePrice != null) return { label: 'Venta', amount: item.salePrice }
  return null
}

/**
 * Convierte lo que escribe la persona en una cantidad: "12", "1.5", "1,250.75".
 * Hasta 3 decimales (1.250 kg). Devuelve NaN si no es válida.
 */
export function parseQuantity(raw: unknown): number {
  if (typeof raw === 'number') return raw
  const cleaned = String(raw ?? '').replace(/[,\s]/g, '')
  if (!/^\d+(\.\d{0,3})?$/.test(cleaned)) return Number.NaN
  return Number(cleaned)
}
