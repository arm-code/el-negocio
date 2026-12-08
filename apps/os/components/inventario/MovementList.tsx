// components/inventario/MovementList.tsx
// El historial: qué pasó, cuánto, dónde, con quién y quién lo anotó. Para revisar, no
// para registrar. Lo usan el detalle de un artículo y la pantalla Historial.
'use client'

import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronRight, Loader2 } from 'lucide-react'
import { inventarioApi } from '@/lib/inventario/api'
import { describeDate, parseDate, toLocalDateInput } from '@/lib/display'
import { movementContext, movementLabel, signedQuantity } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { EmptyState, InlineError, ListSkeleton } from '@/components/ui/states'
import type { InventoryMovement, InventoryMovementsQueryParams } from '@/lib/inventario/types'

const PAGE_SIZE = 30

const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' })

/** Agrupa por día conservando el orden que manda la API. */
function groupByDay(list: InventoryMovement[]) {
  const groups: { key: string; label: string; items: InventoryMovement[] }[] = []
  for (const mov of list) {
    const date = parseDate(mov.createdAt)
    const key = date ? toLocalDateInput(date) : 'sin-fecha'
    let group = groups.find((g) => g.key === key)
    if (!group) {
      const info = describeDate(mov.createdAt)
      const label = info ? (Math.abs(info.days) <= 1 ? info.relative : info.label) : 'Sin fecha'
      group = { key, label, items: [] }
      groups.push(group)
    }
    group.items.push(mov)
  }
  return groups
}

interface MovementListProps {
  filters: Omit<InventoryMovementsQueryParams, 'page' | 'limit'>
  /** Sin artículo fijo, cada renglón dice de qué artículo es. */
  showItem?: boolean
  /** Al tocar un renglón (por ejemplo, abrir el artículo). */
  onSelect?: (mov: InventoryMovement) => void
  emptyText?: string
}

export function MovementList({ filters, showItem = true, onSelect, emptyText }: MovementListProps) {
  const listQuery = useInfiniteQuery({
    queryKey: ['inventory', 'movements', filters],
    queryFn: ({ pageParam }) => inventarioApi.getMovements({ ...filters, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta?.hasNextPage ? (last.meta.page ?? 1) + 1 : undefined),
  })

  const movements = useMemo(() => {
    const seen = new Set<string>()
    return (listQuery.data?.pages ?? [])
      .flatMap((page) => page.items ?? [])
      .filter((mov) => !seen.has(mov.id) && seen.add(mov.id))
  }, [listQuery.data])
  const groups = useMemo(() => groupByDay(movements), [movements])

  if (listQuery.isLoading) return <ListSkeleton rows={5} label="Cargando historial" />
  if (listQuery.isError && movements.length === 0) {
    return <InlineError message="No se pudo cargar el historial." onRetry={() => listQuery.refetch()} />
  }
  if (movements.length === 0) return <EmptyState title={emptyText ?? 'No hay movimientos con estos filtros'} />

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <div key={group.key} className="space-y-2">
          <h3 className={LABEL}>{group.label}</h3>
          <Card className="gap-0 overflow-hidden py-0">
            <ul className="divide-y">
              {group.items.map((mov) => (
                <MovementRow key={mov.id} mov={mov} showItem={showItem} onSelect={onSelect} />
              ))}
            </ul>
          </Card>
        </div>
      ))}

      <p className="sr-only" aria-live="polite">
        {movements.length} movimientos mostrados
      </p>

      {listQuery.hasNextPage && (
        <div className="space-y-2">
          {listQuery.isFetchNextPageError && (
            <p className="text-center text-sm text-muted-foreground">No se pudieron cargar más. Revisa tu conexión.</p>
          )}
          <Button
            variant="outline"
            className={cn(TOUCH, 'w-full')}
            onClick={() => listQuery.fetchNextPage()}
            disabled={listQuery.isFetchingNextPage}
          >
            {listQuery.isFetchingNextPage ? (
              <>
                <Loader2 className="animate-spin" aria-hidden />
                Cargando…
              </>
            ) : listQuery.isFetchNextPageError ? (
              'Reintentar'
            ) : (
              'Ver más'
            )}
          </Button>
        </div>
      )}
    </div>
  )
}

export function MovementRow({
  mov,
  showItem,
  onSelect,
}: {
  mov: InventoryMovement
  showItem: boolean
  onSelect?: (mov: InventoryMovement) => void
}) {
  const quantity = signedQuantity(mov)
  const label = movementLabel(mov.type, mov.itemKind)
  const date = parseDate(mov.createdAt)
  // Dos líneas: qué pasó y dónde; luego a qué hora y quién lo anotó
  const meta = [
    [showItem ? label : '', movementContext(mov)].filter(Boolean).join(' · '),
    [date ? timeFmt.format(date) : '', mov.createdByName ?? ''].filter(Boolean).join(' · '),
  ].filter(Boolean)

  const content = (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-medium">{showItem ? mov.itemName : label}</p>
        {meta.map((line, i) => (
          <p key={i} className="truncate text-sm text-muted-foreground">
            {line}
          </p>
        ))}
      </div>
      <p className={cn('shrink-0 text-base font-semibold tabular-nums', quantity.positive && 'text-success')}>
        {quantity.text}
      </p>
      {onSelect && <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />}
    </>
  )

  return (
    <li>
      {onSelect ? (
        <Button
          variant="ghost"
          onClick={() => onSelect(mov)}
          className="flex h-auto min-h-16 w-full items-center justify-start gap-3 rounded-none px-4 py-3 text-left font-normal hover:bg-accent/60"
        >
          {content}
        </Button>
      ) : (
        <div className="flex min-h-16 items-center gap-3 px-4 py-3">{content}</div>
      )}
    </li>
  )
}
