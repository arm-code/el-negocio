// components/inventario/modals/MovementFormSheet.tsx
// Registrar lo que pasó con un artículo: llegó, salió, se movió, se contó, o salió y regresó.
'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { inventarioApi } from '@/lib/inventario/api'
import { formatQuantity, isCountedUnit, parseQuantity } from '@/lib/inventario/labels'
import { useAuth } from '@/lib/auth'
import { parseAmount } from '@/lib/display'
import { cn } from '@/lib/utils'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { BarcodeScanner, ScanButton } from '@/components/inventario/BarcodeScanner'
import type {
  CreateInventoryMovementDto,
  InventoryItem,
  InventoryLocation,
  InventoryMovementType,
} from '@/lib/inventario/types'

/* ─── Qué pasó ──────────────────────────────────────────────────────────── */

interface TypeConfig {
  value: InventoryMovementType
  label: string
  question: string
  hint: string
  origin?: string
  destination?: string
  reasonPlaceholder: string
}

const TYPES: Record<InventoryMovementType, TypeConfig> = {
  in: {
    value: 'in',
    label: 'Llegó',
    question: '¿Cuánto llegó?',
    hint: 'Mercancía que compraste o te entregaron.',
    destination: 'A dónde llegó',
    reasonPlaceholder: 'Ej. Compra a proveedor',
  },
  out: {
    value: 'out',
    label: 'Salió',
    question: '¿Cuánto salió?',
    hint: 'Se vendió, se usó, se dañó o se perdió.',
    origin: 'De dónde salió',
    reasonPlaceholder: 'Ej. Venta de mostrador',
  },
  checkout: {
    value: 'checkout',
    label: 'Se rentó o prestó',
    question: '¿Cuánto salió?',
    hint: 'Sale y debe regresar. Queda como "fuera" hasta que regrese.',
    origin: 'De dónde salió',
    reasonPlaceholder: '¿A quién? Ej. Salón 3°B o Juan Pérez',
  },
  checkin: {
    value: 'checkin',
    label: 'Regresó',
    question: '¿Cuánto regresó?',
    hint: 'Lo que estaba rentado o prestado vuelve.',
    destination: 'A dónde regresó',
    reasonPlaceholder: 'Ej. Regresó completo',
  },
  transfer: {
    value: 'transfer',
    label: 'Cambió de lugar',
    question: '¿Cuánto mueves?',
    hint: 'Pasa de una ubicación a otra; el total no cambia.',
    origin: 'De dónde',
    destination: 'A dónde',
    reasonPlaceholder: 'Ej. Se surtió el mostrador',
  },
  adjustment: {
    value: 'adjustment',
    label: 'Conteo',
    question: '¿Cuánto contaste?',
    hint: 'Lo que cuentes reemplaza lo que dice el sistema en ese lugar.',
    origin: 'Dónde contaste',
    reasonPlaceholder: 'Ej. Conteo de fin de mes',
  },
}

/** Por qué salió algo, según qué pasa con el artículo. */
const OUT_REASONS: Record<InventoryItem['kind'], readonly string[]> = {
  sell: ['Se vendió', 'Se dañó o se perdió'],
  consume: ['Se usó', 'Se dañó o se perdió'],
  return: ['Se dañó o se perdió', 'Se vendió'],
}

function typesFor(item: InventoryItem | undefined, locationCount: number): InventoryMovementType[] {
  const list: InventoryMovementType[] = ['in', 'out']
  if (item?.kind === 'return') list.push('checkout', 'checkin')
  if (locationCount >= 2) list.push('transfer')
  list.push('adjustment')
  return list
}

/** Una opción de ubicación; `id` nulo = sin ubicación. */
interface PlaceOption {
  id: string | null
  name: string
  quantity?: number
}

const NONE = '__none__'
const keyOf = (id: string | null) => id ?? NONE

/* ─── Componente ────────────────────────────────────────────────────────── */

interface MovementFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Artículo ya elegido (desde su detalle). */
  item?: InventoryItem | null
}

export default function MovementFormSheet({ open, onOpenChange, item: presetItem }: MovementFormSheetProps) {
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()

  const [itemId, setItemId] = useState<string>('')
  const [type, setType] = useState<InventoryMovementType>('in')
  const [quantity, setQuantity] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [origin, setOrigin] = useState<string | null>(null)
  const [destination, setDestination] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [scannerOpen, setScannerOpen] = useState(false)

  const itemsQuery = useQuery({
    queryKey: ['inventory', 'items', 'for-movements'],
    queryFn: () => inventarioApi.getItems({ limit: 100, sortBy: 'name', sortOrder: 'ASC' }),
    enabled: open && !presetItem,
  })
  const locationsQuery = useQuery({
    queryKey: ['inventory', 'locations'],
    queryFn: () => inventarioApi.getLocations(),
    enabled: open,
  })
  const items = useMemo(() => itemsQuery.data?.items ?? [], [itemsQuery.data])
  const locations: InventoryLocation[] = useMemo(() => locationsQuery.data ?? [], [locationsQuery.data])

  const item = presetItem ?? items.find((i) => i.id === itemId)
  const available = typesFor(item, locations.length)
  const config = TYPES[type]

  // Dónde hay existencias de este artículo (para salir, moverse o contarse)
  const stockPlaces: PlaceOption[] = useMemo(
    () => (item?.locations ?? []).map((l) => ({ id: l.locationId, name: l.locationName ?? 'Sin ubicación', quantity: l.quantity })),
    [item]
  )
  const allPlaces: PlaceOption[] = useMemo(() => {
    const qty = new Map(stockPlaces.map((p) => [keyOf(p.id), p.quantity]))
    const list: PlaceOption[] = locations.map((l) => ({ id: l.id, name: l.name, quantity: qty.get(l.id) }))
    // Existencias de antes de tener ubicaciones
    const loose = stockPlaces.find((p) => p.id === null)
    return loose ? [loose, ...list] : list
  }, [locations, stockPlaces])

  const originOptions = type === 'adjustment' ? allPlaces : stockPlaces
  const destinationOptions = type === 'transfer' ? allPlaces.filter((p) => p.id !== origin) : allPlaces
  const askOrigin = Boolean(config.origin) && originOptions.length > 1
  const askDestination = Boolean(config.destination) && destinationOptions.length > 1

  // Cada vez que se abre: limpio, con el artículo que venga
  useEffect(() => {
    if (!open) return
    setItemId(presetItem?.id ?? '')
    setType('in')
    setQuantity('')
    setUnitCost('')
    setReason('')
    setErrors({})
  }, [open, presetItem])

  // Al cambiar de artículo o de movimiento: las ubicaciones más probables
  useEffect(() => {
    if (!open) return
    if (!available.includes(type)) setType('in')
    setOrigin(originOptions[0]?.id ?? null)
    const mainPlace = stockPlaces[0]?.id ?? null
    const dest =
      destinationOptions.find((p) => p.id === mainPlace && p.id !== null)?.id ?? destinationOptions[0]?.id ?? null
    setDestination(dest)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar artículo, tipo o ubicaciones
  }, [open, item?.id, type, locations.length])

  const createMutation = useMutation({
    mutationFn: (dto: CreateInventoryMovementDto) => inventarioApi.createMovement(dto),
    onSuccess: () => {
      // El movimiento cambia las existencias: se refresca también la lista de artículos
      queryClient.invalidateQueries({ queryKey: ['inventory', 'movements'] })
      queryClient.invalidateQueries({ queryKey: ['inventory', 'items'] })
      toast.success('Movimiento guardado')
      onOpenChange(false)
    },
    onError: (err: unknown) => {
      console.error('[MovementFormSheet] createMovement', err)
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo guardar', { description: message })
    },
  })

  const amount = parseQuantity(quantity)
  const cost = unitCost.trim() ? parseAmount(unitCost) : undefined

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!item) next.itemId = 'Elige un artículo'
    if (!Number.isFinite(amount)) next.quantity = 'Escribe una cantidad, por ejemplo 10 o 1.5'
    else if (type !== 'adjustment' && amount <= 0) next.quantity = 'La cantidad debe ser mayor a 0'
    else if (item && isCountedUnit(item.unit) && !Number.isInteger(amount)) {
      next.quantity = `Se cuenta en ${item.unit}: escribe una cantidad entera`
    }
    if (cost !== undefined && !Number.isFinite(cost)) next.unitCost = 'Escribe un costo, por ejemplo 150 o 150.50'
    setErrors(next)
    if (Object.keys(next).length > 0 || !item) return

    createMutation.mutate({
      itemId: item.id,
      type,
      quantity: amount,
      reason: reason.trim() || undefined,
      ...(config.origin && origin ? { originLocationId: origin } : {}),
      ...(config.destination && destination ? { destinationLocationId: destination } : {}),
      ...(type === 'in' && isAdmin && cost !== undefined ? { unitCost: cost } : {}),
    })
  }

  const unit = item?.unit ?? ''
  const saveLabel =
    Number.isFinite(amount) && amount > 0 && item
      ? `Guardar: ${config.label.toLowerCase()} ${formatQuantity(amount, item.unit)}`
      : 'Guardar movimiento'

  return (
    <AppBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Registrar movimiento"
      description={presetItem?.name}
      footer={
        <Button type="submit" form="movement-form" className={cn(TOUCH, 'w-full')} disabled={createMutation.isPending}>
          {createMutation.isPending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              Guardando…
            </>
          ) : (
            saveLabel
          )}
        </Button>
      }
    >
      <form id="movement-form" noValidate onSubmit={onSubmit} className="space-y-8">
        {/* 1. ¿Cuál artículo? (si no viene elegido) */}
        {!presetItem && (
          <div className="space-y-2">
            <label htmlFor="mov-item" className={LABEL}>
              Artículo
            </label>
            {itemsQuery.isLoading ? (
              <Skeleton className="h-12 w-full rounded-xl" />
            ) : itemsQuery.isError ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3">
                <p className="text-[15px] text-muted-foreground">No se pudieron cargar tus artículos.</p>
                <Button type="button" variant="outline" onClick={() => itemsQuery.refetch()}>
                  Reintentar
                </Button>
              </div>
            ) : items.length === 0 ? (
              <p className="text-[15px] text-muted-foreground">Primero agrega un artículo.</p>
            ) : (
              <div className="flex gap-2">
                <Select value={itemId} onValueChange={setItemId}>
                  <SelectTrigger
                    id="mov-item"
                    aria-invalid={Boolean(errors.itemId)}
                    className={cn('h-12 min-w-0 flex-1 rounded-xl text-base', errors.itemId && 'border-destructive')}
                  >
                    <SelectValue placeholder="Elige un artículo" />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((i) => (
                      <SelectItem key={i.id} value={i.id} className="min-h-11 text-base">
                        {i.name}
                        {i.sku && <span className="ml-1.5 text-sm text-muted-foreground">{i.sku}</span>}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <ScanButton onClick={() => setScannerOpen(true)} label="Elegir con la cámara" />
              </div>
            )}
            {errors.itemId && <p className="text-sm text-destructive">{errors.itemId}</p>}
          </div>
        )}

        {/* 2. ¿Qué pasó? */}
        <section className="space-y-3">
          <div role="group" aria-label="Qué pasó" className="grid grid-cols-2 gap-2">
            {available.map((t) => (
              <Button
                key={t}
                type="button"
                variant={type === t ? 'default' : 'outline'}
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={cn(TOUCH, 'h-auto min-h-12 whitespace-normal px-2 text-base leading-tight')}
              >
                {TYPES[t].label}
              </Button>
            ))}
          </div>
          <p className="text-[15px] text-muted-foreground">{config.hint}</p>
        </section>

        {/* 3. ¿Cuánto? — lo que siempre cambia */}
        <div className="rounded-xl bg-muted/60 px-4 py-4 focus-within:ring-[3px] focus-within:ring-ring/50">
          <label htmlFor="mov-quantity" className={LABEL}>
            {config.question}
          </label>
          <div className="mt-1 flex items-baseline gap-2">
            <input
              id="mov-quantity"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="0"
              maxLength={14}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-invalid={Boolean(errors.quantity)}
              aria-describedby={errors.quantity ? 'mov-quantity-error' : undefined}
              className="w-full min-w-0 bg-transparent text-4xl font-semibold tabular-nums tracking-tight outline-none placeholder:text-muted-foreground/40"
              onKeyDown={(e) => {
                // Enter cierra el teclado para ver lo que sigue; no guarda por accidente
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
            />
            {unit && <span className="shrink-0 text-xl text-muted-foreground">{unit}</span>}
          </div>
          {item && type === 'checkin' && item.stock.out > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">Fuera: {formatQuantity(item.stock.out, item.unit)}</p>
          )}
          {errors.quantity && (
            <p id="mov-quantity-error" className="mt-2 text-sm text-destructive">
              {errors.quantity}
            </p>
          )}
        </div>

        {/* 4. ¿Dónde? Solo cuando hay de dónde escoger */}
        {askOrigin && (
          <PlacePicker
            label={config.origin!}
            options={originOptions}
            value={origin}
            unit={item?.unit}
            onChange={setOrigin}
          />
        )}
        {askDestination && (
          <PlacePicker
            label={config.destination!}
            options={destinationOptions}
            value={destination}
            onChange={setDestination}
          />
        )}
        {locationsQuery.isLoading && (config.origin || config.destination) && (
          <div className="flex gap-2" aria-busy="true" aria-label="Cargando ubicaciones">
            <Skeleton className="h-12 w-28 rounded-xl" />
            <Skeleton className="h-12 w-28 rounded-xl" />
          </div>
        )}

        {/* 5. Costo de lo que llegó: solo administradores */}
        {type === 'in' && isAdmin && (
          <div className="space-y-2">
            <label htmlFor="mov-cost" className={LABEL}>
              Costo por {unit || 'unidad'} <span className="font-normal">(opcional)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base text-muted-foreground" aria-hidden>
                $
              </span>
              <Input
                id="mov-cost"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder={item?.costPrice != null ? String(item.costPrice) : '0'}
                maxLength={13}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                aria-invalid={Boolean(errors.unitCost)}
                className={cn('h-12 rounded-xl pl-8 text-base tabular-nums', errors.unitCost && 'border-destructive')}
              />
            </div>
            {errors.unitCost && <p className="text-sm text-destructive">{errors.unitCost}</p>}
          </div>
        )}

        {/* 6. Por qué — opcional, al final */}
        <section className="space-y-3">
          <label htmlFor="mov-reason" className={LABEL}>
            {type === 'checkout' ? 'A quién' : 'Nota'} <span className="font-normal">(opcional)</span>
          </label>
          {type === 'out' && item && (
            <div role="group" aria-label="Por qué salió" className="flex flex-wrap gap-2">
              {OUT_REASONS[item.kind].map((r) => (
                <Button
                  key={r}
                  type="button"
                  variant={reason === r ? 'default' : 'outline'}
                  aria-pressed={reason === r}
                  onClick={() => setReason(reason === r ? '' : r)}
                  className={cn(TOUCH, 'px-4')}
                >
                  {r}
                </Button>
              ))}
            </div>
          )}
          <Input
            id="mov-reason"
            autoComplete="off"
            maxLength={255}
            placeholder={config.reasonPlaceholder}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-12 rounded-xl text-base"
          />
        </section>
      </form>

      <BarcodeScanner
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        title="Elegir artículo"
        onDetected={(code) => {
          setScannerOpen(false)
          const found = items.find((i) => i.sku?.toUpperCase() === code.toUpperCase())
          if (found) setItemId(found.id)
          else toast.error(`No tienes un artículo con el código ${code}`)
        }}
      />
    </AppBottomSheet>
  )
}

/* ─── Subcomponentes ────────────────────────────────────────────────────── */

function PlacePicker({
  label,
  options,
  value,
  unit,
  onChange,
}: {
  label: string
  options: PlaceOption[]
  value: string | null
  /** Con unidad se muestra cuánto hay en cada lugar. */
  unit?: InventoryItem['unit']
  onChange: (id: string | null) => void
}) {
  return (
    <section className="space-y-3">
      <h3 className={LABEL}>{label}</h3>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Button
            key={keyOf(o.id)}
            type="button"
            variant={value === o.id ? 'default' : 'outline'}
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={cn(TOUCH, 'h-auto min-h-12 flex-col gap-0 px-4 py-1.5')}
          >
            <span className="truncate">{o.name}</span>
            {unit && o.quantity != null && (
              <span className="text-xs font-normal opacity-80">{formatQuantity(o.quantity, unit)}</span>
            )}
          </Button>
        ))}
      </div>
    </section>
  )
}
