import { redirect } from 'next/navigation'

// Ya no hay página de Herramientas: el menú lleva directo a cada una.
// Quien la tenga guardada llega al inicio.
export default function ToolsPage() {
  redirect('/dashboard')
}
