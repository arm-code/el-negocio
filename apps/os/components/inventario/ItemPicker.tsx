// components/inventario/ItemPicker.tsx
// Agregar un artículo a una lista (compra, conteo): buscando por nombre o con la cámara.
'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { SearchInput } from '@/components/ui/search-input'
import { BarcodeScanner, ScanButton } from '@/components/inventario/BarcodeScanner'
import { ItemThumb } from '@/components/inventario/ItemThumb'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { inventarioApi } from '@/lib/inventario/api'
import { formatQuantity, onHandOf } from '@/lib/inventario/labels'
import type { InventoryItem } from '@/lib/inventario/types'

export function ItemPicker({
  onPick,
  placeholder = 'Agregar: busca por nombre o código',
}: {
  onPick: (item: InventoryItem, how: 'search' | 'scan') => void
  placeholder?: string
}) {
  const [search, setSearch] = useState('')
  const [scanning, setScanning] = useState(false)
  const term = useDebouncedValue(search.trim(), 250)

  const results = useQuery({
    queryKey: ['inventory', 'picker', term],
    queryFn: () => inventarioApi.getItems({ search: term, limit: 8 }),
    enabled: term.length >= 2,
    staleTime: 30_000,
  })

  const pick = (item: InventoryItem, how: 'search' | 'scan') => {
    onPick(item, how)
    setSearch('')
  }

  const onCode = async (code: string) => {
    setScanning(false)
    try {
      const item = await inventarioApi.findByCode(code)
      if (item) pick(item, 'scan')
      else toast.error(`No hay ningún artículo con el código ${code}.`)
    } catch {
      toast.error('No se pudo buscar ese código. Intenta otra vez.')
    }
  }

  const items = term.length >= 2 ? (results.data?.items ?? []) : []

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder={placeholder} />
        <ScanButton onClick={() => setScanning(true)} />
      </div>
      {term.length >= 2 && (
        <div className="overflow-hidden rounded-xl border bg-card">
          {results.isLoading ? (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Buscando…
            </p>
          ) : items.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">No se encontró “{term}”.</p>
          ) : (
            <ul className="divide-y">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => pick(item, 'search')}
                    className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                  >
                    <ItemThumb item={item} className="size-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        Hay {formatQuantity(onHandOf(item), item.unit)}
                        {item.sku ? ` · ${item.sku}` : ''}
                      </span>
                    </span>
                    <Plus className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <BarcodeScanner open={scanning} onOpenChange={setScanning} onDetected={onCode} title="Leer código del artículo" />
    </div>
  )
}
