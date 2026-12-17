'use client'

import { ChevronDown, Map, ShieldCheck, Truck, User } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { BrandMark } from './brand-mark'

const roles = [
  {
    key: 'dispatcher',
    label: 'Dispatcher',
    href: '/dashboard/dispatcher',
    Icon: Map,
    user: { name: 'Pam Beesly', title: 'Head Dispatcher', initials: 'PB' },
  },
  {
    key: 'driver',
    label: 'Driver',
    href: '/dashboard/driver',
    Icon: Truck,
    user: { name: 'Darryl Philbin', title: 'Driver · TRK-07', initials: 'DP' },
  },
  {
    key: 'customer',
    label: 'Customer View',
    href: '/track/DM-8842',
    Icon: User,
    user: { name: 'Gloria Mendez', title: 'Lackawanna County', initials: 'GM' },
  },
] as const

export function AppHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const active = roles.find((r) => pathname.startsWith(r.href)) ?? roles[0]

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-backdrop-filter:bg-card/80">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-3 px-4 md:px-6">
        <div className="flex items-center gap-4">
          <BrandMark />
          <div
            className="hidden items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1 sm:flex"
            role="status"
            aria-live="polite"
          >
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-primary" />
            </span>
            <span className="text-xs font-medium text-primary">Realtime Active</span>
            <span className="hidden font-mono text-[10px] text-muted-foreground lg:inline">WS · 38ms</span>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className="gap-1.5" aria-label="Switch role">
                  <active.Icon className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{active.label}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Switch role</DropdownMenuLabel>
                {roles.map((r) => (
                  <DropdownMenuItem key={r.key} onClick={() => router.push(r.href)}>
                    <r.Icon className="size-4" aria-hidden="true" />
                    {r.label}
                    {r.key === active.key && (
                      <span className="ml-auto font-mono text-[10px] text-primary">ACTIVE</span>
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled>
                <ShieldCheck className="size-4" aria-hidden="true" />
                SSO · Okta verified
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex items-center gap-2.5 border-l pl-2 md:pl-3">
            <Avatar className="size-8">
              <AvatarFallback className="bg-foreground text-xs font-semibold text-background">
                {active.user.initials}
              </AvatarFallback>
            </Avatar>
            <div className="hidden flex-col leading-tight md:flex">
              <span className="text-sm font-medium">{active.user.name}</span>
              <span className="text-xs text-muted-foreground">{active.user.title}</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
