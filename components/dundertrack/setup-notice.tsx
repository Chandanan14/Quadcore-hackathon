import { Database } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { BrandMark } from './brand-mark'

export function SetupNotice() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center px-4">
          <BrandMark href="/" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-6">
          <Database className="size-6 text-warning-foreground" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Connect Supabase to start</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            DunderTrack AI stores users, shipments and live GPS positions in Supabase. The Supabase
            environment variables are not set yet.
          </p>
          <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm">
            <li>Create a project at supabase.com.</li>
            <li>
              Run <code className="rounded bg-muted px-1 font-mono text-xs">supabase/migrations/0001_init.sql</code> and{' '}
              <code className="rounded bg-muted px-1 font-mono text-xs">supabase/migrations/0002_grants.sql</code> in
              the SQL Editor.
            </li>
            <li>
              Copy <code className="rounded bg-muted px-1 font-mono text-xs">.env.example</code> to{' '}
              <code className="rounded bg-muted px-1 font-mono text-xs">.env.local</code> and paste your project URL
              and publishable key.
            </li>
            <li>Restart the dev server.</li>
          </ol>
          <p className="mt-4 text-xs text-muted-foreground">
            Full setup steps are in <code className="font-mono">README.md</code>.
          </p>
          <Link href="/" className={cn(buttonVariants({ variant: 'outline' }), 'mt-5')}>
            Back to home
          </Link>
        </div>
      </main>
    </div>
  )
}
