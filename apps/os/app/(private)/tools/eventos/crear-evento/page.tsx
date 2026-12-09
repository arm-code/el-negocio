'use client'

// Dirección de acceso directo: abre la agenda ya en la captura.
import { AgendaHome } from '@el-negocio/tool-agenda'
import { AGENDA_EXTRA_BLOCKS, AgendaExtras, useUsedExtras } from '@/components/events/agenda-extras'

export default function AgendarPage() {
  return (
    <AgendaHome
      startNew
      extraBlocks={AGENDA_EXTRA_BLOCKS}
      useUsedExtras={useUsedExtras}
      renderExtra={(event, wanted) => <AgendaExtras event={event} wanted={wanted} />}
    />
  )
}
