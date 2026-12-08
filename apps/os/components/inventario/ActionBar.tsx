// components/inventario/ActionBar.tsx
// Los botones de guardar de una lista larga: siempre a la mano. En el celular quedan
// arriba de la barra de navegación; en computadora, pegados al fondo de la lista.
'use client'

import { cn } from '@/lib/utils'

export function ActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t bg-background/95 px-4 py-3 backdrop-blur-xl',
        'md:sticky md:bottom-4 md:rounded-xl md:border md:shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  )
}
