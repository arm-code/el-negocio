// app/tools/inventario/surtir/page.tsx
// La lista de compras que se arma sola: lo que llegó a su aviso o se acabó, con cuánto
// comprar. Se comparte por WhatsApp y, cuando llega, pasa a "Llegó mercancía".
'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { PackagePlus, RotateCcw, Share2, X } from 'lucide-react'
import { toast } from 'sonner'
import { ActionBar } from '@/components/inventario/ActionBar'
import { PageHeader } from '@/components/admin/page-header'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { TOUCH } from '@/components/ui/detail'
import { EmptyState, InlineError, ListSkeleton } from '@/components/ui/states'
import { useAuth } from '@/lib/auth'
import { formatCurrency } from '@/lib/format'
import { inventarioApi } from '@/lib/inventario/api'
import { formatQuantity, parseQuantity } from '@/lib/inventario/labels'
import {
  DRAFT_KEYS,
  EMPTY_RECEIVE,
  EMPTY_RESTOCK,
  type ReceiveDraft,
  shareText,
  shoppingText,
  useDraft,
  writeDraft,
} from '@/lib/inventario/stock-take'
import type { RestockRow } from '@/lib/inventario/types'

const quantityOf = (row: RestockRow, typed: string | undefined) => {
  if (typed === undefined) return row.suggested
  const n = parseQuantity(typed)
  return Number.isFinite(n) && n > 0 ? n : null
}

export default function SurtirPage() {
  const router = useRouter()
  const { isAdmin } = useAuth()
  const [draft, setDraft, { reset }] = useDraft(DRAFT_KEYS.restock, EMPTY_RESTOCK)

  const query = useQuery({ queryKey: ['inventory', 'restock'], queryFn: inventarioApi.getRestock })

  const rows = useMemo(
    () => (query.data ?? []).filter((r) => !draft.removed.includes(r.itemId)),
    [query.data, draft.removed],
  )
  const groups = useMemo(() => {
    const map = new Map<string, RestockRow[]>()
    for (const row of rows) {
      const key = row.categoryName ?? 'Sin categoría'
      map.set(key, [...(map.get(key) ?? []), row])
    }
    return [...map]
  }, [rows])

  const lines = rows.map((row) => ({ row, quantity: quantityOf(row, draft.quantities[row.itemId]) }))
  const estimate = isAdmin
    ? lines.reduce((sum, { row, quantity }) => sum + (quantity && row.costPrice ? quantity * row.costPrice : 0), 0)
    : 0
  const hiddenCount = draft.removed.length

  const setQuantity = (itemId: string, value: string) =>
    setDraft((d) => ({ ...d, quantities: { ...d.quantities, [itemId]: value } }))
  const remove = (itemId: string) => setDraft((d) => ({ ...d, removed: [...d.removed, itemId] }))

  const share = async () => {
    const text = shoppingText(
      lines.map(({ row, quantity }) => ({ name: row.name, unit: row.unit, quantity, categoryName: row.categoryName })),
    )
    const how = await shareText(text)
    if (how === 'opened') toast.success('Se abrió WhatsApp con la lista.')
  }

  const arrived = () => {
    const receive: ReceiveDraft = {
      ...EMPTY_RECEIVE,
      fromRestock: true,
      reason: 'Compra',
      lines: lines.map(({ row, quantity }) => ({
        itemId: row.itemId,
        name: row.name,
        unit: row.unit,
        kind: row.kind,
        quantity: quantity ? String(quantity) : '',
        locationId: row.locationId,
        unitCost: isAdmin && row.costPrice != null ? String(row.costPrice) : '',
      })),
    }
    writeDraft(DRAFT_KEYS.receive, receive)
    router.push('/tools/inventario/llego')
  }

  return (
    <div className="space-y-5 pb-48 md:pb-8">
      <div className="space-y-2">
        <BackLink href="/tools/inventario" label="Inventario" />
        <PageHeader title="Por surtir" description="Lo que llegó a su aviso o se acabó. Cambia cuánto comprar o quita lo que no." />
      </div>

      {query.isLoading ? (
        <ListSkeleton label="Cargando la lista" />
      ) : query.isError ? (
        <InlineError message="No se pudo cargar la lista." onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={hiddenCount ? 'Quitaste todo de la lista' : 'No falta nada'}
          description={
            hiddenCount
              ? 'Vuelve a poner lo que quitaste si lo necesitas.'
              : 'Aquí aparece lo que llega a "Avisar cuando queden" o se acaba.'
          }
        />
      ) : (
        groups.map(([group, items]) => (
          <section key={group} aria-label={group} className="space-y-2">
            <h2 className="px-1 text-base font-semibold">{group}</h2>
            <Card className="gap-0 overflow-hidden py-0">
              <ul className="divide-y">
                {items.map((row) => {
                  const typed = draft.quantities[row.itemId]
                  const value = typed ?? (row.suggested != null ? String(row.suggested) : '')
                  const invalid = typed !== undefined && typed !== '' && quantityOf(row, typed) == null
                  return (
                    <li key={row.itemId} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-medium leading-snug">{row.name}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {row.have <= 0 ? 'Se acabó' : `Quedan ${formatQuantity(row.have, row.unit)}`}
                          {row.minStock != null && ` · aviso en ${formatQuantity(row.minStock, row.unit)}`}
                        </p>
                      </div>
                      <label className="flex shrink-0 items-center gap-1.5">
                        <span className="sr-only">Cuánto comprar de {row.name}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="¿?"
                          value={value}
                          onChange={(e) => setQuantity(row.itemId, e.target.value)}
                          aria-invalid={invalid}
                          className="h-11 w-20 rounded-lg border bg-background px-2 text-right text-base tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
                        />
                        <span className="w-8 text-sm text-muted-foreground">{row.unit}</span>
                      </label>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 shrink-0 rounded-full text-muted-foreground"
                        aria-label={`Quitar ${row.name} de la lista`}
                        onClick={() => remove(row.itemId)}
                      >
                        <X className="size-5" aria-hidden />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </Card>
          </section>
        ))
      )}

      {hiddenCount > 0 && (
        <Button variant="ghost" className="h-11 rounded-xl text-muted-foreground" onClick={reset}>
          <RotateCcw className="size-4" aria-hidden />
          Volver a poner {hiddenCount === 1 ? 'el que quitaste' : `los ${hiddenCount} que quitaste`}
        </Button>
      )}

      {rows.length > 0 && (
        <ActionBar>
          {isAdmin && estimate > 0 && (
            <p className="mb-2 text-sm text-muted-foreground">
              Costaría unos <span className="font-medium text-foreground tabular-nums">{formatCurrency(estimate)}</span>, según el último costo.
            </p>
          )}
          <div className="flex gap-3">
            <Button variant="outline" className={`${TOUCH} flex-1`} onClick={share}>
              <Share2 className="size-5" aria-hidden />
              Compartir
            </Button>
            <Button className={`${TOUCH} flex-1`} onClick={arrived}>
              <PackagePlus className="size-5" aria-hidden />
              Ya llegó
            </Button>
          </div>
        </ActionBar>
      )}
    </div>
  )
}
