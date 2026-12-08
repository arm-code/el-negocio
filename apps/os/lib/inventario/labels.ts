import type {
  InventoryItem,
  InventoryItemKind,
  InventoryItemStatus,
  InventoryMovement,
  InventoryMovementType,
  InventoryUnit,
} from './types'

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

/* ─── Movimientos (historial) ─────────────────────────────────────────────── */

/** Cómo se lee cada movimiento en el historial; la salida depende del artículo. */
export function movementLabel(type: InventoryMovementType, kind?: InventoryItemKind | null): string {
  switch (type) {
    case 'in':
      return 'Llegó'
    case 'out':
      return kind === 'consume' ? 'Se usó' : kind === 'sell' ? 'Se vendió' : 'Salió'
    case 'transfer':
      return 'Cambió de lugar'
    case 'adjustment':
      return 'Se corrigió la cantidad'
    case 'checkout':
      return 'Se prestó'
    case 'checkin':
      return 'Regresó'
    case 'lost':
      return 'No regresó'
  }
}

/** Los tipos que se pueden filtrar en el historial, con su texto. */
export const MOVEMENT_FILTERS: readonly { value: InventoryMovementType; label: string }[] = [
  { value: 'in', label: 'Llegó' },
  { value: 'out', label: 'Se vendió o se usó' },
  { value: 'adjustment', label: 'Se corrigió' },
  { value: 'checkout', label: 'Se prestó' },
  { value: 'checkin', label: 'Regresó' },
  { value: 'lost', label: 'No regresó' },
  { value: 'transfer', label: 'Cambió de lugar' },
]

/** Cantidad con signo: + lo que entra, − lo que sale; el conteo dice cuánto quedó. */
export function signedQuantity(mov: InventoryMovement): { text: string; positive: boolean } {
  const amount = formatQuantity(mov.quantity, mov.itemUnit)
  switch (mov.type) {
    case 'in':
    case 'checkin':
      return { text: `+${amount}`, positive: true }
    case 'out':
    case 'checkout':
    case 'lost':
      return { text: `−${amount}`, positive: false }
    case 'adjustment':
      return { text: `Quedó en ${amount}`, positive: false }
    default:
      return { text: amount, positive: false }
  }
}

/** Dónde y con quién, en una línea: "en Bodega · a Maestra Ana". */
export function movementContext(mov: InventoryMovement): string {
  if (mov.type === 'transfer') {
    return `${mov.originLocationName ?? 'Sin lugar'} → ${mov.destinationLocationName ?? 'Sin lugar'}`
  }
  const place =
    mov.type === 'in' || mov.type === 'checkin' ? mov.destinationLocationName : mov.originLocationName
  const parts = [
    mov.party ? (mov.type === 'checkout' ? `a ${mov.party}` : `de ${mov.party}`) : '',
    place ? `en ${place}` : '',
    mov.reason?.trim() ?? '',
  ]
  return parts.filter(Boolean).join(' · ')
}

/* ─── Préstamos ───────────────────────────────────────────────────────────── */

const weekdayFmt = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric' })
const longFmt = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' })

/** "regresa hoy", "regresa lun 14", "venció vie 11". Solo en el cliente. */
export function dueLabel(dueDate: string | null, overdue: boolean): string | null {
  if (!dueDate) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate)
  if (!m) return null
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
  const text = (Math.abs(days) <= 6 ? weekdayFmt : longFmt).format(date).replace(/\./g, '')
  if (overdue) return days === -1 ? 'venció ayer' : `venció ${text}`
  if (days === 0) return 'regresa hoy'
  if (days === 1) return 'regresa mañana'
  return `regresa ${text}`
}

/** "sale hoy", "sale mañana", "sale sáb 14". Para lo que está por entregar. */
export function outLabel(outDate: string | null): string {
  if (!outDate) return 'por entregar'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(outDate)
  if (!m) return 'por entregar'
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
  if (days < 0) return 'debió salir ' + (Math.abs(days) <= 6 ? weekdayFmt : longFmt).format(date).replace(/\./g, '')
  if (days === 0) return 'sale hoy'
  if (days === 1) return 'sale mañana'
  return `sale ${(days <= 6 ? weekdayFmt : longFmt).format(date).replace(/\./g, '')}`
}

/** "hoy", "mañana", "sáb 14", "lun 5 ene". Para fechas próximas. */
export function dayLabel(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
  if (!m) return date
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000)
  if (days === 0) return 'hoy'
  if (days === 1) return 'mañana'
  return (Math.abs(days) <= 6 ? weekdayFmt : longFmt).format(d).replace(/\./g, '')
}

/** "el sáb 14" o "del sáb 14 al dom 15". */
export function rangeLabel(from: string, to: string): string {
  if (from === to) return `${dayLabel(from) === 'hoy' || dayLabel(from) === 'mañana' ? '' : 'el '}${dayLabel(from)}`
  return `del ${dayLabel(from)} al ${dayLabel(to)}`
}

/** YYYY-MM-DD local, `days` después de hoy. */
export function localDate(days = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
