// Tipos de dominio de la micro-app de notas de venta.

export interface Customer {
  name: string
  phone?: string
  address?: string
}

export interface NoteItem {
  id: string
  description: string
  /** Detalle del artículo al armar la nota (copia de la descripción del inventario). */
  detail?: string
  quantity: number
  unitPrice: number
  /** Artículo del catálogo (inventario) de este concepto; si falta, es un concepto libre. */
  inventoryItemId?: string
}

export type NoteStatus = 'quote' | 'issued'

export interface Note {
  id: string
  folio: string
  customer: Customer
  items: NoteItem[]
  applyIva: boolean
  ivaRate: number // ej. 0.16
  notes?: string
  status: NoteStatus
  /** Cuándo sale y regresa lo que se renta (YYYY-MM-DD). Solo con catálogo. */
  rentOutDate?: string
  rentReturnDate?: string
  createdAt: string // ISO
  updatedAt?: string // ISO
}

/** Datos para crear o editar una nota (el id, folio y fechas los pone el storage). */
export type NoteInput = Omit<Note, 'id' | 'folio' | 'createdAt' | 'updatedAt'>

export interface NoteTotals {
  subtotal: number
  iva: number
  total: number
}

/** Datos del negocio que aparecen en el documento exportado. */
export interface BusinessInfo {
  name: string
  phone: string
  /** Logo del negocio; mejor como data URL para que salga siempre al exportar. */
  logoUrl?: string
  whatsapp?: string
  email?: string
  address?: string
  openingHours?: string
  /** Términos y condiciones que van al pie del documento. */
  terms?: string
  /** Cuentas donde el cliente puede pagar. */
  paymentAccounts?: PaymentAccount[]
}

export interface PaymentAccount {
  bank: string
  beneficiary: string
  clabe?: string
  cardNumber?: string
}
