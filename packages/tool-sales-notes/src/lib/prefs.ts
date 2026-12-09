// Recuerda qué datos opcionales del cliente se usaron la última vez, para mostrarlos abiertos.
// Solo es una comodidad: si se pierde, no pasa nada.

export const CUSTOMER_FIELDS = ['phone', 'address'] as const
export type CustomerField = (typeof CUSTOMER_FIELDS)[number]

const KEY = 'el-negocio:sales-notes-prefs:v1'

export function readCustomerFields(): CustomerField[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const fields = typeof saved === 'object' && saved !== null ? (saved as { customerFields?: unknown }).customerFields : []
    return Array.isArray(fields) ? CUSTOMER_FIELDS.filter((field) => fields.includes(field)) : []
  } catch {
    return []
  }
}

export function rememberCustomerFields(customerFields: CustomerField[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ customerFields }))
  } catch {
    // Sin almacenamiento (modo privado) el asistente funciona igual, sin recordar
  }
}
