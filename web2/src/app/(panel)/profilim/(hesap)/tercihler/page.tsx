"use client"
import { useStoredServiceType } from '@/components/ServiceMode'
import { refreshBadge } from '@/lib/notification-badge'
import { BrowserPush } from "@/components/BrowserPush"
import { PermissionRows, phoneSwitch, switchCls } from '@/components/shared/PermissionRows'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LucideIcon } from '@/components/icons'
import {
  MciBellOff, MciBellRing, MciCalendarClock, MciCarClock, MciCarWrench, MciCashCheck, MciChevronDown, MciChevronUp, MciCogCounterclockwise, MciTagHeart,
  MciTuneVertical,
} from '@/components/icons/mobil'
import { api, login, mobileButton, panel, token, useAccount } from '@/lib/mobil'
import AccountPage from '@/components/account/AccountPage'
import { Loader } from '@/components/shared/Loader'
import {
  type Prefs, cachedPrefs, cachePrefs, visibleCategories, defaultPrefs, mergeServerPrefs, categoryOn, subOn,
  toggleMaster, toggleCategory, toggleSub, queuePreferenceSave, pendingPreferenceSave,
} from '@/lib/prefsRules'

const PATH = 'notifications/preferences'
// mobile NotificationSettings.tsx:93,105,117,128,138,169.
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  appointments: MciCalendarClock,
  vehicle_reminders: MciCarClock,
  service_updates: MciCarWrench,
  promotions: MciTagHeart,
  spare_parts: MciCogCounterclockwise,
  system: MciCashCheck,
}

export default function Preferences() {
  const { account, checking } = useAccount()
  // Guests reach the two device permissions too; the notification categories need an account.
  if (checking) return null
  if (!account) return <DevicePermissions />
  return <PreferenceForm key={account.id} account={account} />
}

function DevicePermissions() {
  return (
    <AccountPage title="Bildirim Ayarları" subtitle="Bu cihazdaki izinler">
      <section className={panel}>
        <h2 className="font-bold max-lg:!text-base">Bu cihazdaki izinler</h2>
        <p className="text-sm text-th-fg-sub">Bildirim kategorileri için giriş yapın.</p>
        <button type="button" className={mobileButton} onClick={login}>Giriş Yap</button>
      </section>
      <section className={panel}>
        <h2 className="font-bold max-lg:!text-base">İzinler</h2>
        <PermissionRows id={null} />
      </section>
    </AccountPage>
  )
}

function PreferenceForm({account}: {account: NonNullable<ReturnType<typeof useAccount>['account']>}) {
  const [session] = useState(token)
  // Mobile NotificationSettings: the stored type alone decides, the service flags are not read.
  // Only the car-wash type hides spare parts; with no stored type they are listed.
  const type = useStoredServiceType(account.id)
  const wash = type === 'car_wash'
  const cats = visibleCategories(!!(account.services?.length || account.service), wash)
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

  if (loading || type === undefined)
    return (
      <AccountPage title="Bildirim Ayarları" subtitle={subtitle}>
        <Loader label="Ayarlar yükleniyor..." className="flex justify-center" />
      </AccountPage>
    )

  return (
    <AccountPage title="Bildirim Ayarları" subtitle={subtitle}>
      <section className={panel}>
        <h2 className="font-bold max-lg:!text-base">İzinler</h2>
        <PermissionRows id={account.id} jwt={session} />
      </section>
      {account && <BrowserPush key={account.id} id={account.id} />}
      {msg && <p role="status">{msg}</p>}
      {/* mobile 279-355: the master card is a golden gradient with a bell that swings when the switch changes (grey when off).
          The white text of the mobile card reads 1.63:1 on gold and 2.54:1 on its light grey, so here the enabled card carries
          dark text and the grey of the disabled card is darker: both reach 4.5:1 at either end of the gradient. */}
      <section className={'rounded-2xl p-4 bg-gradient-to-br ' + (prefs.masterEnabled ? 'from-[#FFE680] to-[#FFD32E] text-[#5A5A5A]' : 'from-[#6B7280] to-[#4B5563] text-white')}>
        {/* The colour is set here, not only on the section: the account panel paints every label text-th-fg-sub (globals.css:647-649),
            a rule the section's text utility cannot beat, so the title came out grey on gold (3.05:1) in the browser. */}
        <label className="flex items-center gap-3 cursor-pointer" style={{ color: prefs.masterEnabled ? '#5A5A5A' : '#FFFFFF' }}>
          <span className={'grid size-12 shrink-0 place-items-center motion-safe:transition-transform motion-safe:duration-300 ' + (prefs.masterEnabled ? 'motion-safe:scale-110' : 'motion-safe:rotate-[15deg] motion-safe:scale-90')}>
            {prefs.masterEnabled ? <MciBellRing className="size-[30px] lg:size-9" aria-hidden /> : <MciBellOff className="size-[30px] lg:size-9" aria-hidden />}
          </span>
          <span className="flex-1">
            <span className="block font-bold">{prefs.masterEnabled ? 'Bildirimler Açık' : 'Bildirimler Kapalı'}</span>
            <span className="mt-0.5 block text-xs lg:mt-0 lg:text-sm">
              {prefs.masterEnabled ? 'Tüm bildirimlerinizi alabilirsiniz' : 'Hiçbir bildirim almayacaksınız'}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            // mobile 346: a dark track on the gold card, so the switch reads on it.
            className={prefs.masterEnabled ? 'w-5 h-5 shrink-0 accent-[#5A5A5A] max-lg:checked:bg-[#5A5A5A] ' + phoneSwitch : switchCls}
            checked={prefs.masterEnabled}
            onChange={(e) => change(toggleMaster(prefs, e.target.checked, cats))}
          />
        </label>
      </section>
      <h2 className="flex items-center gap-2.5 font-bold max-lg:!text-[17px]">
        <span aria-hidden className="grid size-8 place-items-center rounded-full bg-[#FBC300]/15 text-[#FBC300] lg:hidden"><MciTuneVertical size={18} /></span>
        Bildirim Kategorileri
      </h2>
      {cats.map((c) => {
        const on = categoryOn(prefs, c.id)
        return (
          <section className={panel + ' max-lg:!mt-2.5 max-lg:space-y-0 max-lg:overflow-hidden max-lg:rounded-[14px] max-lg:border-[#C8D2DC]/50 max-lg:p-0 max-lg:shadow-none dark:max-lg:border-th-border/30'} key={c.id}>
            <div className="flex items-center gap-3 max-lg:p-3.5">
              <button
                type="button"
                className="flex flex-1 items-center gap-3 text-left"
                aria-expanded={!!open[c.id]}
                onClick={() => setOpen({ ...open, [c.id]: !open[c.id] })}
              >
                {/* mobile 224-229: the category icon; no disc here: dark with the gold layer when on, grey when off. */}
                <span aria-hidden className={'grid size-[38px] shrink-0 place-items-center rounded-full ' + (on ? 'text-[#FBC300] max-lg:bg-[#FBC300]/15 lg:text-th-fg' : 'text-th-fg-sub max-lg:bg-mobile-line-soft dark:max-lg:bg-th-overlay/10')}>
                  {(() => { const Icon = CATEGORY_ICONS[c.id]; return Icon ? <Icon className="size-5 lg:size-[26px]" /> : null })()}
                </span>
                <span className="min-w-0">
                  <span className={'block font-bold max-lg:text-sm' + (on ? '' : ' opacity-60')}>{c.title}</span>
                  <span className="mt-0.5 block text-[11px] leading-[15px] opacity-70 lg:mt-0 lg:text-sm">{c.description}</span>
                </span>
              </button>
              <span className="flex shrink-0 flex-col items-center gap-1 lg:flex-row lg:gap-3">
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
                className="-mb-2 grid h-8 w-11 place-items-center rounded-lg text-th-fg-sub hover:text-th-fg transition-colors lg:mb-0 lg:w-8"
              >
                {open[c.id] ? <MciChevronUp aria-hidden size={18} /> : <MciChevronDown aria-hidden size={18} />}
              </button>
              </span>
            </div>
            {open[c.id] &&
              c.subcategories.map((s) => (
                <label key={s.id} className={'flex items-center gap-3 pl-2 max-lg:border-t max-lg:border-[#C8D2DC]/30 max-lg:bg-[#F0F3F6]/70 max-lg:px-3.5 max-lg:py-2 dark:max-lg:border-th-border/20 dark:max-lg:bg-th-overlay/5' + (on ? ' cursor-pointer' : ' opacity-50')}>
                  <span className="flex-1">
                    <span className="block font-medium max-lg:text-xs max-lg:font-semibold max-lg:text-th-fg">{s.title}</span>
                    <span className="block text-[11px] leading-[14px] opacity-70 lg:text-sm">{s.description}</span>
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
