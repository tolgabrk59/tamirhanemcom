'use client'

import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react'
import PanelPage from '@/components/panel/PanelPage'
import { AccountSkeleton } from '@/components/panel/RequireAccount'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import { Loader } from '@/components/shared/Loader'
import type { Pricing } from '@/lib/businessRules'
import type { Service as SelectedBusiness } from '@/lib/business-selection'
import { api, field, token, useAccount } from '@/lib/mobil'
import type { Service } from '@/lib/panelRules'
import { cn } from '@/lib/utils'

export const PERKS = {
  has_waiting_room: 'Bekleme salonu',
  has_tea_coffee: 'Çay ve kahve',
  has_wifi: 'Wi-Fi',
  has_tv: 'TV',
  has_ac: 'Klima',
  has_toilet: 'Tuvalet',
  has_parking: 'Otopark',
  accepts_online_payment: 'Online ödeme',
  accepts_credit_card: 'Kredi kartı',
  has_valet_service: 'Vale',
  accepts_walk_in: 'Randevusuz kabul',
}
export const DAYS = {
  monday: 'Pazartesi',
  tuesday: 'Salı',
  wednesday: 'Çarşamba',
  thursday: 'Perşembe',
  friday: 'Cuma',
  saturday: 'Cumartesi',
  sunday: 'Pazar',
}
export const SAVE_QUESTION = 'Değişiklikleri kaydetmek istiyor musunuz?'
export const DISCOUNTS = '/isletmem/indirimler'

export type BusinessService = Omit<Service, 'location' | 'latitude' | 'longitude' | 'car_wash_pricing'> & Partial<Record<keyof typeof PERKS, boolean>> & {
  location?: string
  latitude?: number | null
  longitude?: number | null
  car_wash_pricing?: Pricing
  gallery?: unknown
  categories?: { data?: { id: number }[] } | { id: number }[]
  available?: boolean
}
export type LoadState = 'loading' | 'ready' | 'error'
/** The lists of one route. live() turns false when the answer is no longer wanted; service is the read running beside them. */
export type Loader = (id: number, live: () => boolean, service: Promise<BusinessService>) => Promise<unknown>[]
/** A text goes to the status line, an object opens the result window. */
export type Message = string | NonNullable<AlertState>
export type SaveOptions = {
  question?: string
  form?: HTMLFormElement
  /** A window opens after the lists are read again, together with whatever the caller closes when save() ends. */
  done?: Message | ((reply: { zatenKapali?: boolean } | null) => Message)
  /** The error opens a window with this title. Not while a <dialog> is open: it would cover the window; show `notice` there. */
  errorTitle?: string
  /** Go to this page after the save, unless the user has already left the form; the message is shown there. */
  leave?: string
}
type Business = {
  session: ReturnType<typeof useAccount>
  s: SelectedBusiness
  service: BusinessService | null
  serviceState: LoadState
  /** The last read failed: `service` is old and must not be edited. */
  stale: boolean
  busy: boolean
  notice: string
  alert: AlertState
  closeAlert: () => void
  say: (message: Message) => void
  /** Sends a function's result as the body: uploads then run under the same lock. */
  save: (path: string, method: string, data?: object | (() => Promise<object>), options?: SaveOptions) => Promise<boolean>
  refresh: () => Promise<void>
  switchBusiness: (id: number) => void
  setupSeen: RefObject<number | null>
  enter: (loader: Loader) => () => void
}
type Loaded = { key: string; state: LoadState; stale: boolean; service: BusinessService | null }

const BusinessContext = createContext<Business | null>(null)
const NOTHING: Loaded = { key: '', state: 'loading', stale: false, service: null }
const noLists: Loader = () => []
/** A saved change stays reported when the read after it fails. */
const joined = (done: string, error: string) => done ? done.replace(/\.?$/, '. ') + error : error
const withError = (done: Message, error: string): Message => typeof done === 'string' ? joined(done, error) : { ...done, message: joined(done.message, error) }

export function useBusiness() {
  const value = useContext(BusinessContext)
  if (!value) throw Error('BusinessProvider eksik.')
  return value
}

/** Reads the business (and the route's own lists) on entry and after every save. The loader must keep its identity. */
export function useRouteData(loader: Loader = noLists) {
  const { enter } = useBusiness()
  useEffect(() => enter(loader), [enter, loader])
}

export async function uploadImage(file: File) {
  const body = new FormData()
  body.append('files', file)
  const response = await fetch('/api/mobil?path=story-upload', { method: 'POST', headers: { Authorization: 'Bearer ' + token() }, body })
  const result = await response.json()
  if (!response.ok || !result[0]?.id) throw Error(result.message || 'Görsel yüklenemedi')
  return result[0].id as number
}

/**
  Shared state of /isletmem/*: the selected business, its record, the one save lock and the one message.
  It stays mounted between the routes, so what it holds is tagged with the route and the business it was read for.
*/
export default function BusinessProvider({ children }: { children: ReactNode }) {
  const session = useAccount()
  const { account, setSelected } = session
  const s = account?.service
  const router = useRouter()
  const path = usePathname()
  const id = s?.id ?? 0
  const key = path + '#' + id
  const [loaded, setLoaded] = useState<Loaded>(NOTHING)
  const [note, setNote] = useState<{ path: string; message: Message }>({ path: '', message: '' })
  const [busy, setBusy] = useState(false)
  const here = useRef({ id, key, path })
  const loader = useRef<Loader | null>(null)
  const generation = useRef(0)
  const locked = useRef(false)
  const mounted = useRef(false)
  /** The message of a finished save whose next page is not open yet. */
  const leaving = useRef<Message | null>(null)
  const waiting = useRef(false)
  /** What had the focus when the last save began: it is disabled during the save, so AppAlert cannot find it. */
  const pressed = useRef<HTMLElement | null>(null)
  const setupSeen = useRef<number | null>(null)
  // Before the pages' own effects, which start their reads.
  useLayoutEffect(() => { here.current = { id, key, path } }, [id, key, path])
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // A window opened by the user's own press: that element gets the focus back after the save it confirms.
  const say = useCallback((message: Message) => {
    // Not from inside a window (its button is gone by then) and not during a save, whose own press is kept.
    const active = document.activeElement as HTMLElement | null
    if (typeof message === 'object' && message && !locked.current && !(active as Element | null)?.closest?.('[role="alertdialog"]'))
      // Safari and Firefox do not focus a button that is clicked with the mouse: the window then opens from the body.
      // The element of an earlier save is forgotten, so the focus cannot jump back to it when this window closes.
      pressed.current = active === document.body ? null : active
    setNote({ path: here.current.path, message })
  }, [])
  const closeAlert = useCallback(() => setNote({ path: '', message: '' }), [])
  const message = note.path === path ? note.message : ''
  const alert = typeof message === 'object' ? message : null
  const hadAlert = useRef(false)
  useEffect(() => {
    if (alert) hadAlert.current = true
    if (alert || busy || !hadAlert.current) return
    hadAlert.current = false
    if (document.activeElement === document.body) pressed.current?.focus({ preventScroll: true })
  }, [alert, busy])

  /** failed: the business could not be read. told: a list could not, which is already shown. done: the message of the save before this read. */
  const load = useCallback(async (done: Message = ''): Promise<'ok' | 'told' | 'failed'> => {
    const route = loader.current
    if (!route) return 'ok'
    const { id, key } = here.current
    const current = ++generation.current
    const live = () => current === generation.current
    setLoaded(old => ({ ...(old.key === key ? old : NOTHING), key, state: 'loading' }))
    const record = api('services/' + id).then((r): BusinessService => {
      const data = r.data ?? r
      if (Number(data.id) !== id) throw new Error('İşletme bilgileri alınamadı.')
      return { ...(data.attributes || data), id }
    })
    const [main, ...lists] = await Promise.allSettled([
      record.then(
        service => { if (live()) setLoaded({ key, state: 'ready', stale: false, service }) },
        error => {
          if (live()) setLoaded(old => ({ ...old, state: 'error', stale: true }))
          throw error
        },
      ),
      ...route(id, live, record),
    ])
    if (!live()) return 'ok'
    const failures = lists.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failures.length) say(withError(done, failures.map(r => String(r.reason?.message || r.reason)).join('; ')))
    return main.status === 'rejected' ? 'failed' : failures.length ? 'told' : 'ok'
  }, [say])
  const refresh = useCallback(async () => { await load() }, [load])

  const enter = useCallback((route: Loader) => {
    loader.current = route
    // A save is still running (the user changed the page): its end reads this route.
    if (locked.current) waiting.current = true
    else void load()
    return () => {
      generation.current++
      loader.current = null
      waiting.current = false
      setLoaded(NOTHING)
    }
  }, [load])

  const release = useCallback((done?: Message) => {
    locked.current = false
    setBusy(false)
    if (!waiting.current) return
    waiting.current = false
    void load(done)
  }, [load])

  useEffect(() => {
    if (leaving.current !== null) {
      const done = leaving.current
      leaving.current = null
      release(done)
    }
    return () => setNote(old => old.path === path ? { path: '', message: '' } : old)
  }, [path, release])

  const save = useCallback<Business['save']>(async (url, method, data, { question, form, done = 'Kaydedildi', errorTitle, leave } = {}) => {
    if (locked.current || (question && !confirm(question))) return false
    locked.current = true
    // Inside a window the press is its own button, which is gone when the window closes: keep the element that opened it.
    const active = document.activeElement as HTMLElement | null
    if (!(active as Element | null)?.closest?.('[role="alertdialog"]')) pressed.current = active
    setBusy(true)
    const from = here.current.path
    try {
      const reply = await api(url, method, typeof data === 'function' ? await data() : data)
      // The user left /isletmem meanwhile: nothing here may move or change the page they are on.
      if (!mounted.current) return true
      form?.reset()
      const result = typeof done === 'function' ? done(reply) : done
      // waiting: another page was opened during the save, even if the address is the same again.
      if (leave && leave !== from && here.current.path === from && !waiting.current) {
        // Locked until the next page is open, so the same form cannot be sent twice.
        leaving.current = result
        setNote({ path: leave, message: result })
        router.replace(leave)
        return true
      }
      if (typeof result === 'string') say(result)
      // Still locked: a form may only send what was read after this save.
      waiting.current = false
      const read = await load(result)
      if (read === 'failed') say(withError(result, 'Güncel bilgiler alınamadı, sayfayı yenileyin.'))
      else if (read === 'ok' && typeof result === 'object') say(result)
      return true
    } catch (e) {
      const text = (e as Error).message
      say(errorTitle ? { title: errorTitle, message: text, tone: 'error' } : text)
      return false
    } finally {
      if (leaving.current === null) release()
    }
  }, [load, release, router, say])

  function switchBusiness(next: number) {
    if (locked.current) return
    generation.current++
    say('')
    setSelected(next)
    // An open campaign belongs to the previous business.
    if (path.startsWith(DISCOUNTS + '/')) router.replace(DISCOUNTS)
  }

  if (!s) return <AccountSkeleton />
  const mine = loaded.key === key ? loaded : NOTHING
  return (
    <BusinessContext.Provider value={{
      session, s, service: mine.service, serviceState: mine.state, stale: mine.stale, busy,
      notice: typeof message === 'string' ? message : '', alert, closeAlert, say, save, refresh, switchBusiness, setupSeen, enter,
    }}>
      <Fragment key={s.id}>{children}</Fragment>
    </BusinessContext.Provider>
  )
}

/** Frame of every business page: owner styling, title, business selector and the message line. */
export function BusinessPage({ children, className, back = true, ...page }: ComponentProps<typeof PanelPage>) {
  const { session: { account }, s, busy, notice, alert, closeAlert, switchBusiness } = useBusiness()
  return (
    <div data-owner-panel>
      <PanelPage {...page} back={back} className={cn('space-y-5', className)}>
        {(account?.services?.length || 0) > 1 && (
          <select className={field} aria-label="İşletme seç" value={s.id} disabled={busy} onChange={e => switchBusiness(Number(e.target.value))}>
            {account?.services?.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        )}
        <p role="status" className="sticky top-14 lg:top-0 bg-th-bg empty:mb-0 empty:p-0">
          {busy ? 'Kaydediliyor…' : notice}
        </p>
        {children}
      </PanelPage>
      <AppAlert alert={alert} onClose={closeAlert} />
    </div>
  )
}

type GateProps = {
  children: (service: BusinessService) => ReactNode
  /** A second gate on the page, without the messages. */
  quiet?: boolean
  loadingText?: string
  errorText?: string
  retryText?: string
  /** Adds "Profil Sayfası" (/profilim) to the error. */
  profileLink?: boolean
}
/** Shows a form only on a record read for this visit; after a failed read an error replaces it. */
export function ServiceGate({
  children, quiet, loadingText = 'İşletme yükleniyor…', errorText = 'İşletme bilgileri alınamadı.', retryText = 'Tekrar dene', profileLink,
}: GateProps) {
  const { service, serviceState, stale, busy, refresh } = useBusiness()
  if (quiet && (serviceState === 'error' || !service || stale)) return null
  if (serviceState === 'error') return (
    <p role="alert">
      {errorText} <button type="button" className="underline" disabled={busy} onClick={() => void refresh()}>{retryText}</button>
      {profileLink && <> <Link href="/profilim" className="inline-flex min-h-11 items-center font-semibold underline">Profil Sayfası</Link></>}
    </p>
  )
  if (!service || stale) return <Loader label={loadingText} className="flex justify-center" />
  return children(service)
}
