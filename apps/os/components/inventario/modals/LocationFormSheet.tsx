// components/inventario/modals/LocationFormSheet.tsx
// Alta y edición de una ubicación en el mismo formulario.
'use client'

import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import * as yup from 'yup'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { inventarioApi } from '@/lib/inventario/api'
import { cn } from '@/lib/utils'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LABEL, TOUCH } from '@/components/ui/detail'
import type { InventoryLocation } from '@/lib/inventario/types'

const locationSchema = yup.object({
  name: yup.string().trim().required('Escribe un nombre').max(100, 'Máximo 100 caracteres'),
})

interface LocationFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sin ubicación: alta nueva. Con ubicación: edición. */
  location?: InventoryLocation | null
}

export default function LocationFormSheet({ open, onOpenChange, location }: LocationFormSheetProps) {
  const queryClient = useQueryClient()
  const isEditing = Boolean(location)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: yupResolver(locationSchema) })

  useEffect(() => {
    if (open) reset({ name: location?.name ?? '' })
  }, [open, location, reset])

  const saveMutation = useMutation({
    mutationFn: (data: { name: string }) =>
      location ? inventarioApi.updateLocation(location.id, data) : inventarioApi.createLocation(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'locations'] })
      // Los artículos muestran el nombre de su ubicación
      queryClient.invalidateQueries({ queryKey: ['inventory', 'items'] })
      toast.success(isEditing ? 'Cambios guardados' : 'Ubicación creada')
      onOpenChange(false)
    },
    onError: (err: unknown) => {
      console.error('[LocationFormSheet] save', err)
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo guardar', { description: message })
    },
  })

  return (
    <AppBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar ubicación' : 'Nueva ubicación'}
      footer={
        <Button type="submit" form="location-form" className={cn(TOUCH, 'w-full')} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              Guardando…
            </>
          ) : isEditing ? (
            'Guardar cambios'
          ) : (
            'Guardar ubicación'
          )}
        </Button>
      }
    >
      <form
        id="location-form"
        noValidate
        onSubmit={handleSubmit((data) => saveMutation.mutate({ name: data.name }))}
        className="space-y-8"
      >
        <div className="space-y-2">
          <label htmlFor="location-name" className={LABEL}>
            Nombre
          </label>
          <Input
            id="location-name"
            autoFocus={!isEditing}
            autoComplete="off"
            maxLength={100}
            placeholder="Ej. Bodega, Mostrador, Salón 3°B"
            aria-invalid={Boolean(errors.name)}
            className={cn('h-12 rounded-xl text-base', errors.name && 'border-destructive')}
            {...register('name')}
          />
          {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
        </div>

      </form>
    </AppBottomSheet>
  )
}
