'use client'

// La nota de venta de algo agendado. Ligada: una tarjeta con lo que importa. Sin ligar:
// buscar entre las notas (con sugerencias) o crear una nueva con los datos del evento.
// El buscador se abre en el mismo detalle, no en otra hoja: el detalle ya es una hoja y
// una encima de otra no deja escribir.

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { FilePlus2, FileText, Link2, Loader2 } from 'lucide-react'
import type { AgendaEvent } from '@el-negocio/tool-agenda'
import { Button } from '@/components/ui/button'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { SearchInput } from '@/components/ui/search-input'
import { Skeleton } from '@/components/ui/skeleton'
import { InlineError } from '@/components/ui/states'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { eventNotesApi, type LinkableNote } from '@/lib/api/event-notes'
import { formatCurrency } from '@/lib/format'
import { rangeLabel } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'

const NOTE_HREF = (id: string) => `/tools/notas-venta/editar-nota-venta/${encodeURIComponent(id)}`
export const NEW_NOTE_HREF = (eventId: string) => `/tools/notas-venta/crear-nota-venta?evento=${encodeURIComponent(eventId)}`

const REASON: Record<NonNullable<LinkableNote['reason']>, string> = {
  client: 'Mismo cliente',
  dates: 'Fechas cercanas',
  recent: 'Reciente',
}

const createdFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const kind = (note: LinkableNote) => (note.status === 'quote' ? 'Cotización' : 'Nota')

function rentText(note: LinkableNote): string | null {
  if (!note.rentOutDate) return null
  return `Renta ${rangeLabel(note.rentOutDate, note.rentReturnDate ?? note.rentOutDate)}`
}

export function EventNoteLink({
  event,
  noteId,
  onChange,
  saving,
}: {
  event: AgendaEvent
  noteId: string | null
  onChange: (noteId: string | null) => void
  saving: boolean
}) {
  const [picking, setPicking] = useState(false)
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const cancelled = event.status === 'cancelled'

  const note = useQuery({
    queryKey: ['salesNotes', 'event-link', noteId],
    queryFn: () => eventNotesApi.get(noteId!),
    enabled: Boolean(noteId),
  })

  const panel = (
    <PickNotePanel
      event={event}
      currentId={noteId}
      onCancel={() => setPicking(false)}
      onPick={(id) => {
        setPicking(false)
        onChange(id)
      }}
    />
  )

  if (picking) return panel

  if (noteId) {
    if (note.isError) return <InlineError message="No se pudo cargar la nota." onRetry={() => note.refetch()} />
    if (!note.data) return <Skeleton className="h-28 w-full rounded-xl" />
    const n = note.data
    const rent = rentText(n)
    return (
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileText className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {n.folio} <span className="font-normal text-muted-foreground">· {kind(n)}</span>
            </p>
            <p className="truncate text-[15px]">{n.customerName}</p>
            {rent && <p className="text-sm text-muted-foreground">{rent}</p>}
          </div>
          <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(n.total)}</p>
        </div>
        {confirmUnlink ? (
          <div className="space-y-2 rounded-lg bg-destructive/5 p-3">
            <p className="text-sm">{n.folio} deja de estar ligada a esto. La nota no se borra.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => setConfirmUnlink(false)}>
                No
              </Button>
              <Button
                variant="destructive"
                className="h-11 rounded-xl"
                disabled={saving}
                onClick={() => {
                  setConfirmUnlink(false)
                  onChange(null)
                }}
              >
                Sí, quitar
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Button asChild variant="outline" className="h-11 rounded-xl">
              <Link href={NOTE_HREF(n.id)}>Abrir</Link>
            </Button>
            <Button variant="outline" className="h-11 rounded-xl" onClick={() => setPicking(true)} disabled={saving}>
              Cambiar
            </Button>
            <Button
              variant="outline"
              className="h-11 rounded-xl text-destructive hover:text-destructive"
              onClick={() => setConfirmUnlink(true)}
              disabled={saving}
            >
              Quitar
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className={TOUCH} onClick={() => setPicking(true)} disabled={saving}>
          {saving ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Link2 className="size-5" aria-hidden />}
          Ligar nota
        </Button>
        {cancelled ? (
          <Button variant="outline" className={TOUCH} disabled>
            <FilePlus2 className="size-5" aria-hidden />
            Crear nota
          </Button>
        ) : (
          <Button asChild variant="outline" className={TOUCH}>
            <Link href={NEW_NOTE_HREF(event.id)}>
              <FilePlus2 className="size-5" aria-hidden />
              Crear nota
            </Link>
          </Button>
        )}
      </div>
      <p className="px-1 text-sm text-muted-foreground">Sin nota de venta.</p>
    </div>
  )
}

function PickNotePanel({
  event,
  currentId,
  onPick,
  onCancel,
}: {
  event: AgendaEvent
  currentId: string | null
  onPick: (noteId: string) => void
  onCancel: () => void
}) {
  const [search, setSearch] = useState('')
  const term = useDebouncedValue(search.trim(), 250)
  const searching = term.length >= 2

  const suggestions = useQuery({
    queryKey: ['salesNotes', 'suggestions', event.id],
    queryFn: () => eventNotesApi.suggestions(event.id),
    staleTime: 0,
  })
  const results = useQuery({
    queryKey: ['salesNotes', 'search', term],
    queryFn: () => eventNotesApi.search(term),
    enabled: searching,
  })

  const list = searching ? results : suggestions
  const notes = (list.data ?? []).filter((n) => n.id !== currentId)

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="font-medium">{currentId ? 'Cambiar la nota' : 'Ligar una nota'}</p>
        <Button variant="ghost" className="h-10 rounded-lg px-3 text-muted-foreground" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      <div className="space-y-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Folio, cliente o teléfono" />
        <section aria-live="polite" className="space-y-2">
          <h3 className={LABEL}>{searching ? 'Resultados' : 'Sugeridas'}</h3>
          {list.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : list.isError ? (
            <InlineError message="No se pudieron cargar las notas." onRetry={() => list.refetch()} />
          ) : notes.length === 0 ? (
            <p className="rounded-xl bg-muted/60 px-4 py-3 text-[15px] text-muted-foreground">
              {searching ? `No hay notas con “${term}”.` : 'No hay sugerencias. Busca por folio, cliente o teléfono.'}
            </p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border">
              {notes.map((n) => {
                const elsewhere = Boolean(n.eventId && n.eventId !== event.id)
                const rent = rentText(n)
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      disabled={elsewhere}
                      onClick={() => onPick(n.id)}
                      className={cn(
                        'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left focus-visible:bg-muted/60 focus-visible:outline-none',
                        elsewhere ? 'cursor-not-allowed opacity-55' : 'hover:bg-muted/60'
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">
                          {n.folio} <span className="font-normal text-muted-foreground">· {n.customerName}</span>
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {elsewhere
                            ? `Ligada a ${n.eventName ?? 'otro evento'}`
                            : [n.reason && REASON[n.reason], kind(n), rent ?? `del ${createdFmt.format(new Date(n.createdAt)).replace('.', '')}`]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatCurrency(n.total)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
