// components/inventario/OptionSheet.tsx
// Elegir una opción en una hoja con botones grandes, en lugar de un menú pequeño.
'use client'

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { TOUCH } from '@/components/ui/detail'
import { cn } from '@/lib/utils'

export function OptionSheet({
  open,
  onOpenChange,
  title,
  value,
  options,
  onChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <AppBottomSheet open={open} onOpenChange={onOpenChange} title={title}>
      <div role="radiogroup" aria-label={title} className="space-y-2">
        {options.map((o) => (
          <Button
            key={o.value}
            role="radio"
            aria-checked={value === o.value}
            variant={value === o.value ? 'default' : 'outline'}
            onClick={() => onChange(o.value)}
            className={cn(TOUCH, 'w-full justify-start px-4')}
          >
            {o.label}
          </Button>
        ))}
      </div>
    </AppBottomSheet>
  )
}
