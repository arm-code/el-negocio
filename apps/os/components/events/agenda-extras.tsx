'use client'

// Lo que El Negocio OS agrega a lo agendado: su nota de venta (con guardar/compartir como
// imagen o PDF) y sus documentos. No aplican a todo, así que solo salen si ya hay algo
// ligado o si se pidieron en el formulario de agendar o corregir.

import { FileSignature, FileText } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { AgendaEvent, ExtraBlock } from '@el-negocio/tool-agenda'
import { LinkedDocuments, useDocuments } from '@el-negocio/tool-documents'
import { NoteShareActions, SalesNotesProvider } from '@el-negocio/tool-sales-notes'
import { salesNotesConfig } from '@/lib/sales-notes-config'
import { DetailSection } from '@el-negocio/ui/detail'
import { Skeleton } from '@/components/ui/skeleton'
import { InlineError } from '@/components/ui/states'
import { financeApi } from '@/lib/api/finance'
import { NoteShortageWarning } from '@/components/inventario/Availability'
import { EventNoteLink } from '@/components/events/event-note-link'

/** Lo que se puede pedir al agendar o corregir; la agenda lo ofrece como "+ ...". */
export const AGENDA_EXTRA_BLOCKS: ExtraBlock[] = [
  {
    key: 'note',
    label: 'Nota o cotización',
    icon: <FileText aria-hidden="true" />,
    hint: 'Al guardar podrás ligar una nota que ya tengas o crear una nueva.',
  },
  {
    key: 'contract',
    label: 'Contrato o pagaré',
    icon: <FileSignature aria-hidden="true" />,
    hint: 'Al guardar podrás hacer el contrato o pagaré de esto.',
  },
]

// Bajo 'agenda' para que se refresque junto con lo agendado
const linkKey = (eventId: string) => ['agenda', 'note-link', eventId]

function useNoteLink(eventId: string | undefined) {
  return useQuery({
    queryKey: linkKey(eventId ?? ''),
    queryFn: async () => (await financeApi.getBusinessEventById(eventId!)).noteId ?? null,
    enabled: Boolean(eventId),
    staleTime: 0,
  })
}

/** Qué de lo extra ya tiene algo ligado, para no ofrecerlo otra vez al corregir. */
export function useUsedExtras(event?: AgendaEvent): string[] {
  const link = useNoteLink(event?.id)
  const docs = useDocuments()
  const used: string[] = []
  if (link.data) used.push('note')
  if (event && (docs.data ?? []).some((d) => d.eventId === event.id)) used.push('contract')
  return used
}

export function AgendaExtras({ event, wanted = [] }: { event: AgendaEvent; wanted?: string[] }) {
  const queryClient = useQueryClient()
  const link = useNoteLink(event.id)
  const hasDocs = (useDocuments().data ?? []).some((d) => d.eventId === event.id)
  const cancelled = event.status === 'cancelled'

  const showNote = Boolean(link.data) || wanted.includes('note') || link.isError
  const showDocs = hasDocs || wanted.includes('contract')

  const save = useMutation({
    mutationFn: (noteId: string | null) => financeApi.linkEventNote(event.id, noteId),
    onSuccess: async (_, noteId) => {
      queryClient.setQueryData(linkKey(event.id), noteId)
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
        newHref={cancelled ? undefined : `/tools/documentos?agenda=${encodeURIComponent(event.id)}`}
        showEmpty={showDocs}
      />

      {showNote && (
        <DetailSection title="Nota de venta" ruled>
          {link.isError ? (
            <InlineError message="No se pudo cargar la nota ligada." onRetry={() => link.refetch()} />
          ) : link.data === undefined ? (
            <Skeleton className="h-11 w-full rounded-xl" />
          ) : (
            <EventNoteLink event={event} noteId={link.data} onChange={(id) => save.mutate(id)} saving={save.isPending} />
          )}
          {link.data && <NoteShortageWarning noteId={link.data} />}
          {link.data && (
            <SalesNotesProvider config={salesNotesConfig}>
              <NoteShareActions noteId={link.data} />
            </SalesNotesProvider>
          )}
        </DetailSection>
      )}
    </>
  )
}
