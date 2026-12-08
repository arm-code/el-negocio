'use client'

// `?evento=<id>`: la nota empieza con el cliente y la fecha de ese evento, queda ligada
// a él al guardarla y al terminar se vuelve a la agenda con el evento abierto.

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { NoteWizard } from '@el-negocio/tool-sales-notes'
import { InlineError, ListSkeleton } from '@/components/ui/states'
import { financeApi } from '@/lib/api/finance'

function FromEvent({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient()
  const event = useQuery({
    queryKey: ['agenda', 'event', eventId],
    queryFn: () => financeApi.getBusinessEventById(eventId),
  })

  if (event.isError) return <InlineError message="No se pudo cargar el evento." onRetry={() => event.refetch()} />
  if (!event.data) return <ListSkeleton label="Cargando evento" />

  const e = event.data
  return (
    <NoteWizard
      draft={{
        customer: {
          name: e.clientName ?? undefined,
          phone: e.clientPhone ?? undefined,
          address: e.eventAddress ?? undefined,
        },
        rentOutDate: e.eventDate ?? undefined,
      }}
      onCreated={async (note) => {
        await financeApi.linkEventNote(eventId, note.id)
        queryClient.invalidateQueries({ queryKey: ['agenda'] })
        queryClient.invalidateQueries({ queryKey: ['inventory'] })
      }}
      exitHref={`/tools/eventos?evento=${encodeURIComponent(eventId)}`}
    />
  )
}

function CrearNota() {
  const eventId = useSearchParams().get('evento')
  return eventId ? <FromEvent eventId={eventId} /> : <NoteWizard />
}

export default function CrearNotaVentaPage() {
  return (
    <Suspense fallback={<ListSkeleton label="Cargando" />}>
      <CrearNota />
    </Suspense>
  )
}
