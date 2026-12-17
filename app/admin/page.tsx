'use client'

import { ArrowLeft, RefreshCw, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AppHeader } from '@/components/dundertrack/app-header'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { Button, buttonVariants } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { adminSetRole, getMyProfile, listProfiles } from '@/lib/api'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { ROLE_LABELS, type Profile, type UserRole } from '@/lib/types'
import { cn } from '@/lib/utils'

const ROLES: UserRole[] = ['customer', 'driver', 'dispatcher', 'admin']

export default function AdminPage() {
  if (!isSupabaseConfigured) return <SetupNotice />
  return <AdminDashboard />
}

function AdminDashboard() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [people, setPeople] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const p = await getMyProfile()
      if (!p) {
        router.replace('/login')
        return
      }
      setProfile(p)
      if (p.role !== 'admin') {
        setLoading(false)
        return
      }
      setPeople(await listProfiles())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users')
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    load()
  }, [load])

  async function changeRole(userId: string, role: UserRole) {
    setError(null)
    setNotice(null)
    setBusyId(userId)
    try {
      const updated = await adminSetRole(userId, role)
      setPeople((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      setNotice(`${updated.full_name || 'User'} is now ${ROLE_LABELS[updated.role]}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change role')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="min-h-dvh">
      <AppHeader profile={profile} />
      <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Administration</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">User roles</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Promote users to dispatcher or admin. Role changes are enforced on the server (admin only).
            </p>
          </div>
          <Link href="/dashboard" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>

        {notice && (
          <p role="status" className="rounded-md border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading users…</p>
        ) : profile && profile.role !== 'admin' ? (
          <div className="rounded-lg border bg-card p-6 text-center">
            <ShieldCheck className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium">Admin access required</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Your account role is {ROLE_LABELS[profile.role]}. Only admins can manage roles.
            </p>
          </div>
        ) : (
          <section className="overflow-hidden rounded-lg border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Accounts ({people.length})</h2>
              <Button variant="outline" size="sm" onClick={load}>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Refresh
              </Button>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="pl-4">Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="pr-4">Role</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="pl-4 font-medium">
                        {p.full_name || 'Unnamed user'}
                        {p.id === profile?.id && (
                          <span className="ml-2 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            YOU
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{p.phone || '—'}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {new Date(p.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="pr-4">
                        <NativeSelect
                          aria-label={`Role for ${p.full_name || 'user'}`}
                          value={p.role}
                          disabled={busyId !== null}
                          onChange={(e) => changeRole(p.id, e.target.value as UserRole)}
                          className="w-36"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </NativeSelect>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
