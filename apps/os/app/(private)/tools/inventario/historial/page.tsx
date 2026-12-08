// app/tools/inventario/historial/page.tsx
// Todo lo que ha pasado en el inventario, para revisar: qué, cuánto, dónde, con quién y
// quién lo anotó. Al tocar un renglón se abre el artículo.
'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { PageHeader } from '@/components/admin/page-header'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LABEL } from '@/components/ui/detail'
import { MovementList } from '@/components/inventario/MovementList'
import { OptionSheet } from '@/components/inventario/OptionSheet'
import { teamApi } from '@/lib/api/team'
import { useAuth } from '@/lib/auth'
import { toLocalDateInput } from '@/lib/display'
import { MOVEMENT_FILTERS } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { InventoryMovementType } from '@/lib/inventario/types'

type Period = 'all' | 'today' | 'week' | 'month' | 'custom'

const PERIODS: readonly { value: Period; label: string }[] = [
  { value: 'all', label: 'Todo' },
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: '7 días' },
  { value: 'month', label: 'Este mes' },
  { value: 'custom', label: 'Elegir fechas' },
]

/** Del día local a instantes exactos, para que "hoy" sea hoy en México y no en UTC. */
function rangeOf(period: Period, from: string, to: string): { startDate?: string; endDate?: string } {
  const startOfDay = (d: Date) => {
    const x = new Date(d)
    x.setHours(0, 0, 0, 0)
    return x
  }
  const endOfDay = (d: Date) => {
    const x = new Date(d)
    x.setHours(23, 59, 59, 999)
    return x
  }
  const now = new Date()
  switch (period) {
    case 'today':
      return { startDate: startOfDay(now).toISOString() }
    case 'week': {
      const d = startOfDay(now)
      d.setDate(d.getDate() - 6)
      return { startDate: d.toISOString() }
    }
    case 'month':
      return { startDate: new Date(now.getFullYear(), now.getMonth(), 1).toISOString() }
    case 'custom': {
      const parse = (value: string) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
      }
      const start = parse(from)
      const end = parse(to)
      return {
        startDate: start ? startOfDay(start).toISOString() : undefined,
        endDate: end ? endOfDay(end).toISOString() : undefined,
      }
    }
    default:
      return {}
  }
}

export default function HistorialPage() {
  const router = useRouter()
  const { isAdmin } = useAuth()
  const [period, setPeriod] = useState<Period>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState(() => toLocalDateInput())
  const [type, setType] = useState<InventoryMovementType | ''>('')
  const [userId, setUserId] = useState('')
  const [picker, setPicker] = useState<'type' | 'user' | null>(null)

  // Quién anotó: solo los administradores ven al equipo
  const teamQuery = useQuery({ queryKey: ['team'], queryFn: () => teamApi.list(), enabled: isAdmin })
  const people = (teamQuery.data ?? []).filter((m) => m.status === 'active')

  const filters = useMemo(
    () => ({
      ...rangeOf(period, from, to),
      type: type || undefined,
      userId: userId || undefined,
    }),
    [period, from, to, type, userId]
  )

  const typeLabel = MOVEMENT_FILTERS.find((t) => t.value === type)?.label
  const person = people.find((p) => p.id === userId)
  const personLabel = person ? person.name || person.email : null

  return (
    <div className="space-y-5 pb-28 sm:pb-8">
      <div className="space-y-2">
        <BackLink href="/tools/inventario" label="Inventario" />
        <PageHeader title="Historial" description="Todo lo que ha pasado en tu inventario y quién lo anotó." />
      </div>

      <section aria-label="Filtros" className="space-y-3">
        <div role="group" aria-label="Cuándo" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0">
          {PERIODS.map((p) => (
            <Button
              key={p.value}
              variant={period === p.value ? 'default' : 'outline'}
              aria-pressed={period === p.value}
              onClick={() => setPeriod(p.value)}
              className="h-10 shrink-0 rounded-full px-4"
            >
              {p.label}
            </Button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="hist-from" className={LABEL}>
                Desde
              </label>
              <Input id="hist-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-12 rounded-xl text-base" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="hist-to" className={LABEL}>
                Hasta
              </label>
              <Input id="hist-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-12 rounded-xl text-base" />
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            className={cn('h-10 rounded-full px-3 text-[15px]', type && 'bg-accent')}
            onClick={() => setPicker('type')}
          >
            {typeLabel ?? 'Qué pasó'}
            <ChevronDown aria-hidden />
          </Button>
          {isAdmin && people.length > 1 && (
            <Button
              variant="ghost"
              className={cn('h-10 rounded-full px-3 text-[15px]', userId && 'bg-accent')}
              onClick={() => setPicker('user')}
            >
              {personLabel ?? 'Quién lo anotó'}
              <ChevronDown aria-hidden />
            </Button>
          )}
        </div>
      </section>

      <MovementList
        filters={filters}
        onSelect={(mov) => router.push(`/tools/inventario?item=${encodeURIComponent(mov.itemId)}`)}
        emptyText={period === 'all' && !type && !userId ? 'Aún no hay movimientos' : 'No hay movimientos con estos filtros'}
      />

      <OptionSheet
        open={picker === 'type'}
        onOpenChange={(open) => !open && setPicker(null)}
        title="Qué pasó"
        value={type}
        options={[{ value: '', label: 'Todo' }, ...MOVEMENT_FILTERS]}
        onChange={(value) => {
          setType(value as InventoryMovementType | '')
          setPicker(null)
        }}
      />
      <OptionSheet
        open={picker === 'user'}
        onOpenChange={(open) => !open && setPicker(null)}
        title="Quién lo anotó"
        value={userId}
        options={[{ value: '', label: 'Todos' }, ...people.map((p) => ({ value: p.id, label: p.name || p.email }))]}
        onChange={(value) => {
          setUserId(value)
          setPicker(null)
        }}
      />
    </div>
  )
}
