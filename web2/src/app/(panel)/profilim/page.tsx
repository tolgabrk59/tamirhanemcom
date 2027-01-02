'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { Inbox, type LucideIcon } from '@/components/icons'
import {
  IonBusiness, IonCamera, IonCard, IonChevronForward, IonNotifications,
  MciAccountCircle, MciAccountGroup, MciAccountHardHat, MciBellRing, MciCalendarCheck, MciCalendarToday, MciCar, MciCash, MciChatProcessing,
  MciChatQuestionOutline, MciChevronRight, MciClockOutline, MciCommentText, MciForum, MciGavel, MciHeadset, MciHeart, MciHelpCircle, MciLockClock,
  MciLogout, MciShieldAlert, MciSofa, MciTag, MciThumbUp, MciWallet,
} from '@/components/icons/mobil'
import { cn } from '@/lib/utils'
import { GuestBanner } from '@/app/(panel)/oto-yikama/HomeCards'
import ProfilePhotoDialog from '@/components/account/ProfilePhotoDialog'
import { useStoredServiceType } from '@/components/ServiceMode'
import { api, useAccount } from '@/lib/mobil'
import { hoursDefined, type Service } from '@/lib/panelRules'
import { profileMenu, menuColumns, guestCanOpen, LOGIN_REQUIRED, LOGOUT_CONFIRM } from '@/lib/profileMenu'
import { saveAvatar } from '@/lib/profileRules'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import PanelPage from '@/components/panel/PanelPage'
import { Loader } from '@/components/shared/Loader'
import app from '../../../../package.json'

// The app draws most of these rows from MaterialIcons (ProfileTab.tsx:292-319, 699-785); the nearest drawing of the two families here.
const ICONS: Record<string, LucideIcon> = {
  user: MciAccountCircle, car: MciCar, heart: MciHeart, wallet: MciWallet, card: IonCard, calendar: MciCalendarCheck, today: MciCalendarToday,
  money: MciCash, tag: MciTag, like: MciThumbUp, quiz: MciChatQuestionOutline, review: MciCommentText, forum: MciForum, chat: MciChatProcessing,
  bell: MciBellRing, inbox: Inbox, help: MciHelpCircle, agent: MciHeadset, shield: MciShieldAlert, legal: MciGavel, business: IonBusiness,
  sofa: MciSofa, clock: MciClockOutline, lock: MciLockClock, users: MciAccountGroup, engineer: MciAccountHardHat,
}
const openLogin = (tab: 'login' | 'register') => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab } }))

interface ThUser {
  id: number
  username: string
  jwt: string
  name?: string
  phone?: string
  firstName?: string
  lastName?: string
}

/** Business photo: the same upload and field as the business setup (isletmem/PanelSetup). */
async function saveServicePhoto(serviceId: number, jwt: string, file: File | null, signal: AbortSignal) {
  let id: number | null = null
  if (file) {
    const body = new FormData()
    body.append('files', file)
    const response = await fetch('/api/mobil?path=story-upload', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt }, body, signal })
    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.[0]?.id) throw new Error(result?.message || 'Fotoğraf yüklenemedi')
    id = result[0].id
  }
  await api('services/' + serviceId, 'PUT', { data: { ProfilePicture: id } }, jwt, signal)
}

export default function ProfilimPage() {
  const [payments, enable] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/mobil?path=app-config', { cache: 'no-store', signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(config => {
        if (!controller.signal.aborted) enable(config?.features?.paymentMode === 'enabled')
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])
  const { account, checking, error, retryAccount } = useAccount()
  const customerMode = useStoredServiceType(account?.id || 0)
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<ThUser | null>(null)
  // The user's own photo and the open photo window belong to one session.
  const jwt = user?.jwt
  const [avatar, setAvatar] = useState<{ jwt: string; url: string }>()
  const [photoFor, setPhotoFor] = useState<string>()
  useEffect(() => {
    if (!jwt) return
    const controller = new AbortController()
    api('/api/auth/profile', 'GET', undefined, jwt, controller.signal).then(data => {
      // A photo stored in the meantime is newer than this answer.
      if (!controller.signal.aborted) setAvatar(now => now?.jwt === jwt ? now : { jwt, url: data.user?.avatar || '' })
    }).catch(() => {})
    return () => controller.abort()
  }, [jwt])
  // Mobile: a business without opening hours is warned above its menu; a failed read stays silent.
  const serviceId = account?.service?.id
  const [withoutHours, setWithoutHours] = useState<number>()
  useEffect(() => {
    if (!jwt || !serviceId) return
    const controller = new AbortController()
    api('services/' + serviceId, 'GET', undefined, jwt, controller.signal).then(reply => {
      const data = reply.data ?? reply
      if (controller.signal.aborted || Number(data.id) !== serviceId) return
      const record: Service = data.attributes || data
      setWithoutHours(hoursDefined(record) ? undefined : serviceId)
    }).catch(() => {})
    return () => controller.abort()
  }, [jwt, serviceId])
  const [alert, show] = useState<AlertState>(null)
  const closeAlert = useCallback(() => show(null), [])

  // Mobile ProfileTab.tsx:223-229 and 659-663: the "Çevrimdışı Mod" badge once the connection is gone, and the profile
  // stays with the user at hand (232-236). useAccount's error text is the same for a network failure, 401/403 and 5xx,
  // so the browser's own line is the signal; the first paint carries no badge, so server and client agree.
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const read = () => setOffline(navigator.onLine === false)
    read()
    window.addEventListener('online', read)
    window.addEventListener('offline', read)
    return () => {
      window.removeEventListener('online', read)
      window.removeEventListener('offline', read)
    }
  }, [])

  // RequireBusiness sends customers here; the notice is shown once, then the query goes.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('erisim') !== 'yok') return
    show({ title: 'Erişim yok', message: 'Bu sayfa yalnız işletme hesapları içindir.' })
    url.searchParams.delete('erisim')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }, [])

  // Old address of the legal list; the server never sees the hash.
  useEffect(() => {
    const move = () => {
      if (window.location.hash === '#yasal') window.location.replace('/profilim/yasal')
    }
    move()
    window.addEventListener('hashchange', move)
    return () => window.removeEventListener('hashchange', move)
  }, [])

  // Guests stay on the page and see the sign-in banner, like mobile.
  useEffect(() => {
    function read(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== 'th_user') return
      let u: ThUser | null = null
      try {
        const parsed = JSON.parse(localStorage.getItem('th_user') || 'null')
        if (typeof parsed?.jwt === 'string' && parsed.jwt.trim()) u = parsed
      } catch {}
      setUser(u)
      setReady(true)
    }
    read()
    window.addEventListener('th-auth', read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener('th-auth', read)
      window.removeEventListener('storage', read)
    }
  }, [])

  const handleLogout = () => {
    localStorage.removeItem('th_user'); window.dispatchEvent(new Event('th-auth'))
    window.dispatchEvent(new CustomEvent('th-logout'))
    openLogin('login')
  }

  const askLogout = () =>
    show({
      title: LOGOUT_CONFIRM.title,
      message: LOGOUT_CONFIRM.message,
      buttons: [
        { text: LOGOUT_CONFIRM.cancel, style: 'cancel' },
        { text: LOGOUT_CONFIRM.confirm, style: 'destructive', onPress: handleLogout },
      ],
    })

  const askLogin = () =>
    show({
      title: LOGIN_REQUIRED.title,
      message: LOGIN_REQUIRED.message,
      buttons: [
        { text: LOGIN_REQUIRED.cancel, style: 'cancel' },
        { text: LOGIN_REQUIRED.confirm, onPress: () => openLogin('login') },
      ],
    })

  if (!ready) return null
  if (user && checking) return <Loader label="Profil yükleniyor…" className="flex justify-center p-6" />
  // Offline, the account could not be read: like mobile, the profile stays with the signed-in user; any other
  // failure keeps the error screen and "Tekrar dene".
  if (user && error && !offline) return <div className="p-6 space-y-4">
    <p role="alert">Hesap bilgileri alınamadı.</p>
    <button className="min-h-11 lg:min-h-12 underline" onClick={retryAccount}>Tekrar dene</button>
    <button className="ml-4 min-h-11 lg:min-h-12 underline" onClick={askLogout}>Çıkış Yap</button>
    <AppAlert alert={alert} onClose={closeAlert} />
  </div>

  const owner = !!user && !!(account?.services?.length || account?.service)
  const displayName = !user
    ? 'Misafir Kullanıcı'
    : (owner && account?.service?.name) || user.name || [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Kullanıcı'
  const subtitle = owner ? 'Oto Yıkama Servisi' : user ? user.phone || 'Standart Üye' : 'Giriş yapın ve avantajları keşfedin'
  const initial = displayName.charAt(0).toUpperCase()
  const menuSections = profileMenu(owner, payments, account?.service?.service_type, customerMode)
  // B.28: from md the sections stand in two columns of similar weight.
  const columns = menuColumns(menuSections)
  const service = owner ? account?.service : null
  const ownPhoto = avatar && avatar.jwt === jwt ? avatar.url : ''
  // Mobile: the business photo first, then the user's own.
  const photo = service?.picture || ownPhoto
  const savePhoto = async (file: File | null, signal: AbortSignal) => {
    if (!jwt) return
    if (service) return saveServicePhoto(service.id, jwt, file, signal)
    setAvatar({ jwt, url: await saveAvatar(jwt, file, signal) })
  }
  const closePhoto = (changed: boolean) => {
    setPhotoFor(undefined)
    // The business photo is part of the shared account record.
    if (changed && service) retryAccount()
  }
  // B.26: on the phone and the tablet the panel header right above (PanelHeader.tsx:44) already carries the bell,
  // so this one showed as a second bell under it; from lg that header is gone (the rail) and this is the page's own
  // bell, as mobile ProfileTab.tsx:617-619. Settings stay one row away on every size ("Bildirimler").
  const settingsBell = 'hidden lg:grid size-11 place-items-center rounded-full bg-white/25 text-mobile-text transition-colors hover:bg-white/40'

  return (
    <div className="bg-th-bg">
      <PanelPage variant="list" className="space-y-5 pt-0 md:pt-6">

        {/* Phone: full width, continuing the yellow bar. From md: a card. */}
        <section data-profile-header className="-mx-4 md:mx-0 md:overflow-hidden md:rounded-2xl md:border md:border-mobile-line md:bg-white md:pb-6 md:dark:border-th-border/20 md:dark:bg-th-overlay/[0.03]">
          <div className="rounded-b-[50%_36px] bg-[#FBC300] px-4 pb-20 pt-2 text-mobile-text md:bg-gradient-to-b md:from-[#FFD32E] md:to-[#FBC300] md:pt-5">
            <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center text-center">
              <div className="col-start-2">
                <h1 className="text-xl lg:text-2xl font-bold tracking-tight">{owner ? 'İşletmem' : 'Profilim'}</h1>
                <p className="text-[13px] lg:text-[15px] font-medium">{owner ? 'İşletme bilgileri ve ayarlar' : 'Hesabınız ve ayarlarınız'}</p>
              </div>
              {user
                ? <Link href="/profilim/tercihler" aria-label="Bildirim ayarları" className={settingsBell}><IonNotifications aria-hidden className="size-5" /></Link>
                : <button type="button" onClick={askLogin} aria-label="Bildirim ayarları" className={settingsBell}><IonNotifications aria-hidden className="size-5" /></button>}
            </div>
          </div>
          <div className="-mt-[60px] flex flex-col items-center px-4 text-center">
            <button
              type="button"
              aria-label="Profil fotoğrafı"
              onClick={() => jwt ? setPhotoFor(jwt) : askLogin()}
              className="relative size-[108px] rounded-full bg-white p-1 shadow-[0_8px_12px_rgba(0,0,0,0.15)] dark:bg-th-bg"
            >
              {photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={photo} alt="" className="size-full rounded-full object-cover" />
                : <span className="flex size-full items-center justify-center rounded-full bg-mobile-icon text-4xl font-extrabold text-mobile-text dark:bg-brand-500/15 dark:text-th-fg">{initial}</span>}
              {user && <span data-camera-badge className="absolute bottom-2 right-2 rounded-full border-2 border-white bg-mobile-brand p-1 text-mobile-ink"><IonCamera aria-hidden className="size-2.5 lg:size-3" /></span>}
            </button>
            <p className="mt-3 max-w-full break-words text-xl lg:text-2xl font-extrabold text-th-fg">{displayName}</p>
            <p className="mt-0.5 text-[13px] lg:text-[15px] text-th-fg-sub">{subtitle}</p>
            {offline && <p data-offline-badge role="status" className="mt-1.5 rounded bg-[#5A5A5A] px-2 py-0.5 text-[10px] text-white">Çevrimdışı Mod</p>}
          </div>
        </section>

        {!user && <GuestBanner className="" />}

        {service && withoutHours === service.id && (
          <Link href="/isletmem/calisma-saatleri" className="flex min-h-11 items-center gap-2.5 rounded-[14px] border border-red-200 bg-mobile-danger-bg p-[13px] lg:min-h-12 lg:gap-3 lg:rounded-2xl dark:border-red-500/30 dark:bg-red-500/10 lg:p-5">
            <span aria-hidden className="grid size-[34px] shrink-0 place-items-center rounded-full bg-red-600/[0.12] text-red-700 dark:text-red-400 lg:size-6 lg:bg-transparent"><MciClockOutline className="size-[18px] lg:size-6" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-extrabold lg:text-base lg:font-bold text-red-700 dark:text-red-400">Çalışma saatleriniz tanımlı değil</span>
              <span className="mt-0.5 block text-[11.5px] leading-4 text-red-700 dark:text-red-400 lg:mt-0 lg:text-[15px] lg:leading-normal lg:text-th-fg">Tanımlanana kadar servisinize randevu alınamaz. Ayarlamak için dokunun.</span>
            </span>
            <MciChevronRight aria-hidden className="size-[22px] shrink-0 text-red-700 dark:text-red-400" />
          </Link>
        )}

        {/* Menü Bölümleri */}
        {/* Phone: the sections one under another. From md: two columns; each keeps its own height (items-start),
            so a short section leaves no hole under it (B.28). The wrappers are plain blocks on the phone. */}
        <div className="space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">
          {columns.map((items, index) => (
            <div key={index} className="mb-5 space-y-5 md:mb-0 md:flex md:flex-col md:gap-5 md:space-y-0">
              {items.map((section) => (
                <div key={section.title}>
                  <h2 className="mb-2.5 ml-1 text-xs lg:text-sm font-bold tracking-[0.5px] text-th-fg-muted">
                    {section.title}
                  </h2>
                  <div className="divide-y divide-mobile-line-soft overflow-hidden rounded-2xl bg-white shadow-[0_4px_10px_rgba(0,0,0,0.04)] dark:divide-th-border/10 dark:bg-th-overlay/[0.05]">
                    {section.items.map((item) => {
                      const Icon = ICONS[item.icon] || MciShieldAlert
                      const rowCls = 'flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-brand-500/[0.06] lg:p-5'
                      const row = (
                        <>
                          <span data-icon-box className="flex h-9 w-9 flex-shrink-0 items-center justify-center max-lg:rounded-[10px] max-lg:bg-mobile-icon dark:max-lg:bg-brand-500/10">
                            <Icon aria-hidden className="size-5 text-[#FBC300] lg:size-[26px] lg:text-th-fg" />
                          </span>
                          <span className="min-w-0 flex-1 text-[15px] lg:text-base font-semibold text-[#5A5A5A] dark:text-th-fg">{item.label}</span>
                          <IonChevronForward aria-hidden className="size-[18px] flex-shrink-0 text-gray-300 dark:text-th-fg-muted lg:text-th-fg-muted" />
                        </>
                      )
                      if (!user && !guestCanOpen(item.href))
                        return <button key={item.label} type="button" onClick={askLogin} className={rowCls}>{row}</button>
                      return <Link key={item.label} href={item.href} className={rowCls}>{row}</Link>
                    })}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Çıkış Yap */}
        {user && <button
          onClick={askLogout}
          className="!mt-[30px] flex w-full items-center justify-center gap-2 rounded-2xl border border-[#FEE2E2] bg-mobile-danger-bg p-4 text-[15px] lg:text-base font-bold text-red-600 transition-colors hover:bg-red-100 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20 lg:!mt-5 lg:p-5"
        >
          <MciLogout aria-hidden className="h-5 w-5" />
          ÇIKIŞ YAP
        </button>}

        <div data-brand-signature className="flex items-center justify-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand-logo.png" alt="" width={34} height={34} />
          <div>
            <p className="text-[13px] font-bold text-th-fg-sub">Tamirhanem</p>
            <p className="text-[11px] text-th-fg-sub">v{app.version}</p>
          </div>
        </div>
        <AppAlert alert={alert} onClose={closeAlert} />
        {jwt && photoFor === jwt && (
          <ProfilePhotoDialog
            photo={photo}
            hint={service ? 'Servis profil fotoğrafınızı değiştirin' : 'Profil fotoğrafınızı değiştirin'}
            upload={savePhoto}
            remove={(service ? service.picture : ownPhoto) ? signal => savePhoto(null, signal) : undefined}
            onClose={closePhoto}
          />
        )}

      </PanelPage>
    </div>
  )
}
