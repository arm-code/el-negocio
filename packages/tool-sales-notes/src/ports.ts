// Contratos que cada aplicación implementa para guardar los datos de la micro-app.
// La micro-app no sabe si detrás hay localStorage, un API u otra cosa.

import type { ComponentType } from 'react'
import type { BusinessInfo, Note, NoteInput } from './types'

export interface NotesStorage {
  /**
   * Milisegundos que los datos leídos se consideran vigentes. Si falta, siempre: solo
   * cambian desde esta app. Usa 0 si otro dispositivo o pantalla puede cambiarlos.
   */
  staleTime?: number
  /** Todas las notas, de la más reciente a la más antigua. */
  list(): Promise<Note[]>
  /** `null` si no existe. */
  get(id: string): Promise<Note | null>
  /** El almacenamiento asigna id, folio y fecha de creación. */
  create(input: NoteInput): Promise<Note>
  /**
   * Reemplaza todos los datos editables: un campo opcional que no venga en `input`
   * queda vacío. Conserva id, folio y fecha de creación. Falla si la nota no existe.
   */
  update(id: string, input: NoteInput): Promise<Note>
  remove(id: string): Promise<void>
  /** Avisa de cambios hechos por fuera (p. ej. otra pestaña). Devuelve cómo dejar de escuchar. */
  subscribe?(onChange: () => void): () => void
}

export interface BusinessInfoStorage {
  /** Igual que en `NotesStorage`. */
  staleTime?: number
  /** Datos del negocio; cadenas vacías si aún no se han capturado. */
  get(): Promise<BusinessInfo>
  /** Si falta, los datos son de solo lectura y la micro-app no ofrece editarlos. */
  save?(info: BusinessInfo): Promise<BusinessInfo>
}

/** Qué pasa con un artículo del catálogo: se vende, se usa y se acaba, o sale y regresa. */
export type CatalogKind = 'sell' | 'consume' | 'return'

export interface CatalogItem {
  id: string
  name: string
  /** Detalles del artículo (marca, medidas…); se copian a la nota. */
  description?: string
  code?: string
  kind: CatalogKind
  /** De venta, o de renta si sale y regresa. */
  price: number | null
  /** Cuánto hay disponible ahora. */
  available: number
  /** Unidad corta, p. ej. "pz". */
  unit: string
}

/**
 * Catálogo opcional (p. ej. el inventario). Si la aplicación lo da, cada concepto
 * puede escogerse de él; si no, los conceptos son texto libre.
 */
export interface ItemCatalog {
  search(text: string): Promise<CatalogItem[]>
  /** Los artículos ya ligados a una nota, para mostrarlos al editarla. */
  get(ids: string[]): Promise<CatalogItem[]>
  /** Buscar por código de barras; con `Scanner` se ofrece escanear. */
  findByCode?(code: string): Promise<CatalogItem | null>
  Scanner?: ComponentType<{
    open: boolean
    onOpenChange: (open: boolean) => void
    onDetected: (code: string) => void
  }>
  /**
   * Cuántos quedan libres en las fechas de la renta; se muestra bajo cada concepto que
   * sale y regresa. `noteId`: la nota que se edita, para no contarse a sí misma.
   */
  RentalAvailability?: ComponentType<{
    itemId: string
    quantity: number
    from: string
    to: string
    noteId?: string
  }>
  /** Lo que la nota movió en el catálogo; se muestra en el detalle de la nota. */
  NotePanel?: ComponentType<{ note: Note }>
}

/**
 * Error que el almacenamiento puede lanzar con un texto para la persona (p. ej.
 * "Solo hay 6 sillas"). Si no lo trae, se muestra el mensaje genérico.
 */
export function userMessageOf(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'userMessage' in error) {
    const message = (error as { userMessage?: unknown }).userMessage
    if (typeof message === 'string' && message.trim()) return message
  }
  return undefined
}
