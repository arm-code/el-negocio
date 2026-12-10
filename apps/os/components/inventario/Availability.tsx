// Cuántos quedan libres de lo que sale y regresa, en el artículo. Se calcula de las rentas, que guardan cuándo salen y cuándo regresan.
'use client'

import { useState, type ChangeEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { inventarioApi } from '@/lib/inventario/api'
import { dayLabel, formatQuantity, localDate, rangeLabel } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { AvailabilityBooking, InventoryUnit } from '@/lib/inventario/types'

/** "Boda Pérez 60 · Juan 3, no ha regresado". */
function whoHasThem(bookings: AvailabilityBooking[], unit: InventoryUnit, max = 3): string {
  const shown = bookings.slice(0, max).map((b) => {
    return `${b.party} ${formatQuantity(b.quantity, unit)}${b.overdue ? ', no ha regresado' : ''}`
  })
  const rest = bookings.length - max
  return shown.join(' · ') + (rest > 0 ? ` y ${rest} más` : '')
}

const covers = (b: AvailabilityBooking, day: string) => b.from <= day && (b.to == null || day <= b.to)

/** En el artículo: libres los próximos 7 días, y otra fecha si hace falta. */
export function AvailabilityStrip({ itemId, unit }: { itemId: string; unit: InventoryUnit }) {
  const from = localDate(0)
  const to = localDate(6)
  const [selected, setSelected] = useState<string | null>(null)
  const [other, setOther] = useState('')

  const week = useQuery({
    queryKey: ['inventory', 'availability', itemId, from, to, null],
    queryFn: () => inventarioApi.getAvailability({ itemIds: [itemId], from, to }),
  })
  const otherQuery = useQuery({
    queryKey: ['inventory', 'availability', itemId, other, other, null],
    queryFn: () => inventarioApi.getAvailability({ itemIds: [itemId], from: other }),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(other),
  })

  if (week.isLoading) return <Skeleton className="h-20 w-full rounded-xl" />
  const a = week.data?.[0]
  if (!a) return null

  // El día elegido: de la semana o de "otra fecha"
  const day = other && otherQuery.data?.[0] ? other : selected
  const source = other && otherQuery.data?.[0] ? otherQuery.data[0] : a
  const dayFree = day ? source.days.find((d) => d.date === day)?.free : undefined
  const dayBookings = day ? source.bookings.filter((b) => covers(b, day)) : []

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Libres por día" className="grid grid-cols-7 gap-1">
        {a.days.map((d) => {
          const low = d.free === 0
          const tight = !low && d.free < a.total
          return (
            <button
              key={d.date}
              type="button"
              aria-pressed={selected === d.date && !other}
              aria-label={`${dayLabel(d.date)}: ${formatQuantity(d.free, unit)} libres`}
              onClick={() => {
                setOther('')
                setSelected(selected === d.date ? null : d.date)
              }}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center rounded-lg border px-0.5 text-center transition-colors',
                selected === d.date && !other ? 'border-primary bg-primary/5' : 'hover:bg-muted'
              )}
            >
              <span className="text-[11px] text-muted-foreground">{dayLabel(d.date).split(' ')[0]}</span>
              <span
                className={cn(
                  'text-sm font-semibold tabular-nums',
                  low ? 'text-destructive' : tight ? 'text-amber-700 dark:text-amber-400' : ''
                )}
              >
                {d.free.toLocaleString('es-MX', { maximumFractionDigits: 3 })}
              </span>
            </button>
          )
        })}
      </div>

      <label className="flex items-center gap-3 text-sm text-muted-foreground">
        Otra fecha
        <Input
          type="date"
          value={other}
          min={from}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setOther(e.target.value)}
          className="h-10 w-auto"
        />
      </label>

      {day && dayFree !== undefined && (
        <div className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <p>
            <span className="font-medium">
              Libres {rangeLabel(day, day)}: {formatQuantity(dayFree, unit)} de {source.total}.
            </span>
          </p>
          {dayBookings.length > 0 ? (
            <p className="text-muted-foreground">Las tienen: {whoHasThem(dayBookings, unit, 6)}</p>
          ) : (
            <p className="text-muted-foreground">Nadie las tiene ese día.</p>
          )}
        </div>
      )}
    </div>
  )
}
