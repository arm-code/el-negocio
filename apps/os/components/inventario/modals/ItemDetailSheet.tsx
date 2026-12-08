// components/inventario/modals/ItemDetailSheet.tsx
'use client'

import { ArrowLeftRight, Pencil } from 'lucide-react'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { DetailSection, DetailSummary, LABEL, TOUCH } from '@/components/ui/detail'
import { formatCurrency } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import {
  ITEM_KIND_LABEL,
  ITEM_STATUS_LABEL,
  UNITS,
  formatQuantity,
  isCountedUnit,
  isAlertStatus,
  onHandOf,
} from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { InventoryItem } from '@/lib/inventario/types'

interface ItemDetailSheetProps {
  isOpen: boolean
  onClose: () => void
  item: InventoryItem | null
  onEditClick: () => void
  /** Abre "Registrar movimiento" con este artículo ya elegido. */
  onMoveClick: () => void
}

/** Fila etiqueta/valor, mismas medidas que las filas de DetailSummary. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5">
      <dt className={cn(LABEL, 'pt-0.5')}>{label}</dt>
      <dd className="min-w-0 text-right text-base font-medium leading-snug text-pretty">{children}</dd>
    </div>
  )
}

const money = (value: number | null | undefined) => (value != null ? formatCurrency(Number(value)) : null)

export default function ItemDetailSheet({ isOpen, onClose, item, onEditClick, onMoveClick }: ItemDetailSheetProps) {
  const { isAdmin } = useAuth()
  if (!item) return null

  const { available, reserved, out } = item.stock
  const onHand = onHandOf(item)
  const q = (n: number) => formatQuantity(n, item.unit)

  // Lo que no está disponible, explicado en una sola línea
  const unavailable = [
    reserved > 0 ? `${q(reserved)} apartados` : '',
    out > 0 ? `${q(out)} fuera` : '',
  ].filter(Boolean)

  const sale = item.kind !== 'consume' ? money(item.salePrice) : null
  const rent = item.kind === 'return' ? money(item.rentPrice) : null
  const cost = isAdmin ? money(item.costPrice) : null
  // Ganancia por unidad: solo con precio de venta y costo, y solo para administradores
  const margin =
    isAdmin && item.salePrice != null && item.costPrice != null ? Number(item.salePrice) - Number(item.costPrice) : null
  const serials = item.hasSerials ? (item.serials ?? []) : []

  return (
    <AppBottomSheet
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      title={item.name}
      description={item.sku ?? undefined}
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
      footer={
        <Button className={cn(TOUCH, 'w-full')} onClick={onMoveClick}>
          <ArrowLeftRight aria-hidden />
          Registrar movimiento
        </Button>
      }
    >
      <div className="space-y-8">
        {item.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- las fotos se sirven desde el API
          <img src={item.photoUrl} alt={item.name} className="max-h-64 w-full rounded-xl border object-contain" />
        )}

        <DetailSummary>
          <Row label="Disponible">
            <p>
              <span className={cn('tabular-nums', (available === 0 || item.lowStock) && 'text-destructive')}>
                {q(available)}
              </span>
            </p>
            {unavailable.length > 0 && (
              <p className="text-sm font-normal text-muted-foreground">{unavailable.join(' · ')}</p>
            )}
            {item.lowStock && item.minStock != null && (
              <p className="text-sm font-normal text-destructive">Conviene resurtir (avisas en {q(item.minStock)})</p>
            )}
          </Row>
          {rent && <Row label="Renta">{rent}</Row>}
          {sale && <Row label="Venta">{sale}</Row>}
        </DetailSummary>

        {item.locations.length > 0 && (
          <DetailSection title="Dónde está">
            <dl className="divide-y rounded-xl border">
              {item.locations.map((loc) => (
                <Row key={loc.locationId ?? 'none'} label={loc.locationName ?? 'Sin ubicación'}>
                  <span className="tabular-nums">{q(loc.quantity)}</span>
                </Row>
              ))}
              {out > 0 && (
                <Row label="Fuera (rentado o prestado)">
                  <span className="tabular-nums">{q(out)}</span>
                </Row>
              )}
            </dl>
            {onHand > 0 && item.locations.length > 1 && (
              <p className="px-1 text-sm text-muted-foreground">En total hay {q(onHand)} en tus ubicaciones.</p>
            )}
          </DetailSection>
        )}

        {cost && (
          <DetailSection title="Costo y ganancia">
            <dl className="divide-y rounded-xl border">
              <Row label="Te cuesta">{cost}</Row>
              {margin != null && (
                <Row label={isCountedUnit(item.unit) ? 'Ganas por cada uno' : `Ganas por cada ${item.unit}`}>
                  <span className={cn(margin < 0 && 'text-destructive')}>{formatCurrency(margin)}</span>
                </Row>
              )}
            </dl>
          </DetailSection>
        )}

        <DetailSection title="Información">
          <dl className="divide-y rounded-xl border">
            <Row label="Qué pasa con él">{ITEM_KIND_LABEL[item.kind]}</Row>
            <Row label="Se cuenta en">{UNITS.find((u) => u.value === item.unit)?.label ?? item.unit}</Row>
            <Row label="Estado">
              <span className={cn(isAlertStatus(item.status) && 'text-destructive')}>
                {ITEM_STATUS_LABEL[item.status] ?? ITEM_STATUS_LABEL.available}
              </span>
            </Row>
            <Row label="Categoría">
              {item.categoryName ?? <span className="font-normal text-muted-foreground">Sin categoría</span>}
            </Row>
            {item.minStock != null && <Row label="Avisar cuando queden">{q(item.minStock)}</Row>}
          </dl>
        </DetailSection>

        {item.hasSerials && serials.length > 0 && (
          <DetailSection title="Números de serie">
            <ul className="divide-y rounded-xl border">
              {serials.map((serial) => (
                <li key={serial.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
                  <span className="truncate font-mono text-[15px]">{serial.serialNumber}</span>
                  <span
                    className={cn(
                      'shrink-0 text-xs',
                      isAlertStatus(serial.status) ? 'text-destructive' : 'text-muted-foreground'
                    )}
                  >
                    {ITEM_STATUS_LABEL[serial.status] ?? ''}
                  </span>
                </li>
              ))}
            </ul>
          </DetailSection>
        )}
      </div>
    </AppBottomSheet>
  )
}
