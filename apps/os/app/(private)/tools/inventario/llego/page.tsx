// app/tools/inventario/llego/page.tsx
// Llegó mercancía: toda una compra de una sola vez. Se va guardando en el celular hasta
// que se registra; entran todas o ninguna.
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, PackageCheck, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/admin/page-header'
import { ActionBar } from '@/components/inventario/ActionBar'
import { ItemPicker } from '@/components/inventario/ItemPicker'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/lib/auth'
import { inventarioApi } from '@/lib/inventario/api'
import { isCountedUnit, parseQuantity } from '@/lib/inventario/labels'
import {
  DRAFT_KEYS,
  EMPTY_RECEIVE,
  type ReceiveDraftLine,
  useDraft,
  writeDraft,
} from '@/lib/inventario/stock-take'
import type { InventoryItem, ReceiveLine } from '@/lib/inventario/types'

const NONE = '__none__'

/** Revisa un renglón; devuelve el error para mostrarlo junto al campo. */
function lineError(line: ReceiveDraftLine): string | null {
  const quantity = parseQuantity(line.quantity)
  if (!line.quantity.trim()) return '¿Cuántos llegaron?'
  if (!Number.isFinite(quantity) || quantity <= 0) return 'Escribe una cantidad mayor a 0.'
  if (isCountedUnit(line.unit) && !Number.isInteger(quantity)) return `Se cuenta en ${line.unit}: escribe un número entero.`
  if (line.unitCost.trim() && !Number.isFinite(parseQuantity(line.unitCost))) return 'El costo no es válido.'
  return null
}

export default function LlegoPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const [draft, setDraft, { reset }] = useDraft(DRAFT_KEYS.receive, EMPTY_RECEIVE)
  const [showErrors, setShowErrors] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  const locations = useQuery({ queryKey: ['inventory', 'locations'], queryFn: inventarioApi.getLocations })

  const update = (index: number, patch: Partial<ReceiveDraftLine>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)) }))
  const remove = (index: number) => setDraft((d) => ({ ...d, lines: d.lines.filter((_, i) => i !== index) }))

  const add = (item: InventoryItem, how: 'search' | 'scan') => {
    const index = draft.lines.findIndex((l) => l.itemId === item.id)
    if (index >= 0) {
      if (how === 'scan') {
        const current = parseQuantity(draft.lines[index].quantity)
        update(index, { quantity: String((Number.isFinite(current) ? current : 0) + 1) })
        toast.success(`${item.name}: uno más`)
      } else {
        toast.info(`${item.name} ya está en la lista.`)
      }
      return
    }
    const line: ReceiveDraftLine = {
      itemId: item.id,
      name: item.name,
      unit: item.unit,
      kind: item.kind,
      quantity: how === 'scan' ? '1' : '',
      locationId: item.locations[0]?.locationId ?? null,
      unitCost: isAdmin && item.costPrice != null ? String(item.costPrice) : '',
    }
    // Lo último que se agrega queda arriba, junto al buscador
    setDraft((d) => ({ ...d, lines: [line, ...d.lines] }))
  }

  const save = useMutation({
    mutationFn: () => {
      const lines: ReceiveLine[] = draft.lines.map((l) => ({
        itemId: l.itemId,
        quantity: parseQuantity(l.quantity),
        locationId: l.locationId ?? undefined,
        unitCost: isAdmin && l.unitCost.trim() ? parseQuantity(l.unitCost) : undefined,
      }))
      return inventarioApi.receiveStock(lines, draft.reason.trim() || undefined)
    },
    onSuccess: ({ received }) => {
      if (draft.fromRestock) writeDraft(DRAFT_KEYS.restock, null)
      reset()
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(received === 1 ? 'Quedó registrado 1 artículo.' : `Quedaron registrados ${received} artículos.`)
      router.push('/tools/inventario')
    },
    onError: (error) =>
      toast.error('No se pudo registrar', {
        description: error instanceof Error && error.message ? error.message : 'Revisa tu conexión e intenta de nuevo.',
      }),
  })

  const errors = draft.lines.map(lineError)
  const submit = () => {
    if (errors.some(Boolean)) {
      setShowErrors(true)
      toast.error('Revisa los renglones marcados.')
      return
    }
    save.mutate()
  }

  return (
    <div className="space-y-5 pb-44 md:pb-8">
      <div className="space-y-2">
        <BackLink href="/tools/inventario" label="Inventario" />
        <PageHeader title="Llegó mercancía" description="Agrega todo lo que llegó y guárdalo de una vez." />
      </div>

      <ItemPicker onPick={add} />

      {draft.lines.length === 0 ? (
        <p className="px-1 text-[15px] text-muted-foreground">
          Busca o escanea cada artículo. Si escaneas el mismo otra vez, suma uno.
        </p>
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <ul className="divide-y">
            {draft.lines.map((line, index) => {
              const error = showErrors ? errors[index] : null
              return (
                <li key={line.itemId} className="space-y-3 px-4 py-3">
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 pt-2.5 font-medium">{line.name}</p>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0 rounded-full text-muted-foreground"
                      aria-label={`Quitar ${line.name}`}
                      onClick={() => remove(index)}
                    >
                      <X className="size-5" aria-hidden />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[8rem_1fr_9rem]">
                    <label className="space-y-1">
                      <span className={LABEL}>Llegaron</span>
                      <span className="flex items-center gap-1.5">
                        <Input
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="0"
                          value={line.quantity}
                          onChange={(e) => update(index, { quantity: e.target.value })}
                          aria-invalid={Boolean(error)}
                          className="h-11 text-right text-base tabular-nums"
                        />
                        <span className="w-8 shrink-0 text-sm text-muted-foreground">{line.unit}</span>
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className={LABEL}>Se guarda en</span>
                      <select
                        value={line.locationId ?? NONE}
                        onChange={(e) => update(index, { locationId: e.target.value === NONE ? null : e.target.value })}
                        className="h-11 w-full rounded-md border bg-background px-3 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <option value={NONE}>Sin lugar</option>
                        {(locations.data ?? []).map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {isAdmin && (
                      <label className="col-span-2 space-y-1 sm:col-span-1">
                        <span className={LABEL}>Costo c/u (opcional)</span>
                        <Input
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="$0.00"
                          value={line.unitCost}
                          onChange={(e) => update(index, { unitCost: e.target.value })}
                          className="h-11 text-right text-base tabular-nums"
                        />
                      </label>
                    )}
                  </div>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {draft.lines.length > 0 && (
        <label className="block space-y-1">
          <span className={LABEL}>Nota (opcional)</span>
          <Input
            value={draft.reason}
            maxLength={500}
            placeholder="Compra, proveedor, factura…"
            onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))}
            className="h-12 text-base"
          />
        </label>
      )}

      {draft.lines.length > 0 && (
        <ActionBar>
          <p className="mb-2 text-sm text-muted-foreground">Se guarda en este celular hasta que lo registres.</p>
          <div className="flex gap-3">
            <Button variant="outline" className={TOUCH} onClick={() => setConfirmClear(true)} aria-label="Vaciar la lista">
              <Trash2 className="size-5" aria-hidden />
            </Button>
            <Button className={`${TOUCH} flex-1`} onClick={submit} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <PackageCheck className="size-5" aria-hidden />}
              Registrar {draft.lines.length === 1 ? '1 artículo' : `${draft.lines.length} artículos`}
            </Button>
          </div>
        </ActionBar>
      )}

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="¿Vaciar la lista?"
        description="Se quitan todos los renglones. No se registra nada."
        confirmText="Vaciar"
        variant="destructive"
        onConfirm={() => {
          reset()
          setShowErrors(false)
          setConfirmClear(false)
        }}
      />
    </div>
  )
}
