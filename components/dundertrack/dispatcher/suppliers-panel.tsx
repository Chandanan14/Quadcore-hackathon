'use client'

import { Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createSupplier, deleteSupplier, listSuppliers } from '@/lib/api'
import type { Supplier } from '@/lib/types'

export function SuppliersPanel() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [contactName, setContactName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')

  const load = useCallback(async () => {
    try {
      setSuppliers(await listSuppliers())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load suppliers')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Supplier name is required.')
      return
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address or leave it empty.')
      return
    }
    setBusy(true)
    try {
      const created = await createSupplier({
        name: name.trim(),
        contact_name: contactName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
      })
      setSuppliers((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setName('')
      setContactName('')
      setEmail('')
      setPhone('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add supplier')
    } finally {
      setBusy(false)
    }
  }

  async function remove(supplier: Supplier) {
    if (
      !window.confirm(
        `Delete supplier "${supplier.name}"? Inventory items keep their stock but lose the supplier link.`,
      )
    )
      return
    setError(null)
    try {
      await deleteSupplier(supplier.id)
      setSuppliers((prev) => prev.filter((s) => s.id !== supplier.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete supplier')
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div>
        <h2 className="text-sm font-semibold">Suppliers</h2>
        <p className="text-xs text-muted-foreground">{suppliers.length} suppliers registered.</p>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-2 rounded-md border bg-muted/30 p-3 sm:grid-cols-4">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Company name" required aria-label="Company name" />
        <Input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contact person" aria-label="Contact person" />
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email" />
        <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" aria-label="Phone" />
        <Button type="submit" disabled={busy} className="sm:col-span-4">
          <Plus className="size-4" aria-hidden="true" />
          {busy ? 'Adding…' : 'Add supplier'}
        </Button>
      </form>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Loading suppliers…</p>
      ) : suppliers.length === 0 ? (
        <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
          No suppliers yet.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {suppliers.map((s) => (
            <li key={s.id} className="flex items-start justify-between gap-2 rounded-md border p-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium">{s.name}</span>
                {s.contact_name && <span className="text-xs text-muted-foreground">{s.contact_name}</span>}
                {s.email && <span className="truncate font-mono text-[11px] text-muted-foreground">{s.email}</span>}
                {s.phone && <span className="font-mono text-[11px] text-muted-foreground">{s.phone}</span>}
              </div>
              <Button variant="ghost" size="icon-xs" onClick={() => remove(s)} aria-label={`Delete ${s.name}`}>
                <Trash2 className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
