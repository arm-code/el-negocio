// components/admin/admin-bottom.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth'
import { isActive, navFor } from '@/lib/nav'
import { Button } from '@/components/ui/button'
import {
    Drawer,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerHeader,
    DrawerTitle,
    DrawerTrigger,
} from '@/components/ui/drawer'
import { AdminSidebarContent } from './admin-sidebar'

const ITEM_CLASS =
    'flex flex-1 flex-col items-center justify-center gap-1 min-h-[44px] text-xs font-medium transition-all touch-manipulation select-none active:scale-95'

export function AdminBottomNav() {
    const pathname = usePathname()
    const { isAdmin } = useAuth()
    const [menuOpen, setMenuOpen] = useState(false)

    const items = navFor(isAdmin).filter((item) => !item.sideOnly)
    // "Más" se marca cuando lo que está abierto no tiene lugar fijo en la barra
    const moreActive = menuOpen || !items.some((item) => isActive(pathname, item))

    return (
        <nav className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden [html[data-typing]_&]:hidden">
            <ul className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-2">
                {items.map((item) => {
                    const active = !menuOpen && isActive(pathname, item)
                    return (
                        <li key={item.href} className="flex flex-1">
                            <Link
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={cn(ITEM_CLASS, active ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
                            >
                                <ItemContent icon={item.icon} label={item.shortLabel} active={active} />
                            </Link>
                        </li>
                    )
                })}

                {/* Todo lo demás: el menú completo, con todas las herramientas */}
                <li className="flex flex-1">
                    <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
                        <DrawerTrigger asChild>
                            <button
                                type="button"
                                aria-label="Más: ver todo el menú"
                                className={cn(ITEM_CLASS, moreActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
                            >
                                <ItemContent icon={Menu} label="Más" active={moreActive} />
                            </button>
                        </DrawerTrigger>
                        <DrawerContent className="flex flex-col border-t p-0">
                            {/* Igual que las hojas de las micro apps: título y X para cerrar */}
                            <DrawerHeader className="flex min-h-14 shrink-0 flex-row items-center gap-1 border-b py-2 pl-4 pr-2 text-left">
                                <DrawerTitle className="min-w-0 flex-1 truncate text-base font-semibold">Menú</DrawerTitle>
                                <DrawerDescription className="sr-only">Todas las herramientas de tu negocio</DrawerDescription>
                                <DrawerClose asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="size-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                                        aria-label="Cerrar"
                                    >
                                        <X className="size-5" aria-hidden />
                                    </Button>
                                </DrawerClose>
                            </DrawerHeader>
                            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6 pt-2">
                                <AdminSidebarContent onNavigate={() => setMenuOpen(false)} />
                            </div>
                        </DrawerContent>
                    </Drawer>
                </li>
            </ul>
        </nav>
    )
}

function ItemContent({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
    return (
        <>
            <span
                className={cn(
                    'flex size-8 items-center justify-center rounded-lg transition-colors',
                    active ? 'bg-primary/10 text-primary' : 'bg-transparent'
                )}
            >
                <Icon className="size-5" strokeWidth={active ? 2.5 : 2} aria-hidden />
            </span>
            <span className={cn(active && 'font-semibold')}>{label}</span>
        </>
    )
}
