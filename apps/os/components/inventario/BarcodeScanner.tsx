// components/inventario/BarcodeScanner.tsx
// Lee un código de barras o QR con la cámara del celular. Si no hay cámara o no se da
// permiso, se puede escribir el código a mano.
'use client'

import { useEffect, useRef, useState } from 'react'
import { ScanBarcode } from 'lucide-react'
import type { IScannerControls } from '@zxing/browser'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface BarcodeScannerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Se llama una sola vez con el código leído o escrito. */
  onDetected: (code: string) => void
  title?: string
}

type CameraState = 'starting' | 'scanning' | 'denied' | 'unavailable'

function cameraMessage(state: CameraState): string | null {
  if (state === 'denied') return 'No se dio permiso para usar la cámara. Puedes permitirlo en los ajustes del navegador o escribir el código.'
  if (state === 'unavailable') return 'No se pudo abrir la cámara en este dispositivo. Escribe el código.'
  return null
}

export function BarcodeScanner({ open, onOpenChange, onDetected, title = 'Leer código' }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<CameraState>('starting')
  const [typed, setTyped] = useState('')
  // Si quien lo usa pasa una función nueva en cada render, la cámara no se reinicia
  const onDetectedRef = useRef(onDetected)
  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  useEffect(() => {
    if (!open) return
    setState('starting')
    setTyped('')

    let controls: IScannerControls | null = null
    let cancelled = false
    let done = false

    const start = async () => {
      // La cámara solo existe en páginas seguras (https o localhost)
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unavailable')
        return
      }
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        const reader = new BrowserMultiFormatReader()
        // El elemento de video aparece después de abrir el diálogo
        const video = videoRef.current
        if (cancelled || !video) return
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false },
          video,
          (result, _error, scanControls) => {
            if (!result || done) return
            done = true
            scanControls.stop()
            onDetectedRef.current(result.getText().trim())
          }
        )
        if (cancelled) controls.stop()
        else setState('scanning')
      } catch (err) {
        if (cancelled) return
        const name = err instanceof DOMException ? err.name : ''
        setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable')
      }
    }

    // Un cuadro después, para que el video ya esté en la página
    const frame = requestAnimationFrame(() => void start())
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      controls?.stop()
    }
  }, [open])

  const message = cameraMessage(state)
  const submitTyped = () => {
    const code = typed.trim()
    if (code) onDetected(code)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl sm:w-full">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Apunta la cámara al código de barras o QR.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {message ? (
            <p className="rounded-xl bg-muted px-4 py-3 text-[15px] text-muted-foreground">{message}</p>
          ) : (
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-black">
              <video ref={videoRef} className="size-full object-cover" muted playsInline aria-label="Vista de la cámara" />
              {/* Guía para centrar el código */}
              <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-white/80" aria-hidden />
              {state === 'starting' && (
                <p className="absolute inset-x-0 bottom-3 text-center text-sm text-white/90">Abriendo la cámara…</p>
              )}
            </div>
          )}

          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault()
              submitTyped()
            }}
          >
            <label htmlFor="scanner-typed" className={LABEL}>
              O escríbelo
            </label>
            <div className="flex gap-2">
              <Input
                id="scanner-typed"
                autoComplete="off"
                inputMode="text"
                maxLength={100}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="h-12 rounded-xl font-mono text-base"
              />
              <Button type="submit" className={cn(TOUCH, 'shrink-0')} disabled={!typed.trim()}>
                Usar
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Botón de cámara para poner junto a un campo de código o un buscador. */
export function ScanButton({ onClick, label = 'Leer código con la cámara' }: { onClick: () => void; label?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="size-12 shrink-0 rounded-xl"
    >
      <ScanBarcode className="size-5" aria-hidden />
    </Button>
  )
}
