// app/tools/inventario/contar/page.tsx
// Modo conteo: se escoge qué contar, se cuenta con el celular y al final se ve solo lo que
// no cuadra. Lo que no se cuenta no se toca. El conteo a medias se guarda en el celular.
'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, Loader2, Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/admin/page-header'
import { ActionBar } from '@/components/inventario/ActionBar'
import { ChoiceChips } from '@/components/inventario/fields'
import { ItemPicker } from '@/components/inventario/ItemPicker'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { inventarioApi } from '@/lib/inventario/api'
import { formatQuantity, isCountedUnit, parseQuantity } from '@/lib/inventario/labels'
import { DRAFT_KEYS, rowKey, useDraft } from '@/lib/inventario/stock-take'
import type { CountLine, CountRow, InventoryItem } from '@/lib/inventario/types'
import { cn } from '@/lib/utils'

type Scope = 'all' | 'review' | 'category' | 'location'
type Show = 'pending' | 'done' | 'all'

interface CountDraft {
  phase: 'counting' | 'review'
  label: string
  rows: CountRow[]
  counted: Record<string, string>
}

const PAGE = 100
/** Lo que el API acepta en una sola vez. */
const CHUNK = 2000

const placeName = (row: CountRow) => row.locationName ?? 'Sin lugar'

function countedValue(row: CountRow, raw: string | undefined): number | null | 'invalid' {
  if (raw === undefined || raw.trim() === '') return null
  const n = parseQuantity(raw)
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  if (isCountedUnit(row.unit) && !Number.isInteger(n)) return 'invalid'
  return n
}

export default function ContarPage() {
  const [draft, setDraft, { loaded, reset }] = useDraft<CountDraft | null>(DRAFT_KEYS.count, null)

  return (
    <div className="space-y-5 pb-44 md:pb-8">
      <div className="space-y-2">
        <BackLink href="/tools/inventario" label="Inventario" />
        <PageHeader
          title="Contar"
          description={draft ? `Contando: ${draft.label}` : 'Cuenta lo que hay y corrige todo al final.'}
        />
      </div>
      {!loaded ? null : !draft ? (
        <ChooseScope onStart={setDraft} />
      ) : draft.phase === 'counting' ? (
        <Counting draft={draft} setDraft={setDraft} onCancel={reset} />
      ) : (
        <Review draft={draft} setDraft={setDraft} onDone={reset} />
      )}
    </div>
  )
}

// ─── 1. Qué contar ───────────────────────────────────────────────────────────

function ChooseScope({ onStart }: { onStart: (draft: CountDraft) => void }) {
  const [scope, setScope] = useState<Scope>('all')
  const [targetId, setTargetId] = useState('')
  const summary = useQuery({ queryKey: ['inventory', 'summary'], queryFn: inventarioApi.getSummary })
  const categories = useQuery({ queryKey: ['inventory', 'categories'], queryFn: inventarioApi.getCategories })
  const locations = useQuery({ queryKey: ['inventory', 'locations'], queryFn: inventarioApi.getLocations })

  const options = [
    { value: 'all' as const, label: 'Todo' },
    ...(summary.data?.review ? [{ value: 'review' as const, label: `Por contar (${summary.data.review})` }] : []),
    { value: 'category' as const, label: 'Una categoría' },
    { value: 'location' as const, label: 'Un lugar' },
  ]
  const list = scope === 'category' ? categories.data : scope === 'location' ? locations.data : undefined

  const start = useMutation({
    mutationFn: () =>
      inventarioApi.getCountSheet({
        review: scope === 'review' || undefined,
        categoryId: scope === 'category' ? targetId : undefined,
        locationId: scope === 'location' ? targetId : undefined,
      }),
    onSuccess: (rows) => {
      const name = list?.find((x) => x.id === targetId)?.name
      const label = scope === 'all' ? 'todo' : scope === 'review' ? 'por contar' : (name ?? '')
      if (rows.length === 0 && scope !== 'location') {
        toast.info('No hay artículos que contar ahí.')
        return
      }
      onStart({ phase: 'counting', label, rows, counted: {} })
    },
    onError: () => toast.error('No se pudo preparar el conteo. Intenta otra vez.'),
  })

  const needsTarget = scope === 'category' || scope === 'location'

  return (
    <Card className="space-y-5 p-4">
      <section className="space-y-3">
        <h2 className={LABEL}>¿Qué vas a contar?</h2>
        <ChoiceChips
          label="Qué contar"
          options={options}
          value={scope}
          onChange={(v) => {
            setScope(v)
            setTargetId('')
          }}
        />
      </section>
      {needsTarget && (
        <label className="block space-y-1">
          <span className={LABEL}>{scope === 'category' ? 'Categoría' : 'Lugar'}</span>
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="h-12 w-full rounded-xl border bg-background px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <option value="">Escoge…</option>
            {(list ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="text-sm text-muted-foreground">
        Lo que no cuentes no se toca. De lo que se renta, cuenta solo lo que está aquí: lo que está fuera no cambia.
      </p>
      <Button
        className={cn(TOUCH, 'w-full')}
        disabled={start.isPending || (needsTarget && !targetId)}
        onClick={() => start.mutate()}
      >
        {start.isPending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ClipboardCheck className="size-5" aria-hidden />}
        Empezar a contar
      </Button>
    </Card>
  )
}

// ─── 2. Contando ─────────────────────────────────────────────────────────────

function Counting({
  draft,
  setDraft,
  onCancel,
}: {
  draft: CountDraft
  setDraft: (update: (d: CountDraft | null) => CountDraft | null) => void
  onCancel: () => void
}) {
  const [show, setShow] = useState<Show>('pending')
  const [limit, setLimit] = useState(PAGE)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [highlight, setHighlight] = useState<string | null>(null)
  const inputs = useRef(new Map<string, HTMLInputElement>())

  const done = draft.rows.filter((r) => countedValue(r, draft.counted[rowKey(r)]) !== null).length
  const visible = useMemo(() => {
    const isDone = (r: CountRow) => (draft.counted[rowKey(r)] ?? '').trim() !== ''
    return draft.rows.filter((r) => (show === 'all' ? true : show === 'done' ? isDone(r) : !isDone(r)))
  }, [draft.rows, draft.counted, show])

  const setCounted = (key: string, value: string) =>
    setDraft((d) => (d ? { ...d, counted: { ...d.counted, [key]: value } } : d))

  const bump = (row: CountRow, by: number) => {
    const key = rowKey(row)
    const current = parseQuantity(draft.counted[key] ?? '0')
    setCounted(key, String(Math.max(0, (Number.isFinite(current) ? current : 0) + by)))
  }

  const focusRow = (key: string) => {
    setShow('all')
    setLimit(Number.MAX_SAFE_INTEGER)
    setHighlight(key)
    // Espera a que se pinte la lista completa
    setTimeout(() => {
      const input = inputs.current.get(key)
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      input?.focus({ preventScroll: true })
    }, 50)
  }

  const onPick = (item: InventoryItem, how: 'search' | 'scan') => {
    const rows = draft.rows.filter((r) => r.itemId === item.id)
    if (rows.length === 0) {
      // Apareció algo que no estaba en la lista: se agrega en el primer lugar donde hay
      const place = item.locations[0]
      const row: CountRow = {
        itemId: item.id,
        name: item.name,
        sku: item.sku,
        unit: item.unit,
        kind: item.kind,
        categoryName: item.categoryName,
        locationId: place?.locationId ?? null,
        locationName: place?.locationName ?? null,
        expected: place?.quantity ?? 0,
        needsCount: item.needsCount,
      }
      setDraft((d) =>
        d ? { ...d, rows: [row, ...d.rows], counted: how === 'scan' ? { ...d.counted, [rowKey(row)]: '1' } : d.counted } : d,
      )
      toast.success(`${item.name} se agregó al conteo.`)
      if (how === 'search') setTimeout(() => focusRow(rowKey(row)), 0)
      return
    }
    if (how === 'scan' && rows.length === 1) {
      bump(rows[0], 1)
      setHighlight(rowKey(rows[0]))
      toast.success(`${item.name}: ${formatQuantity(parseQuantity(draft.counted[rowKey(rows[0])] || '0') + 1, item.unit)}`)
      return
    }
    if (rows.length > 1) toast.info(`${item.name} está en ${rows.length} lugares: cuenta cada uno.`)
    focusRow(rowKey(rows[0]))
  }

  const progress = draft.rows.length ? Math.round((done / draft.rows.length) * 100) : 0

  return (
    <>
      <section aria-label="Avance" className="space-y-2">
        <div className="flex items-baseline justify-between px-1">
          <p className="text-[15px]">
            <span className="font-semibold tabular-nums">{done}</span> de{' '}
            <span className="tabular-nums">{draft.rows.length}</span> contados
          </p>
          <span className="text-sm tabular-nums text-muted-foreground">{progress}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
        </div>
      </section>

      <ItemPicker onPick={onPick} placeholder="Busca o escanea lo que vas contando" />

      <ChoiceChips
        label="Mostrar"
        options={[
          { value: 'pending', label: `Faltan ${draft.rows.length - done}` },
          { value: 'done', label: `Contados ${done}` },
          { value: 'all', label: 'Todos' },
        ]}
        value={show}
        onChange={(v) => {
          setShow(v)
          setLimit(PAGE)
        }}
      />

      {visible.length === 0 ? (
        <p className="px-1 text-[15px] text-muted-foreground">
          {show === 'pending' ? 'Ya contaste todo. Revisa el resumen.' : 'Todavía no cuentas nada.'}
        </p>
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <ul className="divide-y">
            {visible.slice(0, limit).map((row) => {
              const key = rowKey(row)
              const raw = draft.counted[key] ?? ''
              const invalid = countedValue(row, raw) === 'invalid'
              return (
                <li key={key} className={cn('flex items-center gap-2 px-4 py-2.5 transition-colors', highlight === key && 'bg-primary/5')}>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium leading-snug">{row.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {placeName(row)}
                      {row.sku ? ` · ${row.sku}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 rounded-full"
                    aria-label={`Uno menos de ${row.name}`}
                    onClick={() => bump(row, -1)}
                  >
                    <Minus className="size-4" aria-hidden />
                  </Button>
                  <label className="flex shrink-0 items-center gap-1">
                    <span className="sr-only">Cuántos hay de {row.name} en {placeName(row)}</span>
                    <input
                      ref={(el) => {
                        if (el) inputs.current.set(key, el)
                        else inputs.current.delete(key)
                      }}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="—"
                      value={raw}
                      onChange={(e) => setCounted(key, e.target.value)}
                      onFocus={() => setHighlight(key)}
                      aria-invalid={invalid}
                      className="h-11 w-16 rounded-lg border bg-background px-2 text-center text-base tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
                    />
                    <span className="w-7 text-xs text-muted-foreground">{row.unit}</span>
                  </label>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 rounded-full"
                    aria-label={`Uno más de ${row.name}`}
                    onClick={() => bump(row, 1)}
                  >
                    <Plus className="size-4" aria-hidden />
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      {visible.length > limit && (
        <Button variant="outline" className={cn(TOUCH, 'w-full')} onClick={() => setLimit((l) => l + PAGE)}>
          Mostrar {Math.min(PAGE, visible.length - limit)} más
        </Button>
      )}

      <ActionBar>
        <p className="mb-2 text-sm text-muted-foreground">El conteo se guarda en este celular; puedes seguir después.</p>
        <div className="flex gap-3">
          <Button variant="outline" className={TOUCH} onClick={() => setConfirmCancel(true)}>
            Cancelar
          </Button>
          <Button
            className={cn(TOUCH, 'flex-1')}
            disabled={done === 0}
            onClick={() => setDraft((d) => (d ? { ...d, phase: 'review' } : d))}
          >
            Terminar y revisar
          </Button>
        </div>
      </ActionBar>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="¿Cancelar el conteo?"
        description="Se borra lo que llevas contado. No se corrige nada."
        confirmText="Cancelar conteo"
        cancelText="Seguir contando"
        variant="destructive"
        onConfirm={() => {
          setConfirmCancel(false)
          onCancel()
        }}
      />
    </>
  )
}

// ─── 3. Resumen ──────────────────────────────────────────────────────────────

function Review({
  draft,
  setDraft,
  onDone,
}: {
  draft: CountDraft
  setDraft: (update: (d: CountDraft | null) => CountDraft | null) => void
  onDone: () => void
}) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const checked = draft.rows.map((row) => ({ row, value: countedValue(row, draft.counted[rowKey(row)]) }))
  const invalid = checked.filter((c) => c.value === 'invalid')
  const counted = checked.filter((c): c is { row: CountRow; value: number } => typeof c.value === 'number')
  const different = counted.filter((c) => c.value !== c.row.expected)
  const skipped = checked.filter((c) => c.value === null).length

  const save = useMutation({
    mutationFn: async () => {
      const lines: CountLine[] = counted.map(({ row, value }) => ({
        itemId: row.itemId,
        locationId: row.locationId,
        expected: row.expected,
        counted: value,
      }))
      const total = { adjusted: 0, changedMeanwhile: [] as string[] }
      for (let i = 0; i < lines.length; i += CHUNK) {
        const result = await inventarioApi.applyCount(lines.slice(i, i + CHUNK))
        total.adjusted += result.adjusted
        total.changedMeanwhile.push(...result.changedMeanwhile)
      }
      return total
    },
    onSuccess: ({ adjusted, changedMeanwhile }) => {
      onDone()
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(adjusted === 0 ? 'Todo cuadró. Quedó guardado el conteo.' : `Se corrigieron ${adjusted} ${adjusted === 1 ? 'renglón' : 'renglones'}.`, {
        description: changedMeanwhile.length
          ? `Mientras contabas se movió ${[...new Set(changedMeanwhile)].slice(0, 3).join(', ')}: se corrigió solo la diferencia.`
          : undefined,
      })
      router.push('/tools/inventario')
    },
    onError: (error) =>
      toast.error('No se pudo guardar el conteo', {
        description: error instanceof Error && error.message ? error.message : 'Revisa tu conexión e intenta de nuevo.',
      }),
  })

  return (
    <>
      <Card className="grid grid-cols-3 divide-x py-3 text-center">
        <div>
          <p className="text-2xl font-semibold tabular-nums">{counted.length}</p>
          <p className="text-sm text-muted-foreground">contados</p>
        </div>
        <div>
          <p className={cn('text-2xl font-semibold tabular-nums', different.length && 'text-amber-600 dark:text-amber-500')}>{different.length}</p>
          <p className="text-sm text-muted-foreground">no cuadran</p>
        </div>
        <div>
          <p className="text-2xl font-semibold tabular-nums">{skipped}</p>
          <p className="text-sm text-muted-foreground">sin contar</p>
        </div>
      </Card>

      {invalid.length > 0 && (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {invalid.length === 1 ? 'Un renglón tiene' : `${invalid.length} renglones tienen`} una cantidad que no se entiende
          ({invalid.slice(0, 3).map((c) => c.row.name).join(', ')}). Corrígelos antes de guardar.
        </p>
      )}

      {different.length > 0 ? (
        <section aria-labelledby="no-cuadran" className="space-y-2">
          <h2 id="no-cuadran" className="px-1 text-base font-semibold">
            Lo que no cuadra
          </h2>
          <Card className="gap-0 overflow-hidden py-0">
            <ul className="divide-y">
              {different.map(({ row, value }) => {
                const diff = value - row.expected
                return (
                  <li key={rowKey(row)} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-medium leading-snug">{row.name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {placeName(row)} · decía {formatQuantity(row.expected, row.unit)}, contaste {formatQuantity(value, row.unit)}
                      </p>
                    </div>
                    <span className={cn('shrink-0 font-semibold tabular-nums', diff < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-500')}>
                      {diff > 0 ? '+' : '−'}
                      {formatQuantity(Math.abs(diff), row.unit)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Card>
        </section>
      ) : (
        counted.length > 0 && <p className="px-1 text-[15px]">Todo lo que contaste cuadra con el sistema.</p>
      )}

      {skipped > 0 && (
        <p className="px-1 text-sm text-muted-foreground">
          {skipped === 1 ? '1 renglón no se contó' : `${skipped} renglones no se contaron`}: se quedan como están.
        </p>
      )}

      <ActionBar>
        <div className="flex gap-3">
          <Button variant="outline" className={TOUCH} onClick={() => setDraft((d) => (d ? { ...d, phase: 'counting' } : d))}>
            Seguir contando
          </Button>
          <Button
            className={cn(TOUCH, 'flex-1')}
            disabled={save.isPending || invalid.length > 0 || counted.length === 0}
            onClick={() => save.mutate()}
          >
            {save.isPending && <Loader2 className="size-5 animate-spin" aria-hidden />}
            {different.length ? `Corregir ${different.length}` : 'Guardar conteo'}
          </Button>
        </div>
      </ActionBar>
    </>
  )
}
