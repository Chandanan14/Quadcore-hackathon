'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, UserPlus } from 'lucide-react'
import { BrandMark } from '@/components/dundertrack/brand-mark'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signUp } from '@/lib/api'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { cn } from '@/lib/utils'

export default function SignupPage() {
  if (!isSupabaseConfigured) return <SetupNotice />
  return <SignupForm />
}

function SignupForm() {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'customer' | 'driver'>('customer')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (fullName.trim().length < 2) {
      setError('Enter your full name.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setBusy(true)
    try {
      const data = await signUp({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        role,
      })
      if (data.session) {
        router.replace('/dashboard')
        router.refresh()
        return
      }
      setSuccess(
        'Account created. Check your email for the confirmation link, then sign in. If email confirmation is disabled in Supabase, you can sign in right away.',
      )
      setBusy(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed')
      setBusy(false)
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <BrandMark href="/track" />
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Create account</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-sm px-4 py-12">
        <div className="rounded-lg border bg-card p-6">
          <h1 className="text-xl font-semibold tracking-tight">Join DunderTrack</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose Customer to follow deliveries, or Driver to deliver them.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Account type</Label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
                {(['customer', 'driver'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={role === r}
                    onClick={() => setRole(r)}
                    className={cn(
                      'h-9 rounded-lg border px-3 text-sm font-medium capitalize transition-colors',
                      role === r
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-input bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Dispatcher and admin roles are assigned later by an admin.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="signup-name">Full name</Label>
              <Input
                id="signup-name"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Darryl Philbin"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="signup-email">Email</Label>
              <Input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@dundermifflin.com"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="signup-phone">
                Phone <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="signup-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 570 555 0142"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="signup-password">Password</Label>
              <Input
                id="signup-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="flex items-start gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {success}
              </p>
            )}

            <Button type="submit" size="lg" disabled={busy}>
              <UserPlus className="size-4" aria-hidden="true" />
              {busy ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
