// app/tools/inventario/lugares/page.tsx
import { PageHeader } from '@/components/admin/page-header'
import { BackLink } from '@/components/ui/back-link'
import LocationsTab from '@/components/inventario/tabs/LocationsTab'

export default function LugaresPage() {
  return (
    <div className="space-y-2 pb-28 sm:pb-8">
      <BackLink href="/tools/inventario" label="Inventario" />
      <PageHeader
        title="Lugares"
        description="Dónde guardas tus cosas. Ej.: Mostrador y Bodega; o Almacén, Dirección y Laboratorio. Si todo está en un solo lugar, no necesitas agregar ninguno."
      />
      <LocationsTab />
    </div>
  )
}
