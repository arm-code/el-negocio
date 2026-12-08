// app/tools/inventario/importar/page.tsx
// Carga inicial del catálogo desde Excel. Solo administradores; no es parte del uso diario.
'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { PageHeader } from '@/components/admin/page-header'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { inventarioApi } from '@/lib/inventario/api'
import { ITEM_KIND_LABEL, formatQuantity } from '@/lib/inventario/labels'
import { cn } from '@/lib/utils'
import type { InventoryImportPreview } from '@/lib/inventario/types'

const FILE_MAX_BYTES = 5 * 1024 * 1024

const errorText = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'

export default function ImportarPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<InventoryImportPreview | null>(null)
  const [downloading, setDownloading] = useState(false)

  const downloadTemplate = async () => {
    setDownloading(true)
    try {
      const blob = await inventarioApi.downloadImportTemplate()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'plantilla-inventario.xlsx'
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error('No se pudo descargar la plantilla', { description: errorText(err) })
    } finally {
      setDownloading(false)
    }
  }

  const previewMutation = useMutation({
    mutationFn: (f: File) => inventarioApi.previewImport(f),
    onSuccess: setPreview,
    onError: (err) => {
      setPreview(null)
      toast.error('No se pudo revisar el archivo', { description: errorText(err) })
    },
  })

  const commitMutation = useMutation({
    mutationFn: (f: File) => inventarioApi.commitImport(f),
    onSuccess: ({ created }) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(`Listo: ${created} ${created === 1 ? 'artículo cargado' : 'artículos cargados'}`)
      router.push('/tools/inventario')
    },
    onError: (err) => toast.error('No se cargó nada', { description: errorText(err) }),
  })

  const pickFile = (f: File | undefined) => {
    if (!f) return
    if (!/\.xlsx$/i.test(f.name)) {
      toast.error('Elige un archivo de Excel (.xlsx).')
      return
    }
    if (f.size > FILE_MAX_BYTES) {
      toast.error('El archivo pesa más de 5 MB.')
      return
    }
    setFile(f)
    setPreview(null)
    previewMutation.mutate(f)
  }

  const canLoad = preview && preview.problems.length === 0 && preview.ready > 0

  return (
    <div className="space-y-2 pb-28 sm:pb-8">
      <BackLink href="/tools/inventario" label="Inventario" />
      <PageHeader
        title="Cargar desde Excel"
        description="Para dar de alta muchos artículos de una vez. Se hace una sola vez, al empezar."
      />

      <div className="space-y-6">
        {/* Paso 1 */}
        <Card className="gap-3 p-4">
          <h2 className="text-base font-semibold">1. Descarga la plantilla</h2>
          <p className="text-[15px] text-muted-foreground">
            Llénala con tus artículos: uno por renglón. Solo el nombre es obligatorio. La hoja
            &quot;Instrucciones&quot; explica cada columna.
          </p>
          <Button variant="outline" className={cn(TOUCH, 'w-full sm:w-auto')} onClick={downloadTemplate} disabled={downloading}>
            {downloading ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
            Descargar plantilla
          </Button>
        </Card>

        {/* Paso 2 */}
        <Card className="gap-3 p-4">
          <h2 className="text-base font-semibold">2. Sube el archivo lleno</h2>
          <p className="text-[15px] text-muted-foreground">Antes de guardar te mostramos qué se va a cargar.</p>
          <Button className={cn(TOUCH, 'w-full sm:w-auto')} onClick={() => inputRef.current?.click()} disabled={previewMutation.isPending}>
            {previewMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <FileSpreadsheet aria-hidden />}
            {file ? 'Elegir otro archivo' : 'Elegir archivo'}
          </Button>
          {file && <p className="truncate text-sm text-muted-foreground">{file.name}</p>}
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              pickFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </Card>

        {/* Paso 3: lo que se encontró */}
        {preview && (
          <Card className="gap-4 p-4" aria-live="polite">
            <h2 className="text-base font-semibold">3. Revisa y carga</h2>

            {preview.problems.length > 0 ? (
              <div className="space-y-3">
                <p className="flex items-start gap-2 text-[15px] text-destructive">
                  <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
                  {preview.problems.length === 1
                    ? 'Un renglón tiene algo que corregir.'
                    : `${preview.problems.length} renglones tienen algo que corregir.`}{' '}
                  Corrige el archivo y vuelve a subirlo; no se cargó nada.
                </p>
                <ul className="divide-y rounded-xl border">
                  {preview.problems.slice(0, 100).map((p) => (
                    <li key={p.row} className="px-4 py-3">
                      <p className="text-[15px] font-medium">
                        Renglón {p.row}
                        {p.name && <span className="font-normal text-muted-foreground"> · {p.name}</span>}
                      </p>
                      <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
                        {p.errors.map((e) => (
                          <li key={e}>{e}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
                {preview.problems.length > 100 && (
                  <p className="text-sm text-muted-foreground">Y {preview.problems.length - 100} más.</p>
                )}
              </div>
            ) : preview.ready === 0 ? (
              <p className="text-[15px] text-muted-foreground">El archivo no tiene artículos. ¿Borraste todo, incluso los nombres?</p>
            ) : (
              <p className="flex items-start gap-2 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                Todo bien: {preview.ready} {preview.ready === 1 ? 'artículo listo' : 'artículos listos'} para cargar.
              </p>
            )}

            {(preview.newCategories.length > 0 || preview.newLocations.length > 0) && (
              <div className="space-y-1 text-[15px] text-muted-foreground">
                {preview.newCategories.length > 0 && <p>Categorías nuevas: {preview.newCategories.join(', ')}</p>}
                {preview.newLocations.length > 0 && <p>Ubicaciones nuevas: {preview.newLocations.join(', ')}</p>}
              </div>
            )}

            {preview.sample.length > 0 && (
              <div className="space-y-2">
                <h3 className={LABEL}>
                  {preview.ready > preview.sample.length ? `Los primeros ${preview.sample.length}` : 'Lo que se va a cargar'}
                </h3>
                <ul className="divide-y rounded-xl border">
                  {preview.sample.map((s) => (
                    <li key={s.row} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium">{s.name}</p>
                        <p className="text-sm text-muted-foreground">{ITEM_KIND_LABEL[s.kind]}</p>
                      </div>
                      <span className="shrink-0 text-[15px] tabular-nums">{formatQuantity(s.quantity, s.unit)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {canLoad && (
              <Button className={cn(TOUCH, 'w-full')} onClick={() => file && commitMutation.mutate(file)} disabled={commitMutation.isPending}>
                {commitMutation.isPending ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden />
                    Cargando…
                  </>
                ) : (
                  `Cargar ${preview.ready} ${preview.ready === 1 ? 'artículo' : 'artículos'}`
                )}
              </Button>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}
