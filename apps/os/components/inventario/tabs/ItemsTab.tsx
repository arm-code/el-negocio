// components/inventario/tabs/ItemsTab.tsx
// La lista del inventario: accesos rápidos con su número, filtros, y todo lo que se hace
// con un artículo desde su detalle.
'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { inventarioApi } from '@/lib/inventario/api'
import { formatCurrency } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { MobileFab } from '@/components/ui/mobile-fab'
import { SearchInput } from '@/components/ui/search-input'
import { TOUCH } from '@/components/ui/detail'
import { EmptyState, InlineError, ListSkeleton } from '@/components/ui/states'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BarcodeScanner, ScanButton } from '@/components/inventario/BarcodeScanner'
import { ItemThumb } from '@/components/inventario/ItemThumb'
import { MovementList } from '@/components/inventario/MovementList'
import { OptionSheet } from '@/components/inventario/OptionSheet'
import ItemFormSheet from '@/components/inventario/modals/ItemFormSheet'
import ItemDetailSheet from '@/components/inventario/modals/ItemDetailSheet'
import ItemActionSheet, { type ItemAction } from '@/components/inventario/modals/ItemActionSheet'
import { ITEM_STATUS_LABEL, formatQuantity, isAlertStatus, mainPrice } from '@/lib/inventario/labels'
import type { InventoryItem, InventoryItemsQueryParams, InventoryLoan } from '@/lib/inventario/types'

const PAGE_SIZE = 30

type Quick = 'all' | 'low' | 'empty' | 'review'
type Sort = 'name' | 'least' | 'recent'

const SORTS: readonly { value: Sort; label: string; params: Pick<InventoryItemsQueryParams, 'sortBy' | 'sortOrder'> }[] = [
  { value: 'name', label: 'Nombre', params: { sortBy: 'name', sortOrder: 'ASC' } },
  { value: 'least', label: 'Lo que menos queda', params: { sortBy: 'stockAvailable', sortOrder: 'ASC' } },
  { value: 'recent', label: 'Lo más reciente', params: { sortBy: 'createdAt', sortOrder: 'DESC' } },
]

/* ─── Cuánto queda, en una línea ──────────────────────────────────────────── */

function describeStock(item: InventoryItem): { text: string; tone: 'normal' | 'low' | 'empty' } {
  if (item.status !== 'available' && isAlertStatus(item.status)) {
    return { text: ITEM_STATUS_LABEL[item.status], tone: 'empty' }
  }
  const { total, available, out } = item.stock
  const q = (n: number) => formatQuantity(n, item.unit)
  if (item.kind === 'return' && out > 0) {
    return { text: `${q(available)} de ${q(total)} aquí`, tone: available === 0 ? 'empty' : 'normal' }
  }
  if (available <= 0) return { text: 'Se acabó', tone: 'empty' }
  if (item.lowStock) return { text: `Quedan ${q(available)}`, tone: 'low' }
  return { text: q(available), tone: 'normal' }
}

const TONE = {
  normal: 'text-muted-foreground',
  low: 'text-amber-700 dark:text-amber-400',
  empty: 'text-destructive',
} as const

/* ─── Componente ────────────────────────────────────────────────────────── */

export default function ItemsTab({ openItemId }: { openItemId?: string | null }) {
  const { isAdmin } = useAuth()
  const [searchTerm, setSearchTerm] = useState('')
  const [quick, setQuick] = useState<Quick>('all')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>('name')
  const [picker, setPicker] = useState<'category' | 'sort' | null>(null)

  const [isFormOpen, setIsFormOpen] = useState(false)
  // Sin artículo seleccionado el formulario da de alta; con uno, edita
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [newSku, setNewSku] = useState<string | undefined>(undefined)
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [action, setAction] = useState<{ type: ItemAction; loan?: InventoryLoan } | null>(null)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)

  const search = useDebouncedValue(searchTerm.trim(), 300)
  const sortParams = SORTS.find((s) => s.value === sort)!.params
  const filters: InventoryItemsQueryParams = {
    search: search || undefined,
    stock: quick === 'all' ? undefined : quick,
    categoryId: categoryId ?? undefined,
    ...sortParams,
  }
  const filtered = Boolean(search || quick !== 'all' || categoryId)

  const itemsQuery = useInfiniteQuery({
    queryKey: ['inventory', 'items', filters],
    queryFn: ({ pageParam }) => inventarioApi.getItems({ ...filters, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta?.hasNextPage ? (last.meta.page ?? 1) + 1 : undefined),
  })
  const summaryQuery = useQuery({ queryKey: ['inventory', 'summary'], queryFn: () => inventarioApi.getSummary() })
  const categoriesQuery = useQuery({
    queryKey: ['inventory', 'categories'],
    queryFn: () => inventarioApi.getCategories(),
  })
  const locationsQuery = useQuery({
    queryKey: ['inventory', 'locations'],
    queryFn: () => inventarioApi.getLocations(),
  })
  const locations = locationsQuery.data ?? []
  const categories = categoriesQuery.data ?? []

  // El detalle pide su artículo aparte: así sigue al día aunque salga del filtro
  const detailQuery = useQuery({
    queryKey: ['inventory', 'items', 'one', selectedItem?.id],
    queryFn: () => inventarioApi.getItemById(selectedItem!.id),
    enabled: Boolean(selectedItem),
    placeholderData: selectedItem ?? undefined,
  })
  const shownItem = detailQuery.data ?? selectedItem

  // Une páginas y descarta repetidos (un alta durante la navegación recorre los resultados)
  const items = useMemo(() => {
    const seen = new Set<string>()
    return (itemsQuery.data?.pages ?? [])
      .flatMap((page) => page.items ?? [])
      .filter((item) => !seen.has(item.id) && seen.add(item.id))
  }, [itemsQuery.data])
  const totalItems = itemsQuery.data?.pages[0]?.meta?.totalItems ?? items.length
  const summary = summaryQuery.data

  const openDetails = (item: InventoryItem) => {
    setSelectedItem(item)
    setIsDetailOpen(true)
  }

  // Desde el historial u otra pantalla: ?item=<id> abre ese artículo
  useEffect(() => {
    if (!openItemId) return
    inventarioApi
      .getItemById(openItemId)
      .then(openDetails)
      .catch(() => toast.error('No se encontró ese artículo'))
  }, [openItemId])

  const openCreate = (sku?: string) => {
    setEditingItem(null)
    setNewSku(sku)
    setIsFormOpen(true)
  }

  // Con la cámara: si el artículo existe se abre; si no, se ofrece agregarlo
  const findByCode = async (code: string) => {
    setScannerOpen(false)
    try {
      const found = await inventarioApi.findByCode(code)
      if (found) {
        openDetails(found)
        return
      }
      toast(`No tienes un artículo con el código ${code}`, {
        action: { label: 'Agregarlo', onClick: () => openCreate(code) },
      })
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : 'Revisa tu conexión e intenta de nuevo.'
      toast.error('No se pudo buscar el código', { description: message })
    }
  }

  // Una hoja a la vez: la acción tapa al detalle y al cerrarla se vuelve a él
  const startAction = (type: ItemAction, loan?: InventoryLoan) => {
    setIsDetailOpen(false)
    setAction({ type, loan })
  }
  const endAction = () => {
    setAction(null)
    setIsDetailOpen(true)
  }

  const quickChips: { value: Quick | 'out' | 'overdue' | 'pending'; label: string; count?: number }[] = [
    { value: 'all', label: 'Todos', count: summary?.total },
    ...(summary?.low ? [{ value: 'low' as const, label: 'Por acabarse', count: summary.low }] : []),
    ...(summary?.empty ? [{ value: 'empty' as const, label: 'Agotados', count: summary.empty }] : []),
    ...(summary?.review ? [{ value: 'review' as const, label: 'Por contar', count: summary.review }] : []),
    ...(summary?.pending ? [{ value: 'pending' as const, label: 'Por entregar', count: summary.pending }] : []),
    ...(summary?.out ? [{ value: 'out' as const, label: 'Fuera', count: summary.out }] : []),
    ...(summary?.overdue ? [{ value: 'overdue' as const, label: 'Vencidos', count: summary.overdue }] : []),
  ]
  const categoryName = categories.find((c) => c.id === categoryId)?.name
  const sortLabel = SORTS.find((s) => s.value === sort)!.label

  return (
    <div className="space-y-5">
      <section aria-label="Búsqueda" className="flex items-center gap-3">
        <SearchInput value={searchTerm} onChange={setSearchTerm} placeholder="Buscar por nombre o código" />
        <ScanButton onClick={() => setScannerOpen(true)} label="Buscar con la cámara" />
        <Button className={cn(TOUCH, 'hidden shrink-0 sm:inline-flex')} onClick={() => openCreate()}>
          <Plus aria-hidden />
          Nuevo artículo
        </Button>
      </section>

      {/* Accesos rápidos: solo los que tienen algo */}
      <section aria-label="Accesos rápidos" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0">
        {quickChips.map((chip) =>
          chip.value === 'out' || chip.value === 'overdue' || chip.value === 'pending' ? (
            <Button
              key={chip.value}
              asChild
              variant="outline"
              className={cn('h-10 shrink-0 rounded-full px-4', chip.value === 'overdue' && 'border-destructive/40 text-destructive')}
            >
              <Link href={chip.value === 'overdue' ? '/tools/inventario/fuera?vencidos=1' : '/tools/inventario/fuera'}>
                {chip.label}
                <span className="tabular-nums opacity-70">{chip.count}</span>
              </Link>
            </Button>
          ) : (
            <Button
              key={chip.value}
              variant={quick === chip.value ? 'default' : 'outline'}
              aria-pressed={quick === chip.value}
              onClick={() => setQuick(chip.value as Quick)}
              className={cn(
                'h-10 shrink-0 rounded-full px-4',
                quick !== chip.value && chip.value === 'empty' && 'text-destructive',
                quick !== chip.value && (chip.value === 'low' || chip.value === 'review') && TONE.low
              )}
            >
              {chip.label}
              {chip.count != null && <span className="tabular-nums opacity-70">{chip.count}</span>}
            </Button>
          )
        )}
      </section>

      <section aria-label="Filtros" className="flex flex-wrap items-center gap-2">
        {categories.length > 0 && (
          <Button variant="ghost" className="h-10 rounded-full px-3 text-[15px]" onClick={() => setPicker('category')}>
            {categoryName ?? 'Categoría'}
            <ChevronDown aria-hidden />
          </Button>
        )}
        <Button variant="ghost" className="h-10 rounded-full px-3 text-[15px]" onClick={() => setPicker('sort')}>
          Ordenar: {sortLabel}
          <ChevronDown aria-hidden />
        </Button>
        {isAdmin && summary?.value != null && summary.value > 0 && (
          <p className="ml-auto text-sm text-muted-foreground">
            Tu inventario vale <span className="font-medium text-foreground tabular-nums">{formatCurrency(summary.value)}</span>{' '}
            (a lo que te costó)
          </p>
        )}
      </section>

      <section aria-label="Lista de artículos" className="space-y-3">
        {itemsQuery.isLoading ? (
          <ListSkeleton rows={5} label="Cargando artículos" />
        ) : itemsQuery.isError && items.length === 0 ? (
          <InlineError message="No se pudo cargar tu inventario." onRetry={() => itemsQuery.refetch()} />
        ) : items.length === 0 ? (
          filtered ? (
            <EmptyState
              title="Ningún artículo coincide"
              action={
                <Button
                  variant="outline"
                  className={TOUCH}
                  onClick={() => {
                    setSearchTerm('')
                    setQuick('all')
                    setCategoryId(null)
                  }}
                >
                  Ver todos
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Aún no hay artículos"
              description="Agrega lo que vendes, usas o prestas para saber cuánto tienes y dónde está."
              action={
                <Button className={TOUCH} onClick={() => openCreate()}>
                  <Plus aria-hidden />
                  Nuevo artículo
                </Button>
              }
            />
          )
        ) : (
          <>
            <p role="status" className="text-sm text-muted-foreground">
              {totalItems} {totalItems === 1 ? 'artículo' : 'artículos'}
            </p>

            {/* Celular: lista */}
            <Card className="gap-0 overflow-hidden py-0 lg:hidden">
              <ul className="divide-y">
                {items.map((item) => (
                  <ItemRow key={item.id} item={item} onSelect={openDetails} />
                ))}
              </ul>
            </Card>

            {/* Computadora: tabla */}
            <Card className="hidden gap-0 overflow-hidden py-0 lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Artículo</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead className="text-right">Disponible</TableHead>
                    {summary?.hasReturnItems && <TableHead className="text-right">Fuera</TableHead>}
                    <TableHead className="text-right">Precio</TableHead>
                    {isAdmin && <TableHead className="pr-4 text-right">Costo</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const stock = describeStock(item)
                    const price = mainPrice(item)
                    return (
                      <TableRow
                        key={item.id}
                        className="cursor-pointer"
                        tabIndex={0}
                        onClick={() => openDetails(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            openDetails(item)
                          }
                        }}
                      >
                        <TableCell className="pl-4">
                          <div className="flex items-center gap-3">
                            <ItemThumb item={item} />
                            <div className="min-w-0">
                              <p className="truncate font-medium">{item.name}</p>
                              {item.sku && <p className="truncate text-sm text-muted-foreground">{item.sku}</p>}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{item.categoryName ?? '—'}</TableCell>
                        <TableCell className={cn('text-right tabular-nums', stock.tone !== 'normal' && TONE[stock.tone])}>
                          {stock.tone === 'normal' ? formatQuantity(item.stock.available, item.unit) : stock.text}
                        </TableCell>
                        {summary?.hasReturnItems && (
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {item.stock.out > 0 ? formatQuantity(item.stock.out, item.unit) : '—'}
                          </TableCell>
                        )}
                        <TableCell className="text-right tabular-nums">{price ? formatCurrency(price.amount) : '—'}</TableCell>
                        {isAdmin && (
                          <TableCell className="pr-4 text-right tabular-nums text-muted-foreground">
                            {item.costPrice != null ? formatCurrency(Number(item.costPrice)) : '—'}
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </Card>

            {itemsQuery.hasNextPage && (
              <div className="space-y-2">
                {itemsQuery.isFetchNextPageError && (
                  <p className="text-center text-sm text-muted-foreground">No se pudieron cargar más. Revisa tu conexión.</p>
                )}
                <Button
                  variant="outline"
                  className={cn(TOUCH, 'w-full')}
                  onClick={() => itemsQuery.fetchNextPage()}
                  disabled={itemsQuery.isFetchingNextPage}
                >
                  {itemsQuery.isFetchingNextPage ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden />
                      Cargando…
                    </>
                  ) : itemsQuery.isFetchNextPageError ? (
                    'Reintentar'
                  ) : (
                    'Ver más artículos'
                  )}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <MobileFab onClick={() => openCreate()} aria-label="Nuevo artículo" title="Nuevo artículo" />

      {/* Categoría y orden: hojas con opciones grandes, no menús pequeños */}
      <OptionSheet
        open={picker === 'category'}
        onOpenChange={(open) => !open && setPicker(null)}
        title="Categoría"
        value={categoryId ?? ''}
        options={[{ value: '', label: 'Todas' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        onChange={(value) => {
          setCategoryId(value || null)
          setPicker(null)
        }}
      />
      <OptionSheet
        open={picker === 'sort'}
        onOpenChange={(open) => !open && setPicker(null)}
        title="Ordenar por"
        value={sort}
        options={SORTS}
        onChange={(value) => {
          setSort(value as Sort)
          setPicker(null)
        }}
      />

      <ItemFormSheet
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        item={editingItem}
        categories={categories}
        locations={locations}
        initialSku={newSku}
      />

      <BarcodeScanner open={scannerOpen} onOpenChange={setScannerOpen} title="Buscar por código" onDetected={findByCode} />

      <ItemDetailSheet
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        item={shownItem}
        locationCount={locations.length}
        onEditClick={() => {
          setIsDetailOpen(false)
          setEditingItem(shownItem)
          setNewSku(undefined)
          setIsFormOpen(true)
        }}
        onAction={startAction}
        onHistoryClick={() => {
          setIsDetailOpen(false)
          setIsHistoryOpen(true)
        }}
      />

      <ItemActionSheet
        open={action !== null}
        onOpenChange={(open) => !open && endAction()}
        item={shownItem}
        action={action?.type ?? 'in'}
        loan={action?.loan}
        locations={locations}
      />

      <AppBottomSheet
        open={isHistoryOpen}
        onOpenChange={(open) => {
          setIsHistoryOpen(open)
          if (!open) setIsDetailOpen(true)
        }}
        title="Historial"
        description={shownItem?.name}
      >
        {shownItem && isHistoryOpen && (
          <MovementList filters={{ itemId: shownItem.id }} showItem={false} emptyText="Todavía no tiene movimientos" />
        )}
      </AppBottomSheet>
    </div>
  )
}

/* ─── Subcomponentes ────────────────────────────────────────────────────── */

function ItemRow({ item, onSelect }: { item: InventoryItem; onSelect: (item: InventoryItem) => void }) {
  const stock = describeStock(item)
  const price = mainPrice(item)
  const subtitle = [item.sku, item.categoryName].filter(Boolean).join(' · ')

  return (
    <li>
      <Button
        variant="ghost"
        onClick={() => onSelect(item)}
        className={cn(
          'flex h-auto min-h-16 w-full items-center justify-start gap-3 rounded-none px-4 py-3 text-left font-normal',
          'transition-colors hover:bg-accent/60 active:bg-accent',
          'outline-none focus-visible:bg-accent'
        )}
      >
        <ItemThumb item={item} />

        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium text-foreground">{item.name}</p>
          {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-0.5">
          {price && (
            <span className="text-[15px] font-medium tabular-nums text-foreground">{formatCurrency(price.amount)}</span>
          )}
          <span className={cn('text-xs', TONE[stock.tone])}>{stock.text}</span>
        </div>

        <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
      </Button>
    </li>
  )
}
