'use client'

// Cómo monta El Negocio OS las notas de venta: datos en el API del negocio.
import { SalesNotesProvider, type SalesNotesConfig } from '@el-negocio/tool-sales-notes'
import { apiBusinessInfoStorage, apiNotesStorage } from '@/lib/sales-notes-storage'
import { inventoryCatalog } from '@/components/inventario/note-inventory'

const BASE = '/tools/notas-venta'

const config: SalesNotesConfig = {
  notes: apiNotesStorage,
  business: apiBusinessInfoStorage,
  // Sin `home`: en el OS se sale con el menú, no con un botón de volver
  routes: {
    list: BASE,
    create: `${BASE}/crear-nota-venta`,
    edit: (id) => `${BASE}/editar-nota-venta/${encodeURIComponent(id)}`,
  },
  copy: {
    listDescription: 'Busca, comparte o administra tus notas y cotizaciones.',
    deleteWarning:
      'Se borrará por completo y no podrás recuperarla. Lo que descontó del inventario regresa, y lo que rentó se da por regresado.',
    saveError: 'No se pudo guardar la nota. Revisa tu conexión y vuelve a intentar.',
    deleteError: 'No se pudo eliminar. Revisa tu conexión y vuelve a intentar.',
    notFoundHint: 'Puede que ya se haya eliminado.',
  },
  catalog: inventoryCatalog,
}

export default function NotasVentaLayout({ children }: { children: React.ReactNode }) {
  return <SalesNotesProvider config={config}>{children}</SalesNotesProvider>
}
