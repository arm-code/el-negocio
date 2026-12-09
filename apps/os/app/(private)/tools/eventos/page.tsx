'use client'

// `?evento=<id>` abre ese evento (p. ej. al volver de crear su nota).

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AgendaHome } from '@el-negocio/tool-agenda'
import { AGENDA_EXTRA_BLOCKS, AgendaExtras, useUsedExtras } from '@/components/events/agenda-extras'
import { ListSkeleton } from '@/components/ui/states'

const PATH = '/tools/eventos'

function Agenda() {
  const params = useSearchParams()
  const router = useRouter()
  // Se lee una sola vez, al entrar
  const [openEventId] = useState(() => params.get('evento') ?? undefined)

  // Ya leÃ­do: recargar la pantalla no debe volver a abrirlo
  useEffect(() => {
    if (params.size > 0) router.replace(PATH, { scroll: false })
  }, [params, router])

  return (
    <AgendaHome
      openEventId={openEventId}
      extraBlocks={AGENDA_EXTRA_BLOCKS}
      useUsedExtras={useUsedExtras}
      renderExtra={(event, wanted) => <AgendaExtras event={event} wanted={wanted} />}
    />
  )
}

export default function AgendaPage() {
  return (
    <Suspense fallback={<ListSkeleton label="Cargando agenda" />}>
      <Agenda />
    </Suspense>
  )
}
