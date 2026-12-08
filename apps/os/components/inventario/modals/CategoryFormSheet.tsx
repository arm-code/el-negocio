// components/inventario/modals/CategoryFormSheet.tsx
// Alta y edición de una categoría en el mismo formulario.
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
import type { InventoryCategory } from '@/lib/inventario/types'

const categorySchema = yup.object({
  name: yup.string().trim().required('Escribe un nombre').max(100, 'Máximo 100 caracteres'),
})

interface CategoryFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sin categoría: alta nueva. Con categoría: edición. */
  category?: InventoryCategory | null
}

export default function CategoryFormSheet({ open, onOpenChange, category }: CategoryFormSheetProps) {
  const queryClient = useQueryClient()
  const isEditing = Boolean(category)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: yupResolver(categorySchema) })

  useEffect(() => {
    if (open) reset({ name: category?.name ?? '' })
  }, [open, category, reset])

  const saveMutation = useMutation({
    mutationFn: (name: string) =>
      category ? inventarioApi.updateCategory(category.id, { name }) : inventarioApi.createCategory({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'categories'] })
      // Los artículos muestran el nombre de su categoría
      queryClient.invalidateQueries({ queryKey: ['inventory', 'items'] })
      toast.success(isEditing ? 'Cambios guardados' : 'Categoría creada')
      onOpenChange(false)
    },
    onError: (err: unknown) => {
      console.error('[CategoryFormSheet] save', err)
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo guardar', { description: message })
    },
  })

  const onSubmit = handleSubmit(({ name }) => saveMutation.mutate(name))

  return (
    <AppBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar categoría' : 'Nueva categoría'}
      footer={
        <Button type="submit" form="category-form" className={cn(TOUCH, 'w-full')} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              Guardando…
            </>
          ) : isEditing ? (
            'Guardar cambios'
          ) : (
            'Guardar categoría'
          )}
        </Button>
      }
    >
      <form id="category-form" noValidate onSubmit={onSubmit} className="space-y-8">
        <div className="space-y-2">
          <label htmlFor="category-name" className={LABEL}>
            Nombre
          </label>
          <Input
            id="category-name"
            autoFocus={!isEditing}
            autoComplete="off"
            maxLength={100}
            placeholder="Ej. Abarrotes, Herramienta, Papelería"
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
