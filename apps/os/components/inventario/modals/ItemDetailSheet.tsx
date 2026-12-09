// components/inventario/modals/ItemDetailSheet.tsx
// Todo lo de un artículo en un lugar: cuánto hay, qué hacer con él, quién lo tiene,
// dónde está y qué le ha pasado.
'use client'

import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Pencil } from 'lucide-react'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { DetailSection, LABEL, TOUCH } from '@/components/ui/detail'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { MovementRow } from '@/components/inventario/MovementList'
import { AvailabilityStrip } from '@/components/inventario/Availability'
import { actionLabel, type ItemAction } from '@/components/inventario/modals/ItemActionSheet'
import { formatCurrency } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { inventarioApi } from '@/lib/inventario/api'
import {
  ITEM_KIND_LABEL,
  ITEM_STATUS_LABEL,
  UNITS,
  dueLabel,
  formatQuantity,
  isAlertStatus,
  isCountedUnit,
  onHandOf,
  outLabel,
} from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { InventoryItem, InventoryLoan } from '@/lib/inventario/types'

interface ItemDetailSheetProps {
  isOpen: boolean
  onClose: () => void
  item: InventoryItem | null
  /** Cuántos lugares tiene el negocio: con uno solo no se habla de lugares. */
  locationCount: number
  onEditClick: () => void
  onAction: (action: ItemAction, loan?: InventoryLoan) => void
  onHistoryClick: () => void
}

/** Fila etiqueta/valor. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5">
      <dt className={cn(LABEL, 'pt-0.5')}>{label}</dt>
      <dd className="min-w-0 text-right text-base font-medium leading-snug text-pretty">{children}</dd>
    </div>
  )
}

/** Un número grande con su etiqueta, para el resumen de arriba. */
function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="min-w-0 flex-1 px-3 py-3 text-center">
      <p className={cn('truncate text-2xl font-semibold tabular-nums tracking-tight', alert && 'text-destructive')}>{value}</p>
      <p className="truncate text-sm text-muted-foreground">{label}</p>
    </div>
  )
}

const money = (value: number | null | undefined) => (value != null ? formatCurrency(Number(value)) : null)

/** Qué botones van a la vista y cuáles en "Más", según qué pasa con el artículo. */
function actionsFor(item: InventoryItem, locationCount: number): { main: ItemAction[]; more: ItemAction[] } {
  const canMove = locationCount > 1
  if (item.kind === 'return') {
    const main: ItemAction[] = item.stock.out > 0 ? ['lend', 'return'] : ['lend']
    const more: ItemAction[] = ['in', 'adjust']
    if (canMove) more.push('transfer')
    return { main, more }
  }
  const more: ItemAction[] = ['adjust']
  if (canMove) more.push('transfer')
  return { main: ['in', 'out'], more }
}

export default function ItemDetailSheet({
  isOpen,
  onClose,
  item,
  locationCount,
  onEditClick,
  onAction,
  onHistoryClick,
}: ItemDetailSheetProps) {
  const { isAdmin } = useAuth()

  const loansQuery = useQuery({
    queryKey: ['inventory', 'loans', 'item', item?.id],
    queryFn: () => inventarioApi.getLoans({ itemId: item!.id, status: 'active', limit: 100 }),
    enabled: isOpen && item?.kind === 'return',
  })
  const historyQuery = useQuery({
    queryKey: ['inventory', 'movements', 'item-latest', item?.id],
    queryFn: () => inventarioApi.getMovements({ itemId: item!.id, limit: 5 }),
    enabled: isOpen && Boolean(item),
  })

  if (!item) return null

  const { available, reserved, out, total } = item.stock
  const q = (n: number) => formatQuantity(n, item.unit)
  const onHand = onHandOf(item)
  const isReturn = item.kind === 'return'
  const actions = actionsFor(item, locationCount)
  const loans = loansQuery.data?.items ?? []
  const history = historyQuery.data?.items ?? []
  const historyTotal = historyQuery.data?.meta?.totalItems ?? 0

  const sale = item.kind !== 'consume' ? money(item.salePrice) : null
  const rent = isReturn ? money(item.rentPrice) : null
  const cost = isAdmin ? money(item.costPrice) : null
  const margin =
    isAdmin && item.salePrice != null && item.costPrice != null ? Number(item.salePrice) - Number(item.costPrice) : null
  const showPlaces = locationCount > 1 || item.locations.length > 1

  return (
    <AppBottomSheet
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      title={item.name}
      hideTitle
      headerAction={
        <Button
          variant="ghost"
          size="icon"
          onClick={onEditClick}
          aria-label="Editar artículo"
          className="size-11 rounded-full text-muted-foreground hover:text-foreground"
        >
          <Pencil className="size-5" aria-hidden />
        </Button>
      }
    >
      <div className="space-y-8">
        {/* Nombre completo en el cuerpo (en la barra se cortaba) y, debajo, de qué tipo es */}
        <div className="space-y-1">
          <h2 className="text-balance break-words text-xl font-semibold leading-snug">{item.name}</h2>
          <p className="break-words text-sm text-muted-foreground">
            {[ITEM_KIND_LABEL[item.kind], item.categoryName, item.sku].filter(Boolean).join(' · ')}
          </p>
          {item.description && <p className="whitespace-pre-line break-words text-[15px]">{item.description}</p>}
        </div>

        {item.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- las fotos se sirven desde el API
          <img src={item.photoUrl} alt={item.name} className="max-h-56 w-full rounded-xl border object-contain" />
        )}

        {/* Cuánto hay */}
        <DetailSection title="Cuánto hay" ruled>
          <div className="flex divide-x rounded-xl border">
            {isReturn ? (
              <>
                <Stat label="aquí" value={q(available)} alert={available === 0} />
                <Stat label="fuera" value={q(out)} />
                <Stat label="en total" value={q(total)} />
              </>
            ) : (
              <Stat label="disponible" value={q(available)} alert={available === 0 || item.lowStock} />
            )}
          </div>
          {available === 0 && !isReturn && <p className="px-1 text-sm text-destructive">Se acabó.</p>}
          {item.lowStock && available > 0 && item.minStock != null && (
            <p className="px-1 text-sm text-destructive">Conviene resurtir: avisas cuando quedan {q(item.minStock)}.</p>
          )}
          {reserved > 0 && <p className="px-1 text-sm text-muted-foreground">{q(reserved)} apartados.</p>}
          {item.needsCount && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-500/10 px-3 py-2">
              <p className="text-sm text-amber-800 dark:text-amber-300">
                Se vendió más de lo que había. Cuenta cuántos hay y corrígelo.
              </p>
              <Button variant="outline" className="h-10 shrink-0" onClick={() => onAction('adjust')}>
                Corregir
              </Button>
            </div>
          )}
        </DetailSection>

        {/* Qué hacer */}
        <section aria-label="Acciones" className="flex gap-2">
          {actions.main.map((a) => (
            <Button key={a} className={cn(TOUCH, 'flex-1 px-2')} variant={a === 'return' ? 'outline' : 'default'} onClick={() => onAction(a)}>
              {actionLabel(a, item)}
            </Button>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className={cn(TOUCH, 'shrink-0 px-3')} aria-label="Más acciones">
                Más
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
              {actions.more.map((a) => (
                <DropdownMenuItem key={a} className="min-h-11 rounded-lg text-[15px]" onSelect={() => onAction(a)}>
                  {actionLabel(a, item)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </section>

        {/* Quién lo tiene */}
        {isReturn && (loansQuery.isLoading || loans.length > 0) && (
          <DetailSection title="Quién lo tiene" ruled>
            {loansQuery.isLoading ? (
              <Skeleton className="h-14 w-full rounded-xl" />
            ) : (
              <ul className="divide-y overflow-hidden rounded-xl border">
                {loans.map((loan) => {
                  const due = dueLabel(loan.dueDate, loan.overdue)
                  if (!loan.delivered) {
                    return (
                      <li key={loan.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{loan.party}</span>
                          <span className="block text-sm text-amber-700 dark:text-amber-400">
                            {['Por entregar', outLabel(loan.outDate), loan.noteFolio].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="shrink-0 text-[15px] font-medium tabular-nums">{q(loan.quantity)}</span>
                      </li>
                    )
                  }
                  return (
                    <li key={loan.id}>
                      <Button
                        variant="ghost"
                        onClick={() => onAction('return', loan)}
                        className="flex h-auto min-h-14 w-full items-center justify-start gap-3 rounded-none px-4 py-2.5 text-left font-normal"
                        aria-label={`${loan.party}, ${q(loan.pending)}. Registrar regreso`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{loan.party}</span>
                          {(due || loan.noteFolio) && (
                            <span className={cn('block text-sm', loan.overdue ? 'text-destructive' : 'text-muted-foreground')}>
                              {[due, loan.noteFolio].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-[15px] font-medium tabular-nums">{q(loan.pending)}</span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </DetailSection>
        )}

        {/* Cuántos quedan libres por día */}
        {isReturn && item.stock.total > 0 && (
          <DetailSection title="Libres los próximos días" ruled>
            <AvailabilityStrip itemId={item.id} unit={item.unit} />
          </DetailSection>
        )}

        {/* Dónde está: solo si hay más de un lugar */}
        {showPlaces && item.locations.length > 0 && (
          <DetailSection title="Dónde está" ruled>
            <dl className="divide-y rounded-xl border">
              {item.locations.map((loc) => (
                <Row key={loc.locationId ?? 'none'} label={loc.locationName ?? 'Sin lugar'}>
                  <span className="tabular-nums">{q(loc.quantity)}</span>
                </Row>
              ))}
            </dl>
            {onHand > 0 && item.locations.length > 1 && (
              <p className="px-1 text-sm text-muted-foreground">En total hay {q(onHand)} en tus lugares.</p>
            )}
          </DetailSection>
        )}

        {/* Historial */}
        <DetailSection title="Historial" ruled>
          {historyQuery.isLoading ? (
            <Skeleton className="h-32 w-full rounded-xl" />
          ) : history.length === 0 ? (
            <p className="text-[15px] text-muted-foreground">Todavía no tiene movimientos.</p>
          ) : (
            <>
              <ul className="divide-y overflow-hidden rounded-xl border">
                {history.map((mov) => (
                  <MovementRow key={mov.id} mov={mov} showItem={false} />
                ))}
              </ul>
              {historyTotal > history.length && (
                <Button variant="outline" className={cn(TOUCH, 'w-full')} onClick={onHistoryClick}>
                  Ver todo ({historyTotal})
                </Button>
              )}
            </>
          )}
        </DetailSection>

        {(sale || rent || cost) && (
          <DetailSection title={cost ? 'Precio, costo y ganancia' : 'Precio'} ruled>
            <dl className="divide-y rounded-xl border">
              {rent && <Row label="Renta">{rent}</Row>}
              {sale && <Row label="Venta">{sale}</Row>}
              {cost && <Row label="Te cuesta">{cost}</Row>}
              {margin != null && (
                <Row label={isCountedUnit(item.unit) ? 'Ganas por cada uno' : `Ganas por cada ${item.unit}`}>
                  <span className={cn(margin < 0 && 'text-destructive')}>{formatCurrency(margin)}</span>
                </Row>
              )}
            </dl>
          </DetailSection>
        )}

        <DetailSection title="Información" ruled>
          <dl className="divide-y rounded-xl border">
            <Row label="Qué pasa con él">{ITEM_KIND_LABEL[item.kind]}</Row>
            <Row label="Se cuenta en">{UNITS.find((u) => u.value === item.unit)?.label ?? item.unit}</Row>
            {item.status !== 'available' && (
              <Row label="Estado">
                <span className={cn(isAlertStatus(item.status) && 'text-destructive')}>
                  {ITEM_STATUS_LABEL[item.status] ?? ITEM_STATUS_LABEL.available}
                </span>
              </Row>
            )}
            <Row label="Categoría">
              {item.categoryName ?? <span className="font-normal text-muted-foreground">Sin categoría</span>}
            </Row>
            {item.minStock != null && <Row label="Avisar cuando queden">{q(item.minStock)}</Row>}
          </dl>
        </DetailSection>
      </div>
    </AppBottomSheet>
  )
}
