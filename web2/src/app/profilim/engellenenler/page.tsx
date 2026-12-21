"use client"
import { useEffect, useState } from 'react'
import { UserX } from 'lucide-react'
import { api, panel } from '@/lib/mobil'
import AccountPage from '@/components/account/AccountPage'

type Blocked = { kullaniciId: number; ad: string; tarih: string }
const secondary = 'inline-flex justify-center items-center min-h-11 px-4 py-2 rounded-xl font-semibold border border-th-border/20 text-th-fg hover:border-brand-500/40 hover:text-brand-950 dark:hover:text-gold transition disabled:opacity-50 flex-shrink-0'

export default function BlockedUsers() {
  const [rows, setRows] = useState<Blocked[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function load() {
    const r = await api('kullanici-engelleri')
    setRows(r.data || [])
  }
  useEffect(() => { load().catch(e => setError(e.message)) }, [])
  return (
    <AccountPage title="Engellenen Kullanıcılar" subtitle="Engellediğiniz kullanıcıları yönetin" icon={UserX}>
      {error && <p role="alert" className="rounded-xl border border-red-500/40 p-3 text-sm text-red-600">{error}</p>}
      {rows === null && !error && <p role="status">Yükleniyor...</p>}
      {rows?.length === 0 && (
        <div className={panel + ' text-center py-10'}>
          <UserX className="w-10 h-10 mx-auto text-th-fg-muted mb-3" aria-hidden />
          <p className="font-semibold">Engellenen kullanıcı yok.</p>
        </div>
      )}
      {rows?.map(r => (
        <section className={panel + ' flex items-center gap-3 space-y-0'} key={r.kullaniciId}>
          <span className="w-10 h-10 rounded-full bg-brand-500/15 text-brand-950 dark:text-gold font-bold flex items-center justify-center flex-shrink-0" aria-hidden>
            {(r.ad || '?').charAt(0).toUpperCase()}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold truncate">{r.ad}</span>
            {r.tarih && <span className="block text-xs text-th-fg-muted">{new Date(r.tarih).toLocaleDateString('tr-TR')}</span>}
          </span>
          <button
            className={secondary}
            disabled={busy}
            onClick={async () => {
              if (!confirm(r.ad + ' için engel kaldırılsın mı?')) return
              setBusy(true); setError('')
              try { await api('kullanici-engelleri/' + r.kullaniciId, 'DELETE'); await load() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
            }}
          >
            Engeli kaldır
          </button>
        </section>
      ))}
    </AccountPage>
  )
}
