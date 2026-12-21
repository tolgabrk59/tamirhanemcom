"use client"
import { useServiceMode } from '@/components/ServiceMode'
import { refreshBadge } from '@/lib/notification-badge'
import { BrowserPush } from "@/components/BrowserPush"
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { api, token, useAccount, panel } from '@/lib/mobil'
import AccountPage from '@/components/account/AccountPage'
import {
  type Prefs, cachedPrefs, cachePrefs, visibleCategories, defaultPrefs, mergeServerPrefs, categoryOn, subOn,
  toggleMaster, toggleCategory, toggleSub, queuePreferenceSave, pendingPreferenceSave,
} from '@/lib/prefsRules'

const PATH = 'notifications/preferences'
const switchCls = 'w-5 h-5 shrink-0 accent-[#FFC507]'

export default function Preferences() {
  const { account, checking, error, retryAccount } = useAccount()
  if (checking) return <p role="status" className="p-6">Bildirim ayarları yükleniyor…</p>
  if (error) return <p role="alert" className="p-6">Hesap bilgileri alınamadı. <button className="underline" onClick={retryAccount}>Tekrar dene</button></p>
  if (!account) return <p role="status">Bildirim ayarları için giriş yapın.</p>
  return <PreferenceForm key={account.id} account={account} />
}

function PreferenceForm({account}: {account: NonNullable<ReturnType<typeof useAccount>['account']>}) {
  const [session] = useState(token)
  const mode = useServiceMode(account.id)
  const wash = mode.type === 'car_wash'
  const cats = visibleCategories(!!(account.services?.length || account.service), !mode.type || wash)
  const subtitle = wash ? 'Oto yıkama bildirimlerinizi yönetin' : 'Bildirimleri yönetin'
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs)
  const [loading, setLoading] = useState(true)
  const [msg, notice] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const latest = useRef(prefs)
  latest.current = prefs
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let active = true
    pendingPreferenceSave(account.id)
      .then(() => {
        if (!active || token() !== session) return
        return api(PATH, 'GET', undefined, session)
      })
      .then(r => {
        if (!active || token() !== session) return
        if (typeof r.data?.masterEnabled !== 'boolean') throw Error()
        const saved = mergeServerPrefs(r.data)
        cachePrefs(account.id, saved)
        setPrefs(saved)
      })
      .catch(() => {
        if (!active || token() !== session) return
        setPrefs(cachedPrefs(account.id))
        notice('Sunucuya ulaşılamadı. Bu cihazdaki bildirim ayarları kullanılıyor.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [session, account.id])

  // One ordered request with the latest state, like mobile.
  const saveNow = useCallback(() => {
    timer.current = null
    if (!session || session !== token()) return
    const snapshot = latest.current
    cachePrefs(account.id, snapshot)
    void queuePreferenceSave(account.id, async () => {
      try {
        if (!session || session !== token()) return
        await api(PATH, 'PUT', snapshot, session)
        notice('')
      } catch (e) {
        notice((e as Error).message)
      } finally {
        if (session && session === token()) refreshBadge()
      }
    })
  }, [session, account.id])

  function change(next: Prefs) {
    setPrefs(next)
    latest.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(saveNow, 400)
  }

  // Flush a pending save when leaving the page.
  useEffect(() => {
    function onHide() {
      if (!timer.current) return
      clearTimeout(timer.current)
      saveNow()
    }
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      onHide()
    }
  }, [saveNow])

  if (loading || !mode.enabled)
    return (
      <AccountPage title="Bildirim Ayarları" subtitle={subtitle} icon={Bell}>
        <p role="status">Ayarlar yükleniyor...</p>
      </AccountPage>
    )

  return (
    <AccountPage title="Bildirim Ayarları" subtitle={subtitle} icon={Bell}>
      {account && <BrowserPush key={account.id} id={account.id} />}
      {msg && <p role="status">{msg}</p>}
      <section className={panel}>
        <label className="flex items-center gap-3 cursor-pointer">
          <span className="flex-1">
            <span className="block font-bold">{prefs.masterEnabled ? 'Bildirimler Açık' : 'Bildirimler Kapalı'}</span>
            <span className="block text-sm opacity-70">
              {prefs.masterEnabled ? 'Tüm bildirimlerinizi alabilirsiniz' : 'Hiçbir bildirim almayacaksınız'}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className={switchCls}
            checked={prefs.masterEnabled}
            onChange={(e) => change(toggleMaster(prefs, e.target.checked, cats))}
          />
        </label>
      </section>
      <h2 className="font-bold">Bildirim Kategorileri</h2>
      {cats.map((c) => {
        const on = categoryOn(prefs, c.id)
        return (
          <section className={panel} key={c.id}>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="flex-1 text-left"
                aria-expanded={!!open[c.id]}
                onClick={() => setOpen({ ...open, [c.id]: !open[c.id] })}
              >
                <span className={'block font-bold' + (on ? '' : ' opacity-60')}>{c.title}</span>
                <span className="block text-sm opacity-70">{c.description}</span>
              </button>
              <input
                type="checkbox"
                role="switch"
                className={switchCls}
                aria-label={c.title}
                checked={on}
                onChange={() => change(toggleCategory(prefs, c.id, cats))}
              />
              <button
                type="button"
                aria-label={open[c.id] ? 'Daralt' : 'Genişlet'}
                onClick={() => setOpen({ ...open, [c.id]: !open[c.id] })}
                className="w-8 h-8 rounded-lg text-th-fg-sub hover:text-th-fg transition-colors"
              >
                {open[c.id] ? '▲' : '▼'}
              </button>
            </div>
            {open[c.id] &&
              c.subcategories.map((s) => (
                <label key={s.id} className={'flex items-center gap-3 pl-2' + (on ? ' cursor-pointer' : ' opacity-50')}>
                  <span className="flex-1">
                    <span className="block font-medium">{s.title}</span>
                    <span className="block text-sm opacity-70">{s.description}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className={switchCls}
                    disabled={!on}
                    checked={subOn(prefs, c.id, s.id)}
                    onChange={() => change(toggleSub(prefs, s.id))}
                  />
                </label>
              ))}
          </section>
        )
      })}
    </AccountPage>
  )
}
