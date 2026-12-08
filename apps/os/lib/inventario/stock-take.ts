// Lo que se va capturando en Por surtir, Llegó mercancía y el conteo se guarda en este
// celular: si se cierra la app, se sigue donde se quedó.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatQuantity } from './labels'
import type { InventoryItemKind, InventoryUnit } from './types'

export const DRAFT_KEYS = {
  restock: 'inventario:surtir:v1',
  receive: 'inventario:llegada:v1',
  count: 'inventario:conteo:v1',
} as const

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeDraft<T>(key: string, value: T | null) {
  try {
    if (value == null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Sin espacio o en modo privado: se pierde al cerrar, no se rompe nada
  }
}

/**
 * Como useState, pero guardado en el celular. Empieza con `initial` y lee lo guardado
 * al montar, para que el servidor y el navegador pinten lo mismo.
 */
export function useDraft<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial)
  const [loaded, setLoaded] = useState(false)
  const initialRef = useRef(initial)

  useEffect(() => {
    const saved = read<T>(key)
    if (saved != null) setValue(saved)
    setLoaded(true)
  }, [key])

  useEffect(() => {
    if (loaded) writeDraft(key, value)
  }, [key, value, loaded])

  const reset = useCallback(() => {
    setValue(initialRef.current)
    writeDraft(key, null)
  }, [key])

  return [value, setValue, { loaded, reset }] as const
}

// ─── Llegó mercancía ─────────────────────────────────────────────────────────

/** Un renglón de la compra mientras se captura. */
export interface ReceiveDraftLine {
  itemId: string
  name: string
  unit: InventoryUnit
  kind: InventoryItemKind
  quantity: string
  /** `null` = sin lugar. */
  locationId: string | null
  unitCost: string
}

export interface ReceiveDraft {
  lines: ReceiveDraftLine[]
  reason: string
  /** Vino de Por surtir: al guardar se limpia esa lista. */
  fromRestock: boolean
}

export const EMPTY_RECEIVE: ReceiveDraft = { lines: [], reason: '', fromRestock: false }

// ─── Por surtir ──────────────────────────────────────────────────────────────

/** Lo que se cambió a mano en la lista de compras. */
export interface RestockDraft {
  quantities: Record<string, string>
  removed: string[]
}

export const EMPTY_RESTOCK: RestockDraft = { quantities: {}, removed: [] }

/** "Comprar: · 17 pz Coca 600 ml · 2 cajas Clavos" listo para WhatsApp. */
export function shoppingText(
  lines: { name: string; unit: InventoryUnit; quantity: number | null; categoryName: string | null }[],
): string {
  const groups = new Map<string, string[]>()
  for (const line of lines) {
    const group = line.categoryName ?? 'Otros'
    const what = line.quantity ? `${formatQuantity(line.quantity, line.unit)} ${line.name}` : line.name
    groups.set(group, [...(groups.get(group) ?? []), `• ${what}`])
  }
  const blocks = [...groups].map(([group, items]) => (groups.size > 1 ? `*${group}*\n${items.join('\n')}` : items.join('\n')))
  return `Por comprar:\n\n${blocks.join('\n\n')}`
}

/** Abre la hoja de compartir del celular; en computadora, WhatsApp Web. */
export async function shareText(text: string): Promise<'shared' | 'opened' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  return 'opened'
}

// ─── Conteo ──────────────────────────────────────────────────────────────────

export const rowKey = (row: { itemId: string; locationId: string | null }) => `${row.itemId}:${row.locationId ?? ''}`
