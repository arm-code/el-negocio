'use client'

import { useBusinessInfo, useBusinessInfoReady } from '../hooks/use-business-info'
import { useSalesNote } from '../hooks/use-sales-notes'
import { toSlug } from '@el-negocio/ui/display'
import { DocumentActions } from './document-actions'
import { PrintSaleNoteDocument } from './sale-note-document'

/** Guardar o compartir como imagen o PDF una nota ya guardada; para usarlo fuera de la lista de notas. */
export function NoteShareActions({ noteId }: { noteId: string }) {
  const { data: note } = useSalesNote(noteId)
  const business = useBusinessInfo()
  const businessReady = useBusinessInfoReady()
  if (!note) return null

  const kind = note.status === 'quote' ? 'cotizacion' : 'nota'
  return (
    <DocumentActions
      placement="inline"
      disabled={!businessReady}
      filename={`${kind}-${toSlug(note.folio, 'folio')}`}
      exportNode={<PrintSaleNoteDocument note={note} business={business} />}
    />
  )
}
