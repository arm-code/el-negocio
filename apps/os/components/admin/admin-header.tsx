// components/admin/admin-header.tsx
'use client'

import { LogOut, User } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { BusinessBadge } from './BusinessBadge'

export function AdminHeader() {
    const { user, signOut } = useAuth()

    return (
        <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-background/95 px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-xl md:hidden [html[data-typing]_&]:hidden">
            <div className="flex min-w-0 max-w-[65%] items-center gap-2">
                <BusinessBadge compact />
            </div>

            <div className="flex items-center gap-1">
                {/* El menú completo se abre desde "Más" en la barra inferior */}
                {/* Menú de usuario */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Abrir menú de cuenta"
                            className="size-11 shrink-0 rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground active:scale-95"
                        >
                            <User className="size-5" aria-hidden />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64 sm:w-72">
                        <DropdownMenuLabel className="flex flex-col gap-1 p-3">
                            <span className="text-[15px] font-semibold leading-none text-foreground">
                                {user?.name || 'Usuario'}
                            </span>
                            <span className="text-xs font-normal text-muted-foreground">
                                {user?.email}
                            </span>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onClick={signOut}
                            className="h-11 cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive m-1"
                        >
                            <LogOut className="mr-2 size-4" aria-hidden />
                            Cerrar sesión
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </header>
    )
}