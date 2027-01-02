'use client'
/*
 Phone look of the live visit card (mobile app/(tabs)/CarWashMyAppointments.tsx: customer card 3731-4943, business card
 7206-7661), drawn below lg only: the number and the status pill, the picture row, the step bar, the dashed fact lines.
 From lg the list keeps its own header. The look of the card buttons (userCardStateBtn*, styles 1726-1771) is here too.
*/
import type { ReactNode } from 'react'
import type { LucideIcon } from '@/components/icons'
import {
  IonAlertCircle, IonArchive, IonBarcodeOutline, IonCalendarOutline, IonCardOutline, IonCarSport, IonCheckmarkCircle,
  IonCheckmarkCircleOutline, IonCloseCircle, IonConstruct, IonGift, IonNotificationsOutline, IonPlayCircle,
  IonRefreshCircle, IonShieldOutline, IonStar, IonTime, IonWalletOutline, MciCarHatchback, MciCarWash, MciFlagCheckered, MciHandshake,
} from '@/components/icons/mobil'
import { durumEtiketi } from '@/lib/fisKarti'
import { money } from '@/lib/paymentStatus'
import type { Appointment } from './AppointmentList'

/** getStatusTone (3041-3070) and, second, the nearest darker tone that reads 4.5:1 on the light tints of the card. */
const TON: Record<string, [string, string]> = {
  Yaklaşıyor: ['#4B83D1', '#2F66B3'], 'İşlem Bekliyor': ['#00695C', '#00695C'], Gecikmeli: ['#D98A00', '#8F5B00'],
  Beklemede: ['#E88D2A', '#A3560B'], 'Tarih Belirlendi': ['#3B82F6', '#1D5FD1'], Onaylandı: ['#16A34A', '#127A38'],
  'İşlem Başladı': ['#0EA5A5', '#0B7575'], 'Araç Hazır': ['#0EA5E9', '#0A6FA0'], 'Tamamlama Bekleniyor': ['#F59E0B', '#9A5B00'],
  'Ödeme Bekliyor': ['#059669', '#047857'], Tamamlandı: ['#64748B', '#56657B'],
  İptal: ['#DC2626', '#C81E1E'], Reddedildi: ['#DC2626', '#C81E1E'], 'Kullanıcı Gelmedi': ['#DC2626', '#C81E1E'],
}
/** The tone of a status as CSS variables, read by TON_YAZI and TON_KUTU. */
export const tonStili = (status: string) => {
  const [tone, text] = TON[status] || TON.Beklemede
  return { '--ton': tone, '--ton-yazi': text } as React.CSSProperties
}
export const TON_YAZI = 'max-lg:text-[color:var(--ton-yazi)] dark:max-lg:text-[color:color-mix(in_srgb,var(--ton)_55%,white)]'
export const TON_KUTU = 'max-lg:border-[color:color-mix(in_srgb,var(--ton)_28%,transparent)] max-lg:bg-[color-mix(in_srgb,var(--ton)_8%,transparent)]'

const YESIL = ' max-lg:border-[#A7F3D0] max-lg:!bg-[#ECFDF5] max-lg:!text-[#15803D] dark:max-lg:border-emerald-500/30 dark:max-lg:!bg-emerald-500/10 dark:max-lg:!text-emerald-300'
const KIRMIZI = ' max-lg:border-[#FECACA] max-lg:!bg-[#FFF1F2] max-lg:!text-[#C81E1E] dark:max-lg:border-red-500/30 dark:max-lg:!bg-red-500/10 dark:max-lg:!text-red-300'
const MAVI = ' max-lg:border-[#BFDBFE] max-lg:!bg-[#EFF6FF] max-lg:!text-[#2563EB] dark:max-lg:border-blue-500/30 dark:max-lg:!bg-blue-500/10 dark:max-lg:!text-blue-200'
const TURUNCU = ' max-lg:border-[#FED7AA] max-lg:!bg-[#FFF7ED] max-lg:!text-[#B45309] dark:max-lg:border-amber-500/30 dark:max-lg:!bg-amber-500/10 dark:max-lg:!text-amber-200'
const NOTR = ' max-lg:border-slate-200 max-lg:!bg-[#F8FAFC] max-lg:!text-[#56657B] dark:max-lg:border-white/15 dark:max-lg:!bg-white/5 dark:max-lg:!text-slate-300'
export const RENK = { yesil: YESIL, kirmizi: KIRMIZI, mavi: MAVI, turuncu: TURUNCU, notr: NOTR }

/** userCardStateBtn: two in a row, 12 px corners, a 16 px icon and 11 px extra bold text; 44 px high for the finger (mobile 38). */
export const DUGME = ' max-lg:min-w-[calc(50%-4px)] max-lg:flex-1 max-lg:gap-[5px] max-lg:border max-lg:px-2.5 max-lg:text-[11px] max-lg:font-extrabold max-lg:shadow-none'
/** The same button drawn by the summary of a form that opens in the card; open, the form takes the whole row. */
export const ACILIR = ' max-lg:min-w-[calc(50%-4px)] max-lg:flex-1 max-lg:space-y-2 max-lg:open:basis-full'
export const OZET = ' max-lg:flex max-lg:min-h-11 max-lg:list-none max-lg:items-center max-lg:justify-center max-lg:gap-[5px] max-lg:rounded-xl max-lg:border max-lg:px-2.5 max-lg:py-2 max-lg:text-center max-lg:text-[11px] max-lg:font-extrabold max-lg:[&::-webkit-details-marker]:hidden'
/** Icon only, as in the history receipt (GecmisRandevuParcalari.tsx 398-437): the words stay for a reader. */
export const YALNIZ_SIMGE = ' max-lg:[&>*]:!min-w-0 max-lg:[&_.simge]:!size-11 max-lg:[&_.simge]:!min-w-0 max-lg:[&_.simge]:!flex-none max-lg:[&_.simge]:!gap-0 max-lg:[&_.simge]:!p-0 max-lg:[&_.simge]:!text-[0px] max-lg:[&_details:not([open])]:!min-w-0 max-lg:[&_details:not([open])]:!flex-none max-lg:[&:has(details[open])]:w-full'

const AKSIYON: Record<string, [LucideIcon, string]> = {
  accept: [IonCheckmarkCircle, YESIL], matchDate: [IonCheckmarkCircle, YESIL], reject: [IonCloseCircle, KIRMIZI],
  'request-new-date': [IonCalendarOutline, MAVI], 'confirm-attendance': [IonCheckmarkCircle, YESIL], 'report-delay': [IonTime, TURUNCU],
  'vehicle-delivered': [IonCarSport, YESIL], 'vehicle-received': [IonTime, TURUNCU], 'confirm-completion': [IonCheckmarkCircle, YESIL],
  'customer-report-progress': [IonConstruct, MAVI], 'update-progress': [IonPlayCircle, YESIL], 'send-reminder': [IonNotificationsOutline, MAVI],
  'refund-card': [IonCardOutline, MAVI], 'refund-wallet': [IonWalletOutline, MAVI], archive: [IonArchive, NOTR],
}
/** The icon and the look of an action button of the card. */
export const aksiyonGorunumu = (key: string): [LucideIcon, string] => AKSIYON[key] || [IonCheckmarkCircle, NOTR]

/** getVisualStepIndex (utils/carwashStatusHelpers.ts): how many of the five steps are done. */
const ADIMLAR: [string, LucideIcon, number][] = [
  ['TALEP', MciCarHatchback, 17], ['PLAN', MciHandshake, 14], ['ONAY', IonCalendarOutline, 14], ['İŞLEM', IonCheckmarkCircleOutline, 14], ['TESLİM', MciCarWash, 14],
]
const ADIM: Record<string, number> = {
  Beklemede: 1, 'Tarih Belirlendi': 2, Onaylandı: 4, Yaklaşıyor: 4, Gecikmeli: 4, 'İşlem Bekliyor': 4, 'İşlem Başladı': 4,
  'Araç Hazır': 5, 'Tamamlama Bekleniyor': 5, Tamamlandı: 5, 'Ödeme Bekliyor': 5, İptal: 3, Reddedildi: 2, 'Kullanıcı Gelmedi': 3,
}
const BITTI = ['Tamamlandı', 'İptal', 'Reddedildi', 'Kullanıcı Gelmedi']

/** components/appointments/AppointmentStepBar.tsx; the light that runs over the waiting line is a pulse here. */
function AdimCubugu({ status }: { status: string }) {
  const done = ADIM[status] ?? 0, running = !BITTI.includes(status)
  return (
    <div role="img" aria-label={'Randevu aşaması: ' + done + '/5' + (done ? ', ' + ADIMLAR[done - 1][0] : '')} className="flex items-start pt-1">
      {ADIMLAR.map(([label, Icon, size], i) => (
        <span key={label} className={'min-w-0 flex-1 ' + (i < done ? TON_YAZI : 'text-th-fg-sub')}>
          <span className="flex h-[17px] items-center gap-1 pr-1">
            <Icon size={size} className={'shrink-0 ' + (i < done ? 'text-[color:var(--ton)]' : 'text-[#C7D0DB] dark:text-white/25')} />
            <i className={'h-1 flex-1 rounded-sm ' + (i >= done ? 'bg-[#EEF2F7] dark:bg-white/10' : running && i === done - 1 ? 'bg-[color:var(--ton)] opacity-60 motion-safe:animate-pulse' : 'bg-[color:var(--ton)]')} />
          </span>
          <span className="block pl-4 text-center text-[8.5px] font-bold leading-3 tracking-[0.15px]">{label}</span>
        </span>
      ))}
      <MciFlagCheckered size={18} className={'-mt-1 shrink-0 ' + (status === 'Tamamlandı' ? 'text-[#475569] dark:text-white/70' : 'text-[#CBD5E1] dark:text-white/25')} />
    </div>
  )
}

function Satir({ ad, children }: { ad: string; children: ReactNode }) {
  return <div className="flex items-center justify-between gap-3 text-[11px] font-bold leading-4"><span className="shrink-0 text-th-fg-sub">{ad}</span><span className="min-w-0 text-right">{children}</span></div>
}

/** 7176-7186: the strip over a business card that waits for the business. */
function aksiyonSeridi(status: string): [string, LucideIcon] {
  if (status === 'Beklemede') return ['YENİ RANDEVU TALEBİ', IonStar]
  if (status === 'Onaylandı') return ['İŞLEM BAŞLATMANIZ GEREKİYOR', IonPlayCircle]
  if (status === 'Araç Hazır') return ['TAMAMLAMAYI ONAYLAYIN', IonCheckmarkCircle]
  if (status === 'İşlem Başladı') return ['GÜNCELLEMENİZ BEKLENİYOR', IonRefreshCircle]
  return ['AKSİYON GEREKİYOR', IonAlertCircle]
}

export default function RandevuKarti({ a, owner, status, delivery, delay, words, waiting, detail }: {
  a: Appointment; owner: boolean
  /** The status shown; delivery: the delivery sentence that stands in its place (deliveryView). */
  status: string; delivery?: string
  /** "+N dk" beside the date; words: the payment and refund words; waiting: the business has to act; detail: the "Detay" button of the panel. */
  delay: string; words: string; waiting: boolean; detail?: ReactNode
}) {
  const name = owner ? a.customerName || 'Müşteri #' + a.id : a.serviceName || 'Oto Yıkama Servisi'
  const [strip, StripIcon] = aksiyonSeridi(a.status)
  return (
    <div style={tonStili(status)} className="space-y-3">
      {waiting && (
        <div className={'-mx-4 -mt-4 flex items-center gap-2 rounded-t-[22px] border-b px-3.5 pb-[9px] pt-2.5 text-[10px] font-extrabold tracking-[0.45px] ' + TON_KUTU + ' ' + TON_YAZI}>
          <StripIcon size={13} aria-hidden />{strip}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-[5px] text-[11px] font-bold dark:border-white/10 dark:bg-white/5">
            <IonBarcodeOutline size={12} className="text-[#9CA3AF]" aria-hidden />#{a.id}
          </span>
          {a.isTelafi && <span className="inline-flex items-center gap-[3px] rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-[7px] py-[3px] text-[10px] font-bold text-[#047857] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"><IonGift size={10} aria-hidden />Ücretsiz Telafi</span>}
        </span>
        <b className={'ml-auto inline-flex items-center gap-[7px] rounded-[10px] border px-2.5 py-[5px] text-[10.5px] font-extrabold ' + TON_KUTU + ' ' + TON_YAZI + (delivery ? ' uppercase' : '')}>
          <i aria-hidden className="size-1.5 shrink-0 rounded-full bg-[color:var(--ton)]" />{delivery || durumEtiketi(status, owner)}
        </b>
      </div>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-[14px] bg-[#F3F4F6] text-[22px] font-bold dark:bg-white/10">
          {owner ? <span className={TON_YAZI}>{name.charAt(0).toLocaleUpperCase('tr')}</span> : <MciCarWash size={22} className="text-[#9CA3AF]" />}
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-[13.5px] font-extrabold">{name}</strong>
          <span className="mt-0.5 block truncate text-[10px] font-semibold text-th-fg-sub">{[a.vehicleBrand, a.vehicleModel].filter(Boolean).join(' ').toLocaleUpperCase('tr')}</span>
          <span className="mt-1.5 flex min-w-0 items-center gap-1.5">
            <span className="truncate rounded-md bg-[color:var(--ton-yazi)] px-[7px] py-[3px] text-[9.5px] font-bold text-white">{a.services.join(' • ')}</span>
            {a.vehiclePlate && (
              <span className="inline-flex h-[18px] shrink-0 overflow-hidden rounded-[9px] border border-[color:var(--ton)] bg-white text-[#5A5A5A]">
                <span aria-hidden className="grid place-items-center bg-[color:var(--ton-yazi)] px-1.5 text-[7px] font-extrabold text-white">TR</span>
                <span className="px-2 text-[9.5px] font-extrabold leading-4 tracking-[0.3px]">{a.vehiclePlate}</span>
              </span>
            )}
          </span>
        </span>
        {detail}
      </div>
      {!owner && <AdimCubugu status={status} />}
      <div className="space-y-[7px] border-t border-dashed border-[#E5E7EB] pt-2.5 dark:border-white/15">
        {a.guaranteed && !BITTI.includes(a.status) && (
          <Satir ad="Tamirhanem Güvencesi"><span className="inline-flex items-center gap-1 text-[#1D4ED8] dark:text-blue-300">Güvence Aktif<IonShieldOutline size={14} aria-hidden /></span></Satir>
        )}
        <Satir ad="Randevu Tarihi">{a.appointmentDate?.slice(0, 10).split('-').reverse().join('.')} · {a.timeSlot}{delay && <> <strong className={'font-extrabold ' + TON_YAZI}>{delay}</strong></>}</Satir>
        {words && <Satir ad="Ödeme">{words}</Satir>}
        {!owner && a.price > 0 && <Satir ad="Toplam Hizmet Bedeli"><strong className={'text-[16.5px] font-extrabold tabular-nums ' + TON_YAZI}>{money(a.price)}</strong></Satir>}
      </div>
    </div>
  )
}
