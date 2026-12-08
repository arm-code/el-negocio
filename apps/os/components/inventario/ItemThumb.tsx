// components/inventario/ItemThumb.tsx
// Foto del artículo o, si no tiene, un ícono según qué pasa con él.
import { Package, Repeat, ShoppingBag } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { InventoryItem } from '@/lib/inventario/types'

const ICON = { sell: ShoppingBag, consume: Package, return: Repeat } as const

export function ItemThumb({ item, className }: { item: Pick<InventoryItem, 'kind' | 'photoUrl'>; className?: string }) {
  if (item.photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- las fotos se sirven desde el API
      <img src={item.photoUrl} alt="" loading="lazy" className={cn('size-12 shrink-0 rounded-lg object-cover', className)} />
    )
  }
  const Icon = ICON[item.kind] ?? Package
  return (
    <div className={cn('flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground', className)}>
      <Icon className="size-5" aria-hidden />
    </div>
  )
}
