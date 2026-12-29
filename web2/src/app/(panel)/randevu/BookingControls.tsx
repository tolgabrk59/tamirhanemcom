import { useEffect, useRef, type ReactNode } from 'react'
import { IonCalendar, IonCheckmarkCircle, IonClose, IonExitOutline, IonGift, IonLockClosed, MciCarWash, MciClockFast, MciMedal, MciStarCircle, MciTag, MciTrashCan, MciTrashCanOutline, MciTrophy } from '@/components/icons/mobil'
import { happyAllDay, happyLabel, type Campaign, type WashStatus } from '@/lib/wash'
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
  const clear = confirmLabel === 'Temizle'
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node || node.open) return
    node.showModal()
  }, [])
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onCancel() }} aria-labelledby="booking-confirm"
    className="m-auto w-[min(400px,90vw)] rounded-3xl bg-th-bg p-6 text-center text-th-fg shadow-xl backdrop:bg-slate-900/50 max-lg:max-w-[320px] max-lg:bg-th-bg-alt">
    <span aria-hidden className={'mx-auto mb-4 grid size-16 place-items-center rounded-full lg:hidden ' + (clear ? 'bg-[#FEE2E2] text-[#EF4444]' : 'bg-[#FEF3C7] text-[#D97706]')}>{clear ? <MciTrashCanOutline size={32} /> : <IonExitOutline size={32} />}</span>
    <h2 id="booking-confirm" className="text-xl font-bold max-lg:text-lg">{title}</h2>
    <p className="my-5 text-sm text-th-fg-sub max-lg:my-2 max-lg:mb-5 max-lg:text-[13px]">{text}</p>
    <div className="flex justify-between max-lg:gap-3">
      <button className="btn-ghost px-4 py-3 max-lg:flex-1 max-lg:!rounded-xl max-lg:!border-transparent max-lg:!bg-[#F3F4F6] max-lg:text-sm max-lg:font-semibold max-lg:!text-[#5A5A5A]" onClick={onCancel}>{cancelLabel}</button>
      <button className="rounded-xl bg-gradient-to-r from-[#EF4444] to-[#DC2626] px-5 py-3 font-bold text-white max-lg:inline-flex max-lg:flex-1 max-lg:items-center max-lg:justify-center max-lg:gap-1.5 max-lg:!bg-[#DC2626] max-lg:bg-none max-lg:text-sm max-lg:font-semibold" onClick={onConfirm}>{clear ? <MciTrashCan size={18} className="lg:hidden" aria-hidden /> : <IonClose size={18} className="lg:hidden" aria-hidden />}{confirmLabel}</button>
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
  /** Mobile :772: the words of a disabled card name the services the campaign is valid for. */
  validFor?: (campaign: Campaign) => string
  /** Store app 2.3.0 discount sheet: service key → name for the scope line, the chosen services ("… dahil"), the
    * business header above the cards and the "Ödeyeceğin" block of the chosen card. All optional, view only. */
  labels?: Record<string, string>
  included?: string
  head?: ReactNode
  pay?: { original: number; payable: number; note?: string }
}
const lira = (value: number) => value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'

export function RightOption({ right, free, amount, business }: {
  right: ActiveRight; free: boolean; amount: number; business: string
}) {
  const scope = right.services.join(', ')
  const money = (value: number) => value.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₺'
  const expiry = right.deadline ? ' · son ' + new Date(right.deadline).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}) : ''
  const locked = !free && right.source === 'gec_iptal'
  return <div className="space-y-2 rounded-2xl border border-emerald-400/50 p-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2 font-bold">
      <span><IonGift size={14} className="mr-1.5 inline text-[#059669] lg:hidden" aria-hidden />{free || locked ? 'Ücretsiz randevu hakkın' : 'Telafi kredin'}</span>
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

/** Store app 2.3.0 (renderDiscountSelectionModal): the usable discounts as cards with the chosen one's "Ödeyeceğin"
  * block, the locked ones apart under "Yakında açılacaklar". Which card is disabled and what each says is unchanged. */
export function PriceOptions({ offers, applicable, status, selected, automatic, pending, rewards, choose, validFor, labels, included, head, pay }: Options) {
  const locked = offers.filter(offer => !applicable.some(item => item.id === offer.id))
  const heading = 'px-1 text-[11px] font-bold tracking-[1.2px] text-th-fg-sub'
  const card = (row: Campaign | null) => {
      const id = row?.id ?? 0
      const disabled = !!row && !applicable.includes(row)
      const kind = row?.campaign_type
      const loyalty = kind === 'loyalty'
      const happy = kind === 'happy_hours'
      const first = kind === 'first_wash'
      // Mobile getCardIconName (CarWashAppointment.tsx, renderDiscountSelectionModal): one icon per campaign type.
      const Icon = loyalty ? MciMedal : happy ? MciClockFast : first ? MciStarCircle : id === -1 ? MciTrophy : MciTag
      const target = Number(status?.loyaltyCampaign?.loyalty_wash_count) || 5
      const current = Math.max(0, Number(status?.total_washes || 0)) % target
      const title = loyalty ? 'Müdavim İndirimi' : happy ? 'Fırsat Saati' : id === -1 ? 'Hediye Yıkama Hakkı' : row?.title || 'İndirimsiz'
      const badge = !row ? '' : id === -1 && rewards ? `${rewards} adet` : row.discount_type === 'fixed_amount' ? `${row.discount_value.toLocaleString('tr-TR')} ₺` : `%${row.discount_value}`
// Card words: a real hour window ("Hafta içi 16.30 - 19.00 arası geçerli") only when the Strapi record defines a
// whole one; a whole-day campaign says "Her gün geçerli". The same questions mark the slots and the note on the page.
const windowLabel = happy ? happyLabel(row ?? undefined) : ''
const allDay = happy ? happyAllDay(row ?? undefined) : ''
const always = !!allDay
      const used = status?.is_first_wash_used || Number(status?.total_washes) > 0
      const subtitle = !row ? 'Standart fiyat' : loyalty ? disabled ? `${target-current} yıkama sonra aktif olur` : 'Bu serviste müdavim indirimi aktif'
: happy ? disabled ? validFor?.(row) || 'Bu hizmet için geçerli değil' : always ? allDay : windowLabel
        : first ? disabled ? pending ? 'Bekleyen ilk yıkama randevunuz var' : used ? 'İlk yıkama tamamlandığı için şu an uygun değil' : 'İndirim doğrulanamadı' : 'Bu serviste ilk yıkamana özel aktif fırsat'
        : id === -1 ? 'Bu serviste kullanabileceğin hediye hakkın var'
        : disabled ? validFor?.(row) || 'Bu hizmet için geçerli değil' : ''
      const on = selected === id
      // The scope line: up to three services as chips, more as a count with the chosen services ("9 hizmette geçerli ·
      // İç + Dış Yıkama dahil"). A card disabled for its scope already names the services in its reason.
      const keys = row?.applicable_car_wash_services || []
      const scoped = !!labels && !!row && id > 0 && !(disabled && subtitle === validFor?.(row))
      const saving = pay ? Math.round((pay.original - pay.payable) * 100) / 100 : 0
      return <label key={id} className={`block rounded-[20px] border-2 p-4 ${on ? 'border-[#FFC507] bg-[#FFFCF3] dark:bg-brand-500/10' : disabled ? 'border-th-border/15 bg-th-bg-alt/60' : 'border-th-border/15 bg-th-bg hover:border-[#FFC507]/60'} ${disabled ? '' : 'cursor-pointer'}`}>
        <span className="flex items-start gap-3">
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${disabled ? 'bg-th-border/15 text-th-fg-sub' : 'bg-[#FFF1CC] text-[#D97706] dark:bg-brand-500/15 dark:text-amber-300'}`}><Icon size={22} /></span>
        <span className="min-w-0 flex-1 space-y-1.5 break-words">
          <span className="flex flex-wrap items-center gap-2 text-[15px] font-bold leading-5">{title}
            {badge && <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${disabled ? 'bg-th-border/15 text-th-fg-sub' : 'bg-[#FFF1CC] text-[#B45309] dark:bg-brand-500/15 dark:text-amber-300'}`}>{badge}</span>}
          </span>
          {automatic === id && <small className="block font-semibold">Önerilen</small>}
          {subtitle && <span className="flex items-start gap-1.5 text-th-fg-sub">
            {row && (disabled ? <IonLockClosed size={14} className="mt-0.5 shrink-0" aria-hidden /> : <IonCheckmarkCircle size={15} className="mt-0.5 shrink-0 text-[#059669]" aria-hidden />)}
            <span className="min-w-0">{subtitle}</span>
          </span>}
          {scoped && (keys.length > 0 && keys.length <= 3
            ? <span className="flex flex-wrap gap-1.5">{keys.map(key => <span key={key} className="rounded-full bg-th-border/15 px-2.5 py-1 text-xs text-th-fg-sub">{labels[key] || key}</span>)}</span>
            : <span className="flex items-start gap-1.5 text-th-fg-sub"><MciCarWash size={15} className="mt-0.5 shrink-0" aria-hidden />
              <span className="min-w-0">{keys.length ? `${keys.length} hizmette geçerli` : 'Tüm hizmetlerde geçerli'}{!disabled && included ? ` · ${included} dahil` : ''}</span></span>)}
          {id === -1 && <small>{row?.title}</small>}
          {first && disabled && used && <small>Bu serviste ilk yıkamanı zaten yaptın</small>}
          {loyalty && disabled && <div className="space-y-1">
            <small className="block font-semibold">İLERLEME</small>
            <div role="progressbar" aria-label="Müdavim ilerlemesi" aria-valuemin={0} aria-valuemax={target} aria-valuenow={current}
              className="h-1.5 w-full overflow-hidden rounded-full bg-th-border/30">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${(current / target) * 100}%` }} />
            </div>
            <small><strong className="text-th-fg">{current}</strong> / {target} yıkama</small>
          </div>}
        </span>
        <input type="radio" name="campaign" className="mt-1 size-5 shrink-0 accent-amber-500 disabled:opacity-40" value={id} disabled={disabled} checked={on} onChange={() => choose(id)} />
        </span>
        {happy && !disabled && !!windowLabel && <span className="mt-3 flex items-center gap-2 rounded-xl bg-[#FFF3D6] px-3 py-2 text-[13px] font-medium text-[#92400E] dark:bg-amber-500/10 dark:text-amber-200">
          <IonCalendar size={15} className="shrink-0" aria-hidden />Randevu tarihini bu aralıktan seçmelisin
        </span>}
        {on && !!row && pay && <span className="mt-3 flex items-end justify-between gap-2 border-t border-dashed border-th-border/30 pt-3">
          <span className="min-w-0">
            <span className="block text-xs text-th-fg-sub">Ödeyeceğin</span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <strong className={`text-xl font-extrabold ${saving > 0 ? 'text-[#047857] dark:text-emerald-400' : ''}`}>{lira(pay.payable)}</strong>
              {saving > 0 && <s className="text-sm text-th-fg-sub">{lira(pay.original)}</s>}
            </span>
            {pay.note && <span className="block text-xs text-th-fg-sub">{pay.note}</span>}
          </span>
          {saving > 0 && <span className="shrink-0 rounded-full bg-[#ECFDF5] px-3 py-1.5 text-sm font-extrabold text-[#047857] dark:bg-emerald-500/10 dark:text-emerald-300">−{lira(saving)}</span>}
        </span>}
      </label>
  }
  return <div className="space-y-3 text-sm lg:max-w-2xl">
    {head}
    <div role="radiogroup" aria-label="Kampanya" className="space-y-3">
      <p className={heading}>KULLANABİLECEĞİN İNDİRİMLER</p>
      {[...applicable, null].map(card)}
      {locked.length > 0 && <>
        <p className={heading + ' pt-2'}>YAKINDA AÇILACAKLAR</p>
        {locked.map(card)}
      </>}
    </div>
  </div>
}
