'use client'

import { ChevronDown, LogOut, Map, ShieldCheck, Truck, User, Search } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { signOut } from '@/lib/api'
import { ROLE_LABELS, type Profile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BrandMark } from './brand-mark'

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

type NavLink = { label: string; href: string; Icon: typeof Map }

function linksFor(profile: Profile): NavLink[] {
  const links: NavLink[] = []
  if (profile.role === 'dispatcher' || profile.role === 'admin') {
    links.push({ label: 'Dispatcher', href: '/dashboard/dispatcher', Icon: Map })
  }
  if (profile.role === 'driver') {
    links.push({ label: 'Driver', href: '/dashboard/driver', Icon: Truck })
  }
  if (profile.role === 'admin') {
    links.push({ label: 'Admin', href: '/admin', Icon: ShieldCheck })
  }
  links.push({ label: 'Track a shipment', href: '/track', Icon: Search })
  return links
}

export function AppHeader({ profile }: { profile?: Profile | null }) {
  const pathname = usePathname()
  const router = useRouter()
  const [live, setLive] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ subscribed: boolean }>).detail
      setLive(!!detail?.subscribed)
    }
    window.addEventListener('dundertrack:realtime', handler)
    return () => window.removeEventListener('dundertrack:realtime', handler)
  }, [])

  const links = profile ? linksFor(profile) : []
  const active = links.find((l) => pathname === l.href || pathname.startsWith(`${l.href}/`)) ?? links[0]

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } catch {
      // Even if the network call fails, send the user to the login page.
    } finally {
      setSigningOut(false)
      router.replace('/login')
      router.refresh()
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-backdrop-filter:bg-card/80">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-3 px-4 md:px-6">
        <div className="flex items-center gap-4">
          <BrandMark href={profile ? '/dashboard' : '/track'} />
          {profile && (
            <div
              className="hidden items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1 sm:flex"
              role="status"
              aria-live="polite"
            >
              <span className="relative flex size-2">
                {live && (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
                )}
                <span
                  className={cn(
                    'relative inline-flex size-2 rounded-full',
                    live ? 'bg-primary' : 'bg-muted-foreground/50',
                  )}
                />
              </span>
              <span className="text-xs font-medium text-primary">
                {live ? 'Realtime Active' : 'Realtime connecting'}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          {!profile ? (
            <div className="flex items-center gap-2">
              <Link href="/login" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
                Sign in
              </Link>
              <Link href="/signup" className={cn(buttonVariants({ size: 'sm' }))}>
                Create account
              </Link>
            </div>
          ) : (
            <>
              {links.length > 1 && (
                <div className="hidden items-center gap-1 sm:flex">
                  {links.map((l) => (
                    <Link
                      key={l.href}
                      href={l.href}
                      className={cn(
                        buttonVariants({
                          variant: active?.href === l.href ? 'secondary' : 'ghost',
                          size: 'sm',
                        }),
                        'gap-1.5',
                      )}
                    >
                      <l.Icon className="size-3.5" aria-hidden="true" />
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline" size="sm" className="gap-1.5" aria-label="Account menu">
                      <span className="hidden sm:inline">{ROLE_LABELS[profile.role]}</span>
                      <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
                    <DropdownMenuItem disabled>
                      <User className="size-4" aria-hidden="true" />
                      {profile.full_name || 'Unnamed user'}
                    </DropdownMenuItem>
                    {links.map((l) => (
                      <DropdownMenuItem key={l.href} onClick={() => router.push(l.href)}>
                        <l.Icon className="size-4" aria-hidden="true" />
                        {l.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} disabled={signingOut}>
                    <LogOut className="size-4" aria-hidden="true" />
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <div className="flex items-center gap-2.5 border-l pl-2 md:pl-3">
                <Avatar className="size-8">
                  <AvatarFallback className="bg-foreground text-xs font-semibold text-background">
                    {initialsFor(profile.full_name || '?')}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden flex-col leading-tight md:flex">
                  <span className="text-sm font-medium">{profile.full_name || 'Unnamed user'}</span>
                  <span className="text-xs text-muted-foreground">{ROLE_LABELS[profile.role]}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
