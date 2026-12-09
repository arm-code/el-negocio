'use client'

import { SalesNotesProvider } from '@el-negocio/tool-sales-notes'
import { salesNotesConfig } from '@/lib/sales-notes-config'

export default function NotasVentaLayout({ children }: { children: React.ReactNode }) {
  return <SalesNotesProvider config={salesNotesConfig}>{children}</SalesNotesProvider>
}
