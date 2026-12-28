import { useEffect, useRef } from 'react'
import { Clock, Gift, Medal, Tag } from '@/components/icons'
import type { Campaign, WashStatus } from '@/lib/wash'
import type { ActiveRight } from './TelafiReminder'
import Link from 'next/link'

export function BookingGate({ login, cancel, payment }: { login: () => void; cancel: () => void; payment: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    const show = () => { if (!node.open && node.isConnected) node.showModal() }
    node.showModal()
    window.addEventListener('login-modal-closed', show)
    return () => {
      window.removeEventListener('login-modal-closed', show)
      node.close()
    }
  }, [payment])
  if (payment) return <section className="p-6 text-center">
    <p>Ödemenizi doğrulamak için giriş yapın.</p>
    <button onClick={login} className="btn-gold mt-4 px-6 py-3">Giriş Yap</button>
  </section>
  return <dialog ref={dialog} onCancel={cancel} aria-labelledby="booking-login" className="m-auto w-[min(400px,90vw)] rounded-3xl bg-th-bg p-6 text-th-fg shadow-xl backdrop:bg-slate-900/50">
    <h1 id="booking-login" className="text-xl font-bold">Giriş Gerekli</h1>
    <p className="my-5 text-sm text-th-fg-sub">Randevu oluşturmak için giriş yapmanız gerekiyor. Şimdi giriş yapmak ister misiniz?</p>
    <div className="flex justify-between">
      <button className="btn-ghost px-4 py-3" onClick={cancel}>Vazgeç</button>
      <button className="btn-gold px-5 py-3" onClick={() => { dialog.current?.close(); login() }}>Giriş Yap</button>
    </div>
  </dialog>
}

/** Mobile CarWashAppointment.tsx:5803-5924: the "Randevuyu Temizle" and "Randevudan Çık" confirmations share one red-confirmed window. */
export function BookingConfirm({ title, text, cancelLabel, confirmLabel, onCancel, onConfirm }: {
  title: string; text: string; cancelLabel: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node || node.open) return
    node.showModal()
  }, [])
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onCancel() }} aria-labelledby="booking-confirm"
    className="m-auto w-[min(400px,90vw)] rounded-3xl bg-th-bg p-6 text-center text-th-fg shadow-xl backdrop:bg-slate-900/50">
    <h2 id="booking-confirm" className="text-xl font-bold">{title}</h2>
    <p className="my-5 text-sm text-th-fg-sub">{text}</p>
    <div className="flex justify-between">
      <button className="btn-ghost px-4 py-3" onClick={onCancel}>{cancelLabel}</button>
      <button className="rounded-xl bg-gradient-to-r from-[#EF4444] to-[#DC2626] px-5 py-3 font-bold text-white" onClick={onConfirm}>{confirmLabel}</button>
    </div>
  </dialog>
}

type Options = {
  offers: Campaign[]
  applicable: Campaign[]
  status?: WashStatus
  selected: number
  automatic?: number
  pending: boolean
  rewards?: number
  choose: (id: number) => void
}

const weekdays = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
const dayNames = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar']

function priceWindow(row: Campaign) {
  const days = weekdays.filter(day => row.happy_hours_days?.includes(day))
  const label = !days.length ? 'kampanya günlerinde' : days.length === 7 ? 'Her gün'
    : days.join() === weekdays.slice(0,5).join() ? 'Hafta içi her gün'
    : days.join() === weekdays.slice(5).join() ? 'Hafta sonu'
    : days.map(day => dayNames[weekdays.indexOf(day)]).join(', ')
  const start = row.happy_hours_start?.slice(0,5)
  const end = row.happy_hours_end?.slice(0,5)
  if (!start || !end) return `${label}, belirlenen saatlerde`
  return start === '00:00' && (end === '23:59' || end === '24:00') ? `${label}, tüm gün` : `${label}, ${start} - ${end}`
}

export function RightOption({ right, free, amount, business }: {
  right: ActiveRight; free: boolean; amount: number; business: string
}) {
  const scope = right.services.join(', ')
  const money = (value: number) => value.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₺'
  const expiry = right.deadline ? ' · son ' + new Date(right.deadline).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}) : ''
  const locked = !free && right.source === 'gec_iptal'
  return <div className="space-y-2 rounded-2xl border border-emerald-400/50 p-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2 font-bold">
      <span>{free || locked ? 'Ücretsiz randevu hakkın' : 'Telafi kredin'}</span>
      <span>{free || locked ? 'Ücretsiz' : money(right.credit)}</span>
    </div>
    <p>{free || locked ? `${scope} için` : `${money(right.credit)} kredi`}{expiry}</p>
    {locked ? <p>Ücretsiz yalnız {scope} için. Bu hak yalnız {scope} seçiliyken kullanılabilir.</p> : <>
      <p>{free ? `${scope} ücretsiz` : right.credit >= amount
        ? `Kredin bu randevuyu karşılıyor; artan ${money(right.credit-amount)} cüzdanında kalır`
        : `${money(right.credit)} düşülür, ${money(amount-right.credit)} fark ödersin`}{expiry}</p>
      <Link className="btn-gold inline-block p-3" href={'/randevu?serviceId='+business+'&telafi='+right.id+'&secim=1'}>Hakkımı Kullan</Link>
    </>}
  </div>
}

export function PriceOptions({ offers, applicable, status, selected, automatic, pending, rewards, choose }: Options) {
  const rows = [...applicable, ...offers.filter(offer => !applicable.some(item => item.id === offer.id))]
  return <div role="radiogroup" aria-label="Kampanya" className="space-y-2 text-sm">
    {[...rows, null].map(row => {
      const id = row?.id ?? 0
      const disabled = !!row && !applicable.includes(row)
      const kind = row?.campaign_type
      const loyalty = kind === 'loyalty'
      const happy = kind === 'happy_hours'
      const first = kind === 'first_wash'
      const Icon = loyalty ? Medal : happy ? Clock : first || id === -1 ? Gift : Tag
      const target = Number(status?.loyaltyCampaign?.loyalty_wash_count) || 5
      const current = Math.max(0, Number(status?.total_washes || 0)) % target
      const title = loyalty ? 'Müdavim İndirimi' : happy ? 'Fırsat Saati' : id === -1 ? 'Hediye Yıkama Hakkı' : row?.title || 'İndirimsiz'
      const badge = !row ? '' : id === -1 && rewards ? `${rewards} adet` : row.discount_type === 'fixed_amount' ? `${row.discount_value.toLocaleString('tr-TR')} ₺` : `%${row.discount_value}`
      const windowLabel = happy && row ? priceWindow(row) : ''
      const always = windowLabel === 'Her gün, tüm gün'
      const used = status?.is_first_wash_used || Number(status?.total_washes) > 0
      const subtitle = !row ? 'Standart fiyat' : loyalty ? disabled ? `${target-current} yıkama sonra aktif olur` : 'Bu serviste müdavim indirimi aktif'
        : happy ? always ? 'Aktif kampanya; her randevuda geçerli' : 'Aktif kampanya; randevu zamanı uygun aralığa denk gelirse uygulanır'
        : first ? disabled ? pending ? 'Bekleyen ilk yıkama randevunuz var' : used ? 'İlk yıkama tamamlandığı için şu an uygun değil' : 'İndirim doğrulanamadı' : 'Bu serviste ilk yıkamana özel aktif fırsat'
        : id === -1 ? 'Bu serviste kullanabileceğin hediye hakkın var' : ''
      return <label key={id} className={`flex items-start gap-2 rounded-2xl border p-3 ${selected === id ? 'border-brand-500 bg-brand-500/10' : 'border-th-border/20'} ${disabled ? 'opacity-70' : 'cursor-pointer'}`}>
        <input type="radio" name="campaign" className="mt-1 accent-amber-500" value={id} disabled={disabled} checked={selected === id} onChange={() => choose(id)} />
        <Icon size={18} className="mt-0.5 shrink-0 text-amber-700 dark:text-brand-500"/>
        <span className="min-w-0 flex-1 space-y-1 break-words">
          <span className="flex flex-wrap justify-between gap-1 font-semibold">{title}
            {badge && <span className="rounded-lg bg-th-bg-alt px-2">{badge}</span>}
          </span>
          {automatic === id && <small className="block font-semibold">Önerilen</small>}
          {subtitle && <span className="block text-th-fg-sub">{subtitle}</span>}
          {id === -1 && <small>{row?.title}</small>}
          {first && disabled && used && <small>Bu serviste ilk yıkamanı zaten yaptın</small>}
          {loyalty && disabled && <div className="space-y-1">
            <small className="block font-semibold">İLERLEME</small>
            <div role="progressbar" aria-label="Müdavim ilerlemesi" aria-valuemin={0} aria-valuemax={target} aria-valuenow={current}
              className="h-1.5 w-full overflow-hidden rounded-full bg-th-border/30">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(current / target) * 100}%` }} />
            </div>
            <small><strong className="text-indigo-700 dark:text-indigo-300">{current}</strong> / {target} yıkama</small>
          </div>}
          {happy && <><strong className="block text-xs">{always ? 'Her gün, tüm gün geçerli' : windowLabel}</strong>
            {!always && <small>Randevu tarihini bu aralıktan seçmelisin</small>}</>}
        </span>
      </label>
    })}
  </div>
}
