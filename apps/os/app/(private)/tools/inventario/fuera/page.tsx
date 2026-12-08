// app/tools/inventario/fuera/page.tsx
// Quién tiene lo mío: lo prestado o rentado, agrupado por persona, lo vencido primero.
// `?vencidos=1` abre solo lo vencido.
'use client'

import { Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Clock, Loader2, PackageCheck } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/admin/page-header'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { TOUCH } from '@/components/ui/detail'
import { SearchInput } from '@/components/ui/search-input'
import { EmptyState, InlineError, ListSkeleton } from '@/components/ui/states'
import { ItemThumb } from '@/components/inventario/ItemThumb'
import ItemActionSheet from '@/components/inventario/modals/ItemActionSheet'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { inventarioApi } from '@/lib/inventario/api'
import { dueLabel, formatQuantity, outLabel } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { InventoryItem, InventoryLoan } from '@/lib/inventario/types'

const PAGE_SIZE = 50

interface PartyGroup {
  key: string
  party: string
  loans: InventoryLoan[]
  overdue: boolean
  /** La fecha de regreso más próxima del grupo. */
  firstDue: InventoryLoan | null
}

/** Junta por persona (sin importar mayúsculas); lo vencido primero. */
function groupByParty(loans: InventoryLoan[]): PartyGroup[] {
  const map = new Map<string, PartyGroup>()
  for (const loan of loans) {
    const key = loan.party.toLowerCase()
    let group = map.get(key)
    if (!group) {
      group = { key, party: loan.party, loans: [], overdue: false, firstDue: null }
      map.set(key, group)
    }
    group.loans.push(loan)
    group.overdue ||= loan.overdue
    if (loan.dueDate && (!group.firstDue?.dueDate || loan.dueDate < group.firstDue.dueDate)) group.firstDue = loan
  }
  return [...map.values()].sort((a, b) => Number(b.overdue) - Number(a.overdue))
}

interface NoteGroup {
  key: string
  noteId: string | null
  title: string
  loans: InventoryLoan[]
}

/** Lo que está por entregar, junto por nota (en el orden en que sale). */
function groupByNote(loans: InventoryLoan[]): NoteGroup[] {
  const map = new Map<string, NoteGroup>()
  for (const loan of loans) {
    const key = loan.noteId ?? loan.id
    let group = map.get(key)
    if (!group) {
      group = {
        key,
        noteId: loan.noteId,
        title: [loan.noteFolio, loan.party].filter(Boolean).join(' · '),
        loans: [],
      }
      map.set(key, group)
    }
    group.loans.push(loan)
  }
  return [...map.values()]
}

function Fuera() {
  const params = useSearchParams()
  const queryClient = useQueryClient()
  const [onlyOverdue, setOnlyOverdue] = useState(() => params.get('vencidos') === '1')
  const [searchTerm, setSearchTerm] = useState('')
  const search = useDebouncedValue(searchTerm.trim(), 300)
  const [confirmParty, setConfirmParty] = useState<string | null>(null)
  const [returning, setReturning] = useState<{ item: InventoryItem; loan: InventoryLoan } | null>(null)
  const [opening, setOpening] = useState<string | null>(null)

  const filters = { overdue: onlyOverdue || undefined, search: search || undefined }
  const loansQuery = useInfiniteQuery({
    queryKey: ['inventory', 'loans', 'out', filters],
    queryFn: ({ pageParam }) => inventarioApi.getLoans({ ...filters, status: 'open', page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta?.hasNextPage ? (last.meta.page ?? 1) + 1 : undefined),
  })
  const pendingQuery = useQuery({
    queryKey: ['inventory', 'loans', 'pending', search],
    queryFn: () => inventarioApi.getLoans({ status: 'pending', search: search || undefined, limit: 100 }),
    enabled: !onlyOverdue,
  })
  const pendingGroups = useMemo(() => groupByNote(pendingQuery.data?.items ?? []), [pendingQuery.data])
  const summaryQuery = useQuery({ queryKey: ['inventory', 'summary'], queryFn: () => inventarioApi.getSummary() })
  const locationsQuery = useQuery({ queryKey: ['inventory', 'locations'], queryFn: () => inventarioApi.getLocations() })

  const loans = useMemo(() => (loansQuery.data?.pages ?? []).flatMap((p) => p.items ?? []), [loansQuery.data])
  const groups = useMemo(() => groupByParty(loans), [loans])

  const returnAll = useMutation({
    mutationFn: (party: string) => inventarioApi.returnAllLoans({ party }),
    onSuccess: (_, party) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(`Listo: ${party} regresó todo`)
      setConfirmParty(null)
    },
    onError: (err: unknown) => {
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo guardar', { description: message })
    },
  })

  const deliver = useMutation({
    mutationFn: (noteId: string) => inventarioApi.deliverNote(noteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success('Listo: ya salieron')
    },
    onError: (err: unknown) => {
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo guardar', { description: message })
    },
  })

  // Para registrar el regreso de un solo artículo hace falta el artículo completo
  const openReturn = async (loan: InventoryLoan) => {
    setOpening(loan.id)
    try {
      const item = await inventarioApi.getItemById(loan.itemId)
      setReturning({ item, loan })
    } catch {
      toast.error('No se pudo abrir el artículo')
    } finally {
      setOpening(null)
    }
  }

  const summary = summaryQuery.data
  const confirmGroup = groups.find((g) => g.party === confirmParty)

  return (
    <div className="space-y-5 pb-28 sm:pb-8">
      <div className="space-y-2">
        <BackLink href="/tools/inventario" label="Inventario" />
        <PageHeader title="Lo que está fuera" description="Lo que prestaste o rentaste, y quién lo tiene." />
      </div>
      <SearchInput value={searchTerm} onChange={setSearchTerm} placeholder="Buscar persona o artículo" />

      <div role="group" aria-label="Filtro" className="flex gap-2">
        <Button
          variant={!onlyOverdue ? 'default' : 'outline'}
          aria-pressed={!onlyOverdue}
          onClick={() => setOnlyOverdue(false)}
          className="h-10 rounded-full px-4"
        >
          Todos
          {summary && <span className="tabular-nums opacity-70">{summary.out}</span>}
        </Button>
        <Button
          variant={onlyOverdue ? 'default' : 'outline'}
          aria-pressed={onlyOverdue}
          onClick={() => setOnlyOverdue(true)}
          className={cn('h-10 rounded-full px-4', !onlyOverdue && summary?.overdue ? 'text-destructive' : '')}
        >
          Vencidos
          {summary && <span className="tabular-nums opacity-70">{summary.overdue}</span>}
        </Button>
      </div>

      {!onlyOverdue && pendingGroups.length > 0 && (
        <section aria-labelledby="por-entregar" className="space-y-3">
          <h2 id="por-entregar" className="flex items-center gap-2 px-1 text-base font-semibold">
            <Clock className="size-4 text-amber-600" aria-hidden />
            Por entregar
          </h2>
          {pendingGroups.map((group) => (
            <Card key={group.key} className="gap-3 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate text-[15px] font-medium">{group.title}</p>
                <span className="shrink-0 text-sm text-muted-foreground">{outLabel(group.loans[0].outDate)}</span>
              </div>
              <p className="text-sm text-muted-foreground">
                {group.loans.map((l) => `${formatQuantity(l.quantity, l.itemUnit)} ${l.itemName ?? ''}`.trim()).join(', ')}
              </p>
              {group.noteId && (
                <Button
                  className={cn(TOUCH, 'w-full')}
                  disabled={deliver.isPending && deliver.variables === group.noteId}
                  onClick={() => deliver.mutate(group.noteId!)}
                >
                  {deliver.isPending && deliver.variables === group.noteId ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <PackageCheck aria-hidden />
                  )}
                  Ya salieron
                </Button>
              )}
            </Card>
          ))}
        </section>
      )}

      {loansQuery.isLoading ? (
        <ListSkeleton rows={4} label="Cargando lo que está fuera" />
      ) : loansQuery.isError && loans.length === 0 ? (
        <InlineError message="No se pudo cargar lo que está fuera." onRetry={() => loansQuery.refetch()} />
      ) : groups.length === 0 && pendingGroups.length > 0 && !onlyOverdue ? null : groups.length === 0 ? (
        <EmptyState
          title={onlyOverdue ? 'Nada vencido' : search ? 'Nadie coincide con tu búsqueda' : 'Todo está en su lugar'}
          description={
            onlyOverdue || search
              ? undefined
              : 'Cuando prestes o rentes algo desde su artículo, aquí verás quién lo tiene y para cuándo lo regresa.'
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((group) => {
            const due = group.firstDue ? dueLabel(group.firstDue.dueDate, group.firstDue.overdue) : null
            return (
              <section key={group.key} aria-label={group.party} className="space-y-2">
                <div className="flex items-baseline justify-between gap-3 px-1">
                  <h2 className="truncate text-base font-semibold">{group.party}</h2>
                  {due && (
                    <span className={cn('shrink-0 text-sm', group.overdue ? 'text-destructive' : 'text-muted-foreground')}>
                      {due}
                    </span>
                  )}
                </div>
                <Card className="gap-0 overflow-hidden py-0">
                  <ul className="divide-y">
                    {group.loans.map((loan) => (
                      <li key={loan.id}>
                        <Button
                          variant="ghost"
                          disabled={opening === loan.id}
                          onClick={() => openReturn(loan)}
                          className="flex h-auto min-h-16 w-full items-center justify-start gap-3 rounded-none px-4 py-3 text-left font-normal"
                          aria-label={`${loan.itemName}: ${formatQuantity(loan.pending, loan.itemUnit)}. Registrar regreso`}
                        >
                          <ItemThumb item={{ photoUrl: loan.itemPhotoUrl, kind: 'return' }} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium">{loan.itemName}</span>
                            <span className="block truncate text-sm text-muted-foreground">
                              {[
                                group.loans.length > 1 ? dueLabel(loan.dueDate, loan.overdue) : null,
                                loan.noteFolio,
                                loan.locationName ? `de ${loan.locationName}` : null,
                                loan.note,
                              ]
                                .filter(Boolean)
                                .join(' · ') || `Desde ${new Date(loan.createdAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                            {formatQuantity(loan.pending, loan.itemUnit)}
                          </span>
                          {opening === loan.id ? (
                            <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                          ) : (
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
                          )}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Card>
                <Button variant="outline" className={cn(TOUCH, 'w-full')} onClick={() => setConfirmParty(group.party)}>
                  Regresó todo
                </Button>
              </section>
            )
          })}

          {loansQuery.hasNextPage && (
            <Button
              variant="outline"
              className={cn(TOUCH, 'w-full')}
              onClick={() => loansQuery.fetchNextPage()}
              disabled={loansQuery.isFetchingNextPage}
            >
              {loansQuery.isFetchingNextPage ? <Loader2 className="animate-spin" aria-hidden /> : 'Ver más'}
            </Button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmParty !== null}
        onOpenChange={(open) => !open && setConfirmParty(null)}
        title={`¿${confirmParty} regresó todo?`}
        description={
          confirmGroup
            ? `Se anota el regreso de: ${confirmGroup.loans
                .map((l) => `${formatQuantity(l.pending, l.itemUnit)} de ${l.itemName}`)
                .join(', ')}${loansQuery.hasNextPage ? ' y lo demás que tenga' : ''}. Si algo faltó, mejor regístralo artículo por artículo.`
            : undefined
        }
        confirmText="Sí, regresó todo"
        isPending={returnAll.isPending}
        onConfirm={() => confirmParty && returnAll.mutate(confirmParty)}
      />

      <ItemActionSheet
        open={returning !== null}
        onOpenChange={(open) => !open && setReturning(null)}
        item={returning?.item ?? null}
        action="return"
        loan={returning?.loan}
        locations={locationsQuery.data ?? []}
      />
    </div>
  )
}

export default function FueraPage() {
  return (
    <Suspense fallback={<ListSkeleton label="Cargando lo que está fuera" />}>
      <Fuera />
    </Suspense>
  )
}
