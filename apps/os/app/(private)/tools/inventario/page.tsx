// app/tools/inventario/page.tsx
// La lista del inventario. Todo lo que se hace con un artículo empieza en su detalle.
// `?item=<id>` abre ese artículo (lo usan el historial y la vista "Fuera").
'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Settings2 } from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ListSkeleton } from '@/components/ui/states'
import { useAuth } from '@/lib/auth'
import ItemsTab from '@/components/inventario/tabs/ItemsTab'

const PATH = '/tools/inventario'

function Inventario() {
  const params = useSearchParams()
  const router = useRouter()
  // Se lee una sola vez, al entrar
  const [openItemId] = useState(() => params.get('item'))

  // Ya leído: recargar la pantalla no debe volver a abrirlo
  useEffect(() => {
    if (params.size > 0) router.replace(PATH, { scroll: false })
  }, [params, router])

  return (
    <div className="space-y-6 pb-28 sm:pb-8">
      <PageHeader
        title="Inventario"
        description="Lo que tienes, cuánto queda y dónde está."
        // En móvil el engrane queda arriba a la derecha, no debajo del título
        className="flex-row items-start justify-between"
        action={<SettingsMenu />}
      />
      <ItemsTab openItemId={openItemId} />
    </div>
  )
}

export default function InventarioPage() {
  return (
    <Suspense fallback={<ListSkeleton label="Cargando inventario" />}>
      <Inventario />
    </Suspense>
  )
}

function SettingsMenu() {
  const { isAdmin } = useAuth()
  const links = [
    { href: '/tools/inventario/historial', label: 'Historial' },
    { href: '/tools/inventario/fuera', label: 'Lo que está fuera' },
    { href: '/tools/inventario/categorias', label: 'Categorías' },
    { href: '/tools/inventario/lugares', label: 'Lugares' },
    ...(isAdmin ? [{ href: '/tools/inventario/importar', label: 'Cargar desde Excel' }] : []),
  ]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-full text-muted-foreground hover:text-foreground"
          aria-label="Más opciones del inventario"
        >
          <Settings2 className="size-5" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl">
        <DropdownMenuLabel className="text-sm font-medium text-muted-foreground">Inventario</DropdownMenuLabel>
        {links.map((link) => (
          <DropdownMenuItem key={link.href} asChild className="min-h-11 rounded-lg text-[15px]">
            <Link href={link.href}>{link.label}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
