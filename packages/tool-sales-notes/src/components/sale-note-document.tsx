// features/sales-notes/components/sale-note-document.tsx
import { computeNoteTotals, itemAmount } from '../lib/calculations'
import { formatCurrency, formatDate } from '../lib/format'
import type { BusinessInfo, Note } from '../types'
import { capitalize, capitalizeWords } from '@el-negocio/ui/display'
import { cn } from '@el-negocio/ui/utils'

interface SaleNoteDocumentProps {
  note: Note
  business: BusinessInfo
}

/** Cuántas cuentas de pago caben sin saturar el documento. */
const MAX_ACCOUNTS = 3

/**
 * Nodo de exportación (PDF/PNG). Ancho fijo de 794px = hoja Carta.
 * IMPORTANTE: aquí solo van colores fijos (neutral-*, slate-*, emerald-*), nunca tokens del tema
 * (text-success, bg-primary...). Los tokens cambian en modo oscuro y el documento
 * siempre debe salir igual: es lo que recibe el cliente.
 */
export function PrintSaleNoteDocument({ note, business }: SaleNoteDocumentProps) {
  const totals = computeNoteTotals(note.items, note.applyIva, note.ivaRate)
  const businessName = business.name.trim() || 'Mi negocio'
  const isQuote = note.status === 'quote'
  const kind = isQuote ? 'Cotización' : 'Nota de venta'
  // Un solo color de acento por documento: sobrio, y distingue la cotización de la venta
  const accentBg = isQuote ? 'bg-slate-800' : 'bg-emerald-800'
  const accentText = isQuote ? 'text-slate-800' : 'text-emerald-800'

  const contact = [
    business.address,
    [business.phone && `Tel. ${business.phone}`, business.whatsapp && `WhatsApp ${business.whatsapp}`]
      .filter(Boolean)
      .join('  ·  '),
    business.email,
    business.openingHours,
  ].filter((line): line is string => Boolean(line && line.trim()))

  const accounts = (business.paymentAccounts ?? []).slice(0, MAX_ACCOUNTS)
  const hasRent = Boolean(note.rentOutDate || note.rentReturnDate)

  return (
    <div
      className="flex flex-col bg-white text-neutral-900"
      style={{ width: 794, minHeight: 1050, fontSize: '14px', lineHeight: '1.5' }}
    >
      <div className={cn('h-2.5 w-full', accentBg)} />

      <div className="flex flex-1 flex-col px-12 pb-8 pt-9">
        {/* Encabezado: quién emite y qué documento es */}
        <header className="flex items-start justify-between gap-8">
          <div className="flex min-w-0 items-start gap-4">
            {business.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- se rasteriza con el documento
              <img
                src={business.logoUrl}
                alt=""
                className="size-20 shrink-0 rounded-lg border border-neutral-200 bg-white object-contain p-1"
              />
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-tight tracking-tight">{businessName}</h1>
              {contact.length > 0 && (
                <div className="mt-1.5 space-y-0.5 text-[13px] text-neutral-500">
                  {contact.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className={cn('text-3xl font-bold uppercase leading-none tracking-wide', accentText)}>{kind}</p>
            <dl className="mt-3 space-y-0.5 text-[13px]">
              <div className="flex justify-end gap-3">
                <dt className="text-neutral-500">Folio</dt>
                <dd className="font-semibold tabular-nums">{note.folio}</dd>
              </div>
              <div className="flex justify-end gap-3">
                <dt className="text-neutral-500">Fecha</dt>
                <dd className="font-semibold">{formatDate(note.createdAt)}</dd>
              </div>
            </dl>
          </div>
        </header>

        {/* Cliente y, si se renta, el periodo */}
        <section className={cn('mt-8 grid gap-4', hasRent ? 'grid-cols-2' : 'grid-cols-1')}>
          <div className="rounded-lg border border-neutral-200 p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">Cliente</h2>
            <p className="mt-1.5 text-base font-semibold">{capitalizeWords(note.customer.name)}</p>
            {note.customer.phone && <p className="text-[13px] text-neutral-600">Tel. {note.customer.phone}</p>}
            {note.customer.address && <p className="text-[13px] text-neutral-600">{capitalize(note.customer.address)}</p>}
          </div>
          {hasRent && (
            <div className="rounded-lg border border-neutral-200 p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">Periodo de renta</h2>
              <dl className="mt-1.5 space-y-0.5 text-[13px]">
                {note.rentOutDate && (
                  <div className="flex gap-2">
                    <dt className="w-16 text-neutral-500">Salida</dt>
                    <dd className="font-semibold">{formatDate(note.rentOutDate)}</dd>
                  </div>
                )}
                {note.rentReturnDate && (
                  <div className="flex gap-2">
                    <dt className="w-16 text-neutral-500">Regreso</dt>
                    <dd className="font-semibold">{formatDate(note.rentReturnDate)}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </section>

        {/* Conceptos */}
        <table className="mt-6 w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className={cn('text-white', accentBg)}>
              <th className="w-10 rounded-tl-lg px-3 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">#</th>
              <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider">Descripción</th>
              <th className="w-16 px-3 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">Cant.</th>
              <th className="w-28 px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">P. unitario</th>
              <th className="w-32 rounded-tr-lg px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">Importe</th>
            </tr>
          </thead>
          <tbody>
            {note.items.map((item, index) => (
              <tr key={item.id} className={cn('border-b border-neutral-200 align-top', index % 2 === 1 && 'bg-neutral-50')}>
                <td className="px-3 py-3 text-center tabular-nums text-neutral-400">{index + 1}</td>
                <td className="px-3 py-3">
                  <span className="font-semibold">{capitalize(item.description)}</span>
                  {item.detail && <span className="mt-0.5 block text-xs text-neutral-500">{item.detail}</span>}
                </td>
                <td className="px-3 py-3 text-center tabular-nums">{item.quantity}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(item.unitPrice)}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(itemAmount(item))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pago, observaciones y totales */}
        <section className="mt-6 grid grid-cols-[1fr_260px] items-start gap-8">
          <div className="space-y-4">
            {accounts.length > 0 && (
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">Datos para pago</h2>
                <ul className="mt-2 space-y-2">
                  {accounts.map((account, index) => (
                    <li key={`${account.bank}-${index}`} className="rounded-lg border border-neutral-200 px-3 py-2 text-[13px]">
                      <p className="font-semibold">{account.bank}</p>
                      <p className="text-neutral-600">{capitalizeWords(account.beneficiary)}</p>
                      {account.clabe && (
                        <p className="tabular-nums text-neutral-600">
                          <span className="text-neutral-400">CLABE </span>
                          {account.clabe}
                        </p>
                      )}
                      {account.cardNumber && (
                        <p className="tabular-nums text-neutral-600">
                          <span className="text-neutral-400">Tarjeta </span>
                          {account.cardNumber}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {note.notes && (
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">Observaciones</h2>
                <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-neutral-700">{capitalize(note.notes)}</p>
              </div>
            )}
          </div>

          <div className="space-y-2 text-[13px]">
            <div className="flex justify-between px-1 text-neutral-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(totals.subtotal)}</span>
            </div>
            {note.applyIva && (
              <div className="flex justify-between px-1 text-neutral-600">
                <span>IVA ({Math.round(note.ivaRate * 100)}%)</span>
                <span className="tabular-nums">{formatCurrency(totals.iva)}</span>
              </div>
            )}
            <div className={cn('flex items-baseline justify-between rounded-lg px-4 py-3 text-white', accentBg)}>
              <span className="text-sm font-semibold uppercase tracking-wider">Total</span>
              <span className="text-xl font-bold tabular-nums">{formatCurrency(totals.total)}</span>
            </div>
          </div>
        </section>

        <footer className="mt-auto pt-10">
          {business.terms && (
            <div className="mb-5 border-t border-neutral-200 pt-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">Términos y condiciones</h2>
              <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-neutral-500">{business.terms}</p>
            </div>
          )}
          <p className="border-t border-neutral-200 pt-4 text-center text-[13px] text-neutral-500">
            Gracias por su preferencia · <span className="font-semibold text-neutral-700">{businessName}</span>
          </p>
        </footer>
      </div>
    </div>
  )
}
