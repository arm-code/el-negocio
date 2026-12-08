// components/inventario/modals/ItemActionSheet.tsx
// Una hoja por acción sobre un artículo: llegó, se vendió o se usó, corregir la cantidad,
// cambiar de lugar, prestar o rentar, y regresó. Una pregunta principal por hoja.
'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { inventarioApi } from '@/lib/inventario/api'
import { dueLabel, formatQuantity, isCountedUnit, parseQuantity } from '@/lib/inventario/labels'
import { useAuth } from '@/lib/auth'
import { parseAmount, toLocalDateInput } from '@/lib/display'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { cn } from '@/lib/utils'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { ChoiceChips, PlacePicker, QuantityField, type PlaceOption } from '@/components/inventario/fields'
import type { InventoryItem, InventoryLoan, InventoryLocation } from '@/lib/inventario/types'

export type ItemAction = 'in' | 'out' | 'adjust' | 'transfer' | 'lend' | 'return'

/** El nombre de cada acción, según qué pasa con el artículo. */
export function actionLabel(action: ItemAction, item: Pick<InventoryItem, 'kind'>): string {
  switch (action) {
    case 'in':
      return item.kind === 'return' ? 'Llegaron más' : 'Llegó'
    case 'out':
      return item.kind === 'consume' ? 'Se usó' : 'Se vendió'
    case 'adjust':
      return 'Corregir cantidad'
    case 'transfer':
      return 'Cambiar de lugar'
    case 'lend':
      return 'Prestar o rentar'
    case 'return':
      return 'Regresó'
  }
}

const ADJUST_REASONS = [
  { value: 'Lo conté', label: 'Lo conté' },
  { value: 'Se dañó', label: 'Se dañó' },
  { value: 'Se perdió', label: 'Se perdió' },
  { value: 'Me equivoqué al anotar', label: 'Me equivoqué al anotar' },
] as const

type DueChoice = 'none' | 'today' | 'tomorrow' | 'monday' | 'custom'
const DUE_CHOICES: readonly { value: DueChoice; label: string }[] = [
  { value: 'none', label: 'Sin fecha' },
  { value: 'today', label: 'Hoy' },
  { value: 'tomorrow', label: 'Mañana' },
  { value: 'monday', label: 'El lunes' },
  { value: 'custom', label: 'Otra fecha' },
]

function dueDateOf(choice: DueChoice, custom: string): string | undefined {
  const d = new Date()
  switch (choice) {
    case 'today':
      return toLocalDateInput(d)
    case 'tomorrow':
      d.setDate(d.getDate() + 1)
      return toLocalDateInput(d)
    case 'monday':
      // El próximo lunes (si hoy es lunes, el de la otra semana)
      d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7))
      return toLocalDateInput(d)
    case 'custom':
      return custom || undefined
    default:
      return undefined
  }
}

const errorText = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'

interface ItemActionSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: InventoryItem | null
  action: ItemAction
  /** Para "Regresó": el préstamo ya elegido. */
  loan?: InventoryLoan | null
  locations: InventoryLocation[]
  /** Después de guardar (por ejemplo, para volver al detalle). */
  onDone?: () => void
}

export default function ItemActionSheet({
  open,
  onOpenChange,
  item,
  action,
  loan: presetLoan,
  locations,
  onDone,
}: ItemActionSheetProps) {
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()

  const [quantity, setQuantity] = useState('')
  const [place, setPlace] = useState<string | null>(null)
  const [toPlace, setToPlace] = useState<string | null>(null)
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState<string>(ADJUST_REASONS[0].value)
  const [party, setParty] = useState('')
  const [due, setDue] = useState<DueChoice>('none')
  const [customDue, setCustomDue] = useState('')
  const [loanId, setLoanId] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const [lost, setLost] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  // Lo que tiene fuera este artículo, para "Regresó"
  const loansQuery = useQuery({
    queryKey: ['inventory', 'loans', 'item', item?.id],
    queryFn: () => inventarioApi.getLoans({ itemId: item!.id, limit: 100 }),
    enabled: open && action === 'return' && Boolean(item),
  })
  const openLoans = useMemo(() => loansQuery.data?.items ?? [], [loansQuery.data])
  const loan = openLoans.find((l) => l.id === loanId) ?? (presetLoan?.id === loanId ? presetLoan : null)

  // Nombres ya usados, para no escribir dos veces "Maestra Ana"
  const partySearch = useDebouncedValue(party.trim(), 250)
  const partiesQuery = useQuery({
    queryKey: ['inventory', 'loans', 'parties', partySearch],
    queryFn: () => inventarioApi.getParties(partySearch || undefined),
    enabled: open && action === 'lend',
    staleTime: 30_000,
  })
  const suggestions = (partiesQuery.data ?? [])
    .filter((p) => p.toLowerCase() !== party.trim().toLowerCase())
    .slice(0, 5)

  // Lugares: donde hay de este artículo (para sacar) y todos (para meter o contar)
  const stockPlaces: PlaceOption[] = useMemo(
    () =>
      (item?.locations ?? [])
        .filter((l) => l.quantity > 0)
        .sort((a, b) => b.quantity - a.quantity)
        .map((l) => ({ id: l.locationId, name: l.locationName ?? 'Sin lugar', quantity: l.quantity })),
    [item]
  )
  const allPlaces: PlaceOption[] = useMemo(() => {
    const qty = new Map((item?.locations ?? []).map((l) => [l.locationId, l.quantity]))
    const list: PlaceOption[] = locations.map((l) => ({ id: l.id, name: l.name, quantity: qty.get(l.id) ?? 0 }))
    // Existencias de antes de tener lugares
    const loose = item?.locations.find((l) => l.locationId === null)
    return loose ? [{ id: null, name: 'Sin lugar', quantity: loose.quantity }, ...list] : list
  }, [locations, item])

  const takesFrom = action === 'out' || action === 'lend' || action === 'transfer'
  const placeOptions = takesFrom ? stockPlaces : allPlaces
  const toOptions = allPlaces.filter((p) => p.id !== place)

  // Cada vez que se abre: limpio y con los lugares más probables
  useEffect(() => {
    if (!open || !item) return
    setQuantity('')
    setCost('')
    setNote('')
    setReason(ADJUST_REASONS[0].value)
    setParty('')
    setDue('none')
    setCustomDue('')
    setMissing(false)
    setLost('')
    setErrors({})
    setLoanId(presetLoan?.id ?? null)
    const fullest = stockPlaces[0]?.id ?? allPlaces[0]?.id ?? null
    setPlace(fullest)
    setToPlace(allPlaces.find((p) => p.id !== fullest)?.id ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir
  }, [open, item?.id, action])

  // "Regresó": si solo hay un préstamo se elige solo; la cantidad, todo lo pendiente
  useEffect(() => {
    if (!open || action !== 'return') return
    if (!loanId && openLoans.length === 1) setLoanId(openLoans[0].id)
  }, [open, action, loanId, openLoans])
  useEffect(() => {
    if (!loan) return
    setQuantity(String(loan.pending))
    const back = allPlaces.find((p) => p.id === loan.locationId)?.id ?? allPlaces[0]?.id ?? null
    setPlace(back)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- al cambiar de préstamo
  }, [loan?.id])

  const mutation = useMutation({
    mutationFn: async () => {
      if (!item) return
      const amount = parseQuantity(quantity)
      const text = note.trim() || undefined
      switch (action) {
        case 'in':
          return inventarioApi.createMovement({
            itemId: item.id,
            type: 'in',
            quantity: amount,
            ...(place ? { destinationLocationId: place } : {}),
            ...(isAdmin && cost.trim() ? { unitCost: parseAmount(cost) } : {}),
            reason: text,
          })
        case 'out':
          return inventarioApi.createMovement({
            itemId: item.id,
            type: 'out',
            quantity: amount,
            ...(place ? { originLocationId: place } : {}),
            reason: text ?? actionLabel('out', item),
          })
        case 'adjust':
          return inventarioApi.createMovement({
            itemId: item.id,
            type: 'adjustment',
            quantity: amount,
            ...(place ? { originLocationId: place } : {}),
            reason: [reason, text].filter(Boolean).join(' · '),
          })
        case 'transfer':
          return inventarioApi.createMovement({
            itemId: item.id,
            type: 'transfer',
            quantity: amount,
            ...(place ? { originLocationId: place } : {}),
            ...(toPlace ? { destinationLocationId: toPlace } : {}),
            reason: text,
          })
        case 'lend':
          return inventarioApi.createLoan({
            itemId: item.id,
            quantity: amount,
            party: party.trim(),
            dueDate: dueDateOf(due, customDue),
            ...(place ? { locationId: place } : {}),
            note: text,
          })
        case 'return':
          return inventarioApi.returnLoan(loanId!, {
            returned: Number.isFinite(amount) ? amount : 0,
            lost: missing ? parseQuantity(lost) || 0 : 0,
            ...(place ? { locationId: place } : {}),
            note: text,
          })
      }
    },
    onSuccess: () => {
      // Cambian existencias, préstamos, resumen e historial
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(action === 'lend' ? 'Préstamo anotado' : action === 'return' ? 'Regreso anotado' : 'Listo, quedó anotado')
      onOpenChange(false)
      onDone?.()
    },
    onError: (err: unknown) => {
      toast.error('No se pudo guardar', { description: errorText(err) })
    },
  })

  if (!item) return null
  const unit = item.unit
  const q = (n: number) => formatQuantity(n, unit)
  const amount = parseQuantity(quantity)
  const placeName = allPlaces.find((p) => p.id === place)?.name
  const placeQty = allPlaces.find((p) => p.id === place)?.quantity ?? 0

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    const counted = isCountedUnit(unit)
    const checkAmount = (value: number, field: string, allowZero = false) => {
      if (!Number.isFinite(value)) next[field] = 'Escribe una cantidad, por ejemplo 10 o 1.5'
      else if (allowZero ? value < 0 : value <= 0) next[field] = 'La cantidad debe ser mayor a 0'
      else if (counted && !Number.isInteger(value)) next[field] = `Se cuenta en ${unit}: escribe una cantidad entera`
    }

    if (action === 'return') {
      if (!loanId) next.loan = 'Elige qué préstamo regresó'
      const lostAmount = missing ? parseQuantity(lost) : 0
      const back = Number.isFinite(amount) ? amount : NaN
      if (quantity.trim()) checkAmount(back, 'quantity', true)
      if (missing) checkAmount(lostAmount, 'lost')
      if (!next.quantity && !next.lost && (back || 0) + (lostAmount || 0) <= 0) {
        next.quantity = 'Escribe cuántos regresaron'
      }
    } else {
      checkAmount(amount, 'quantity', action === 'adjust')
    }
    if (action === 'lend' && !party.trim()) next.party = 'Escribe a quién se lo das'
    if (action === 'lend' && due === 'custom' && !customDue) next.due = 'Elige la fecha'
    if (action === 'in' && cost.trim() && !Number.isFinite(parseAmount(cost))) {
      next.cost = 'Escribe un costo, por ejemplo 150 o 150.50'
    }
    if (action === 'transfer' && place === toPlace) next.toPlace = 'Elige otro lugar'
    setErrors(next)
    if (Object.keys(next).length === 0) mutation.mutate()
  }

  const title = actionLabel(action, item)
  const question: Record<ItemAction, string> = {
    in: '¿Cuántos llegaron?',
    out: item.kind === 'consume' ? '¿Cuántos se usaron?' : '¿Cuántos se vendieron?',
    adjust: '¿Cuántos hay en realidad?',
    transfer: '¿Cuántos cambias de lugar?',
    lend: '¿Cuántos salen?',
    return: '¿Cuántos regresaron?',
  }
  const askPlace = placeOptions.length > 1

  // Lo que dice el sistema contra lo que se contó
  const diff = action === 'adjust' && Number.isFinite(amount) ? amount - placeQty : null

  const saveLabel = mutation.isPending ? null : Number.isFinite(amount) && amount > 0 ? `Guardar: ${q(amount)}` : 'Guardar'

  return (
    <AppBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={item.name}
      footer={
        <Button type="submit" form="item-action-form" className={cn(TOUCH, 'w-full')} disabled={mutation.isPending}>
          {mutation.isPending ? (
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
      <form id="item-action-form" noValidate onSubmit={onSubmit} className="space-y-8">
        {/* Regresó: de qué préstamo, si hay más de uno */}
        {action === 'return' && (
          <section className="space-y-3">
            {loansQuery.isLoading ? (
              <Skeleton className="h-16 w-full rounded-xl" />
            ) : openLoans.length === 0 && !presetLoan ? (
              <p className="text-[15px] text-muted-foreground">No hay nada fuera de este artículo.</p>
            ) : openLoans.length > 1 ? (
              <>
                <h3 className={LABEL}>¿Quién lo regresó?</h3>
                <div role="radiogroup" aria-label="Quién lo regresó" className="space-y-2">
                  {openLoans.map((l) => (
                    <Button
                      key={l.id}
                      type="button"
                      role="radio"
                      aria-checked={loanId === l.id}
                      variant={loanId === l.id ? 'default' : 'outline'}
                      onClick={() => setLoanId(l.id)}
                      className="h-auto min-h-14 w-full justify-between gap-3 rounded-xl px-4 py-2 text-left"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium">{l.party}</span>
                        {dueLabel(l.dueDate, l.overdue) && (
                          <span className={cn('block text-xs font-normal', l.overdue && loanId !== l.id && 'text-destructive')}>
                            {dueLabel(l.dueDate, l.overdue)}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums">{q(l.pending)}</span>
                    </Button>
                  ))}
                </div>
              </>
            ) : loan ? (
              <p className="text-[15px]">
                <span className="font-medium">{loan.party}</span>{' '}
                <span className="text-muted-foreground">tiene {q(loan.pending)}</span>
              </p>
            ) : null}
            {errors.loan && <p className="text-sm text-destructive">{errors.loan}</p>}
          </section>
        )}

        {/* Corregir: el lugar va antes, para ver qué dice el sistema */}
        {action === 'adjust' && askPlace && (
          <PlacePicker label="¿Dónde contaste?" options={allPlaces} value={place} unit={unit} onChange={setPlace} />
        )}

        <QuantityField
          id="action-quantity"
          label={question[action]}
          value={quantity}
          onChange={setQuantity}
          unit={unit}
          error={errors.quantity}
          hint={
            action === 'adjust' ? (
              <>
                El sistema dice {q(placeQty)}
                {placeName && allPlaces.length > 1 ? ` en ${placeName}` : ''}.
                {diff != null && diff !== 0 && (
                  <span className={cn('ml-1 font-medium', diff > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>
                    {diff > 0 ? `+${q(diff)}` : `−${q(-diff)}`}
                  </span>
                )}
              </>
            ) : takesFrom && !askPlace && stockPlaces[0] ? (
              `Hay ${q(stockPlaces[0].quantity ?? 0)}`
            ) : undefined
          }
        />

        {/* Corregir: por qué */}
        {action === 'adjust' && (
          <section className="space-y-3">
            <h3 className={LABEL}>¿Por qué?</h3>
            <ChoiceChips label="Por qué" options={ADJUST_REASONS} value={reason} onChange={setReason} />
          </section>
        )}

        {/* Prestar o rentar: a quién y para cuándo */}
        {action === 'lend' && (
          <>
            <div className="space-y-2">
              <label htmlFor="action-party" className={LABEL}>
                ¿A quién?
              </label>
              <Input
                id="action-party"
                autoComplete="off"
                maxLength={150}
                placeholder="Ej. Maestra Ana, Salón 3°B o Juan Pérez"
                value={party}
                onChange={(e) => setParty(e.target.value)}
                aria-invalid={Boolean(errors.party)}
                className={cn('h-12 rounded-xl text-base', errors.party && 'border-destructive')}
              />
              {suggestions.length > 0 && (
                <div role="group" aria-label="Nombres que ya usaste" className="flex flex-wrap gap-2 pt-1">
                  {suggestions.map((s) => (
                    <Button key={s} type="button" variant="secondary" onClick={() => setParty(s)} className="h-10 rounded-full px-4">
                      {s}
                    </Button>
                  ))}
                </div>
              )}
              {errors.party && <p className="text-sm text-destructive">{errors.party}</p>}
            </div>

            <section className="space-y-3">
              <h3 className={LABEL}>
                ¿Para cuándo regresa? <span className="font-normal">(opcional)</span>
              </h3>
              <ChoiceChips label="Para cuándo regresa" options={DUE_CHOICES} value={due} onChange={setDue} />
              {due === 'custom' && (
                <Input
                  type="date"
                  aria-label="Fecha de regreso"
                  value={customDue}
                  min={toLocalDateInput()}
                  onChange={(e) => setCustomDue(e.target.value)}
                  className={cn('h-12 rounded-xl text-base', errors.due && 'border-destructive')}
                />
              )}
              {errors.due && <p className="text-sm text-destructive">{errors.due}</p>}
            </section>
          </>
        )}

        {/* Regresó: lo que faltó o regresó dañado */}
        {action === 'return' && loan && (
          <section className="space-y-3">
            <label htmlFor="action-missing" className="flex min-h-12 cursor-pointer items-center gap-3 text-base">
              <Checkbox id="action-missing" checked={missing} onCheckedChange={(c) => setMissing(c === true)} />
              Faltó algo o regresó dañado
            </label>
            {missing && (
              <div className="space-y-2">
                <label htmlFor="action-lost" className={LABEL}>
                  ¿Cuántos? Dejan de contarse en tu inventario.
                </label>
                <div className="relative">
                  <Input
                    id="action-lost"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    maxLength={14}
                    value={lost}
                    onChange={(e) => setLost(e.target.value)}
                    aria-invalid={Boolean(errors.lost)}
                    className={cn('h-12 rounded-xl pr-14 text-base tabular-nums', errors.lost && 'border-destructive')}
                  />
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base text-muted-foreground">
                    {unit}
                  </span>
                </div>
                {errors.lost && <p className="text-sm text-destructive">{errors.lost}</p>}
              </div>
            )}
          </section>
        )}

        {/* Lugares: solo si hay de dónde escoger */}
        {action !== 'adjust' && askPlace && (
          <PlacePicker
            label={
              action === 'in' ? '¿A qué lugar llegó?' : action === 'return' ? '¿A dónde regresa?' : action === 'transfer' ? '¿De dónde?' : '¿De qué lugar sale?'
            }
            options={placeOptions}
            value={place}
            unit={takesFrom ? unit : undefined}
            onChange={(id) => {
              setPlace(id)
              if (toPlace === id) setToPlace(allPlaces.find((p) => p.id !== id)?.id ?? null)
            }}
          />
        )}
        {action === 'transfer' && toOptions.length > 0 && (
          <>
            <PlacePicker label="¿A dónde?" options={toOptions} value={toPlace} onChange={setToPlace} />
            {errors.toPlace && <p className="text-sm text-destructive">{errors.toPlace}</p>}
          </>
        )}

        {/* Llegó: lo que costó, solo administradores */}
        {action === 'in' && isAdmin && (
          <div className="space-y-2">
            <label htmlFor="action-cost" className={LABEL}>
              Lo que te costó cada {unit} <span className="font-normal">(opcional)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base text-muted-foreground" aria-hidden>
                $
              </span>
              <Input
                id="action-cost"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder={item.costPrice != null ? String(item.costPrice) : '0'}
                maxLength={13}
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                aria-invalid={Boolean(errors.cost)}
                className={cn('h-12 rounded-xl pl-8 text-base tabular-nums', errors.cost && 'border-destructive')}
              />
            </div>
            {errors.cost && <p className="text-sm text-destructive">{errors.cost}</p>}
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="action-note" className={LABEL}>
            Nota <span className="font-normal">(opcional)</span>
          </label>
          <Input
            id="action-note"
            autoComplete="off"
            maxLength={255}
            placeholder={action === 'lend' ? 'Ej. Para la kermés' : action === 'in' ? 'Ej. Compra a proveedor' : ''}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-12 rounded-xl text-base"
          />
        </div>
      </form>
    </AppBottomSheet>
  )
}
