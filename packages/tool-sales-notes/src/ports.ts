// Contratos que cada aplicación implementa para guardar los datos de la micro-app.
// La micro-app no sabe si detrás hay localStorage, un API u otra cosa.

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
