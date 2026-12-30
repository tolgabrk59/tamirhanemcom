'use client'
// Mobile reference: components/payment/OdemeIadeKarti.tsx, OdemeDurumuSatiri.tsx, OdemeDurumuSheet.tsx, hooks/useOdemeDurumu.ts.
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { api, token } from '@/lib/mobil'
import { IonCheckmark, IonChevronForward, MciReceipt, IonCloseCircle, IonPause, MciCashFast, MciCreditCardCheckOutline, MciCreditCardOutline, MciTicketPercentOutline, MciTimerSand } from '@/components/icons/mobil'
import {
  CANCEL_BANDS, CARD_REFUND_TEXT, COMPLETION_STATES, appointmentSteps, completionDeadline, completionRules, isLeadGen, money, rate,
  refundState, remainingText, stepState, stepTime, stripBadge, stripText, stripTone, stripVisible, matchesPaymentRole, ownerHasNoPayment,
  type CancelPreview, type PaymentAppointment, type PaymentStatus, type PaymentStep,
} from '@/lib/paymentStatus'
import { Loader } from '@/components/shared/Loader'

type Role = 'musteri' | 'servis'
export type PaymentCard = PaymentAppointment & {
  customerName?: string; customerPhone?: string; vehicleBrand?: string; vehicleModel?: string; vehiclePlate?: string; services?: string[]
}
// Last known answers per session token: the dialog opens with data and refreshes in the background.
const cache = new Map<string, PaymentStatus>()
let cacheSession=''
let sessionVersion=0
function keyOf(id:number,role:Role='servis'){
  const jwt=token()
  if(cacheSession!==jwt){
    cache.clear()
    cacheSession=jwt
    sessionVersion++
  }
  return sessionVersion+':'+id+':'+role
}
if (typeof window !== 'undefined') {
  const clear=()=>{cache.clear();cacheSession=''}
  window.addEventListener('th-auth',clear)
  window.addEventListener('storage',event=>{if(!event.key || event.key==='th_user')clear()})
}

function paymentGet(path: string, jwt: string, cancel?: AbortSignal) {
  const timeout = AbortSignal.timeout(15_000)
  return api(path, 'GET', undefined, jwt, cancel ? AbortSignal.any([cancel, timeout]) : timeout)
}

export async function primePayments(ids: number[], role:Role='servis') {
  const clean = Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n > 0))).slice(0, 50)
  if (!clean.length || !token()) return
  const jwt = token()
  try {
    const r = await paymentGet('appointments-odeme-durumu?ids=' + clean.join(',') + (role ? '&rol=' + role : ''), jwt)
    if (jwt !== token()) return
    for (const id of clean) {
      const d=r.data?.[id]
      if(matchesPaymentRole(d,role))cache.set(keyOf(id,role),d)
      else cache.delete(keyOf(id,role))
    }
  } catch {
    // silent: the card asks again on its own
  }
}
function usePayment(id: number, role: Role | undefined, enabled: boolean, refreshKey: string) {
  const key = keyOf(id, role)
  const [state, set] = useState<{ key: string; data: PaymentStatus | null }>(() => ({ key, data: cache.get(key) ?? null }))
  const data = state.key === key ? state.data : cache.get(key) ?? null
  const [loading, setLoading] = useState(false), [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const refresh = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const jwt = token()
    const current = () => !controller.signal.aborted && jwt === token()
    setLoading(true)
    setError('')
    try {
      const path = 'appointments/' + id + '/odeme-durumu?rol=' + (role ?? 'servis')
      const r = await paymentGet(path, jwt, controller.signal)
      if (!current()) return
      if (!matchesPaymentRole(r.data,role ?? 'servis'))throw new Error('Ödeme bilgisi doğrulanamadı.')
      cache.set(key, r.data)
      set({ key, data: r.data })
    } catch (e) {
      if (!current()) return
      cache.delete(key)
      set({ key, data: null })
      setError(e instanceof Error && e.name === 'TimeoutError'
        ? 'Ödeme bilgisi zamanında alınamadı.'
        : (e as Error).message || 'Ödeme bilgisi alınamadı')
    } finally {
      if (current()) setLoading(false)
    }
  }, [id, role, key])
  useEffect(() => {
    if (enabled) void refresh()
    return () => request.current?.abort()
  }, [enabled, refreshKey, refresh])
  return { data, loading, error, refresh }
}
function useCountdown(target?: string | null) {
  const ms = target ? Date.parse(target) : NaN
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!Number.isFinite(ms)) return
    const left = ms - Date.now()
    if (left <= 0) return
    const t = setInterval(() => setNow(Date.now()), left > 86400000 ? 60000 : 1000)
    return () => clearInterval(t)
  }, [ms])
  return Number.isFinite(ms) ? remainingText(ms - now) : null
}
const tones = {
  default: 'border-teal-500/40 bg-teal-500/10 text-teal-600',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-600',
  stop: 'border-red-500/40 bg-red-500/10 text-red-600',
}

/** Customer "Ödeme ve İade" strip plus the always available detail link. */
export function PaymentStrip({ a, band }: { a: PaymentCard; band: string }) {
  const [open, setOpen] = useState(false)
  const hidden = isLeadGen(a)
  const listed = !['İptal', 'Reddedildi', 'Kullanıcı Gelmedi'].includes(a.status)
  const { data } = usePayment(a.id, 'musteri', !hidden && listed, a.status + '-' + a.appointmentDate + '-' + a.timeSlot + '-' + band)
  const countdown = useCountdown(data?.geriSayim?.hedef)
  if (hidden) return null
  function openPayment(trigger: HTMLButtonElement) {
    const parent = trigger.closest('dialog[open]')
    if (!parent) {
      trigger.focus({ preventScroll: true })
      setOpen(true)
      return
    }
    // Closing AppointmentDetail remounts the strip in the list.
    const article = trigger.closest('article')
    flushSync(() => parent.dispatchEvent(new Event('cancel', { cancelable: true })))
    const row = article && document.getElementById(article.id)
    if (!row || row.closest('dialog')) return
    const strip = trigger.hasAttribute('data-payment-strip') && row.querySelector<HTMLButtonElement>('[data-payment-strip]')
    const opener = strip || row.querySelector<HTMLButtonElement>('[data-payment-detail]')
    opener?.click()
  }
  const badge = stripBadge(data, countdown), text = stripText(a, data)
  return (
    <>
      {stripVisible(a, data) && (
        <button type="button" data-payment-strip onClick={event => openPayment(event.currentTarget)} aria-label={'Ödeme ve iade: ' + text}
          className={'flex w-full items-center gap-3 rounded-2xl border p-3 text-left ' + tones[stripTone(data)]}>
          <MciCreditCardCheckOutline size={15} className="shrink-0 lg:hidden" aria-hidden />
          <span className="min-w-0 flex-1">
            <strong className="block text-xs tracking-wide">ÖDEME VE İADE</strong>
            <span className="block text-sm text-th-fg-sub">{text}</span>
          </span>
          {badge ? (
            <span className="rounded-xl border border-current bg-th-bg px-2 py-1 text-center">
              <span className="block text-[10px] font-extrabold">{badge.label}</span>
              <b className="tabular-nums">{badge.value}</b>
            </span>
          ) : (
            <IonChevronForward size={16} aria-hidden />
          )}
        </button>
      )}
      <button type="button" data-payment-detail aria-haspopup="dialog" aria-expanded={open} onClick={event => openPayment(event.currentTarget)}
        className="flex min-h-11 w-full items-center gap-2 border-t border-th-border/20 px-2 text-left text-sm font-semibold transition-colors hover:bg-th-fg/5 active:bg-th-fg/10">
        <MciReceipt size={16} aria-hidden />
        Ödeme ve iade detayı
        <IonChevronForward size={16} aria-hidden className={open ? 'ml-auto rotate-90' : 'ml-auto -rotate-90'} />
      </button>
      {open && <PaymentDialog a={a} band={band} role="musteri" onClose={() => setOpen(false)} />}
    </>
  )
}
/** Business "Ödeme durumu" row; lead-gen appointments get the "Tamamlama Detayı" button instead. */
export function PaymentRow({ a }: { a: PaymentCard }) {
  const [open, setOpen] = useState(false)
  const leadGen = isLeadGen(a)
  const { data } = usePayment(a.id, undefined, !leadGen, a.status + '-' + a.completedByService + '-' + a.completedByUser)
  const dialog = open && <PaymentDialog a={a} onClose={() => setOpen(false)} />
  if (leadGen || data?.odemeAraci === 'saha')
    return (
      <>
        <button type="button" className="text-sm underline" onClick={() => setOpen(true)}>Tamamlama Detayı</button>
        {dialog}
      </>
    )
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={'Ödeme durumu: ' + (data?.baslik || '')}
        className="flex w-full items-center gap-3 rounded-2xl border border-th-border/30 p-3 text-left">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-[#F7F7F8] dark:bg-white/10 lg:hidden"><MciCashFast size={18} /></span>
        <span className="min-w-0 flex-1">
          <strong className="block max-lg:text-[13.5px] max-lg:font-extrabold">Ödeme durumu</strong>
          <span className={'block truncate text-sm ' + (data?.asama === 'durduruldu' ? 'text-red-500' : 'text-th-fg-sub')}>{data?.baslik || <Loader size="small" label="Yükleniyor…" />}</span>
        </span>
        <IonChevronForward size={18} className="shrink-0 text-th-fg-sub" aria-hidden />
      </button>
      {dialog}
    </>
  )
}
function Steps({ steps, row }: { steps: PaymentStep[]; row?: boolean }) {
  if (!steps.length) return null
  const dot = (d: PaymentStep['durum']) =>
    d === 'tamam' ? 'bg-emerald-500 text-white' : d === 'aktif' ? 'border-2 border-[#FFC107] bg-th-bg' : d === 'durdu' ? 'bg-red-500 text-white' : 'border border-th-border/50 bg-th-bg'
  return (
    <ol className={row ? 'grid gap-2' : 'space-y-3'} style={row ? { gridTemplateColumns: 'repeat(' + steps.length + ',minmax(0,1fr))' } : undefined}>
      {steps.map((s) => {
        const time = stepTime(s.zaman), estimate = time && (s.durum === 'bekliyor' || s.durum === 'aktif') ? 'Tahmini ' : ''
        return (
          <li key={s.key} aria-label={s.label + ', ' + stepState(s.durum) + (time ? ', ' + time : '')} className={row ? 'text-center' : 'flex gap-3'}>
            <span className={'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ' + dot(s.durum)}>
              {s.durum === 'tamam' ? <IonCheckmark size={12} aria-hidden /> : s.durum === 'durdu' ? <IonPause size={10} aria-hidden /> : s.durum === 'aktif' ? <span className="h-2 w-2 animate-pulse rounded-full bg-[#FFC107]" /> : ''}
            </span>
            <span className="min-w-0">
              <span className={'block text-sm ' + (s.durum === 'aktif' ? 'font-bold' : s.durum === 'bekliyor' ? 'text-th-fg-sub' : s.durum === 'durdu' ? 'text-red-500' : '')}>{s.label}</span>
              {(time || s.not) && (
                <span className="block text-xs text-th-fg-sub">
                  {row ? (time ? estimate + time : s.not) : (time ? estimate + time : '') + (time && s.not ? ' · ' : '') + (s.not || '')}
                </span>
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
function Countdown({ target, label }: { target: string; label: string }) {
  const text = useCountdown(target) || '—'
  return (
    <p role="timer" aria-label={label + ': ' + text} className="inline-flex items-center gap-2 rounded-full border border-th-border/40 px-3 py-1 text-sm">
      <MciTimerSand size={14} className="lg:hidden" aria-hidden />
      <span>{label}</span>
      <b className="tabular-nums">{text}</b>
    </p>
  )
}
function Line({ label, value, minus, strong, soft }: { label: string; value: number; minus?: boolean; strong?: boolean; soft?: boolean }) {
  return (
    <div className={'flex justify-between gap-3 ' + (strong ? 'font-bold' : '') + (soft ? ' text-th-fg-sub' : '')}>
      <span>{label}</span>
      <span className="tabular-nums">{minus ? '−' : ''}{money(value)}</span>
    </div>
  )
}
function CancelScale({ p }: { p: CancelPreview }) {
  const credit = p.arac === 'kredi', active = p.dilim === 'onaysiz' ? '24+' : p.dilim
  return (
    <div className="space-y-2">
      {p.dilim !== 'telafi' && (
        <div className="grid grid-cols-4 gap-1">
          {CANCEL_BANDS.map((b) => (
            <div key={b.key} className={'rounded-xl border p-2 text-center text-xs ' + (b.key === active ? 'border-[#FFC107] bg-[#FFC107]/15 font-bold' : 'border-th-border/30 text-th-fg-sub')}>
              {b.key === active && <span className="block text-[10px]">ŞU AN</span>}
              <span className="block">{b.ust}</span>
              <span className="block">{b.alt}</span>
            </div>
          ))}
        </div>
      )}
      <div className="space-y-1 rounded-xl border border-th-border/30 p-3">
        <Line label={credit ? 'Kredinize iade' : 'Kartınıza iade'} value={p.iade} strong />
        {p.kesinti > 0 && <Line label={'Kesinti (%' + (100 - p.yuzde) + ')'} value={p.kesinti} minus soft />}
        {p.telafi && (
          <p className="text-sm">
            {p.dilim === '<3' ? 'Para iadesi yerine ücretsiz telafi randevusu (7 gün, aynı işletme)' : 'Ya da kesintisiz ücretsiz telafi randevusu (7 gün, aynı işletme)'}
          </p>
        )}
        <p className="text-xs text-th-fg-sub">{p.aciklama}{!credit && p.iade > 0 ? ' ' + CARD_REFUND_TEXT : ''}</p>
      </div>
    </div>
  )
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-extrabold tracking-wide text-th-fg-sub">{title}</h3>
      {children}
    </section>
  )
}
function Breakdown({ d }: { d: PaymentStatus }) {
  const t = d.tutarlar, k = d.kesinti
  if (k) {
    const share = k.toplam > 0 ? Math.round((k.platformPayi / k.toplam) * 100) : 25
    return (
      <div className="space-y-1 rounded-xl border border-th-border/30 p-3">
        {t && <Line label="Müşterinin ödediği" value={t.odenen} />}
        {t && t.odenen - k.toplam > 0.009 && <Line label="Müşteriye iade" value={t.odenen - k.toplam} minus soft />}
        <Line label="Kesinti" value={k.toplam} />
        <Line label={'Platform payı (%' + share + ')'} value={k.platformPayi} minus soft />
        <hr className="border-th-border/30" />
        <Line label="Size kalan" value={k.servisPayi} strong />
      </div>
    )
  }
  if (!t || t.servisPayi == null) return null
  return (
    <div className="space-y-1 rounded-xl border border-th-border/30 p-3">
      <Line label="Hizmet bedeli" value={t.liste} />
      {t.kampanya > 0 && <Line label="Kampanya indirimi" value={t.kampanya} minus soft />}
      {t.kampanya > 0 && <Line label="Müşterinin ödediği" value={t.odenen} />}
      <Line label={t.ozelFiyat ? 'Platform kredisi farkı' : 'Platform komisyonu (%' + rate(t.platformOrani) + ')'} value={t.platformPayi || 0} minus soft />
      <hr className="border-th-border/30" />
      <Line label={t.ozelFiyat ? 'Fatura tutarınız (KDV dahil)' : 'Net hakediş'} value={t.servisPayi} strong />
      {!t.kesin && <p className="text-xs text-th-fg-sub">Tahmini; kesin tutar randevu tamamlanınca yazılır.</p>}
      {t.ozelFiyat && <p className="text-xs text-th-fg-sub">Müşteri platform kredisiyle ödedi; kredi ödemelerinde platformla anlaşmanızdaki fiyat geçerlidir.</p>}
    </div>
  )
}
function CustomerCard({ a }: { a: PaymentCard }) {
  const car = [a.vehicleBrand, a.vehicleModel].filter(Boolean).join(' ')
  const phone = a.customerPhone ? String(a.customerPhone) : ''
  const rows: [string, string][] = [['Müşteri', a.customerName || 'Müşteri']]
  if (car) rows.push(['Araç', car])
  if (a.vehiclePlate) rows.push(['Plaka', a.vehiclePlate.toUpperCase()])
  rows.push(['Hizmet', a.services?.length ? a.services.join(', ') : 'Oto yıkama'])
  if (a.appointmentDate) rows.push(['Randevu', a.appointmentDate.slice(0, 10).split('-').reverse().join('.') + (a.timeSlot ? ' · ' + a.timeSlot.replace('-', '–') : '')])
  return (
    <div className="space-y-1 rounded-xl border border-th-border/30 p-3">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 text-sm">
          <span className="text-th-fg-sub">{k}</span>
          <span className="truncate">{v}</span>
        </div>
      ))}
      {phone && <a className="block pt-1 font-semibold underline" href={'tel:' + (phone.startsWith('0') || phone.startsWith('+') ? phone : '0' + phone)}>Müşteriyi ara</a>}
    </div>
  )
}
export function PaymentDialog({ a, role, onClose, band = '' }: { a: PaymentCard; role?: Role; band?: string; onClose: () => void }) {
  const customer = role === 'musteri'
  const { data, loading, error, refresh } = usePayment(a.id, role, true, a.status + '-' + a.completedByService + '-' + a.completedByUser + '-' + band)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    const opener = document.activeElement
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    node.showModal()
    node.querySelector('button')?.focus({ preventScroll: true })
    return () => {
      node.close()
      document.documentElement.style.overflow = overflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  const field = data?.odemeAraci === 'saha'
  // "Bu randevudan ödeme yok": the estimate the answer still carries is not shown above that title.
  const unpaid = !customer && !!data && ownerHasNoPayment(data)
  const heroAmount = customer ? data?.tutarlar?.odenen : unpaid ? null : data?.kesinti ? data.kesinti.servisPayi : data?.tutarlar?.servisPayi
  const heroLabel = customer ? 'Ödenen' : data?.kesinti ? 'Kesinti payınız' : data?.tutarlar?.ozelFiyat ? 'Platformdan alacağınız' : 'Hakedişiniz'
  const autoDone = (() => {
    if (customer || !a.completedByService || a.completedByUser || a.status === 'Tamamlandı') return null
    const ms = completionDeadline(a)
    return ms && ms > Date.now() ? new Date(ms).toISOString() : null
  })()
  const waitingCustomer = a.status !== 'Tamamlandı' && !!a.completedByService
  const title = customer ? 'Ödeme ve İade' : field ? 'Tamamlama Detayı' : 'Ödeme Durumu'
  return (
    <dialog ref={dialog} aria-label={title} aria-modal="true"
      className="fixed inset-0 m-auto mt-auto mb-0 w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-th-bg text-th-fg p-0 backdrop:bg-black/50 sm:my-auto sm:rounded-3xl"
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose() }}
      onClick={event => {
        event.stopPropagation()
        if (event.target === event.currentTarget) onClose()
      }}>
      <div className="space-y-4 p-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="text-sm text-th-fg-sub">Randevu #{a.id}</p>
          </div>
          <button type="button" aria-label="Kapat" className="px-2 text-2xl leading-none max-lg:grid max-lg:size-11 max-lg:place-items-center max-lg:text-[#B5B5B5]" onClick={onClose}><IonCloseCircle size={26} className="lg:hidden" aria-hidden /><span aria-hidden className="max-lg:hidden">×</span></button>
        </header>
        {loading && !data && <Loader label="Yükleniyor…" className="flex justify-center" />}
        {error && !data && (
          <div className="space-y-2 text-center">
            <p role="alert">{error}</p>
            <button type="button" className="underline" onClick={() => void refresh()}>Tekrar dene</button>
          </div>
        )}
        {data && field && (
          <>
            <div className="space-y-2 rounded-2xl bg-[#FFC507] p-4 text-[#353535]">
              {!customer && Number(a.price) > 0 && (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm">Serviste tahsil edilecek</p>
                    <p className="text-2xl font-extrabold tabular-nums">{money(a.price)}</p>
                  </div>
                  <span className="rounded-full bg-white/60 px-3 py-1 text-xs font-semibold">Serviste ödeme</span>
                </div>
              )}
              <div className="space-y-1 rounded-xl bg-white/70 p-3">
                <strong className="block">
                  {a.status === 'Tamamlandı' ? 'Randevu tamamlandı' : a.completedByService ? 'Aracı teslim ettiniz, müşteri onayı bekleniyor' : data.baslik}
                </strong>
                <p className="text-sm">{waitingCustomer ? 'Müşteri onaylarsa randevu hemen, onaylamazsa süre dolunca kendiliğinden tamamlanır.' : data.aciklama}</p>
                {autoDone && <Countdown target={autoDone} label="Otomatik tamamlanmaya" />}
              </div>
            </div>
            {!customer && (
              <>
                <Section title="RANDEVUNUN ADIMLARI"><Steps steps={appointmentSteps(a)} /></Section>
                <Section title="MÜŞTERİ VE ARAÇ"><CustomerCard a={a} /></Section>
                <p className="text-xs text-th-fg-sub">Tahsilat işletmenizde yapılır; uygulama bu randevu için ödeme aktarmaz. Müşteri sorun ya da hasar bildirirse randevu karar verilene kadar tamamlanmaz.</p>
              </>
            )}
          </>
        )}
        {data && !field && customer && (
          <>
            <div className="space-y-2 rounded-2xl bg-[#5A5A5A] p-4 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-white/70">Ödenen</p>
                  <p className="text-2xl font-extrabold tabular-nums">{data.tutarlar ? money(data.tutarlar.odenen) : '—'}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{data.odemeAraci === 'kredi' ? <MciTicketPercentOutline size={13} className="lg:hidden" aria-hidden /> : <MciCreditCardOutline size={13} className="lg:hidden" aria-hidden />}{data.odemeAraci === 'kredi' ? 'Platform kredisi' : 'Kart'}</span>
              </div>
              <strong className="block">{data.baslik}</strong>
              <p className="text-sm text-white/80">{data.aciklama}</p>
              {data.geriSayim && <Countdown target={data.geriSayim.hedef} label={data.geriSayim.etiket} />}
            </div>
            {data.adimlar.length > 0 && <Section title="ÖDEMENİN YOLU"><Steps steps={data.adimlar} row /></Section>}
            {data.iptalOnizleme && <Section title="ŞİMDİ İPTAL EDERSENİZ"><CancelScale p={data.iptalOnizleme} /></Section>}
            {data.iade && (
              <Section title="İADE">
                <div className="space-y-1 rounded-xl border border-th-border/30 p-3">
                  <Line label={(data.iade.arac === 'kredi' ? 'Kredinize iade' : 'Kartınıza iade') + (data.iade.yuzde != null ? ' (%' + data.iade.yuzde + ')' : '')} value={data.iade.tutar} strong />
                  {data.iade.kesinti > 0 && <Line label="Kesinti" value={data.iade.kesinti} minus soft />}
                  <p className="text-xs text-th-fg-sub">{refundState(data.iade.durum)} · {data.iade.sure}.</p>
                </div>
              </Section>
            )}
            {data.durduruldu && <p className="rounded-xl border border-red-500/40 p-3 text-sm text-red-500">{data.durduruldu.neden}. Ödeme, karar verilene kadar işletmeye aktarılmaz.</p>}
          </>
        )}
        {data && !field && !customer && (
          <>
            <div className="space-y-2 rounded-2xl border border-th-border/30 p-4">
              {heroAmount != null && (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-th-fg-sub">{heroLabel}</p>
                    <p className="text-2xl font-extrabold tabular-nums">{money(heroAmount)}</p>
                  </div>
                  {data.kanal && <span className="rounded-full border border-th-border/40 px-3 py-1 text-xs font-semibold">{data.kanal === 'platform_iban' ? "Platformdan IBAN'a" : 'NomuPay hesabına'}</span>}
                </div>
              )}
              <strong className="block">{data.baslik}</strong>
              <p className="text-sm text-th-fg-sub">{data.aciklama}</p>
              {data.geriSayim && <Countdown target={data.geriSayim.hedef} label={data.geriSayim.etiket} />}
            </div>
            {data.adimlar.length > 0 && <Section title="ÖDEMENİN YOLU"><Steps steps={data.adimlar} /></Section>}
            {!unpaid && (data.tutarlar?.servisPayi != null || data.kesinti) && <Section title="DÖKÜM"><Breakdown d={data} /></Section>}
            {!!a.createdAt && <Section title="RANDEVUNUN ADIMLARI"><Steps steps={appointmentSteps(a)} /></Section>}
            <Section title="MÜŞTERİ VE ARAÇ"><CustomerCard a={a} /></Section>
            {COMPLETION_STATES.includes(a.status) && (
              <Section title="TAMAMLANMA KURALLARI">
                <ul className="space-y-1">
                  {completionRules(a).map((r) => (
                    <li key={r.title} className={'flex items-center justify-between gap-3 rounded-xl border p-2 text-sm ' + (r.now ? 'border-[#FFC107] font-bold' : 'border-th-border/30 text-th-fg-sub')}>
                      <span>{r.title}<span className="block text-xs">{r.time}</span></span>
                      {r.now && <span className="text-[10px]">ŞU AN</span>}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-th-fg-sub">Tamamlandıktan sonra müşterinin 24 saat itiraz hakkı vardır; ödeme bu süre dolunca aktarılır.</p>
              </Section>
            )}
            <p className="text-xs text-th-fg-sub">Müşteri sorun ya da hasar bildirirse ödeme, karar verilene kadar bekletilir.</p>
          </>
        )}
        <button type="button" className="min-h-11 w-full rounded-xl bg-[#FFC507] font-semibold text-[#353535]" onClick={onClose}>Kapat</button>
      </div>
    </dialog>
  )
}
