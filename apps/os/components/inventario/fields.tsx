// components/inventario/fields.tsx
// Piezas que comparten las hojas de inventario: la cantidad en grande y los lugares.
'use client'

import { Button } from '@/components/ui/button'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { formatQuantity } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { InventoryUnit } from '@/lib/inventario/types'

/** La cantidad: lo único que siempre cambia, en grande. */
export function QuantityField({
  id,
  label,
  value,
  onChange,
  unit,
  hint,
  error,
  autoFocus,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  unit?: string | null
  hint?: React.ReactNode
  error?: string
  autoFocus?: boolean
}) {
  return (
    <div className="rounded-xl bg-muted/60 px-4 py-4 focus-within:ring-[3px] focus-within:ring-ring/50">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="mt-1 flex items-baseline gap-2">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0"
          maxLength={14}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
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
      {hint && <div className="mt-2 text-sm text-muted-foreground">{hint}</div>}
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** Un lugar para escoger; `id` nulo = sin lugar. */
export interface PlaceOption {
  id: string | null
  name: string
  quantity?: number
}

export const placeKey = (id: string | null) => id ?? '__none__'

/** Lugares como botones grandes; con unidad muestra cuánto hay en cada uno. */
export function PlacePicker({
  label,
  options,
  value,
  unit,
  onChange,
}: {
  label: string
  options: PlaceOption[]
  value: string | null
  unit?: InventoryUnit
  onChange: (id: string | null) => void
}) {
  return (
    <section className="space-y-3">
      <h3 className={LABEL}>{label}</h3>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Button
            key={placeKey(o.id)}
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

/** Opciones como botones que se prenden y apagan (motivos, atajos de fecha). */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          variant={value === o.value ? 'default' : 'outline'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(TOUCH, 'px-4')}
        >
          {o.label}
        </Button>
      ))}
    </div>
  )
}
