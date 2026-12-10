// features/sales-notes/components/note-wizard.tsx
'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, ChevronRight, Loader2, MapPin, Minus, Phone, Plus, Save, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { computeNoteTotals, itemAmount, IVA_RATE } from '../lib/calculations'
import { formatCurrency, genId } from '../lib/format'
import { CUSTOMER_FIELDS, readCustomerFields, rememberCustomerFields, type CustomerField } from '../lib/prefs'
import { useSaveSalesNote } from '../hooks/use-sales-notes'
import { useBusinessInfo, useBusinessInfoReady } from '../hooks/use-business-info'
import { useSalesNotesConfig } from '../provider'
import { userMessageOf, type CatalogItem } from '../ports'
import type { Note, NoteItem, NoteStatus } from '../types'
import { ConceptField } from './concept-field'
import { PrintSaleNoteDocument } from './sale-note-document'
import { NoteCardPreview } from './note-card-preview'
import { DocumentActions } from './document-actions'
import { PageHeader } from '@el-negocio/ui/page-header'
import { Button } from '@el-negocio/ui/button'
import { Card } from '@el-negocio/ui/card'
import { Input } from '@el-negocio/ui/input'
import { Label } from '@el-negocio/ui/label'
import { RadioGroup, RadioGroupItem } from '@el-negocio/ui/radio-group'
import { AppBottomSheet } from '@el-negocio/ui/app-bottom-sheet'
import { ConfirmDialog } from '@el-negocio/ui/confirm-dialog'
import { capitalize, toSlug } from '@el-negocio/ui/display'
import { cn } from '@el-negocio/ui/utils'

type Step = 1 | 2 | 3

/** Límites de captura: evitan datos absurdos o documentos imposibles de imprimir. */
const LIMITS = {
  name: 80,
  phone: 20,
  address: 120,
  description: 80,
  notes: 500,
  minQuantity: 1,
  maxQuantity: 100_000,
  maxPrice: 10_000_000,
} as const

/** Convierte lo tecleado en un número entre 0 y `max` (nunca negativo, NaN ni infinito). */
function toBoundedNumber(raw: string, max: number): number {
  const value = Number(raw)
  if (!Number.isFinite(value)) return 0
  return Math.min(Math.max(value, 0), max)
}

/** Lo que se oculta en móvil mientras el teclado está abierto (barra inferior, cabecera, subtítulos). */
const HIDE_WHEN_TYPING = '[html[data-typing]_&]:hidden'

/**
 * Marca la página como "escribiendo" mientras un campo de texto tiene el foco, para que
 * la barra inferior y la cabecera de la app cedan su espacio al teclado. También centra
 * el campo enfocado cuando el teclado termina de abrir.
 */
function useTypingMode() {
  useEffect(() => {
    const root = document.documentElement
    const isField = (el: EventTarget | null): el is HTMLElement =>
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
    let hideTimer: ReturnType<typeof setTimeout> | undefined
    let scrollTimer: ReturnType<typeof setTimeout> | undefined

    function onFocusIn(e: FocusEvent) {
      if (!isField(e.target)) return
      if (e.target instanceof HTMLInputElement && ['checkbox', 'radio', 'date'].includes(e.target.type)) return
      clearTimeout(hideTimer)
      root.setAttribute('data-typing', '')
      const target = e.target
      clearTimeout(scrollTimer)
      scrollTimer = setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    }
    function onFocusOut() {
      // Al pasar de un campo a otro el foco sale y entra: se espera para no parpadear
      clearTimeout(hideTimer)
      hideTimer = setTimeout(() => {
        if (!isField(document.activeElement)) root.removeAttribute('data-typing')
      }, 120)
    }

    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    // El nombre se enfoca solo al montar, antes de que exista este listener
    const active = document.activeElement
    if (isField(active) && !(active instanceof HTMLInputElement && ['checkbox', 'radio', 'date'].includes(active.type))) {
      root.setAttribute('data-typing', '')
    }
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      clearTimeout(hideTimer)
      clearTimeout(scrollTimer)
      root.removeAttribute('data-typing')
    }
  }, [])
}

/** Enter en un campo: pasa al siguiente (por id) o ejecuta una acción, en vez de enviar o nada. */
function onEnter(next: string | (() => void)) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    if (typeof next === 'function') next()
    else document.getElementById(next)?.focus()
  }
}

const CUSTOMER_FIELD_INFO: Record<
  CustomerField,
  { id: string; label: string; placeholder: string; icon: typeof Phone }
> = {
  phone: { id: 'cphone', label: 'Teléfono', placeholder: 'Ej. 656 123 4567', icon: Phone },
  address: { id: 'caddr', label: 'Dirección', placeholder: 'Lugar de entrega', icon: MapPin },
}

function emptyItem(): NoteItem {
  return { id: genId('it'), description: '', quantity: 1, unitPrice: 0 }
}

/** Hoy en la zona del dispositivo, YYYY-MM-DD. */
function localToday(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function kindLabel(status: NoteStatus): string {
  return status === 'quote' ? 'Cotización' : 'Nota'
}

const STEP_ENTER = 'animate-in fade-in slide-in-from-right-4 duration-300 motion-reduce:animate-none'

/** Datos con que empieza una nota nueva, p. ej. tomados de algo agendado. */
export interface NoteDraft {
  customer?: { name?: string; phone?: string; address?: string }
  rentOutDate?: string
  rentReturnDate?: string
}

interface NoteWizardProps {
  /** Si viene, el asistente edita esa nota; si no, crea una nueva. */
  initialNote?: Note
  /** Para una nota nueva: con qué datos empieza. */
  draft?: NoteDraft
  /** Después de crear la nota (no al editar). Si falla, la nota ya quedó guardada. */
  onCreated?: (note: Note) => Promise<void> | void
  /** A dónde volver al terminar o cancelar. Si falta, a la lista de notas. */
  exitHref?: string
}

/** Asistente de 3 pasos para crear o editar una nota de venta / cotización. */
export function NoteWizard({ initialNote, draft, onCreated, exitHref }: NoteWizardProps) {
  const router = useRouter()
  const { routes, copy, catalog } = useSalesNotesConfig()
  const isEditing = Boolean(initialNote)
  const business = useBusinessInfo()
  const businessReady = useBusinessInfoReady()
  const saveMutation = useSaveSalesNote(initialNote?.id)
  useTypingMode()

  const [step, setStep] = useState<Step>(1)

  const [customerName, setCustomerName] = useState(initialNote?.customer.name ?? draft?.customer?.name ?? '')
  const [customerPhone, setCustomerPhone] = useState(initialNote?.customer.phone ?? draft?.customer?.phone ?? '')
  const [customerAddress, setCustomerAddress] = useState(
    initialNote?.customer.address ?? draft?.customer?.address ?? ''
  )

  const [items, setItems] = useState<NoteItem[]>(() =>
    initialNote?.items.length ? initialNote.items : [emptyItem()]
  )
  // Teléfono y dirección son opcionales: salen como botones "+" y se recuerda cuáles se usan
  const [customerFieldsOpen, setCustomerFieldsOpen] = useState<CustomerField[]>(() => {
    const filled: Record<CustomerField, boolean> = {
      phone: Boolean(customerPhone),
      address: Boolean(customerAddress),
    }
    const remembered = initialNote ? [] : readCustomerFields()
    return CUSTOMER_FIELDS.filter((field) => filled[field] || remembered.includes(field))
  })
  const customerFieldsClosed = CUSTOMER_FIELDS.filter((field) => !customerFieldsOpen.includes(field))
  /** El dato recién agregado recibe el cursor. */
  const [justAddedField, setJustAddedField] = useState<CustomerField | null>(null)

  function addCustomerField(field: CustomerField) {
    setCustomerFieldsOpen((open) => CUSTOMER_FIELDS.filter((f) => open.includes(f) || f === field))
    setJustAddedField(field)
  }

  function removeCustomerField(field: CustomerField) {
    setCustomerFieldsOpen((open) => open.filter((f) => f !== field))
    if (field === 'phone') setCustomerPhone('')
    else setCustomerAddress('')
  }

  /** Enter / "Siguiente": al siguiente dato abierto, o al paso 2 si no hay más. */
  function focusAfterCustomerField(current: CustomerField | null) {
    const index = current ? CUSTOMER_FIELDS.indexOf(current) : -1
    const next = CUSTOMER_FIELDS.slice(index + 1).find((f) => customerFieldsOpen.includes(f))
    if (next) document.getElementById(CUSTOMER_FIELD_INFO[next].id)?.focus()
    else handleNextStep1()
  }

  // El concepto que se edita en la hoja inferior (null = hoja cerrada)
  const [editingId, setEditingId] = useState<string | null>(null)
  const editing = items.find((it) => it.id === editingId)
  // Mientras la hoja se cierra su contenido sigue pintado: se recuerda el último concepto abierto
  const shownRef = useRef<NoteItem | undefined>(undefined)
  if (editing) shownRef.current = editing
  const shown = shownRef.current
  const described = items.filter((it) => it.description.trim() !== '')

  const [applyIva, setApplyIva] = useState(initialNote?.applyIva ?? false)
  const [notes, setNotes] = useState(initialNote?.notes ?? '')
  const [notesOpen, setNotesOpen] = useState(false)
  const [status, setStatus] = useState<NoteStatus>(initialNote?.status ?? 'quote')

  // Lo que se renta: cuándo sale y cuándo regresa
  const [rentOutDate, setRentOutDate] = useState(initialNote?.rentOutDate ?? draft?.rentOutDate ?? localToday())
  const [rentReturnDate, setRentReturnDate] = useState(initialNote?.rentReturnDate ?? draft?.rentReturnDate ?? '')

  // Los artículos del catálogo ya ligados (al editar se leen; al escoger se agregan)
  const [picked, setPicked] = useState<Record<string, CatalogItem>>({})
  const initialIds = useMemo(
    () => [...new Set((initialNote?.items ?? []).map((it) => it.inventoryItemId).filter(Boolean) as string[])],
    [initialNote]
  )
  const linkedQuery = useQuery({
    queryKey: ['salesNotes', 'catalog-items', initialIds],
    queryFn: () => catalog!.get(initialIds),
    enabled: Boolean(catalog) && initialIds.length > 0,
  })
  useEffect(() => {
    if (!linkedQuery.data) return
    setPicked((prev) => ({ ...Object.fromEntries(linkedQuery.data.map((i) => [i.id, i])), ...prev }))
  }, [linkedQuery.data])
  const isRental = (it: NoteItem) => Boolean(it.inventoryItemId && picked[it.inventoryItemId]?.kind === 'return')
  const hasRental = items.some(isRental)
  const [savedNote, setSavedNote] = useState<Note | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)

  const ivaRate = initialNote?.ivaRate ?? IVA_RATE
  const totals = useMemo(() => computeNoteTotals(items, applyIva, ivaRate), [items, applyIva, ivaRate])

  // Detecta cambios sin guardar comparando contra la foto del primer render (sin ids de conceptos).
  const snapshot = JSON.stringify([
    customerName,
    customerPhone,
    customerAddress,
    items.map((it) => [it.description, it.quantity, it.unitPrice, it.inventoryItemId ?? null, it.detail ?? null]),
    [rentOutDate, rentReturnDate],
    applyIva,
    notes,
    status,
  ])
  const [initialSnapshot] = useState(snapshot)
  const isDirty = snapshot !== initialSnapshot

  const exitTo = exitHref ?? routes.list

  function requestExit() {
    if (isDirty && !savedNote) setConfirmExit(true)
    else router.push(exitTo)
  }

  function handleNextStep1() {
    if (!customerName.trim()) {
      toast.error('Falta el nombre del cliente')
      return
    }
    setStep(2)
  }

  function handleNextStep2() {
    if (described.length === 0) {
      toast.error('Agrega al menos un concepto con descripción')
      return
    }
    const missingQuantity = described.find((it) => it.quantity < LIMITS.minQuantity)
    if (missingQuantity) {
      setEditingId(missingQuantity.id)
      toast.error(`La cantidad debe ser al menos ${LIMITS.minQuantity}`)
      return
    }
    if (hasRental && rentReturnDate && rentOutDate && rentReturnDate < rentOutDate) {
      toast.error('La fecha de regreso no puede ser antes de la de salida')
      return
    }
    setStep(3)
  }

  function updateItem(id: string, patch: Partial<NoteItem>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  }

  function pickItem(id: string, item: CatalogItem) {
    setPicked((prev) => ({ ...prev, [item.id]: item }))
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? {
              ...it,
              description: item.name,
              detail: item.description,
              inventoryItemId: item.id,
              unitPrice: item.price ?? it.unitPrice,
            }
          : it
      )
    )
  }

  function addItem() {
    // Uno en blanco a la vez: se reutiliza en vez de apilar vacíos que la nota descarta
    let target = items.find((it) => it.description.trim() === '')
    if (!target) {
      target = emptyItem()
      const created = target
      setItems((prev) => [...prev, created])
    }
    setEditingId(target.id)
    // Cuando la hoja ya abrió, el cursor va a la descripción
    const id = target.id
    setTimeout(() => document.getElementById(`desc-${id}`)?.focus(), 200)
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const filtered = prev.filter((it) => it.id !== id)
      return filtered.length > 0 ? filtered : [emptyItem()]
    })
  }

  /** Cierra la hoja; un concepto que quedó sin descripción se descarta (si hay otros). */
  function closeConceptSheet() {
    const current = editing
    setEditingId(null)
    if (current && current.description.trim() === '' && items.length > 1) removeItem(current.id)
  }

  /** Aviso de disponibilidad del artículo del catálogo ligado a un concepto. */
  function renderAvailability(item: NoteItem) {
    const found = item.inventoryItemId ? picked[item.inventoryItemId] : undefined
    const Availability = catalog?.RentalAvailability
    if (found?.kind === 'return' && Availability && rentOutDate) {
      return (
        <Availability
          itemId={found.id}
          quantity={item.quantity}
          from={rentOutDate}
          to={rentReturnDate && rentReturnDate >= rentOutDate ? rentReturnDate : rentOutDate}
          noteId={initialNote?.id}
        />
      )
    }
    // Al editar, lo que ya tomó esta nota no aparece como disponible
    if (!found || isEditing || item.quantity <= found.available) return null
    return (
      <p role="status" className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
        Solo hay {found.available} {found.unit}.{' '}
        {found.kind === 'return'
          ? 'Si sale hoy, no alcanza.'
          : 'Se guarda igual y el artículo queda para contar.'}
      </p>
    )
  }

  function handleSave() {
    if (!isEditing) rememberCustomerFields(customerFieldsOpen)
    saveMutation.mutate(
      {
        customer: {
          name: customerName.trim(),
          phone: customerPhone.trim() || undefined,
          address: customerAddress.trim() || undefined,
        },
        items: items
          .filter((it) => it.description.trim() !== '')
          .map((it) => ({ ...it, description: it.description.trim() })),
        applyIva,
        ivaRate,
        notes: notes.trim() || undefined,
        status,
        rentOutDate: hasRental ? rentOutDate || undefined : undefined,
        rentReturnDate: hasRental ? rentReturnDate || undefined : undefined,
      },
      {
        onSuccess: async (note) => {
          if (!isEditing && onCreated) {
            try {
              await onCreated(note)
            } catch (error) {
              toast.error(userMessageOf(error) ?? 'La nota se guardó, pero no se pudo terminar lo demás.')
            }
          }
          toast.success(isEditing ? 'Cambios guardados' : 'Nota guardada')
          setSavedNote(note)
        },
        onError: (error) => {
          toast.error(userMessageOf(error) ?? copy.saveError)
        },
      }
    )
  }

  // Footer de navegación. En móvil va fijo sobre la barra inferior (o sobre el teclado al escribir),
  // así los botones nunca se mueven; "Cancelar" es la X de arriba. En escritorio queda en la tarjeta.
  const renderWizardFooter = (primaryAction: () => void, primaryLabel: string, showBack = true) => (
    <div
      className={cn(
        'border-t bg-background p-3 md:flex md:items-center md:justify-between md:bg-muted/30 md:p-5',
        'max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-40',
        'max-md:shadow-[0_-4px_12px_-6px_rgb(0_0_0/0.15)] max-md:[html[data-typing]_&]:bottom-0'
      )}
    >
      <Button
        type="button"
        variant="ghost"
        onClick={requestExit}
        className="hidden h-11 text-muted-foreground md:inline-flex"
      >
        Cancelar
      </Button>

      <div className="mx-auto flex max-w-lg gap-3 md:mx-0 md:max-w-none">
        {showBack && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setStep((s) => (s - 1) as Step)}
            className="h-12 px-4 sm:h-11"
          >
            <ArrowLeft aria-hidden="true" />
            Atrás
          </Button>
        )}
        <Button
          type="button"
          onClick={primaryAction}
          disabled={saveMutation.isPending}
          className="h-12 flex-1 px-8 sm:h-11 sm:flex-none"
        >
          {saveMutation.isPending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : step === 3 ? (
            <Save aria-hidden="true" />
          ) : null}
          {primaryLabel}
          {step !== 3 && <ArrowRight aria-hidden="true" />}
        </Button>
      </div>
    </div>
  )

  return (
    <div className="space-y-4 pb-36 md:space-y-6 md:pb-8">
      <div className={HIDE_WHEN_TYPING}>
        <PageHeader
          title={isEditing ? `Editar ${kindLabel(initialNote!.status).toLowerCase()}` : 'Nueva nota'}
          description={isEditing ? initialNote!.folio : undefined}
        />
      </div>

      <div className="flex items-center gap-2">
        <div
          role="progressbar"
          aria-label="Progreso"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={step}
          aria-valuetext={`Paso ${step} de 3`}
          className="flex flex-1 items-center gap-2 px-1"
        >
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors motion-reduce:transition-none',
                step >= n ? 'bg-primary' : 'bg-muted'
              )}
            />
          ))}
        </div>
        {/* En móvil, Cancelar vive aquí para dejar libre la barra de botones */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={requestExit}
          aria-label="Cancelar"
          className="size-9 shrink-0 rounded-full text-muted-foreground md:hidden"
        >
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>

      {/* ─── PASO 1 ──────────────────────────────────────────────── */}
      {step === 1 && (
        <section aria-labelledby="step-1-title" className={STEP_ENTER}>
          <div className="mb-4">
            <h2 id="step-1-title" className="text-lg font-semibold">
              Datos del cliente
            </h2>
            <p className={cn('text-sm text-muted-foreground', HIDE_WHEN_TYPING)}>
              Paso 1 de 3: ¿A quién le estás vendiendo o cotizando?
            </p>
          </div>
          <Card className="gap-0 py-0">
            <div className="space-y-5 p-4 sm:p-5">
              <div className="space-y-2">
                <Label htmlFor="cname">
                  Nombre <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="cname"
                  value={customerName}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setCustomerName(e.target.value)}
                  placeholder="Nombre completo / negocio"
                  maxLength={LIMITS.name}
                  autoComplete="off"
                  autoCapitalize="words"
                  enterKeyHint="next"
                  onKeyDown={onEnter(() => focusAfterCustomerField(null))}
                  className="h-11 text-base"
                  autoFocus
                />
              </div>
              {customerFieldsOpen.map((field) => {
                const info = CUSTOMER_FIELD_INFO[field]
                return (
                  <div key={field} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor={info.id}>{info.label}</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="-my-2 -mr-2 size-11 rounded-full text-muted-foreground"
                        aria-label={`Quitar ${info.label.toLowerCase()}`}
                        onClick={() => removeCustomerField(field)}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                    <Input
                      id={info.id}
                      inputMode={field === 'phone' ? 'tel' : undefined}
                      value={field === 'phone' ? customerPhone : customerAddress}
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        field === 'phone' ? setCustomerPhone(e.target.value) : setCustomerAddress(e.target.value)
                      }
                      placeholder={info.placeholder}
                      maxLength={field === 'phone' ? LIMITS.phone : LIMITS.address}
                      autoCapitalize={field === 'address' ? 'sentences' : undefined}
                      autoComplete="off"
                      autoFocus={justAddedField === field}
                      enterKeyHint="next"
                      onKeyDown={onEnter(() => focusAfterCustomerField(field))}
                      className="h-11 text-base"
                    />
                  </div>
                )
              })}

              {customerFieldsClosed.length > 0 && (
                <div role="group" aria-label="Agregar datos" className="flex flex-wrap gap-1 border-t pt-3">
                  {customerFieldsClosed.map((field) => {
                    const { label, icon: Icon } = CUSTOMER_FIELD_INFO[field]
                    return (
                      <Button
                        key={field}
                        type="button"
                        variant="ghost"
                        className="h-11 rounded-xl px-3 text-muted-foreground"
                        onClick={() => addCustomerField(field)}
                      >
                        <Plus aria-hidden="true" />
                        <Icon aria-hidden="true" />
                        {label}
                      </Button>
                    )
                  })}
                </div>
              )}
            </div>
            {renderWizardFooter(handleNextStep1, 'Siguiente', false)}
          </Card>
        </section>
      )}

      {/* ─── PASO 2 ────────────────────────────────────────────── */}
      {step === 2 && (
        <section aria-labelledby="step-2-title" className={STEP_ENTER}>
          <div className="mb-4">
            <h2 id="step-2-title" className="text-lg font-semibold">
              Conceptos
            </h2>
            <p className={cn('text-sm text-muted-foreground', HIDE_WHEN_TYPING)}>
              Paso 2 de 3: ¿Qué artículos o servicios incluyes?
            </p>
          </div>

          <Card className="gap-0 py-0">
            {described.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">
                Aún no agregas conceptos.
              </p>
            ) : (
              <>
                <ul className="divide-y">
                  {items.map((item) =>
                    item.description.trim() === '' ? null : (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setEditingId(item.id)}
                          className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 active:bg-muted/50 sm:px-5"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold text-foreground">
                              {capitalize(item.description)}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {item.quantity} x {formatCurrency(item.unitPrice)}
                              {isRental(item) && ' · De renta'}
                            </span>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-primary">
                            {formatCurrency(itemAmount(item))}
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </button>
                      </li>
                    )
                  )}
                </ul>
              </>
            )}

            {/* Fechas de lo que se renta: salen del inventario y deben volver */}
            {hasRental && (
              <fieldset className="space-y-3 border-t bg-primary/5 p-4 sm:p-5">
                <legend className="sr-only">Fechas de la renta</legend>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">¿Cuándo sale y cuándo regresa?</p>
                  <p className="text-sm text-muted-foreground">
                    Los conceptos marcados “De renta” salen del inventario y deben regresar.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="rent-out">Fecha de salida</Label>
                    <Input
                      id="rent-out"
                      type="date"
                      value={rentOutDate}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setRentOutDate(e.target.value)}
                      className="h-11 min-w-0 bg-background px-2.5 text-[15px]"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rent-back">Fecha de regreso</Label>
                    <Input
                      id="rent-back"
                      type="date"
                      value={rentReturnDate}
                      min={rentOutDate || undefined}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setRentReturnDate(e.target.value)}
                      className="h-11 min-w-0 bg-background px-2.5 text-[15px]"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {rentOutDate && rentOutDate > localToday()
                    ? 'Queda apartado: sale del inventario cuando marques que ya salió.'
                    : 'Sale del inventario al guardar la nota.'}
                </p>
              </fieldset>
            )}

            {described.length > 0 && (
              <div className="flex items-center justify-between border-t bg-muted/20 px-4 py-3 text-sm sm:px-5">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold tabular-nums">{formatCurrency(totals.subtotal)}</span>
              </div>
            )}

            <div className="p-4 sm:p-5">
              <Button type="button" variant="outline" onClick={addItem} className="h-11 w-full border-dashed text-primary">
                <Plus aria-hidden="true" />
                {described.length > 0 ? 'Agregar otro concepto' : 'Agregar concepto'}
              </Button>
            </div>
            {renderWizardFooter(handleNextStep2, 'Siguiente')}
          </Card>
        </section>
      )}

      {/* ─── PASO 3 ───────────────────────────────────────── */}
      {step === 3 && (
        <section aria-labelledby="step-3-title" className={STEP_ENTER}>
          <div className="mb-4">
            <h2 id="step-3-title" className="text-lg font-semibold">
              Detalles finales
            </h2>
            <p className={cn('text-sm text-muted-foreground', HIDE_WHEN_TYPING)}>
              Paso 3 de 3: Ajustes, notas adicionales y guardado.
            </p>
          </div>

          <Card className="gap-0 py-0">
            <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-2 lg:gap-6">
              <div className="space-y-4 lg:order-last lg:flex lg:flex-col lg:justify-end">
                {/* Resumen primero: el total siempre queda a la vista, aunque el teclado abra */}
                <div className="space-y-2 rounded-xl border bg-muted/30 p-4">
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="font-medium tabular-nums">{formatCurrency(totals.subtotal)}</span>
                  </div>
                  {applyIva && (
                    <div className="flex justify-between text-sm text-muted-foreground">
                      <span>IVA ({Math.round(ivaRate * 100)}%)</span>
                      <span className="font-medium tabular-nums">{formatCurrency(totals.iva)}</span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between border-t pt-2">
                    <span className="text-base font-semibold">Total a cobrar</span>
                    <span className="text-2xl font-bold tabular-nums text-primary">{formatCurrency(totals.total)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Tipo de documento</Label>
                  <RadioGroup
                    value={status}
                    onValueChange={(v) => setStatus(v as NoteStatus)}
                    className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
                  >
                    {(
                      [
                        ['quote', 'Cotización'],
                        ['issued', 'Nota de venta'],
                      ] as const
                    ).map(([value, label]) => (
                      <div key={value}>
                        <RadioGroupItem value={value} id={value} className="peer sr-only" />
                        <Label
                          htmlFor={value}
                          className="flex h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold text-muted-foreground transition-colors peer-data-[state=checked]:bg-background peer-data-[state=checked]:text-foreground peer-data-[state=checked]:shadow-sm peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 motion-reduce:transition-none"
                        >
                          {label}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  <p className="text-xs text-muted-foreground">
                    {status === 'quote' ? 'Precio propuesto, aún sin confirmar.' : 'Venta confirmada.'}
                  </p>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3">
                  <span className="flex flex-col">
                    <span className="text-[15px] font-semibold">Incluir IVA ({Math.round(ivaRate * 100)}%)</span>
                    <span className="text-xs text-muted-foreground">Se suma al total</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={applyIva}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setApplyIva(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="relative h-6 w-11 shrink-0 rounded-full bg-muted-foreground/30 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 motion-reduce:transition-none motion-reduce:after:transition-none"
                  />
                </label>

                {/* Colapsadas: lo común es no escribir nada y así el teclado ni se abre */}
                {notesOpen || notes ? (
                  <div className="space-y-2">
                    <Label htmlFor="obs">Notas u observaciones</Label>
                    <textarea
                      id="obs"
                      value={notes}
                      onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setNotes(e.target.value)}
                      placeholder="Condiciones de pago, validez de la cotización..."
                      maxLength={LIMITS.notes}
                      className="flex min-h-20 w-full resize-none rounded-xl border border-input bg-background px-4 py-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    />
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setNotesOpen(true)
                      setTimeout(() => document.getElementById('obs')?.focus(), 50)
                    }}
                    className="h-11 w-full border-dashed text-primary"
                  >
                    <Plus aria-hidden="true" />
                    Agregar observaciones
                  </Button>
                )}
              </div>
            </div>

            {renderWizardFooter(handleSave, isEditing ? 'Guardar cambios' : 'Finalizar y guardar')}
          </Card>
        </section>
      )}

      {/* Edición de un concepto: la hoja se ajusta al teclado y "Listo" siempre se ve */}
      <AppBottomSheet
        open={editing !== undefined}
        onOpenChange={(o) => !o && closeConceptSheet()}
        title="Concepto"
        footer={
          shown && (
            <div className="flex gap-3">
              {(items.length > 1 || shown.description.trim() !== '') && (
                <Button
                  type="button"
                  variant="outline"
                  aria-label="Eliminar este concepto"
                  className="h-12 px-4 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setEditingId(null)
                    removeItem(shown.id)
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
              <Button type="button" className="h-12 flex-1" onClick={closeConceptSheet}>
                Listo
              </Button>
            </div>
          )
        }
      >
        {shown && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`desc-${shown.id}`}>Descripción</Label>
              {catalog ? (
                <ConceptField
                  id={`desc-${shown.id}`}
                  value={shown.description}
                  onChange={(text) => updateItem(shown.id, { description: text })}
                  maxLength={LIMITS.description}
                  catalog={catalog}
                  linked={shown.inventoryItemId ? picked[shown.inventoryItemId] : undefined}
                  linkedPending={Boolean(shown.inventoryItemId && !picked[shown.inventoryItemId])}
                  onPick={(found) => pickItem(shown.id, found)}
                  onUnlink={() => updateItem(shown.id, { inventoryItemId: undefined, detail: undefined })}
                  onEnter={() => document.getElementById(`qty-${shown.id}`)?.focus()}
                  inline
                />
              ) : (
                <Input
                  id={`desc-${shown.id}`}
                  value={shown.description}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => updateItem(shown.id, { description: e.target.value })}
                  placeholder="Ej. Renta de mesa y sillas"
                  autoCapitalize="sentences"
                  maxLength={LIMITS.description}
                  autoComplete="off"
                  enterKeyHint="next"
                  onKeyDown={onEnter(`qty-${shown.id}`)}
                  className="h-11 bg-background text-base"
                />
              )}
            </div>

            {shown.detail && (
              <p className="line-clamp-3 break-words rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                {shown.detail}
              </p>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor={`qty-${shown.id}`}>Cantidad</Label>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label="Una menos"
                    // Sin robar el foco: el teclado sigue abierto y la hoja no salta
                    onMouseDown={(e: MouseEvent) => e.preventDefault()}
                    disabled={shown.quantity <= LIMITS.minQuantity}
                    onClick={() =>
                      updateItem(shown.id, { quantity: Math.max(LIMITS.minQuantity, shown.quantity - 1) })
                    }
                  >
                    <Minus aria-hidden="true" />
                  </Button>
                  <Input
                    id={`qty-${shown.id}`}
                    type="number"
                    inputMode="numeric"
                    enterKeyHint="next"
                    onKeyDown={onEnter(`price-${shown.id}`)}
                    min={LIMITS.minQuantity}
                    max={LIMITS.maxQuantity}
                    value={shown.quantity === 0 ? '' : shown.quantity}
                    onChange={(e: ChangeEvent<HTMLInputElement>) =>
                      updateItem(shown.id, { quantity: toBoundedNumber(e.target.value, LIMITS.maxQuantity) })
                    }
                    className="h-11 min-w-0 flex-1 bg-background px-1 text-center text-base tabular-nums"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label="Una más"
                    // Sin robar el foco: el teclado sigue abierto y la hoja no salta
                    onMouseDown={(e: MouseEvent) => e.preventDefault()}
                    disabled={shown.quantity >= LIMITS.maxQuantity}
                    onClick={() =>
                      updateItem(shown.id, { quantity: Math.min(LIMITS.maxQuantity, shown.quantity + 1) })
                    }
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`price-${shown.id}`}>Precio unitario ($)</Label>
                <Input
                  id={`price-${shown.id}`}
                  type="number"
                  inputMode="decimal"
                  enterKeyHint="done"
                  onKeyDown={onEnter(() => (document.activeElement as HTMLElement | null)?.blur())}
                  min={0}
                  max={LIMITS.maxPrice}
                  value={shown.unitPrice === 0 ? '' : shown.unitPrice}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    updateItem(shown.id, { unitPrice: toBoundedNumber(e.target.value, LIMITS.maxPrice) })
                  }
                  className="h-11 bg-background text-base tabular-nums"
                />
              </div>
            </div>

            {renderAvailability(shown)}

            <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Importe</span>
              <span className="font-semibold tabular-nums text-primary">{formatCurrency(itemAmount(shown))}</span>
            </div>
          </div>
        )}
      </AppBottomSheet>

      {/* Visor post-guardado */}
      <AppBottomSheet
        open={savedNote !== null}
        onOpenChange={(o) => !o && router.push(exitTo)}
        title={savedNote ? `${kindLabel(savedNote.status)} ${savedNote.folio}` : ''}
        footer={
          savedNote && (
            <DocumentActions
              placement="inline"
              disabled={!businessReady}
              filename={`${toSlug(kindLabel(savedNote.status), 'nota')}-${toSlug(savedNote.folio, 'folio')}`}
              exportNode={<PrintSaleNoteDocument note={savedNote} business={business} />}
            />
          )
        }
      >
        {savedNote && (
          <div className="space-y-6">
            <NoteCardPreview note={savedNote} />
            {catalog?.NotePanel && <catalog.NotePanel note={savedNote} />}
          </div>
        )}
      </AppBottomSheet>

      {/* Confirmación al salir con datos sin guardar */}
      <ConfirmDialog
        open={confirmExit}
        onOpenChange={setConfirmExit}
        title="¿Salir sin guardar?"
        description="Los datos que capturaste se perderán."
        confirmText="Sí, salir"
        onConfirm={() => router.push(exitTo)}
        isPending={false}
      />
    </div>
  )
}