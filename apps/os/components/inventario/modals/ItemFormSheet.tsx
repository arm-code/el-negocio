// components/inventario/modals/ItemFormSheet.tsx
// Alta y edición de un artículo en el mismo formulario. Lo indispensable es el nombre;
// todo lo demás es opcional, para que dar de alta sea rápido.
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import * as yup from 'yup'
import { Camera, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'

import { inventarioApi } from '@/lib/inventario/api'
import { ITEM_KINDS, UNITS, isCountedUnit, parseQuantity } from '@/lib/inventario/labels'
import { useAuth } from '@/lib/auth'
import { parseAmount } from '@/lib/display'
import { cn } from '@/lib/utils'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { LABEL, TOUCH } from '@/components/ui/detail'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BarcodeScanner, ScanButton } from '@/components/inventario/BarcodeScanner'
import type {
  CreateInventoryItemDto,
  InventoryCategory,
  InventoryItem,
  InventoryItemKind,
  InventoryItemStatus,
  InventoryLocation,
  InventoryUnit,
  UpdateInventoryItemDto,
} from '@/lib/inventario/types'

// Los demás estados (fuera, dañado, perdido) los ponen los movimientos
const EDITABLE_STATUSES: readonly { value: InventoryItemStatus; label: string }[] = [
  { value: 'available', label: 'Disponible' },
  { value: 'maintenance', label: 'En mantenimiento' },
  { value: 'retired', label: 'Retirado' },
]

const PHOTO_MAX_BYTES = 10 * 1024 * 1024
/** Tope al teclear el nombre: corto, como se lo dirías al cliente. */
const NAME_MAX = 80

/* ─── Validación ────────────────────────────────────────────────────────── */

const optionalAmount = () =>
  yup
    .number()
    .transform((_, original) => (original === '' || original == null ? undefined : parseAmount(original)))
    .typeError('Escribe un precio, por ejemplo 150 o 150.50')
    .min(0, 'No puede ser negativo')
    .max(10_000_000, 'Revisa la cantidad, parece demasiado alta')
    .optional()

const optionalQuantity = () =>
  yup
    .number()
    .transform((_, original) => (original === '' || original == null ? undefined : parseQuantity(original)))
    .typeError('Escribe una cantidad, por ejemplo 12 o 1.5')
    .min(0, 'No puede ser negativo')
    .max(1_000_000_000, 'Revisa la cantidad, parece demasiado alta')
    .optional()

const itemSchema = yup.object({
  // Al teclear el tope es NAME_MAX (80); aquí sigue en 200 para poder corregir artículos con nombres largos de antes
  name: yup.string().trim().required('Escribe el nombre').max(200, 'Máximo 200 caracteres'),
  kind: yup.string().oneOf(ITEM_KINDS.map((k) => k.value)).required(),
  unit: yup.string().oneOf(UNITS.map((u) => u.value)).required(),
  sku: yup.string().trim().max(100, 'Máximo 100 caracteres').optional(),
  description: yup.string().trim().max(500, 'Máximo 500 caracteres').optional(),
  categoryId: yup.string().optional(),
  salePrice: optionalAmount(),
  rentPrice: optionalAmount(),
  costPrice: optionalAmount(),
  initialStock: optionalQuantity(),
  minStock: optionalQuantity(),
  locationId: yup.string().optional(),
  status: yup.string().optional(),
  hasSerials: yup.boolean().optional(),
})

type ItemFormData = yup.InferType<typeof itemSchema>

/** Vacío en el formulario = sin valor (null) al editar, para poder borrarlo. */
const orNull = (value: number | undefined) => (value === undefined ? null : value)

/* ─── Componente ────────────────────────────────────────────────────────── */

interface ItemFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sin artículo: alta nueva. Con artículo: edición. */
  item?: InventoryItem | null
  categories: InventoryCategory[]
  locations: InventoryLocation[]
  /** Código ya leído con la cámara, para dar de alta lo que no se encontró. */
  initialSku?: string
}

export default function ItemFormSheet({
  open,
  onOpenChange,
  item,
  categories,
  locations,
  initialSku,
}: ItemFormSheetProps) {
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const isEditing = Boolean(item)
  const [showMore, setShowMore] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(itemSchema),
    defaultValues: { kind: 'sell', unit: 'pz' },
  })

  const nameLength = (watch('name') ?? '').length
  const kind = watch('kind') as InventoryItemKind
  const unit = watch('unit') as InventoryUnit
  const categoryId = watch('categoryId')
  const locationId = watch('locationId')
  const status = watch('status')
  const hasSerials = watch('hasSerials')
  const stockValue = parseQuantity(watch('initialStock'))

  // Vista previa de la foto nueva; se libera al cambiarla o cerrar
  const photoPreview = useMemo(() => (photoFile ? URL.createObjectURL(photoFile) : null), [photoFile])
  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview)
  }, [photoPreview])
  const shownPhoto = photoPreview ?? (removePhoto ? null : item?.photoUrl ?? null)

  // Cada vez que se abre: formulario limpio, o con los datos del artículo
  useEffect(() => {
    if (!open) return
    if (item) {
      reset({
        name: item.name,
        kind: item.kind,
        unit: item.unit,
        sku: item.sku ?? '',
        description: item.description ?? '',
        categoryId: item.categoryId ?? undefined,
        salePrice: item.salePrice ?? undefined,
        rentPrice: item.rentPrice ?? undefined,
        costPrice: item.costPrice ?? undefined,
        minStock: item.minStock ?? undefined,
        status: item.status,
        hasSerials: item.hasSerials,
      })
    } else {
      reset({
        kind: 'sell',
        unit: 'pz',
        sku: initialSku ?? '',
        // Con una sola ubicación no hay nada que decidir
        locationId: locations.length === 1 ? locations[0].id : undefined,
      })
    }
    setPhotoFile(null)
    setRemovePhoto(false)
    setShowMore((Boolean(initialSku) && !item) || Boolean(item?.description))
  }, [open, item, locations, reset, initialSku])

  const saveMutation = useMutation({
    mutationFn: async (data: ItemFormData) => {
      const base = {
        name: data.name,
        kind: data.kind as InventoryItemKind,
        unit: data.unit as InventoryUnit,
        sku: data.sku ?? '',
        description: data.description ?? '',
        categoryId: data.categoryId || null,
        hasSerials: isCountedUnit(data.unit as InventoryUnit) && Boolean(data.hasSerials),
        salePrice: orNull(data.salePrice),
        rentPrice: data.kind === 'return' ? orNull(data.rentPrice) : null,
        minStock: orNull(data.minStock),
        // Al empleado no se le muestra ni se le envía
        ...(isAdmin ? { costPrice: orNull(data.costPrice) } : {}),
      }

      let saved: InventoryItem
      if (item) {
        const payload: UpdateInventoryItemDto = { ...base, status: data.status as InventoryItemStatus | undefined }
        saved = await inventarioApi.updateItem(item.id, payload)
      } else {
        const payload: CreateInventoryItemDto = {
          ...base,
          initialStock: data.initialStock && data.initialStock > 0 ? data.initialStock : undefined,
          initialLocationId: data.initialStock && data.locationId ? data.locationId : undefined,
        }
        saved = await inventarioApi.createItem(payload)
      }

      // La foto va aparte: si falla, el artículo ya quedó guardado
      try {
        if (photoFile) saved = await inventarioApi.uploadItemPhoto(saved.id, photoFile)
        else if (removePhoto && item?.photoUrl) saved = await inventarioApi.deleteItemPhoto(saved.id)
      } catch (err) {
        const message = err instanceof Error && err.message ? err.message : 'Intenta de nuevo.'
        toast.error('El artículo se guardó, pero la foto no', { description: message })
      }
      return saved
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'items'] })
      toast.success(isEditing ? 'Cambios guardados' : 'Artículo creado')
      onOpenChange(false)
    },
    onError: (err: unknown) => {
      console.error('[ItemFormSheet] save', err)
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo guardar', { description: message })
    },
  })

  const onSubmit = handleSubmit((data) => {
    // Una pieza o una caja no se parten
    if (isCountedUnit(data.unit as InventoryUnit)) {
      for (const field of ['initialStock', 'minStock'] as const) {
        const value = data[field]
        if (value !== undefined && !Number.isInteger(value)) {
          setError(field, { message: 'Esta unidad se cuenta en enteros' })
          setShowMore(field === 'minStock' || showMore)
          return
        }
      }
    }
    saveMutation.mutate(data)
  })

  const pickPhoto = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Elige una foto (jpg, png o webp).')
      return
    }
    if (file.size > PHOTO_MAX_BYTES) {
      toast.error('La foto pesa más de 10 MB.')
      return
    }
    setPhotoFile(file)
    setRemovePhoto(false)
  }

  const hasStock = Number.isFinite(stockValue) && stockValue > 0
  const askLocation = !isEditing && locations.length > 0 && hasStock
  const moreOpen =
    showMore || Boolean(errors.sku || errors.costPrice || errors.minStock || (errors.salePrice && kind === 'return'))
  const priceField = kind === 'return' ? 'rentPrice' : kind === 'sell' ? 'salePrice' : null

  return (
    <AppBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar artículo' : 'Nuevo artículo'}
      footer={
        <Button type="submit" form="item-form" className={cn(TOUCH, 'w-full')} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              Guardando…
            </>
          ) : isEditing ? (
            'Guardar cambios'
          ) : (
            'Guardar artículo'
          )}
        </Button>
      }
    >
      <form id="item-form" noValidate onSubmit={onSubmit} className="space-y-8">
        {/* 1. ¿Qué es? */}
        <div className="space-y-2">
          <label htmlFor="item-name" className={LABEL}>
            Nombre
          </label>
          <Input
            id="item-name"
            autoFocus={!isEditing}
            autoComplete="off"
            maxLength={NAME_MAX}
            placeholder="Ej. Cemento gris 50 kg"
            aria-invalid={Boolean(errors.name)}
            className={cn('h-12 rounded-xl text-base', errors.name && 'border-destructive')}
            {...register('name')}
          />
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs text-muted-foreground">Un nombre corto, como lo dirías al cliente.</p>
            <span
              className={cn('shrink-0 text-xs tabular-nums text-muted-foreground', nameLength >= NAME_MAX && 'text-destructive')}
              aria-hidden="true"
            >
              {nameLength}/{NAME_MAX}
            </span>
          </div>
          {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
        </div>

        {/* 2. ¿Qué pasa con él? */}
        <section className="space-y-3">
          <h3 className={LABEL}>¿Qué pasa con este artículo?</h3>
          <div role="group" aria-label="Qué pasa con este artículo" className="flex flex-wrap gap-2">
            {ITEM_KINDS.map((k) => (
              <Chip key={k.value} label={k.label} selected={kind === k.value} onClick={() => setValue('kind', k.value)} />
            ))}
          </div>
          <p className="text-[15px] text-muted-foreground">{ITEM_KINDS.find((k) => k.value === kind)?.hint}</p>
        </section>

        {/* 3. ¿Cuánto tienes y en qué se cuenta? */}
        <div className="space-y-2">
          <label htmlFor={isEditing ? 'item-unit' : 'item-stock'} className={LABEL}>
            {isEditing ? 'Se cuenta en' : <>¿Cuánto tienes? <span className="font-normal">(opcional)</span></>}
          </label>
          <div className="flex gap-2">
            {!isEditing && (
              <Input
                id="item-stock"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                maxLength={14}
                aria-invalid={Boolean(errors.initialStock)}
                className={cn('h-12 min-w-0 flex-1 rounded-xl text-base tabular-nums', errors.initialStock && 'border-destructive')}
                {...register('initialStock')}
              />
            )}
            <Select value={unit} onValueChange={(value) => setValue('unit', value as InventoryUnit)}>
              <SelectTrigger
                id="item-unit"
                aria-label="Unidad"
                className={cn('h-12 rounded-xl text-base', isEditing ? 'w-full' : 'w-40 shrink-0')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNITS.map((u) => (
                  <SelectItem key={u.value} value={u.value} className="min-h-11 text-base">
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {errors.initialStock && <p className="text-sm text-destructive">{errors.initialStock.message}</p>}
        </div>

        {/* 4. ¿Dónde está? Solo cuando hay algo que ubicar */}
        {askLocation && (
          <section className="space-y-3">
            <h3 className={LABEL}>
              Dónde lo guardas <span className="font-normal">(opcional)</span>
            </h3>
            <div role="group" aria-label="Lugar" className="flex flex-wrap gap-2">
              {locations.map((l) => (
                <Chip
                  key={l.id}
                  label={l.name}
                  selected={locationId === l.id}
                  onClick={() => setValue('locationId', locationId === l.id ? undefined : l.id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* 5. El precio que importa según lo que pasa con él */}
        {priceField && (
          <div className="space-y-2">
            <label htmlFor="item-price" className={LABEL}>
              {priceField === 'rentPrice' ? 'Precio de renta' : 'Precio de venta'}{' '}
              <span className="font-normal">(opcional)</span>
            </label>
            <MoneyInput id="item-price" invalid={Boolean(errors[priceField])} {...register(priceField)} />
            {errors[priceField] && <p className="text-sm text-destructive">{errors[priceField]?.message}</p>}
          </div>
        )}

        {/* 6. Lo que casi nunca cambia */}
        <section className="space-y-6">
          {!moreOpen && (
            <Button
              type="button"
              variant="ghost"
              className="-ml-3 h-11 rounded-xl px-3 text-[15px] text-primary hover:text-primary"
              onClick={() => setShowMore(true)}
            >
              Más opciones
            </Button>
          )}

          {moreOpen && (
            <div className="space-y-8 border-t pt-6">
              {/* Foto */}
              <section className="space-y-3">
                <h3 className={LABEL}>
                  Foto <span className="font-normal">(opcional)</span>
                </h3>
                <div className="flex items-center gap-3">
                  {shownPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- la foto puede venir del API o ser local
                    <img src={shownPhoto} alt="" className="size-20 shrink-0 rounded-xl border object-cover" />
                  ) : (
                    <div className="flex size-20 shrink-0 items-center justify-center rounded-xl border border-dashed text-muted-foreground">
                      <Camera className="size-6" aria-hidden />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" className={TOUCH} onClick={() => photoInputRef.current?.click()}>
                      {shownPhoto ? 'Cambiar foto' : 'Tomar o elegir foto'}
                    </Button>
                    {shownPhoto && (
                      <Button
                        type="button"
                        variant="ghost"
                        className={cn(TOUCH, 'text-muted-foreground')}
                        onClick={() => {
                          setPhotoFile(null)
                          setRemovePhoto(true)
                        }}
                      >
                        <X aria-hidden />
                        Quitar
                      </Button>
                    )}
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                    onChange={(e) => {
                      pickPhoto(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </div>
              </section>

              {/* Descripción */}
              <div className="space-y-2">
                <label htmlFor="item-description" className={LABEL}>
                  Descripción <span className="font-normal">(opcional)</span>
                </label>
                <textarea
                  id="item-description"
                  maxLength={500}
                  rows={3}
                  placeholder="Marca, medidas, color… lo que no cabe en el nombre"
                  aria-invalid={Boolean(errors.description)}
                  className={cn(
                    'flex min-h-20 w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    errors.description && 'border-destructive'
                  )}
                  {...register('description')}
                />
                {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
              </div>

              {/* Código */}
              <div className="space-y-2">
                <label htmlFor="item-sku" className={LABEL}>
                  Código <span className="font-normal">(opcional)</span>
                </label>
                <div className="flex gap-2">
                  <Input
                    id="item-sku"
                    autoComplete="off"
                    maxLength={100}
                    placeholder="El de la etiqueta o uno tuyo"
                    aria-invalid={Boolean(errors.sku)}
                    className={cn('h-12 min-w-0 flex-1 rounded-xl font-mono text-base', errors.sku && 'border-destructive')}
                    {...register('sku')}
                  />
                  <ScanButton onClick={() => setScannerOpen(true)} />
                </div>
                {errors.sku && <p className="text-sm text-destructive">{errors.sku.message}</p>}
              </div>

              {/* Categoría */}
              <section className="space-y-3">
                <h3 className={LABEL}>
                  Categoría <span className="font-normal">(opcional)</span>
                </h3>
                {categories.length === 0 ? (
                  <p className="text-[15px] text-muted-foreground">
                    No tienes categorías.{' '}
                    <Link href="/tools/inventario/categorias" className="font-medium text-primary underline-offset-4 hover:underline">
                      Crear una
                    </Link>
                  </p>
                ) : (
                  <div role="group" aria-label="Categoría" className="flex flex-wrap gap-2">
                    {categories.map((c) => (
                      <Chip
                        key={c.id}
                        label={c.name}
                        selected={categoryId === c.id}
                        onClick={() => setValue('categoryId', categoryId === c.id ? '' : c.id)}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Lo que te cuesta: solo administradores */}
              {isAdmin && (
                <div className="space-y-2">
                  <label htmlFor="item-cost" className={LABEL}>
                    Lo que te cuesta <span className="font-normal">(opcional, solo lo ven los administradores)</span>
                  </label>
                  <MoneyInput id="item-cost" invalid={Boolean(errors.costPrice)} {...register('costPrice')} />
                  {errors.costPrice && <p className="text-sm text-destructive">{errors.costPrice.message}</p>}
                </div>
              )}

              {/* Quien renta a veces también vende */}
              {kind === 'return' && (
                <div className="space-y-2">
                  <label htmlFor="item-sale" className={LABEL}>
                    Precio de venta <span className="font-normal">(opcional)</span>
                  </label>
                  <MoneyInput id="item-sale" invalid={Boolean(errors.salePrice)} {...register('salePrice')} />
                  {errors.salePrice && <p className="text-sm text-destructive">{errors.salePrice.message}</p>}
                </div>
              )}

              {/* Para resurtir a tiempo */}
              <div className="space-y-2">
                <label htmlFor="item-min" className={LABEL}>
                  Avísame cuando queden <span className="font-normal">(opcional)</span>
                </label>
                <div className="relative">
                  <Input
                    id="item-min"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    maxLength={14}
                    aria-invalid={Boolean(errors.minStock)}
                    className={cn('h-12 rounded-xl pr-14 text-base tabular-nums', errors.minStock && 'border-destructive')}
                    {...register('minStock')}
                  />
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base text-muted-foreground">
                    {unit}
                  </span>
                </div>
                {errors.minStock && <p className="text-sm text-destructive">{errors.minStock.message}</p>}
              </div>

              {/* Un kilo o un litro no lleva número de serie */}
              {isCountedUnit(unit) && (
                <label htmlFor="item-serials" className="flex min-h-12 cursor-pointer items-center gap-3 text-base">
                  <Checkbox
                    id="item-serials"
                    checked={hasSerials === true}
                    onCheckedChange={(checked) => setValue('hasSerials', checked === true)}
                  />
                  Cada pieza tiene número de serie
                </label>
              )}

              {isEditing && (
                <section className="space-y-3">
                  <h3 className={LABEL}>Estado</h3>
                  <div role="group" aria-label="Estado" className="flex flex-wrap gap-2">
                    {EDITABLE_STATUSES.map((s) => (
                      <Chip key={s.value} label={s.label} selected={status === s.value} onClick={() => setValue('status', s.value)} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </section>
      </form>

      <BarcodeScanner
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        title="Código del artículo"
        onDetected={(code) => {
          setValue('sku', code, { shouldValidate: true })
          setScannerOpen(false)
        }}
      />
    </AppBottomSheet>
  )
}

/* ─── Subcomponentes ────────────────────────────────────────────────────── */

function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant={selected ? 'default' : 'outline'}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(TOUCH, 'px-4')}
    >
      <span className="truncate">{label}</span>
    </Button>
  )
}

const MoneyInput = ({ invalid, ...props }: React.ComponentProps<typeof Input> & { invalid?: boolean }) => (
  <div className="relative">
    <span
      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base text-muted-foreground"
      aria-hidden
    >
      $
    </span>
    <Input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      maxLength={13}
      aria-invalid={invalid}
      className={cn('h-12 rounded-xl pl-8 text-base tabular-nums', invalid && 'border-destructive')}
      {...props}
    />
  </div>
)
