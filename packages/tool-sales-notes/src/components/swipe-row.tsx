'use client'

import { useRef, useState, type ReactNode } from 'react'
import { cn } from '@el-negocio/ui/utils'

const ACTION_WIDTH = 88
/** Cuánto hay que arrastrar para que la fila se quede abierta. */
const OPEN_THRESHOLD = 40
/** Movimiento mínimo para decidir si el gesto es horizontal o un scroll. */
const INTENT_PX = 8

export type SwipeSide = 'left' | 'right' | null

interface SwipeRowProps {
  children: ReactNode
  /** Lado abierto: 'left' = fila corrida a la izquierda (muestra la acción derecha). */
  open: SwipeSide
  onOpenChange: (side: SwipeSide) => void
  /** Acción que aparece al deslizar a la izquierda (derecha de la fila). */
  endAction: { label: string; icon: ReactNode; className: string; onClick: () => void }
  /** Acción que aparece al deslizar a la derecha (izquierda de la fila). */
  startAction: { label: string; icon: ReactNode; className: string; onClick: () => void }
}

/** Fila deslizable solo con el dedo: en escritorio no cambia nada. */
export function SwipeRow({ children, open, onOpenChange, endAction, startAction }: SwipeRowProps) {
  const [drag, setDrag] = useState<number | null>(null)
  const gesture = useRef<{ x: number; y: number; base: number; active: boolean; dead: boolean } | null>(null)

  const base = open === 'left' ? -ACTION_WIDTH : open === 'right' ? ACTION_WIDTH : 0
  const offset = drag ?? base

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType !== 'touch') return
    gesture.current = { x: e.clientX, y: e.clientY, base, active: false, dead: false }
  }

  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || g.dead) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.active) {
      if (Math.abs(dy) > INTENT_PX && Math.abs(dy) > Math.abs(dx)) {
        g.dead = true
        return
      }
      if (Math.abs(dx) < INTENT_PX) return
      g.active = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    setDrag(Math.max(-ACTION_WIDTH, Math.min(ACTION_WIDTH, g.base + dx)))
  }

  function finish() {
    const g = gesture.current
    gesture.current = null
    if (!g?.active || drag === null) return setDrag(null)
    const next: SwipeSide = drag <= -OPEN_THRESHOLD ? 'left' : drag >= OPEN_THRESHOLD ? 'right' : null
    setDrag(null)
    onOpenChange(next)
  }

  /** Con la fila abierta, tocarla solo la cierra (no abre el detalle). */
  function onClickCapture(e: React.MouseEvent) {
    if (open) {
      e.preventDefault()
      e.stopPropagation()
      onOpenChange(null)
    }
  }

  function renderAction(side: 'start' | 'end', a: SwipeRowProps['endAction']) {
    const visible = side === 'end' ? offset < 0 : offset > 0
    return (
      <button
        type="button"
        tabIndex={visible ? 0 : -1}
        aria-hidden={!visible}
        onClick={() => {
          onOpenChange(null)
          a.onClick()
        }}
        style={{ width: ACTION_WIDTH }}
        className={cn(
          'absolute inset-y-0 flex flex-col items-center justify-center gap-1 text-sm font-medium text-white',
          side === 'end' ? 'right-0' : 'left-0',
          a.className
        )}
      >
        {a.icon}
        {a.label}
      </button>
    )
  }

  return (
    <div className="relative overflow-hidden">
      {renderAction('start', startAction)}
      {renderAction('end', endAction)}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClickCapture={onClickCapture}
        style={{ transform: `translateX(${offset}px)`, touchAction: 'pan-y' }}
        className={cn('relative bg-card', drag === null && 'transition-transform duration-200 ease-out')}
      >
        {children}
      </div>
    </div>
  )
}
