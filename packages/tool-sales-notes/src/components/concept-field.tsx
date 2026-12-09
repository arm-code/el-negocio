'use client'

import { useEffect, useId, useState, type ChangeEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Package, ScanBarcode, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@el-negocio/ui/button'
import { Input } from '@el-negocio/ui/input'
import { cn } from '@el-negocio/ui/utils'
import type { CatalogItem, ItemCatalog } from '../ports'
import { formatCurrency } from '../lib/format'

/** Espera a que dejen de teclear antes de buscar. */
function useDebounced<T>(value: T, ms = 250): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

function priceText(item: CatalogItem): string {
  if (item.price == null) return ''
  return item.kind === 'return' ? `${formatCurrency(item.price)} renta` : formatCurrency(item.price)
}

interface ConceptFieldProps {
  id: string
  value: string
  onChange: (text: string) => void
  maxLength: number
  catalog: ItemCatalog
  /** El artículo ligado, si ya se escogió uno. */
  linked?: CatalogItem
  /** Ligado, pero aún no se sabe cuál (cargando). */
  linkedPending?: boolean
  onPick: (item: CatalogItem) => void
  onUnlink: () => void
  /** Al pulsar Enter / "Siguiente" del teclado: pasa al campo que sigue. */
  onEnter?: () => void
  /** La lista de resultados va en el flujo (no flotando): para usarlo dentro de una hoja con scroll. */
  inline?: boolean
}

/**
 * La descripción de un concepto que busca en el catálogo mientras se escribe. Si no
 * se escoge nada, queda como concepto libre.
 */
export function ConceptField({
  id,
  value,
  onChange,
  maxLength,
  catalog,
  linked,
  linkedPending,
  onPick,
  onUnlink,
  onEnter,
  inline,
}: ConceptFieldProps) {
  const listId = useId()
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [scanning, setScanning] = useState(false)
  const text = useDebounced(value.trim())
  const isLinked = Boolean(linked) || Boolean(linkedPending)

  const search = useQuery({
    queryKey: ['salesNotes', 'catalog-search', text],
    queryFn: () => catalog.search(text),
    enabled: !isLinked && text.length >= 2,
    staleTime: 30_000,
  })
  const open = focused && !dismissed && !isLinked && text.length >= 2
  const results = search.data ?? []

  function pick(item: CatalogItem) {
    onPick(item)
    setDismissed(true)
  }

  async function handleCode(code: string) {
    setScanning(false)
    try {
      const found = await catalog.findByCode?.(code)
      if (found) pick(found)
      else toast.error(`No encontré el código ${code} en el inventario`)
    } catch {
      toast.error('No se pudo buscar el código. Revisa tu conexión.')
    }
  }

  const Scanner = catalog.Scanner
  const canScan = Boolean(Scanner && catalog.findByCode)

  return (
    <div className="space-y-2">
      <div className="relative">
        <div className="flex gap-2">
          <Input
            id={id}
            value={value}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              onChange(e.target.value)
              setDismissed(false)
            }}
            onFocus={() => setFocused(true)}
            // Deja que el toque en una opción llegue antes de cerrar la lista
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setDismissed(true)
              else if (e.key === 'Enter' && onEnter && !e.nativeEvent.isComposing) {
                e.preventDefault()
                setDismissed(true)
                onEnter()
              }
            }}
            enterKeyHint="next"
            placeholder={isLinked ? 'Ej. Renta de mesa y sillas' : 'Escribe para buscar en tu inventario'}
            autoCapitalize="sentences"
            maxLength={maxLength}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            className="h-11 flex-1 bg-background text-base"
          />
          {canScan && !isLinked && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 shrink-0"
              onClick={() => setScanning(true)}
              aria-label="Escanear código"
            >
              <ScanBarcode className="size-5" aria-hidden="true" />
            </Button>
          )}
        </div>

        {open && (
          <ul
            id={listId}
            role="listbox"
            className={cn(
              'mt-1 max-h-72 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg',
              !inline && 'absolute inset-x-0 top-full z-20'
            )}
          >
            {search.isFetching && results.length === 0 && (
              <li className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Buscando…
              </li>
            )}
            {results.map((item) => (
              <li key={item.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(item)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium">{item.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[priceText(item), item.code].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-sm tabular-nums',
                      item.available > 0 ? 'text-muted-foreground' : 'text-destructive'
                    )}
                  >
                    hay {item.available} {item.unit}
                  </span>
                </button>
              </li>
            ))}
            {!search.isFetching && results.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted-foreground">No está en tu inventario.</li>
            )}
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setDismissed(true)}
                className="flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-left text-sm text-primary hover:bg-muted"
              >
                Usar “{value.trim()}” como concepto libre
              </button>
            </li>
          </ul>
        )}
      </div>

      {isLinked && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-primary/5 px-3 py-1.5 text-sm">
          <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
            <Package className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">
              {linked ? (
                <>
                  Del inventario{linked.name !== value.trim() ? `: ${linked.name}` : ''} · hay {linked.available}{' '}
                  {linked.unit}
                </>
              ) : (
                'Del inventario'
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={onUnlink}
            className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Dejar como concepto libre"
            title="Dejar como concepto libre"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {Scanner && <Scanner open={scanning} onOpenChange={setScanning} onDetected={handleCode} />}
    </div>
  )
}
