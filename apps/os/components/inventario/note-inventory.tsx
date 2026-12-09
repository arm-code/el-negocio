// Cómo se ve el inventario dentro de las notas de venta de OS: el catálogo de donde
// se escogen los conceptos y el recuadro de lo que la nota movió.
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, CheckCircle2, Clock, Loader2, PackageCheck } from 'lucide-react'
import { toast } from 'sonner'
import type { CatalogItem, ItemCatalog, Note } from '@el-negocio/tool-sales-notes'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { BarcodeScanner } from '@/components/inventario/BarcodeScanner'
import { RentalAvailabilityHint } from '@/components/inventario/Availability'
import { inventarioApi } from '@/lib/inventario/api'
import { dueLabel, formatQuantity, outLabel } from '@/lib/inventario/labels'
import type { InventoryItem, InventoryLoan } from '@/lib/inventario/types'

function toCatalogItem(item: InventoryItem): CatalogItem {
  const price = item.kind === 'return' ? item.rentPrice : item.salePrice
  return {
    id: item.id,
    name: item.name,
    description: item.description ?? undefined,
    code: item.sku ?? undefined,
    kind: item.kind,
    price: price != null ? Number(price) : null,
    available: item.stock.available,
    unit: item.unit,
  }
}

const normalize = (code: string) => code.trim().toLowerCase()

/** El inventario como catálogo de las notas de venta. */
export const inventoryCatalog: ItemCatalog = {
  async search(text) {
    const page = await inventarioApi.getItems({ search: text, limit: 8 })
    return (page.items ?? []).map(toCatalogItem)
  },

  async get(ids) {
    const found = await Promise.all(ids.map((id) => inventarioApi.getItemById(id).catch(() => null)))
    return found.filter((i): i is InventoryItem => i !== null).map(toCatalogItem)
  },

  async findByCode(code) {
    const page = await inventarioApi.getItems({ search: code, limit: 10 })
    const exact = (page.items ?? []).find((i) => i.sku && normalize(i.sku) === normalize(code))
    return exact ? toCatalogItem(exact) : null
  },

  Scanner: ({ open, onOpenChange, onDetected }) => (
    <BarcodeScanner open={open} onOpenChange={onOpenChange} onDetected={onDetected} title="Escanear artículo" />
  ),

  RentalAvailability: RentalAvailabilityHint,

  NotePanel: NoteInventoryPanel,
}

/** Lo que la nota movió en el inventario: lo vendido, lo que está por entregar y lo que está fuera. */
function NoteInventoryPanel({ note }: { note: Note }) {
  const queryClient = useQueryClient()
  const [confirmReturn, setConfirmReturn] = useState(false)
  const linked = note.items.filter((it) => it.inventoryItemId)
  const enabled = linked.length > 0 && note.status === 'issued'

  const loansQuery = useQuery({
    queryKey: ['inventory', 'loans', 'note', note.id],
    queryFn: () => inventarioApi.getLoans({ noteId: note.id, status: 'all', limit: 100 }),
    enabled,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['inventory'] })
  }
  const deliver = useMutation({
    mutationFn: () => inventarioApi.deliverNote(note.id),
    onSuccess: () => {
      toast.success('Listo: ya salieron')
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  const returnAll = useMutation({
    mutationFn: () => inventarioApi.returnAllLoans({ noteId: note.id }),
    onSuccess: () => {
      toast.success('Listo: regresó todo')
      setConfirmReturn(false)
      refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  if (linked.length === 0) return null

  if (note.status === 'quote') {
    return (
      <Box>
        <p className="text-sm text-muted-foreground">
          Es una cotización: no toca el inventario. Al convertirla en nota se descuenta lo que se vende y sale lo
          que se renta.
        </p>
      </Box>
    )
  }

  if (loansQuery.isPending) {
    return (
      <Box>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Revisando el inventario…
        </p>
      </Box>
    )
  }
  if (loansQuery.isError) return null

  const loans = loansQuery.data?.items ?? []
  const rentedIds = new Set(loans.map((l) => l.itemId))
  const sold = linked.filter((it) => !rentedIds.has(it.inventoryItemId!))
  const pending = loans.filter((l) => !l.delivered && !l.closedAt)
  const out = loans.filter((l) => l.delivered && !l.closedAt)
  const back = loans.filter((l) => l.closedAt)

  return (
    <Box>
      {sold.length > 0 && (
        <Row icon={<CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />}>
          Se descontó del inventario: {sold.map((it) => `${it.description} (${it.quantity})`).join(', ')}
        </Row>
      )}

      {pending.length > 0 && (
        <div className="space-y-2">
          <Row icon={<Clock className="size-4 text-amber-600" aria-hidden="true" />}>
            Por entregar, {outLabel(pending[0].outDate)}: {loanList(pending)}
          </Row>
          <Button className="h-11 w-full" onClick={() => deliver.mutate()} disabled={deliver.isPending}>
            {deliver.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <PackageCheck aria-hidden="true" />}
            Ya salieron
          </Button>
        </div>
      )}

      {out.length > 0 && (
        <div className="space-y-2">
          <Row icon={<ArrowLeftRight className="size-4 text-primary" aria-hidden="true" />}>
            Fuera con {out[0].party}: {loanList(out, true)}
            {out[0].dueDate && (
              <span className={out.some((l) => l.overdue) ? ' font-medium text-destructive' : ''}>
                {' '}
                · {dueLabel(out[0].dueDate, out.some((l) => l.overdue))}
              </span>
            )}
          </Row>
          <div className="flex gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={() => setConfirmReturn(true)}>
              Regresó todo
            </Button>
            <Button asChild variant="ghost" className="h-11">
              <Link href="/tools/inventario/fuera">Regreso parcial</Link>
            </Button>
          </div>
        </div>
      )}

      {back.length > 0 && (
        <Row icon={<CheckCircle2 className="size-4 text-muted-foreground" aria-hidden="true" />}>
          Ya regresó: {loanList(back)}
        </Row>
      )}

      <ConfirmDialog
        open={confirmReturn}
        onOpenChange={setConfirmReturn}
        title="¿Regresó todo?"
        description={`Regresa al inventario: ${loanList(out, true)}.`}
        confirmText="Sí, regresó todo"
        onConfirm={() => returnAll.mutate()}
        isPending={returnAll.isPending}
      />
    </Box>
  )
}

function loanList(loans: InventoryLoan[], pendingOnly = false): string {
  return loans
    .map((l) => `${formatQuantity(pendingOnly ? l.pending : l.quantity, l.itemUnit)} ${l.itemName ?? ''}`.trim())
    .join(', ')
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Inventario" className="space-y-3">
      <h3 className="border-b pb-2 text-sm font-medium text-muted-foreground">Inventario</h3>
      {children}
    </section>
  )
}

function Row({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex gap-2 text-sm leading-relaxed">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span>{children}</span>
    </p>
  )
}
