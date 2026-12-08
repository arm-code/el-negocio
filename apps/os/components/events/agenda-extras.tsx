'use client'

// Lo que El Negocio OS agrega al detalle de algo agendado: sus documentos, su nota de
// venta y el contrato de servicio que el negocio ya usaba.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { AgendaEvent } from '@el-negocio/tool-agenda'
import { LinkedDocuments } from '@el-negocio/tool-documents'
import { DetailSection } from '@/components/ui/detail'
import { Skeleton } from '@/components/ui/skeleton'
import { InlineError } from '@/components/ui/states'
import { DocumentActions } from '@/components/documents/document-actions'
import { PrintEventContractDocument } from '@/components/documents/event-contract-document'
import { TO_API } from '@/lib/agenda-storage'
import { financeApi } from '@/lib/api/finance'
import { defaultBusinessConfig } from '@/lib/config'
import { toSlug } from '@/lib/display'
import { NoteShortageWarning } from '@/components/inventario/Availability'
import { EventNoteLink } from '@/components/events/event-note-link'
import { eventNotesApi } from '@/lib/api/event-notes'

export function AgendaExtras({ event }: { event: AgendaEvent }) {
  const queryClient = useQueryClient()

  // Bajo 'agenda' para que se refresque junto con lo agendado
  const linkKey = ['agenda', 'note-link', event.id]
  const link = useQuery({
    queryKey: linkKey,
    queryFn: async () => (await financeApi.getBusinessEventById(event.id)).noteId ?? null,
    staleTime: 0,
  })
  // La misma consulta que la tarjeta: el folio sale para el contrato sin pedirlo dos veces
  const linked = useQuery({
    queryKey: ['salesNotes', 'event-link', link.data],
    queryFn: () => eventNotesApi.get(link.data!),
    enabled: Boolean(link.data),
  }).data
  const config = useQuery({ queryKey: ['businessConfig'], queryFn: () => financeApi.getConfig() })

  const save = useMutation({
    mutationFn: (noteId: string | null) => financeApi.linkEventNote(event.id, noteId),
    onSuccess: async (_, noteId) => {
      queryClient.setQueryData(linkKey, noteId)
      await queryClient.invalidateQueries({ queryKey: ['salesNotes'] })
      // Al ligarla, lo que renta toma la fecha del evento
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(noteId ? 'Nota ligada' : 'Nota desligada')
    },
    onError: (error) =>
      toast.error('No se pudo cambiar la nota', {
        description: error instanceof Error && error.message ? error.message : 'Revisa tu conexión.',
      }),
  })


  return (
    <>
      <LinkedDocuments
        eventId={event.id}
        openHref={(id) => `/tools/documentos?doc=${encodeURIComponent(id)}`}
        newHref={
          event.status === 'cancelled' ? undefined : `/tools/documentos?agenda=${encodeURIComponent(event.id)}`
        }
      />

      <DetailSection title="Nota de venta">
        {link.isError ? (
          <InlineError message="No se pudo cargar la nota ligada." onRetry={() => link.refetch()} />
        ) : link.data === undefined ? (
          <Skeleton className="h-11 w-full rounded-xl" />
        ) : (
          <EventNoteLink event={event} noteId={link.data} onChange={(id) => save.mutate(id)} saving={save.isPending} />
        )}
        {link.data && <NoteShortageWarning noteId={link.data} />}
      </DetailSection>

      <DetailSection title="Contrato de servicio">
        <DocumentActions
          placement="inline"
          filename={`contrato-${toSlug(event.clientName ?? event.title, 'evento')}`}
          exportNode={
            <PrintEventContractDocument
              business={config.data || defaultBusinessConfig}
              event={{
                id: event.id,
                folio: event.folio,
                name: event.title,
                cost: event.total ?? 0,
                date: event.date,
                clientName: event.clientName,
                clientPhone: event.clientPhone,
                eventAddress: event.place,
                status: TO_API[event.status],
                guaranteeDocument: event.guarantee,
                notes: event.notes,
                noteFolio: linked?.folio,
              }}
            />
          }
        />
      </DetailSection>
    </>
  )
}
