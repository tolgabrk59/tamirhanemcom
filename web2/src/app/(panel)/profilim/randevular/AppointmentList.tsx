'use client'
import { Fragment, useEffect, useState, useCallback, useRef } from 'react'
import { completionDeadlineMs, datePayload, proposalDays, proposalTimes, remainingLabel, type ProposalHours, type ProposalSlot } from '@/lib/appointmentRules'
import {
  SERVICE_CANCEL_REASONS, USER_CANCEL_REASONS, NO_SHOW_REASONS, START_DURATIONS, ISSUE_MIN_LENGTH, MAX_DATE_PROPOSALS,
  cancelPolicy, canCustomerCancel, canServiceCancel, canStart, visitTiming, visitStart, nextVisitChange, refundBand, canStillSubmit, slotRange,
  delayNotice, delayRemainingLabel, choiceStarTone,
} from '@/lib/appointmentRules'
import Link from 'next/link'
import OfferInfo from '../teklifler/OfferInfo'
import { useOfferHistory } from '../teklifler/useOfferHistory'
import type { OfferDetails } from '@/lib/pastOffer'
import { pastAppointmentSummary } from '@/lib/pastOffer'
import { deliveryView, noShowConfirmation, vehicleReadyConfirmation } from '@/lib/noShowVisibility'
import { inVisitHistory, listVisits, pastServiceOffers, customerFilters, ownerFilters, matchesVisitFilter, visitPriority } from '@/lib/panelRules'
import { appointmentRefresh } from '@/lib/appointmentEvents'
import { multiDayRequestBlock } from '@/lib/dateProposal'
import { CalendarDays, ClipboardList, HistoryIcon, RefreshCw } from '@/components/icons'
import {
  IonAddCircle, IonAlertCircle, IonAlertCircleOutline, IonArchive, IonBusinessOutline, IonCalendarOutline, IonCall, IonCarSport, IonCheckmarkCircle, IonCheckmarkDone,
  IonCheckmarkDoneCircleOutline, IonCloseCircle, IonConstruct, IonCreateOutline, IonDocumentTextOutline, IonEyeOffOutline, IonEyeOutline, IonHourglass,
  IonList, IonLogoWhatsapp, IonPlayCircle, IonRefresh, IonRefreshCircle, IonShieldCheckmarkOutline, IonStar, IonStarOutline, IonTime, IonTimerOutline, MciCarWash,
} from '@/components/icons/mobil'
import RandevuKarti, { ACILIR, aksiyonGorunumu, DUGME, OZET, RENK, TON_KUTU, TON_YAZI, tonStili, YALNIZ_SIMGE } from './RandevuKarti'
import AccountPage from '@/components/account/AccountPage'
import { api, login, token, useAccount, mobileButton as btn, field, panel } from '@/lib/mobil'
import { ownerReviewChecks } from '@/lib/review-checks'
import RatingDialog from './RatingDialog'
import DamageReport from './DamageReport'
import CardMenu from './CardMenu'
import {
  damageReportStatus, damageStatusFields, readDamageNotes,
  type DamageRecordStatus, type DamageReportNote, type DamageReportStatus,
} from '@/lib/damageReport'
import {receivedRatings} from '@/lib/review-checks'
import CustomerTrust from './CustomerTrust'
import {loadTrust, type Trust} from './TrustBadge'
import { Loader } from '@/components/shared/Loader'
import { AppAlert } from '@/components/shared/AppAlert'
import { actionError, actionResult, cancelRefundNote, type ActionResult } from '@/lib/appointmentResult'
import GecmisOzet from './GecmisOzet'
import FisKarti, { DurumHapi, FisAyirici, FisFiyat } from './FisKarti'
import { durumEtiketi, odemeEtiketleri } from '@/lib/fisKarti'
import { PaymentRow, PaymentStrip, primePayments } from './PaymentStatus'
import { autoReadyAt, extensionPlan, delayReportAt, primeIds, ownerCardPrice, money, type OwnerPriceFields } from '@/lib/paymentStatus'
export type Appointment = OwnerPriceFields & {
  panelSlot?: ProposalSlot | null
  preferredDateTime?: string | null
  processStartedAt?: string | null
  autoCompletedAt?: string | null
  primary?: ProposalSlot | null
  requestSlots?: {date:string;timeSlot:string}[]
  offerPrice?: number
  offerMatchedAt?: string
  offerDetails?: OfferDetails
  categoryName?: string
  note?: string
  customerName?: string
  servicePhone?: string
  claimedAt?: string | null
  leadGen?: boolean
  mine: number
  noShowMarked: boolean
  rebookActionUntil?: number | null
  archivedByUser:boolean
  archivedByService:boolean
  hiddenByUser:boolean
  hiddenByService:boolean
  estimated: number
  reported: boolean
  review: boolean
  rebookUntil: string; telafi?: {deadline:number;all:boolean;amount:number;source:string}|null; telafiNote?: {title:string;text:string}|null
  telafiNoteKind?: 'refund' | 'same_service' | 'right' | null
  telafiNoteValid?: boolean | null
  telafiNoteUntil?: number | null
  delayReportedAt?: string|null; claimed?: boolean; isTelafi?: boolean; slots?: {date:string;timeSlot:string}[]; proposals?: number
  percent: number
  id: number
  carWash?: boolean
  status: string
  appointmentDate: string
  timeSlot: string
  serviceId: number
  serviceName: string
  serviceAddress?: string
  vehicleBrand: string
  vehicleModel: string
  vehiclePlate: string
  services: string[]
  serviceKeys?: string[]
  price: number
  paid: string
  refund: string
  sameServiceOnly?: boolean
  refundOption?: { method: 'wallet' | 'card'; until: number | null } | null
  delay: number
  attendance: string
  delivered: boolean
  received: string
  issue: string
  completedByUser: boolean
  completedByService: boolean
  duration: number
  paymentMethod: string
  pastnote?: string; customerPhone?: string; commission?: number; commissionRate?: number | null; commissionAmount?: number | null; commission_rate?: number | null; commission_amount?: number | null; guaranteed?: boolean; deposit?: number; createdAt?: string; updatedAt?: string
  started?: string|null; readyAt?: string|null; deliveredAt?: string|null; completedAt?: string|null; estimatedCompletion?: string|null
  completedDate?: string|null; freeRebookUsed?: boolean; replacedByAppointment?: number | {id:number} | null
  damageReportedAt?: string|null; damageReportResponseDeadline?: string|null; damageReportStatus?: string|null
}
function appointmentConfirmation(
  appointment: Pick<Appointment, 'id' | 'isTelafi' | 'sameServiceOnly'>,
  owner: boolean,
  action: string,
  title: string,
  dateChoice?: 'pre-approve' | 'suggest',
) {
  // Mobile RejectConfirmModal.tsx 59: the window is "Reddetme Onayı"; a telafi rejection keeps its own heading below.
  const plainReject = owner && action === 'reject' && !appointment.isTelafi
  const heading = (plainReject ? 'Reddetme Onayı' : title) + ' • Randevu #' + appointment.id
  const question = 'İşlemi onaylıyor musunuz?'
  if (!owner || !appointment.isTelafi || (action !== 'reject' && action !== 'service-cancel')) {
    // The facts of the mobile windows: RejectConfirmModal.tsx 59-62 and 32-34 (a plain rejection), DateActionModal.tsx 55, 77-78
    // (the business confirming the customer's date or offering another one).
    const facts = plainReject
      ? ['Onaylamadan önce sonuçları kontrol edin', 'Randevu müşteriye reddedildi olarak gösterilir.', 'Müşteri başka servis veya tarih seçebilir.', 'İşlem geri alınamaz.']
      : owner && action === 'matchDate'
        ? [dateChoice === 'suggest' ? 'Bu tarihi müşteriye önerin' : 'Müşterinin tercih ettiği tarihi onaylayın',
          dateChoice === 'suggest'
            ? 'Tarih önerildiğinde müşteriye bildirim gönderilecek ve onay bekleniyor durumuna geçecektir.'
            : 'Onayladığınızda müşteriye bildirim gönderilecek ve randevu kesinleşecektir.']
        : null
    if (facts) return [heading, ...facts, question].join('\n\n')
    return heading + '\n' + question
  }

  const reject = action === 'reject'
  const warnings = [
    reject
      ? 'Müşterinin ücretsiz telafi talebini reddetmek üzeresiniz.'
      : 'Onayladığınız bir telafi randevusunu iptal ediyorsunuz.',
  ]
  if (reject) warnings.push('Mevcut tarih uygun değilse farklı bir tarih önerebilirsiniz.')

  if (appointment.sameServiceOnly) {
    warnings.push(
      'Müşterinin mevcut telafi hakkı kalan süresiyle aynı serviste yeniden açılır.',
      'Müşteri bu sürede yeni talep gönderebilir. Hak kullanılmazsa süre sonunda ödeme iade edilir.',
      'Hak başka bir serviste kullanılamaz.',
    )
  } else {
    warnings.push(
      'Bu işlemle ödeme hakkınız sona erer. Müşterinin ödediği tutar başka bir servise aktarılır ve bu randevudan ödeme alamazsınız.',
    )
  }
  warnings.push('İşlem geri alınamaz.')
  return [heading, ...warnings, question].join('\n\n')
}

// From lg a card has one filled button; the others are outlined. plainLg turns a filled button into one; the two forms ("Not Ekle",
// "Sorun Bildir") are drawn as such a button and take the whole row while they are open. Below lg none of it applies.
const plainLg = ' lg:border lg:border-th-border/40 lg:!bg-transparent lg:!px-4 lg:!text-th-fg lg:shadow-none lg:hover:!bg-th-fg/5 lg:dark:border-th-border/40 lg:dark:!bg-transparent lg:dark:!text-th-fg lg:dark:hover:!bg-th-fg/5'
const formLg = 'group lg:min-w-0 lg:open:basis-full'
const formButtonLg = ' lg:flex lg:min-h-11 lg:w-fit lg:list-none lg:items-center lg:rounded-xl lg:border lg:border-th-border/40 lg:px-4 lg:py-2 lg:font-semibold lg:text-th-fg lg:hover:bg-th-fg/5 lg:group-open:mb-2 lg:group-open:bg-th-fg/5 lg:[&::-webkit-details-marker]:hidden'
// An open form or question must not stretch (or centre) the buttons of its row.
const openTop = ' lg:[&:has(>details[open])]:items-start'
// The order of the last actions on a finished visit from lg: the rating (the filled button) first, the "⋯" menu at the end of its row.
const finishedOrder = ['puan', 'puanlandi', 'yeniden', 'not', 'sorun', 'diger', 'hasar']
const finishedRank = (part: React.ReactElement) => (finishedOrder.indexOf(String(part.key)) + 100) % 100

// Mobile AppointmentDetailModals 5099-5130: while a damage report is unresolved the rebook action is
// replaced by "İnceleme", which opens the review state (remaining time or the expiry explanation).
function DamageReview({ status, plain }: { status: DamageReportStatus; plain?: boolean }) {
  const [open, setOpen] = useState(false)
  const expired = status.isExpired && !status.isDisputed
  const title = status.isDisputed ? 'İtiraz İncelemede' : expired ? 'Yanıt Süresi Doldu' : 'İnceleme Süreci'
  return (
    <>
      <button type="button" className={(plain ? btn + plainLg : btn) + DUGME + RENK.mavi} aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <IonShieldCheckmarkOutline size={16} className="shrink-0 lg:hidden" aria-hidden />İnceleme{open ? ' · Kapat' : ''}
      </button>
      {open && (
        <p role="status" className="w-full rounded-xl border border-th-border/20 p-3 text-sm lg:text-base lg:p-4">
          <strong>{title}.</strong>{' '}
          {status.isDisputed
            ? 'İşletme hasar talebinizi reddetti; TamirHanem incelemesi sürüyor, karar size bildirilecek.'
            : expired
              ? 'Servisin maksimum yanıt süresi doldu. Süreci TamirHanem ekibi takip edebilir; aynı randevu için tekrar bildirim açmanıza gerek yok.'
              : `Hasar bildiriminiz takipte. Kalan süre: ${status.remainingLabel}. Servis yanıtı burada görünür.`}
        </p>
      )}
    </>
  )
}

// Mobile USER_FILTERS and SERVICE_OWNER_FILTERS (CarWashMyAppointments.tsx): the icon and the colour of each chip; the third is the filled
// chip, the nearest tone that carries white text at 4.5:1.
const FILTER_LOOK: Record<string, [typeof IonList, string, string]> = {
  Tümü: [IonList, '#5A5A5A', '#5A5A5A'], Yaklaşan: [IonTime, '#3B82F6', '#2563EB'], Onaylı: [IonCheckmarkCircle, '#10B981', '#047857'],
  'Red/İptal': [IonCloseCircle, '#EF4444', '#DC2626'], Geçmiş: [IonArchive, '#6366F1', '#5558E8'],
  'Aksiyon Bekleyen': [IonAlertCircle, '#EF4444', '#DC2626'], 'Yanıt Bekleyen': [IonHourglass, '#3B82F6', '#2563EB'], Yaklaşanlar: [IonTime, '#8B5CF6', '#7C3AED'],
  Onaylanan: [IonCheckmarkCircle, '#10B981', '#047857'], İşlemde: [IonConstruct, '#F59E0B', '#B45309'], 'Tamamlama/Telafi': [IonCheckmarkDoneCircleOutline, '#059669', '#047857'],
  Tamamlanan: [IonCheckmarkDone, '#6366F1', '#5558E8'], 'İptal/Red': [IonCloseCircle, '#EF4444', '#DC2626'],
}

const terminal = ['Tamamlandı', 'Kullanıcı Gelmedi', 'İptal', 'Reddedildi']
const labels: Record<string, string> = {
  paid: 'Ödendi',
  pending: 'Ödeme bekliyor',
  refunded: 'İade edildi',
  partial_refund: 'Kısmi iade',
  failed: 'Başarısız',
  requested: 'İade talebi alındı',
  completed: 'İade tamamlandı',
}
type Props = {
  session: ReturnType<typeof useAccount>
  embedded?: {
    rows: Appointment[]
    actionIds: number[]
    refresh: () => Promise<void>
  }
  /** Own page of the past visits (mobile PastAppointments); the normal list has one chip row. */
  view?: 'history'
  /** Live ?appointmentId= of the address (profilim/randevular/page.tsx): a notification target. */
  target?: { get(name: string): string | null }
}

type Technician = { id: number; name: string; expertise?: string }
type AssignmentData = { scope: string; team: Technician[]; assigned: Record<number, Technician> }

// From lg up the list is two columns (mobile shows one list; Q12: desktop list + detail).
const wideQuery = '(min-width: 1024px)'
const watchWide = (notify: () => void) => {
  if (typeof matchMedia !== 'function') return () => {}
  const query = matchMedia(wideQuery)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}
const isWide = () => typeof matchMedia === 'function' && matchMedia(wideQuery).matches

// The status word of a card and of its list row (customer: approved visits read the live timing).
function shownStatus(a: Appointment, owner: boolean, now: number) {
  if (owner || a.status !== 'Onaylandı') return a.status
  const { minutes, approaching } = visitTiming(a, now)
  return approaching ? 'Yaklaşıyor' : minutes <= 0 ? (a.delay && !a.delivered ? 'Gecikmeli' : 'İşlem Bekliyor') : a.status
}

function AssignmentPicker({ team, selected, busy, save }: {
  team: Technician[]
  selected?: Technician
  busy: boolean
  save: (person: Technician | null) => Promise<void>
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const [pending, setPending] = useState<Technician | null>()
  const displayed = pending === undefined ? selected : pending
  const [error, setError] = useState('')
  async function choose(person: Technician | null) {
    if (busy) return
    setError('')
    try {
      if (person?.id !== selected?.id) {
        setPending(person)
        await save(person)
      }
      if (menu.current) menu.current.open = false
    } catch (err) {
      setError((err as Error).message || 'Personel atanamadı.')
    } finally {
      setPending(undefined)
    }
  }
  return (
    <details ref={menu} className="min-w-0 break-words rounded-xl border border-th-border/30 p-3 lg:p-4" onToggle={e => {
      if (!e.currentTarget.open) setError('')
    }}>
      <summary className="-my-2.5 flex min-h-11 lg:min-h-12 w-full cursor-pointer items-center font-semibold">Personel · {displayed?.name || 'Ata'}</summary>
      <div className="mt-3 space-y-2">
        {/* Mobile PersonelAtama.tsx 202: the question under the window title. */}
        <p className="text-sm lg:text-base">Bu randevuyla kim ilgileniyor?</p>
        {!team.length && <p>Henüz personel eklemediniz</p>}
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {team.map(person => (
            <button type="button" key={person.id} disabled={busy} aria-pressed={displayed?.id === person.id}
              className="block w-full rounded-lg p-3 text-left hover:bg-th-overlay/5 aria-pressed:bg-brand-500/15"
              onClick={() => choose(person)}>
              {person.name}{person.expertise && <small className="block">{person.expertise}</small>}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!!team.length && selected && <button type="button" className="underline" disabled={busy} onClick={() => choose(null)}>Atamayı kaldır</button>}
          <Link className={team.length ? 'underline' : btn} href="/isletmem/personel">
            {team.length ? 'Personeli yönet' : 'Personel Ekle'}
          </Link>
        </div>
      </div>
    </details>
  )
}

const issueTypes = [
  ['service_quality', 'Hizmet kalitesi'],
  ['payment', 'Ödeme / fatura'],
  ['no_show', 'Servis gelmedi / açık değil'],
  ['other', 'Diğer'],
] as const
const ISSUE_MAX_LENGTH = 800

function ExtendDuration({visit,busy,submit}:{visit:Appointment;busy:boolean;submit:(minutes:number)=>void}){
  const [value,setValue]=useState('30')
  const [open,setOpen]=useState(false)
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    if(!open)return
    tick(Date.now())
    const timer=setInterval(()=>tick(Date.now()),15000)
    return ()=>clearInterval(timer)
  },[open])
  const extra=Number(value)
  const plan=extensionPlan(visit,extra,now)
  if(!plan)return null
  const clock=(ms:number)=>new Date(ms).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'})
  return <details className="w-full" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className={'cursor-pointer p-3' + OZET + RENK.turuncu}><IonTimerOutline size={16} className="shrink-0 lg:hidden" aria-hidden />Süre uzat</summary>
    <form className="space-y-3 p-2" onSubmit={event=>{event.preventDefault();if(!busy && plan.valid)submit(extra)}}>
      <div className="flex flex-wrap gap-2">
        {[15,30,45,60].map(n=><button type="button" key={n} disabled={busy || n>plan.max} aria-pressed={extra===n}
          className="min-h-11 lg:min-h-12 rounded-xl border px-3 aria-pressed:bg-amber-300 aria-pressed:text-black disabled:opacity-40"
          onClick={()=>setValue(String(n))}>+{n} dk</button>)}
      </div>
      <label className="block">Ek süre (dakika)
        <input type="number" min={5} max={plan.max} required disabled={busy} className={field + ' lg:min-h-12 lg:text-base'}
          value={value} onChange={event=>setValue(event.target.value)}/>
      </label>
      {/* Mobile ExtendDurationSheet.tsx 101: "Tahmini süre doldu" once the estimate has passed. */}
      <p role="status">{plan.end<=now && 'Tahmini süre doldu · '}Tahmini bitiş {clock(plan.end)}{plan.next!==null && ' → '+clock(plan.next)}</p>
      <p className="text-sm lg:text-base">{plan.max<5?'Toplam süre 8 saati geçemez. İşlem bitince Araç hazır düğmesini kullanın.':
        !plan.valid?`5 ile ${plan.max} dakika arasında tam sayı girin. Toplam süre 8 saati geçemez.`:'Yeni bitiş saati müşteriye bildirilecek; süre dolunca "Aracınız hazır" bildirimi gönderilir.'}</p>
      <button type="submit" className={btn} disabled={busy || !plan.valid}>Süreyi uzat</button>
    </form>
  </details>
}

function IssueReport({ busy, submit, initiallyOpen, leadGen }: { busy: boolean; submit: (body: object) => void; initiallyOpen?: boolean; leadGen?:boolean }) {
  const details=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{
    if(initiallyOpen && details.current){
      details.current.open=true
      details.current.scrollIntoView({block:'nearest'})
    }
  },[initiallyOpen])
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<string>('service_quality')
  const [offPlatform, setOffPlatform] = useState(false)
  const trimmed = description.trim()
  const ready = !busy && trimmed.length >= ISSUE_MIN_LENGTH && description.length <= ISSUE_MAX_LENGTH
  return (
    <details ref={details} className={formLg + ACILIR} onToggle={event => {
      if (event.currentTarget.open) return
      setDescription('')
      setCategory('service_quality')
      setOffPlatform(false)
    }}>
      {/* Texts of the mobile IssueReportModal (title and subtitle 74, notice 95-97, send button 188). */}
      <summary className={'simge cursor-pointer p-3' + formButtonLg + OZET + RENK.kirmizi}><IonAlertCircle size={16} className="shrink-0 lg:hidden" aria-hidden />Sorun Bildir</summary>
      <p className="px-2 text-sm lg:text-base">Yaşadığınız sorunu detaylı olarak açıklayın</p>
      <p className="p-2 text-sm lg:text-base">{leadGen
        ? 'Bildiriminiz risk inceleme ekibine iletilir. Otomatik tamamlama inceleme sonuçlanana kadar durdurulur.'
        : 'Bildiriminiz risk inceleme ekibine iletilir. Hakediş ve otomatik tamamlama sonuçlanana kadar durdurulur.'}</p>
      <form className="space-y-3 p-2" onSubmit={event => {
        event.preventDefault()
        if (ready) submit({
          description: trimmed,
          disputeType: offPlatform ? 'off_platform_payment' : category,
          offPlatformPaymentSuggested: offPlatform,
        })
      }}>
        <fieldset disabled={busy} className="min-w-0 space-y-2">
          <legend className="font-medium">Sorun türü</legend>
          <div className="flex flex-wrap gap-2">
            {issueTypes.map(([key, label]) => {
              const active = !offPlatform && key === category
              return (
                <button key={key} type="button" aria-pressed={active}
                  className={'min-h-11 lg:min-h-12 rounded-xl border px-3 py-2 text-sm lg:text-base ' + (active
                    ? 'border-brand-500 bg-brand-500/10 font-semibold'
                    : 'border-th-border/20')}
                  onClick={() => { setCategory(key); setOffPlatform(false) }}>
                  {label}
                </button>
              )
            })}
          </div>
          <label className="flex min-h-11 lg:min-h-12 items-center gap-2">
            <input type="checkbox" name="offPlatform" checked={offPlatform}
              onChange={event => setOffPlatform(event.target.checked)} />
            Servis uygulama dışı / nakit ödeme önerdi
          </label>
          {offPlatform && <p className="text-sm lg:text-base">Bu bilgi uyum incelemesi için ayrıca işaretlenir.</p>}
          <label className="block">Sorunu açıklayın
            <textarea name="description" required minLength={ISSUE_MIN_LENGTH} maxLength={ISSUE_MAX_LENGTH}
              className={field + ' lg:min-h-12 lg:text-base'} rows={5} value={description} onChange={event => setDescription(event.target.value)} />
          </label>
          <div className="flex justify-between text-xs lg:text-sm text-th-fg-sub">
            <span>En az {ISSUE_MIN_LENGTH} karakter</span>
            <span>{description.length}/{ISSUE_MAX_LENGTH}</span>
          </div>
        </fieldset>
        <button className={btn} disabled={!ready}>Gönder</button>
      </form>
    </details>
  )
}

const offerTab = 'Geçmiş Servis Teklifleri'

// Coordinate tabs on this origin. The server is still authoritative for other devices.
async function withVisitLock<T>(service:number,id:number,run:()=>Promise<T>):Promise<T>{
  if(typeof navigator==='undefined' || !navigator.locks)return run()
  return navigator.locks.request('th-visit-'+service+'-'+id,run)
}

async function currentDeadline(service:number,id:number,jwt:string){
  const result=await api('/api/user/appointments?history=1&serviceId='+service,'GET',undefined,jwt,AbortSignal.timeout(10000))
  if(!Array.isArray(result.data))throw Error('Randevu listesi doğrulanamadı.')
  const row=result.data.find((item:Appointment)=>item.id===id && item.serviceId===service)
  return row && !row.hiddenByService && !row.archivedByService ? autoReadyAt(row) : null
}

export default function AppointmentList({ session, embedded, view, target }: Props) {
  const { account, error, setSelected } = session
  const owner = account?.service
  const hasOffers = !!owner?.service_type && owner.service_type !== 'car_wash'
  const pastView = view === 'history'
  const panelRows = embedded?.rows
  const refreshPanel = embedded?.refresh
  const [pendingReview, setPendingReview] = useState<Appointment | null>(null)
  const [rows, set] = useState<Appointment[]>([]),
    [busy, working] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [msg, notice] = useState(''),
    [tab, select] = useState('Tümü'),
    [past, setPast] = useState<'hepsi' | 'tamam' | 'puan' | 'iptal'>('hepsi')
  const showingOffers = !embedded && hasOffers && tab === offerTab
  const [given,setGiven]=useState<Record<number,number>>({})
  const [received,setReceived]=useState<Record<number,number>>({})
  const [reviewable,setReviewable]=useState<Record<number,boolean>>({})
  const [profiles,setProfiles]=useState<Record<number,Trust>>({})
  const [partial,setPartial]=useState(false)
  const [schedule, setSchedule] = useState<{id:number; hours:ProposalHours|null} | null>(null)
  const businessId = owner?.id
  useEffect(() => {
    let active = true
    setSchedule(null)
    if (!businessId) return
    api('services/' + businessId).then(result => {
      const record = result.data?.attributes ?? result.data ?? result
      if (active) setSchedule({id:businessId, hours:record.working_hours ?? null})
    }).catch(() => { if (active) setSchedule({id:businessId,hours:null}) })
    return () => { active = false }
  }, [businessId])
  const [loadedScope, setLoadedScope] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [ratingsFailed, setRatingsFailed] = useState(false)
  const [filteredIds, setFilteredIds] = useState<Set<number>>(() => new Set())
  const scope = account ? account.id + '/' + (owner?.id ?? 'customer') : ''
  const historyActions = useOfferHistory(showingOffers ? scope : '', 'service')
  const [assignments, setAssignments] = useState<AssignmentData | null>(null)
  const roster = assignments?.scope === scope ? assignments : null
  const rosterRequest = useRef(0)
  const savingAssignment = useRef('')
  useEffect(() => {
    if (!businessId || loadedScope !== scope) return
    let active = true
    async function readTeam() {
      if (savingAssignment.current === scope) return
      const current = ++rosterRequest.current
      const [people, links] = await Promise.allSettled([
        api('technicians?service=' + businessId),
        api('technicians/atamalar?service=' + businessId),
      ])
      if (!active || current !== rosterRequest.current) return
      setAssignments(previous => {
        const last = previous?.scope === scope ? previous : null
        const team = people.status === 'fulfilled' && Array.isArray(people.value.data)
          ? people.value.data.map((row: Technician & { attributes?: Technician }) => {
              const person = row.attributes || row
              return { id: row.id, name: person.name || 'İsimsiz', expertise: person.expertise }
            })
          : last?.team
        const assigned = links.status === 'fulfilled'
          ? links.value.data?.atamalar || links.value.atamalar || {}
          : last?.assigned
        if (!team && !assigned) return null
        return { scope, team: team || [], assigned: assigned || {} }
      })
    }
    void readTeam()
    window.addEventListener('focus', readTeam)
    return () => {
      active = false
      window.removeEventListener('focus', readTeam)
    }
  }, [businessId, loadedScope, scope, rows])

  async function saveAssignment(id: number, person: Technician | null) {
    if (!roster || busy || savingAssignment.current === scope) return
    const session = token()
    const current = ++rosterRequest.current
    savingAssignment.current = scope
    working(true)
    try {
      await api('appointments/' + id + '/technician', 'PUT', { technician: person?.id ?? null }, session)
      if (current !== rosterRequest.current || session !== token()) return
      setAssignments(previous => {
        if (previous?.scope !== scope) return previous
        const assigned = { ...previous.assigned }
        if (person) assigned[id] = person
        else delete assigned[id]
        return { ...previous, assigned }
      })
    } finally {
      if (savingAssignment.current === scope) savingAssignment.current = ''
      if (current === rosterRequest.current) working(false)
    }
  }
  const generation=useRef(0)
  const load = useCallback(async () => {
    if (!account) return
    const current=++generation.current
    setProfiles({})
    setPartial(false)
    setRatingsFailed(false)
    // A failed read must not look like an empty history.
    const failed=(reason:unknown):never=>{
      if(current===generation.current)setLoadFailed(true)
      throw reason
    }
    const r = panelRows ? { data: panelRows } : await api('/api/user/appointments?history=1'+(owner?'&serviceId='+owner.id:'')).catch(failed)
    if(current!==generation.current)return
    setLoadFailed(false)
    setLoadedScope(scope)
    // Wash visits only, unless the business lists its own offers (every row belongs to one service).
    const scoped = listVisits<Appointment>(r.data, hasOffers, !!panelRows)
    setFilteredIds(new Set(r.data.filter((a: Appointment) => !scoped.includes(a)).map((a: Appointment) => a.id)))
    const own = scoped.filter((a: Appointment) => !owner || a.serviceId === owner.id)
    set(own)
    void primePayments(primeIds(own, !!owner), owner ? undefined : 'musteri')
    const completed=panelRows ? [] : own.filter((a:Appointment)=>!a.noShowMarked&&a.status==='Tamamland\u0131') as Appointment[]
    setReviewable({})
    setGiven({})
    setReceived({})
    if(owner){
      const ids = own.filter((a:Appointment)=>!a.hiddenByService).map((a:Appointment)=>a.mine)
      void loadTrust(ids,owner.id,api,()=>current===generation.current).then(result=>{
        if(current===generation.current){setProfiles(result.profiles);setPartial(result.partial)}
      })
      const scores:Record<number,number>={}
      const appointments=completed.map(a=>a.id)
      void receivedRatings(owner.id,appointments,api,()=>current===generation.current)
        .then(values=>{if(current===generation.current)setReceived(values)})
        .catch(()=>{if(current===generation.current)notice('Alınan puanlar yüklenemedi.')})
      const checks=await ownerReviewChecks(appointments,api,()=>current===generation.current,scores)
      if(current!==generation.current)return
      setGiven(scores)
      setReviewable(checks)
    }else if(completed.length){
      // A failed rating read only hides the rating buttons and keeps the "puan" filter unsettled; the list itself stays usable.
      const ratings=await api('/api/user/ratings?scope=appointments').catch((e: unknown) => {
        if (current === generation.current) { setRatingsFailed(true); notice(e instanceof Error ? e.message : 'Puanlar alınamadı.') }
        return null
      })
      if(current!==generation.current)return
      if(!ratings){setReviewable({});return}
      setGiven(Object.fromEntries(ratings.data.filter((v:{rating:number})=>v.rating>0).map((v:{appointmentId:number;rating:number})=>[v.appointmentId,v.rating])))
      const rated=new Set(ratings.data.map((v:{appointmentId:number})=>v.appointmentId))
      setReviewable(Object.fromEntries(completed.map(a=>[a.id,!rated.has(a.id)])))
    }
  }, [owner, account, scope, panelRows, hasOffers])
  const reload = refreshPanel ?? load
  // Device-local damage notes of this account (lib/damageReport.readDamageNotes); a report confirmed in
  // this session is added here at once so the İnceleme action appears even when storage is unavailable.
  // Keyed by account so a note never leaks to another signed-in user.
  const [localDamage, setLocalDamage] = useState<Record<number, DamageReportNote>>({})
  // Live status per appointment from GET /api/user/appointments/damage?id=<record id>. Results are
  // tagged to the account generation so a late answer never lands on another signed-in user; a failed
  // refresh leaves the stored "pending" in place (never a false resolution).
  const [recordStatus, setRecordStatus] = useState<Record<number, DamageRecordStatus>>({})
  const damageGen = useRef(0)
  // Signed-in account id from th_user ('' when logged out): only its change invalidates a refresh; a
  // same-account token refresh or an unrelated storage write keeps the pending status and its answer.
  const damageAccount = useRef('')
  const signedInAccount = () => {
    try {
      const id = JSON.parse(localStorage.getItem('th_user') || '{}')?.id
      return id === undefined || id === null ? '' : String(id)
    } catch {
      return ''
    }
  }
  const localDamageRef = useRef(localDamage)
  localDamageRef.current = localDamage
  const refreshDamage = useCallback(async (notes: Record<number, DamageReportNote>) => {
    const jwt = token()
    if (!jwt || !account) return
    const generation = damageGen.current
    // The answer belongs to this account + generation only: a logout, another account (also A->B->A,
    // caught by the th-auth/th_user bump below) or a newer refresh drops it before any state write.
    const startedAccount = signedInAccount()
    damageAccount.current = startedAccount
    const stale = () => damageGen.current !== generation || signedInAccount() !== startedAccount
    await Promise.all(
      Object.entries(notes).map(async ([key, note]) => {
        const appointmentId = Number(key)
        if (!note.recordId) return
        try {
          if (stale()) return
          const response = await fetch('/api/user/appointments/damage?id=' + note.recordId, {
            headers: { Authorization: 'Bearer ' + jwt },
            cache: 'no-store',
            signal: AbortSignal.timeout(8000),
          })
          const result = (await response.json().catch(() => null)) as {
            success?: boolean
            data?: { reportedAt?: unknown; status?: unknown }
          } | null
          if (stale()) return
          const status = result?.data?.status
          const reportedAt = result?.data?.reportedAt
          if (!response.ok || result?.success !== true || (status !== 'pending' && status !== 'resolved')) return
          if (typeof reportedAt !== 'string' || !Number.isFinite(Date.parse(reportedAt))) return
          if (stale()) return
          setRecordStatus(prev => ({
            ...prev,
            [appointmentId]: { id: note.recordId as number, reportedAt: new Date(Date.parse(reportedAt)).toISOString(), status },
          }))
        } catch {
          // Keep the stored pending status.
        }
      }),
    )
  }, [account])
  // Session changes (logout, another account, also back to the same one) drop every pending status
  // refresh synchronously, even when the parent has not re-rendered the account yet. Unrelated storage
  // writes (preferences, other keys) and a same-account token refresh leave the pending status alone.
  useEffect(() => {
    const owned = damageGen
    const abandon = () => {
      const currentAccount = signedInAccount()
      if (currentAccount === damageAccount.current) return
      damageAccount.current = currentAccount
      owned.current++; setRecordStatus({})
    }
    const onStorage = (event: StorageEvent) => { if (!event.key || event.key === 'th_user') abandon() }
    window.addEventListener('th-auth', abandon)
    window.addEventListener('storage', onStorage)
    return () => {
      owned.current++
      window.removeEventListener('th-auth', abandon)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  useEffect(() => {
    damageGen.current++
    setRecordStatus({})
    const notes = account ? readDamageNotes(typeof localStorage === 'undefined' ? undefined : localStorage, account.id) : {}
    setLocalDamage(notes)
    void refreshDamage(notes)
  }, [account, refreshDamage])
  // Back on the tab: re-read the record status like the app's list refresh.
  useEffect(() => {
    if (!account) return
    const onFocus = () => { void refreshDamage(localDamageRef.current) }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [account, refreshDamage])
  const [requestedScope, requestRefresh] = useState('')
  const refreshTicket = useRef(0)
  useEffect(() => {
    if (!scope) return
    const request = () => requestRefresh(scope)
    window.addEventListener(appointmentRefresh, request)
    return () => window.removeEventListener(appointmentRefresh, request)
  }, [scope])
  // Coalesce incoming changes while a confirmation or a previous read is in flight.
  useEffect(() => {
    if (!requestedScope || refreshing || busy || historyActions.busy) return
    requestRefresh('')
    if (requestedScope !== scope) return
    // A background read locks nothing: a user action may start and its own reload wins by generation.
    setRefreshing(true)
    const ticket = ++refreshTicket.current
    const refresh = reload()
    const current = generation.current
    refresh.catch(e => {
      if (current === generation.current) notice(e.message)
    }).finally(() => {
      if (ticket === refreshTicket.current) setRefreshing(false)
    })
  }, [busy, refreshing, requestedScope, scope, reload, historyActions.busy])
  useEffect(() => {
    if (panelRows) return
    // The history page has no chip row.
    if (pastView) {
      setPast('hepsi')
      return
    }
    const syncHistory = () => {
      // The offers keep their own address; leaving it returns to the default chip.
      if (location.hash === '#teklifler') select(hasOffers ? offerTab : 'Tümü')
      else if (!location.hash) select(current => (current === offerTab ? 'Tümü' : current))
    }
    syncHistory()
    window.addEventListener('hashchange', syncHistory)
    return () => window.removeEventListener('hashchange', syncHistory)
  }, [panelRows, scope, hasOffers, pastView])
  const [detailId, setDetailId] = useState<number | null>(null)
  // false until mounted, like the server render; then the live media query.
  const [wide, setWide] = useState(false)
  useEffect(() => {
    setWide(isWide())
    return watchWide(() => setWide(isWide()))
  }, [])
  const [selectedId, pick] = useState<number | null>(null)
  // Another chip is another list: the choice falls to its first row (a live refresh keeps it).
  useEffect(() => { pick(null) }, [tab])
  // "Yeni Randevuyu Görüntüle" on a transferred record (CarWashMyAppointments.tsx 4449, scrollAndFlashToAppointment):
  // the visit that replaced it is brought into view and opened; another chip is left first, like the link with ?appointmentId.
  const [revealId, setRevealId] = useState<number | null>(null)
  useEffect(() => {
    if (revealId === null || pastView) return
    const card = document.getElementById('appointment-' + revealId)
    if (card) {
      if (wide) pick(revealId)
      card.scrollIntoView({ block: 'center' })
      card.focus({ preventScroll: true })
      setDetailId(revealId)
      setRevealId(null)
      return
    }
    if (tab !== 'Tümü') { select('Tümü'); return }
    notice('Yeni randevu bu listede bulunamadı. Listeyi yenileyin.')
    setRevealId(null)
  }, [revealId, rows, tab, pastView, wide])
  // A new choice (or the switch to the two-column layout) brings the chosen desktop row into view; a
  // live refresh that re-renders the rows must not move the page the reader scrolled.
  useEffect(() => {
    if (selectedId === null || !wide) return
    document.getElementById('appointment-row-' + selectedId)?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, wide])
  const actionLock=useRef<symbol|null>(null)
  const [pendingAction,setPendingAction]=useState('')
  const [issueTarget,setIssueTarget]=useState('')
  const [hideTarget,setHideTarget]=useState<Appointment|null>(null)
  // Result window of an action (mobile showResultModal). Its message is not repeated in the status line.
  const [result, setResult] = useState<(ActionResult & { id: number }) | null>(null)
  const resultOrigin = useRef<HTMLElement | null>(null)
  const closedResult = useRef<number | null>(null)
  const statusRef = useRef<HTMLParagraphElement>(null)
  // What took the focus after "Tamam": when a later read removes it (an archived card), the focus would fall to the page.
  const restored = useRef<HTMLElement | null>(null)
  // origin: the button that started the action. It belongs to this window alone.
  function showResult(id: number, shown: ActionResult, origin: HTMLElement | null = null) {
    notice('')
    resultOrigin.current = origin
    setResult({ ...shown, id })
  }
  function closeResult() {
    closedResult.current = result?.id ?? null
    setResult(null)
  }
  // After "Tamam": back to the button that started the action; a button that is gone or disabled
  // gives way to the card, a card that left the list to the first card, an empty list to its status line.
  useEffect(() => {
    const id = closedResult.current
    if (result || id === null) return
    closedResult.current = null
    const origin = resultOrigin.current
    resultOrigin.current = null
    const usable = origin?.isConnected && !(origin as HTMLButtonElement).disabled
    const target = usable ? origin
      : document.getElementById('appointment-' + id)
        ?? document.querySelector<HTMLElement>('article[id^="appointment-"]')
        ?? statusRef.current
    target?.focus({ preventScroll: !!usable })
    restored.current = target ?? null
  }, [result])
  useEffect(() => {
    const kept = restored.current
    if (!kept) return
    const active = document.activeElement
    if (kept.isConnected) {
      if (active !== kept) restored.current = null
      return
    }
    restored.current = null
    // Focus the reader moved elsewhere in the meantime stays there.
    if (active && active !== document.body) return
    (document.querySelector<HTMLElement>('article[id^="appointment-"]') ?? statusRef.current)?.focus()
  })
  useEffect(()=>{setIssueTarget('');setHideTarget(null);notice('');setResult(null)},[scope])
  useEffect(() => {
    let active = true
    set([])
    if (!panelRows) setDetailId(null)
    setLoadedScope('')
    working(true)
    load()
      .catch((e) => { if (active) notice(e.message) })
      .finally(() => { if (active) working(false) })
    return () => { active = false; generation.current += 1; actionLock.current=null }
  }, [load, scope, panelRows])
  useEffect(() => {
    if (panelRows) return
    // The card countdowns read this clock in minute steps, the delay box in second steps (nextVisitChange, below); a hidden
    // page does not tick (visibilitychange wakes it).
    const timer = setInterval(() => { if (!document.hidden) refreshClock(value => value + 1) }, 60000)
    return () => clearInterval(timer)
  }, [panelRows])
  const [, refreshClock] = useState(0)
  const now = Date.now()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    function schedule() {
      clearTimeout(timer)
      const current = Date.now()
      const next = nextVisitChange(rows, current, !document.hidden)
      if (next !== null) timer = setTimeout(wake, Math.min(next - current, 2147483647))
    }
    function wake() {
      refreshClock(value => value + 1)
      schedule()
    }
    wake()
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [rows])

  // A timer must never apply an old business's action to a newer session.
  const sent = useRef(new Set<string>())
  const attemptedReady=useRef(new WeakSet<Appointment>())
  const failedReady=useRef(new Set<string>())
  const autoUpdating=useRef(new Set<string>())
  useEffect(() => {
    const session = token()
    if (!owner || !session || loadedScope !== scope || showingOffers) return
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    function schedule() {
      clearTimeout(timer)
      if (!active || session !== token()) return
      const current = Date.now()
      let next = Infinity
      for (const row of rows) {
        if (row.serviceId !== owner?.id || row.hiddenByService || row.archivedByService) continue
        const ready = row.status === 'İşlem Başladı'
        const at = ready ? autoReadyAt(row) : delayReportAt(row)
        if (at === null || !Number.isFinite(at)) continue
        const key = [scope, row.id, row.status, at].join('/')
        if (ready ? attemptedReady.current.has(row) || failedReady.current.has(key) || autoUpdating.current.has(key) : sent.current.has(key)) continue
        if (at > current) {
          next = Math.min(next, at)
          continue
        }
        if(ready){
          attemptedReady.current.add(row)
          autoUpdating.current.add(key)
        }else sent.current.add(key)
        const action = ready
          ? withVisitLock(row.serviceId,row.id,async()=>{
              if(!active || session!==token())return null
              const deadline=await currentDeadline(row.serviceId,row.id,session)
              if(!active || session!==token() || deadline!==at || deadline>Date.now())return null
              return api('appointments/' + row.id + '/update-progress', 'PUT', {newStatus:'Araç Hazır'}, session,AbortSignal.timeout(15000))
            })
          : api('servis-islem-gecikmeleri', 'POST', {data:{appointmentId:row.id}}, session)
        void action.then(result => {
          if (ready && active && session === token()) {
            if(result===null)return reload()
            const updated=result.appointment ?? result.data?.appointment ?? result.data
            if(Number(updated?.id)!==row.id || (updated?.attributes??updated)?.status!=='Araç Hazır')throw Error()
            window.dispatchEvent(new Event('th-booking'))
            return reload()
          }
        }).catch(() => {
          if(ready && session===token()){
            failedReady.current.add(key)
            if(active)notice('Otomatik araç hazır bildirimi doğrulanamadı. Listeyi yenileyin.')
          }
        }).finally(()=>autoUpdating.current.delete(key))
      }
      if (Number.isFinite(next)) timer = setTimeout(schedule, Math.min(next - current, 2147483647))
    }
    schedule()
    window.addEventListener('focus', schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('focus', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [rows, owner, reload, scope, loadedScope, showingOffers])
  useEffect(() => {
    if (panelRows || !scope || loadedScope !== scope) return
    const url = new URL(location.href)
    const param = target?.get('appointmentId')
    if (!param) return
    const id = Number(param)
    const record = rows.find(row => row.id === id && !(owner ? row.hiddenByService : row.hiddenByUser))
    const clean = () => {
      url.searchParams.delete('appointmentId')
      url.searchParams.delete('openAt')
      url.hash = ''
      history.replaceState(null, '', url.pathname + url.search)
    }
    if (!pastView && record && (owner ? record.archivedByService : record.archivedByUser)) {
      // An archived visit is listed on the history page only.
      window.location.replace('/profilim/randevular/gecmis?appointmentId=' + id)
      return
    }
    const card = document.getElementById('appointment-' + id)
    if (record && !card && !pastView && tab !== 'Tümü' && !matchesVisitFilter(record, tab, new Date())) {
      select('Tümü')
      return
    }
    // A row this list does not show (a non-wash visit) is not an error, but the link is not followed silently.
    if (!record && filteredIds.has(id)) {
      notice('Bu randevu yıkama dışı bir kayıt; bu listede gösterilmez.')
      clean()
      return
    }
    // Another business's visit cannot be found safely from this list; the owner chooses the business.
    if (!record && owner && (account?.services?.length || 0) > 1) {
      notice('Bu randevu bu işletmede bulunamadı. Başka bir işletmenize ait olabilir.')
      clean()
      return
    }
    clean()
    if (!record) return
    if (wide && !pastView) {
      pick(id)
      // The chosen row stays in view on the desktop list.
      requestAnimationFrame(() => document.getElementById('appointment-row-' + id)?.scrollIntoView({ block: 'nearest' }))
      return
    }
    if (!card) return
    card.scrollIntoView({block:'center'})
    card.focus({preventScroll:true})
    setDetailId(id)
    // `now` is read at run time: the effect follows the link, not every clock tick.
  }, [target, scope, loadedScope, rows, tab, owner, account, panelRows, pastView, wide, filteredIds])
  if (!account)
    return (
      <div className="p-8">
        {error}{' '}
        <button className={btn} onClick={login}>
          Giriş yap
        </button>
      </div>
    )
  const instant = new Date(now)
  const filters = owner ? ownerFilters : customerFilters
  const accessible = rows.filter(a => !(owner ? a.hiddenByService : a.hiddenByUser))
  const current = accessible.filter(a => !(owner ? a.archivedByService : a.archivedByUser))
  // "Tümü": every visit that is neither archived nor hidden (mobile filter "all" over the active list).
  const listed = pastView
    ? accessible.filter(a => inVisitHistory(a, now)).sort((a, b) =>
      Date.parse(b.panelSlot?.date || b.createdAt || '') - Date.parse(a.panelSlot?.date || a.createdAt || ''))
    : (tab === 'Tümü' ? current : current.filter(a => matchesVisitFilter(a, tab, instant)))
      .sort((a, b) => visitPriority(a, !!owner, instant) - visitPriority(b, !!owner, instant) ||
        Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
  // Mobile PastAppointments filters: Tümü / Tamamlanan / Puan bekleyen (customer) / İptal, listed month by month.
  const finished = (a: Appointment) => !['İptal', 'Reddedildi', 'Kullanıcı Gelmedi'].includes(a.status)
  const unrated = (a: Appointment) => reviewable[a.id] === true && !given[a.id]
  const pastFilters = [
    { key: 'hepsi' as const, label: 'Tümü', n: listed.length },
    { key: 'tamam' as const, label: 'Tamamlanan', n: listed.filter(finished).length },
    ...(owner ? [] : [{ key: 'puan' as const, label: 'Puan bekleyen', n: listed.filter(unrated).length }]),
    { key: 'iptal' as const, label: 'İptal', n: listed.filter((a) => !finished(a)).length },
  ]
  const visible = embedded
    ? embedded.rows.filter(a => a.serviceId === owner?.id && embedded.actionIds.includes(a.id))
      .sort((a, b) => embedded.actionIds.indexOf(a.id) - embedded.actionIds.indexOf(b.id))
    : showingOffers ? [] : pastView ? listed.filter((a) => (past === 'tamam' ? finished(a) : past === 'puan' ? unrated(a) : past === 'iptal' ? !finished(a) : true)) : listed
  // Two columns: the chosen visit, else the first row. A live refresh keeps the choice while the row exists;
  // a filter change or a removed row falls back to a row that is still listed.
  const split = wide && !pastView && !embedded && !showingOffers
  const chosen = split ? visible.find(row => row.id === selectedId) ?? visible[0] : undefined
  const detailed = split ? (chosen ? [chosen] : []) : visible
  // Desktop offers tab: the list on the left, the chosen offer on the right (Q12).
  const offers = showingOffers && owner
    ? pastServiceOffers(loadedScope === scope ? rows : [], owner.id, now) : null
  const offerSplit = !!(offers && wide && offers.length)
  const chosenOffer = offers && offerSplit ? offers.find(row => row.id === selectedId) ?? offers[0] : undefined
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
  const monthOf = (a: Appointment) => {
    const d = String(a.panelSlot?.date || a.appointmentDate || a.createdAt || '').slice(0, 7)
    return /^\d{4}-\d{2}$/.test(d) ? MONTHS[Number(d.slice(5)) - 1] + ' ' + d.slice(0, 4) : ''
  }
  function hideOffers(ids: number[]) {
    generation.current++
    void historyActions.hide(ids, removed => {
      set(previous => previous.filter(row => !removed.has(row.id)))
    })
    requestRefresh(scope)
  }
  // Visits under one month heading of the history page.
  const monthCount = (from: number) => {
    let end = from
    while (end < visible.length && monthOf(visible[end]) === monthOf(visible[from])) end++
    return end - from
  }
  // The card inside an open detail dialog holds the window: outside it would sit behind the modal.
  const resultInDetail = !!result && !split && detailId === result.id && detailed.some(row => row.id === result.id)
  const resultDialog = <AppAlert alert={result && { title: result.title, message: result.message, tone: result.tone }} onClose={closeResult} />
  const statusLine = (
    <>
      <p ref={statusRef} tabIndex={-1} role="status" className="sticky top-14 lg:top-0 bg-th-bg z-10 outline-none">
        {busy || refreshing ? <Loader size="small" label="Güncelleniyor…" status={false} /> : msg || (!embedded && !pastView && current.length && !visible.length ? 'Bu bölümde randevu yok.' : '')}
      </p>
      {!resultInDetail && resultDialog}
    </>
  )
  // Like the result window: the card of an open detail dialog holds the confirmation.
  const hideInDetail = !!hideTarget && !split && detailId === hideTarget.id
  const hideDialog = hideTarget && (
    <AppAlert alert={{
      title: 'Randevuyu Kaldır',
      message: 'Bu randevu listenizden kaldırılacaktır.',
      buttons: [
        { text: 'İptal', style: 'cancel' },
        { text: 'Kaldır', style: 'destructive', onPress: () => void hideVisit(hideTarget.id) },
      ],
    }} onClose={() => setHideTarget(null)} />
  )
  const cards = (
    <>
      {detailed.map((row, index) => {
        // Embedded cards read the parent snapshot until it is replaced by the next GET.
        const a = row === pendingReview ? { ...row, review: true } : row
        const month = pastView && monthOf(a) !== (index ? monthOf(visible[index - 1]) : '') ? monthOf(a) : ''
        const s = a.status,
          done = terminal.includes(s),
          approved = s === 'Onaylandı'
        const payout = owner ? ownerCardPrice(a) : null
        const timing = visitTiming(a, now)
        const { minutes, approaching, noShow, delayLabel } = timing
        const delivery = deliveryView(a, !!owner, minutes)
        const displayStatus = shownStatus(a, !!owner, now)
        // Mobile 3560-3562 (showYaklasiyorDelayHeader, drawn after the time of the date line 4178-4188): "+N dk" on the customer
        // card with a reported delay while it reads "Yaklaşıyor", "Gecikmeli" or "İşlem Bekliyor"; never on the business card or the
        // history page. The mobile paints it in the status tone and pulses it; the card keeps its own text style.
        const dateDelayTag = !owner && !pastView && a.delay > 0 && ['Yaklaşıyor', 'Gecikmeli', 'İşlem Bekliyor'].includes(displayStatus) ? `+${a.delay} dk` : ''
        const card = a.paymentMethod === 'card'
        const hasIssue=!!a.issue && a.issue!=='none'
        const receiveFirst=!owner && s==='Araç Hazır' && !a.received
        const receiptComplete=!hasIssue && !a.completedByUser, receiptIssue=delivery.showIssue && !hasIssue
        async function act(key: string, title: string, body: object = {}, chosen?: { date: string; timeSlot: string }, afterReceipt?: 'complete'|'issue', refund = '') {
          if (busy || actionLock.current) return
          // Read before the confirmation and the busy state: the button that gets the focus back after the result window.
          const origin = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
          const requestToken = token()
          if (!requestToken) return
          const requestScope = scope
          // Backend restores the stored slots and fails with HTTP 500 when they span several days.
          const multiDayBlock = !owner && key === 'request-new-date' ? multiDayRequestBlock(a.requestSlots ?? a.slots) : null
          if (multiDayBlock) {
            notice(multiDayBlock)
            return
          }
          // The business confirmations carry the mobile window texts (noShowVisibility.ts); a date choice says whether
          // the customer's own slot is confirmed or another one is offered (DateActionModal.tsx 55, 77-78).
          const suggest = key === 'matchDate' && !!(body as { data?: { isSuggestion?: boolean } }).data?.isSuggestion
          const prompt = key === 'no-show' && owner
            ? noShowConfirmation(a, a.id)
            : key === 'update-progress' && (body as { newStatus?: string }).newStatus === 'Araç Hazır'
              ? vehicleReadyConfirmation(a, a.id, Date.now())
              : appointmentConfirmation(a, !!owner, key, title, key === 'matchDate' ? (suggest ? 'suggest' : 'pre-approve') : undefined)
          const direct=owner && s==='Beklemede' && key==='accept' && !a.primary
          if (!direct && !confirm(prompt)) return
          // The write starts only after the user confirms and the business/account is unchanged.
          if (scope !== requestScope || token() !== requestToken) return
          // A read that started before this action must not overwrite the state after it (generation guard).
          generation.current++
          const requestGeneration = generation.current
          const isCurrent = () => generation.current === requestGeneration && token() === requestToken
          let pausedTimer=''
          if(owner && s==='İşlem Başladı' && (key==='extend-duration'||key==='update-progress')){
            const at=autoReadyAt(a)
            const timerKey=[scope,a.id,s,at].join('/')
            if(autoUpdating.current.has(timerKey)){
              notice('Araç hazır bilgisi güncelleniyor. Lütfen bekleyin.')
              requestRefresh(scope)
              return
            }
            if(key==='extend-duration' && !extensionPlan(a,Number((body as {extraMinutes?:number}).extraMinutes),Date.now())?.valid){
              notice('Ek süre geçersiz. Toplam süre 8 saati geçemez.')
              requestRefresh(scope)
              return
            }
            // Never let the old deadline race this write, even after an ambiguous network failure.
            if(at!==null){
              pausedTimer=timerKey
              attemptedReady.current.add(a)
            }
          }
          if (approved && !canStillSubmit(key, minutes, visitTiming(a, Date.now()).minutes)) {
            refreshClock(value => value + 1)
            notice('Randevu süresi değişti. Güncel koşulları kontrol edin.')
            requestRefresh(scope)
            return
          }
          // A response from a previous business must not prompt for a second write.
          const action=Symbol()
          actionLock.current=action
          setPendingAction(a.id+'/'+title)
          working(true)
          try {
            const path = 'appointments/' + a.id + '/' + key,
              method = key === 'update-progress' ? 'PUT' : 'POST'
            let r
            try {
              r = pausedTimer && owner ? await withVisitLock(owner.id,a.id,async()=>{
                if(!isCurrent())return
                const deadline=await currentDeadline(owner.id,a.id,requestToken)
                if(!isCurrent())return
                if(deadline!==autoReadyAt(a))throw Error('Randevu süresi değişti. Güncel durumu kontrol edin.')
                return api(path,method,body,requestToken,AbortSignal.timeout(15000))
              }) : await api(path, method, body)
            } catch (e) {
              if (!isCurrent()) return
              const overridable = owner && (e as { code?: string }).code === 'SLOT_CONFLICT' && ['accept', 'matchDate'].includes(key)
              if (
                !overridable ||
                !confirm(
                  'Saat Çakışması\nBu gün ve saatte onaylı başka bir randevunuz var. Yine de ' +
                    (key === 'accept' ? 'onaylamak' : 'devam etmek') +
                    ' istiyor musunuz?',
                )
              )
                throw e
              if (!isCurrent()) return
              const data = (body as { data?: object }).data
              r = await api(path, method, key === 'accept' ? { ...body, force: true } : { data: { ...data, force: true } }, requestToken)
            }
            if (!isCurrent()) return
            // Strapi shapes: accept -> {appointment}, matchDate -> {data:{message, appointment}}.
            const record = (value: unknown) => {
              const item = value as { attributes?: Record<string, unknown> } | null | undefined
              return (item?.attributes || item) as Record<string, unknown> | null | undefined
            }
            const serverMessage = r.message || String(r.data?.message || '')
            let message = serverMessage || 'İşlem kaydedildi.'
            // Facts of the result window; shownKey is the action whose mobile text applies.
            let shownKey = key, closedSlot = '', bonus = r.bonusAdded ? money(Number(r.bonusAmount) || 10) : '', completionMessage = serverMessage
            if (key === 'no-show' && r.pendingPlatformReview) {
              if (embedded) setPendingReview(row)
              else set(previous => previous.map(item => item.id === a.id ? { ...item, review: true } : item))
              message = 'Platform onayı bekleniyor. Ekibimiz müşteriyle görüşüp sonucu bildirecek.'
            }
            if (key === 'report-issue') {
              const updated=r.appointment ?? r.data?.appointment ?? r.data
              if(Number(updated?.id)!==a.id || record(updated)?.issueStatus!=='under_review'){
                notice('Sorun bildirimi doğrulanamadı. Güncel kaydı kontrol edin.')
                await reload()
                return
              }
              set(current => current.map(row => row.id === a.id ? { ...row, issue: 'under_review' } : row))
              message = 'Bildiriminiz alındı. Sorun bildiriminiz risk inceleme ekibimize iletildi.'
            }
            if (key === 'request-new-date') {
              const remaining = Number(r.remainingProposals)
              message = 'Servise yeni tarih talebiniz iletildi.' + (Number.isFinite(remaining) ? ' Servisin kalan öneri hakkı: ' + remaining + '.' : '')
            }
            const answer: Record<string, unknown> = record(r.data?.appointment) || record(r.data) || record(r.appointment) || r
            if(key==='extend-duration'){
              const updated=r.appointment ?? r.data?.appointment ?? r.data
              const end=Date.parse(String(answer.estimatedCompletionTime))
              if(Number(updated?.id)!==a.id || !Number.isFinite(end) || end<=(autoReadyAt(a)??0)){
                notice('Süre uzatımı doğrulanamadı. Güncel kaydı kontrol edin.')
                await reload()
                return
              }
            }
            if (key==='update-progress' || key==='vehicle-received' || key==='confirm-completion'){
              const returned=r.appointment ?? r.data?.appointment ?? r.data
              const valid=key==='update-progress' ? answer.status===(body as {newStatus:string}).newStatus
                : key==='vehicle-received' ? answer.status==='Tamamlama Bekleniyor' && !!answer.vehicleReceivedAt
                : owner ? answer.serviceCompletionConfirmed===true : answer.status==='Tamamlandı' && answer.userCompletionConfirmed===true
              if(Number(returned?.id)!==a.id || !valid){
                notice('Randevu değişikliği doğrulanamadı. Güncel kaydı kontrol edin.')
                await reload()
                return
              }
              if(key==='vehicle-received'){
                if(afterReceipt==='issue')setIssueTarget(scope+'/'+a.id)
                if(afterReceipt==='complete'){
                  try{
                    const result=await api('appointments/'+a.id+'/confirm-completion','POST',{},requestToken)
                    if(!isCurrent())return
                    const completed=result.appointment ?? result.data?.appointment ?? result.data
                    const state=record(completed)
                    if(Number(completed?.id)!==a.id || state?.status!=='Tamamlandı' || state.userCompletionConfirmed!==true)throw Error()
                    message=result.message || 'Onayınız kaydedildi!'
                    shownKey='confirm-completion'
                    completionMessage=message
                    bonus=result.bonusAdded ? money(Number(result.bonusAmount) || 10) : ''
                  }catch{
                    if(!isCurrent())return
                    message='Teslim kaydedildi. Tamamlama doğrulanamadı. Güncel durumu kontrol edin.'
                    shownKey='vehicle-received'
                  }
                }
              }
            }
            // Only a confirmed transition may trigger a second write to close the time slot.
            if (['accept','matchDate','reject'].includes(key)) {
              const returned=r.data?.appointment ?? r.appointment ?? r.data ?? r
              const validStatus=key==='reject' ? ['Reddedildi','İptal'] : key==='matchDate'
                ? ['Onaylandı','Tarih Belirlendi'] : ['Onaylandı']
              if(Number(returned?.id)!==a.id || !validStatus.includes(String(answer.status))){
                notice('Randevu değişikliği doğrulanamadı. Tekrar işlem yapmadan önce listeyi kontrol edin.')
                await reload()
                return
              }
            }
            if (owner && key === 'matchDate')
              message = answer.status === 'Onaylandı' ? 'Randevu onaylandı! Müşteri bilgilendirildi.' : 'Tarih önerisi müşteriye gönderildi!'
            if (owner && (key === 'accept' || key === 'matchDate') && answer.status === 'Onaylandı') {
              const first = (Array.isArray(answer.matchedDate) && answer.matchedDate[0]) || chosen || { date: a.appointmentDate, timeSlot: a.timeSlot }
              const range = slotRange(first.date, first.timeSlot)
              message = 'Randevu onaylandı! Müşteri bilgilendirildi.'
              if (
                range &&
                confirm(
                  'Bu saat dolu işaretlensin mi?\n' +
                    range.tarih.split('-').reverse().join('.') + ' ' + range.baslangic + '–' + range.bitis +
                    " arası başka müşterilere kapatılır; bu aralığa yeni randevu alınamaz. İsterseniz sonra Kapalı Saatler'den açabilirsiniz.",
                )
              )
                try {
                  if (!isCurrent()) return
                  await api('saat-kapatmalari?service=' + owner.id, 'POST', { ...range, randevuId: a.id }, requestToken)
                  message += ' ' + range.baslangic + '–' + range.bitis + ' arası yeni randevulara kapatıldı.'
                  closedSlot = range.baslangic + '–' + range.bitis
                } catch {
                  message = 'Müşteri bilgilendirildi, ancak saat kapatılamadı. Kapalı Saatler ekranından yeniden deneyebilirsiniz.'
                  closedSlot = 'failed'
                }
            }
            if (!isCurrent()) return
            const outcome = actionResult(shownKey, {
              owner: !!owner,
              status: key === 'update-progress' ? (body as { newStatus?: string }).newStatus : String(answer.status || ''),
              serverMessage: shownKey === 'confirm-completion' ? completionMessage : serverMessage,
              leadGen: a.leadGen,
              pendingReview: !!r.pendingPlatformReview,
              remaining: Number(r.remainingProposals),
              minutes: Number((body as { gecikme_suresi_dk?: number }).gecikme_suresi_dk),
              rebookDays: Number(r.freeRebookDays),
              bonus,
              refund,
              slot: closedSlot,
            })
            if (outcome) showResult(a.id, outcome, origin)
            else notice(message)
            window.dispatchEvent(new Event('th-booking'))
            await reload()
          } catch (e) {
            if (isCurrent()) {
              showResult(a.id, actionError(key, (e as Error).message), origin)
              if(pausedTimer){
                // Resume only after checking whether the server applied the write.
                try {
                  await reload()
                } catch {
                  notice('Güncel süre alınamadı. Otomatik geçiş durduruldu. Sayfayı yenileyin.')
                }
              } else {
                requestRefresh(scope)
              }
            }
          } finally {
            if (actionLock.current===action){
              actionLock.current=null
              setPendingAction('')
              if (isCurrent() || !embedded) working(false)
            }
          }
        }
        function button(key: string, title: string, body?: object, chosen?: ProposalSlot, look = '') {
          const transition=key==='accept'||key==='matchDate'||key==='reject'
          const pending=busy && pendingAction===a.id+'/'+(chosen?'Randevuyu Onayla · '+slotLabel(chosen):title)
          const tone=key==='reject'?'!bg-red-100 !text-red-800':'!bg-green-100 !text-green-800'
          const [ActionIcon, phoneLook] = aksiyonGorunumu(key)
          return (
            <button key={title} className={(key==='archive'?'simge ':'')+(transition?btn+' gap-2 '+tone:btn+look)+DUGME+phoneLook} disabled={busy} aria-busy={pending}
              onClick={() => act(key, chosen?'Randevuyu Onayla · '+slotLabel(chosen):title, body, chosen)}>
              {pending ? <RefreshCw aria-hidden="true" className="size-4 animate-spin"/> : <ActionIcon size={16} className="shrink-0 lg:hidden" aria-hidden />}
              {title}
            </button>
          )
        }
        // Mobile list card (CarWashMyAppointments.tsx 4142, 4165-4177; 7443-7465): with several dates the first carries a star and every
        // next one an "Alternatif" chip without a number. The star takes the tone of the status (4172-4174, getStatusTone 3041-3069:
        // "Beklemede" #E88D2A, "Tarih Belirlendi" #3B82F6), set inline: the web has neither tone as a class. One date of the proposal
        // box keeps its word; the date window (DateChoices) is apart.
        const choices = a.slots || [], several = choices.length > 1
        const choiceLine = (slot: ProposalSlot, i: number) => <p key={i} className="flex items-center gap-1.5">
          {several && i === 0 && <IonStar aria-hidden="true" className="size-3.5 shrink-0" style={{ color: choiceStarTone(s) }}/>}
          {several && i > 0 && <span className="rounded bg-th-overlay/10 px-1.5 text-xs lg:text-sm font-bold text-th-fg-sub">Alternatif</span>}
          {i === 0 && (several ? <span className="sr-only">Tercihiniz · </span> : 'Tercihiniz · ')}{slotLabel(slot)}
        </p>
        // From lg a finished visit puts its rating first and its secondary actions in the "⋯" menu. The parts are keyed, so a form being
        // filled in keeps its text when the window crosses lg.
        const tidy = wide && done
        const inOrder = (parts: React.ReactElement[]) => tidy ? [...parts].sort((x, y) => finishedRank(x) - finishedRank(y)) : parts
        const canArchive = done && !(owner ? a.archivedByService : a.archivedByUser), archiveBody = { scope: owner ? 'service' : 'user' }
        // Mobile hides a visit from the past page only (PastAppointments 444); the list offers "Arşivle".
        const canHide = done && pastView && (owner || !finished(a) || reviewable[a.id] === false)
        // An open free rebooking is the filled button of its card; the refund and the other business are outlined from lg.
        const rebook = !owner && !!a.telafi && a.telafi.deadline > now && !['completed', 'requested'].includes(a.refund) ? a.telafi : null
        const actions = (<>
              {owner && s === 'Beklemede' && (
                a.primary ? button('matchDate','Onayla',datePayload(a.primary,false),a.primary) : button('accept','Onayla')
              )}
              {owner && s === 'Beklemede' && button('reject','Reddet')}
              {s === 'Tarih Belirlendi' && <div className="w-full rounded-xl border border-th-border/20 p-3 lg:p-4">
                <strong>{owner ? 'Öneriniz' : 'Servisin önerisi'} · {slotLabel({date:a.appointmentDate,timeSlot:a.timeSlot})}</strong>
                {owner ? <p>Müşterinin onayı bekleniyor. Öneri hakkı: {a.proposals || 0}/{MAX_DATE_PROPOSALS}.</p>
                  : choices.map(choiceLine)}
              </div>}
              {/* Mobile list card: the customer's own choices stay visible while the request is pending. */}
              {!owner && s === 'Beklemede' && (a.slots || []).length > 1 && <div className="w-full rounded-xl border border-th-border/20 p-3 lg:p-4">
                {choices.map(choiceLine)}
              </div>}
              {!owner && s === 'Tarih Belirlendi' && <>
                {button('accept','Onayla')}
                <details className={ACILIR}>
                  <summary className={'cursor-pointer p-3' + OZET + RENK.kirmizi}><IonCloseCircle size={16} className="shrink-0 lg:hidden" aria-hidden />Reddet</summary>
                  <div className="flex flex-wrap gap-2">
                    {button('request-new-date','Başka Tarih İste (iptal etmeden)')}
                    {button('reject','Evet, Reddet')}
                  </div>
                </details>
              </>}
              {owner && (s === 'Beklemede' || s === 'Tarih Belirlendi') &&
                <DateChoices key={[a.id, a.serviceId, a.status, a.proposals].join('-')} visit={a} busy={busy}
                  hours={schedule?.id === owner.id ? schedule.hours : undefined}
                  onSelect={(slot, custom, index) => act('matchDate', (custom ? 'Tarihi Öner' : index ? 'Bu Tarihi Onayla' : 'Tarihi Onayla') + ' · ' + slotLabel(slot), datePayload(slot,true), slot)}
                />}
              {receiveFirst && <details className="w-full space-y-3">
                {/* Texts of the mobile card button (CarWashMyAppointments 4281) and of VehicleReceivedPopup (41, 60-113). */}
                <summary className={'cursor-pointer py-3 font-semibold' + OZET + RENK.yesil}><IonCarSport size={16} className="shrink-0 lg:hidden" aria-hidden />Aracımı Teslim Aldım</summary>
                <p className="text-sm lg:text-base"><span className="block font-semibold">Aracınızı pırıl pırıl yaptık!</span>Hizmetten memnun musunuz?</p>
                <div className="flex flex-wrap gap-2">
                  {receiptComplete && <button type="button" className={btn + DUGME + RENK.yesil} disabled={busy}
                    onClick={()=>act('vehicle-received','Aracı teslim aldım ve hizmeti onaylıyorum',{},undefined,'complete')}><IonCheckmarkCircle size={16} className="shrink-0 lg:hidden" aria-hidden />Tamamla</button>}
                  {receiptIssue && <button type="button" className={btn + DUGME + RENK.kirmizi} disabled={busy}
                    onClick={()=>act('vehicle-received','Teslimi kaydet ve sorun bildirim formunu aç',{},undefined,'issue')}><IonAlertCircle size={16} className="shrink-0 lg:hidden" aria-hidden />Sorun Bildir</button>}
                  {button('vehicle-received','Daha Sonra Karar Vereceğim')}
                </div>
                {receiptComplete && <p className="text-sm lg:text-base">Tamamla: Hizmetten memnunum, randevuyu tamamla (+{money(10)} bonus)</p>}
                {receiptIssue && <p className="text-sm lg:text-base">Sorun Bildir: Hizmette sorun var, değerlendirilmesini istiyorum</p>}
                <p className="text-sm lg:text-base">Daha Sonra Karar Vereceğim: Aracınızı teslim aldığınız kaydedilecek. 24 saat içinde karar vermezseniz randevu otomatik tamamlanır.</p>
              </details>}
              {owner && approved && !a.completedByService && canStart(minutes) && (
                <details className={ACILIR}>
                  <summary className={'cursor-pointer p-3' + OZET + RENK.yesil}><IonPlayCircle size={16} className="shrink-0 lg:hidden" aria-hidden />İşleme başla</summary>
                  {/* Mobile ProcessStartModal.tsx 42, 55-57, 72-74: the two ways of reporting the end of the job. */}
                  <p className="px-3 text-sm lg:text-base font-semibold">İşlem tamamlandığında nasıl bildirmek istersiniz?</p>
                  <ul className="space-y-1 px-3 text-sm lg:text-base">
                    <li>Otomatik Tamamlama: Süre belirle. Süre dolunca müşteriye &quot;Aracınız hazır&quot; bildirimi gider. İş uzarsa süreyi uygulamadan uzatabilirsin.</li>
                    <li>Manuel Bildirim: İşlem bitince &quot;Araç Hazır&quot; derim. Uzun ya da süresi belirsiz işler için önerilir.</li>
                  </ul>
                  {button('update-progress', 'Manuel başlat (süresiz)', { newStatus: 'İşlem Başladı' })}
                  {START_DURATIONS.map((n) =>
                    button('update-progress', n + ' dk sonra hazır', { newStatus: 'İşlem Başladı', estimatedDuration: n }),
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      act('update-progress', 'İşleme başla', {
                        newStatus: 'İşlem Başladı',
                        estimatedDuration: Number(new FormData(e.currentTarget).get('minutes')),
                      })
                    }}
                  >
                    {/* Mobile DurationModal.tsx 76: the promise of the chosen duration. */}
                    <p className="text-sm lg:text-base">Süre sonunda müşteriye &quot;Aracınız hazır&quot; bildirimi gider.</p>
                    {/* DurationModal.tsx 122: the field is named for assistive technology; the placeholder (132) stays. */}
                    <input name="minutes" type="number" min={5} max={480} required aria-label="Süre (dakika olarak girin)" placeholder="Özel süre (5–480 dk)" className={field + ' lg:min-h-12 lg:text-base'} />
                    <button className={btn} disabled={busy}>Bu süreyle başlat</button>
                  </form>
                </details>
              )}
              {owner && approved && !a.completedByService && !canStart(minutes) && <p className="text-sm lg:text-base">İşlem, randevu saatine 15 dakika kala başlatılabilir.</p>}
              {owner && !a.completedByService &&
                s === 'İşlem Başladı' &&
                button('update-progress', 'Araç hazır', { newStatus: 'Araç Hazır' })}
              {!owner && approved && !a.review && !a.delivered && !a.completedByService && (
                <>
                  {!a.delay &&
                    a.attendance !== 'katilacak' &&
                    approaching &&
                    button('confirm-attendance', 'Katılacağım')}
                  {timing.canReportDelay && (
                    <details className={ACILIR}>
                      <summary className={'cursor-pointer p-3' + OZET + RENK.turuncu}><IonTime size={16} className="shrink-0 lg:hidden" aria-hidden />Gecikeceğim</summary>
                      {[15, 30, 45, 60].map((n) =>
                        button('report-delay', n + ' dk', { gecikme_suresi_dk: n }),
                      )}
                    </details>
                  )}
                  {timing.canDecline && (
                    <details className={ACILIR}>
                      <summary className={'cursor-pointer p-3' + OZET + RENK.kirmizi}><IonCloseCircle size={16} className="shrink-0 lg:hidden" aria-hidden />Katılamayacağım</summary>
                      <form
                        className="space-y-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const f = new FormData(e.currentTarget),
                            key = String(f.get('reason')),
                            reason = key === 'other' ? String(f.get('custom') || '').trim() : key
                          if (!reason) return notice('Lütfen sebebi yazın.')
                          act('customer-no-show', 'Katılamayacağım', { reason })
                        }}
                      >
                        <select name="reason" required defaultValue="" className={field + ' lg:min-h-12 lg:text-base'}>
                          <option value="" disabled>Sebep seçin</option>
                          {NO_SHOW_REASONS.map((x) => (
                            <option key={x.key} value={x.key}>{x.label}</option>
                          ))}
                        </select>
                        <input name="custom" maxLength={200} placeholder="Diğer ise açıklayın" className={field + ' lg:min-h-12 lg:text-base'} />
                        <button className={btn} disabled={busy}>Bildir</button>
                      </form>
                    </details>
                  )}
                  {minutes < -30 && !a.delay && <p>İşlem başlatma süresi doldu</p>}
                  {minutes <= 0 && button('vehicle-delivered', 'Aracımı Teslim Ettim')}
                </>
              )}
              {delivery.showProgress && !a.reported &&
                button('customer-report-progress', 'İşlem Başladı Bildir')}
              {owner && approved && a.claimed && !a.review && (
                <div className="w-full space-y-2">
                  <p role="status">Müşteri aracı teslim ettiğini bildirdi. Araç sizdeyse işlemi başlatın.</p>
                  {delivery.contact && <a className={btn + DUGME + RENK.yesil} href={'tel:+' + delivery.contact}><IonCall size={16} className="shrink-0 lg:hidden" aria-hidden />Müşteriyi Ara</a>}
                </div>
              )}
              {owner && approved && !a.review && now >= noShow && (
                <form key={scope + '/' + a.id + '/' + String(a.claimed)} className="flex flex-wrap items-center gap-3"
                  onSubmit={event => {
                    event.preventDefault()
                    const contacted = !!a.claimed && new FormData(event.currentTarget).has('contacted')
                    void act('no-show', 'Kullanıcı gelmedi', {
                      confirmed: true,
                      serviceContactedCustomer: contacted,
                    })
                  }}>
                  {a.claimed && (
                    <label className="flex items-center gap-2 text-sm lg:text-base">
                      <input type="checkbox" name="contacted" disabled={busy} />
                      Müşteriyle görüştüm
                    </label>
                  )}
                  <button type="submit" className={btn + DUGME + RENK.kirmizi} disabled={busy}>
                    <IonCloseCircle size={16} className="shrink-0 lg:hidden" aria-hidden />{a.claimed ? 'Teslim anlaşmazlığını bildir' : 'Kullanıcı gelmedi'}
                  </button>
                </form>
              )}
              {owner && s === 'İşlem Başladı' && !!a.estimated && !a.completedByService &&
                <ExtendDuration visit={a} busy={busy} submit={extraMinutes=>act('extend-duration',extraMinutes+' dk ekle',{extraMinutes})}/>}
              {!owner &&
                a.refundOption && (!a.refundOption.until || now <= a.refundOption.until) &&
                button(
                  a.refundOption.method === 'card' ? 'refund-card' : 'refund-wallet',
                  (a.refundOption.method === 'card' ? 'Karta' : 'Cüzdana') +
                    ' iade talebi' +
                    (a.percent != null ? ' · %' + a.percent : ''),
                  undefined, undefined, rebook ? plainLg : '',
                )}
              {rebook && (
                  <>
                    <Link className={btn + DUGME + ' max-lg:basis-full max-lg:border-0 max-lg:!bg-[#047857] max-lg:!text-white'} href={rebook.source === 'servis_iptal'
                      ? '/randevu?telafi=' + a.id
                      : '/randevu?serviceId=' + a.serviceId + '&telafi=' + a.id}>
                      <IonRefresh size={14} className="shrink-0 lg:hidden" aria-hidden />Ücretsiz Yeniden Randevu Al
                    </Link>
                    {rebook.all && rebook.source !== 'servis_iptal' && (
                      <Link className={btn + plainLg + DUGME + RENK.mavi} href={'/randevu?telafi=' + a.id}>
                        Başka Servisten Al
                      </Link>
                    )}
                  </>
                )}
              {owner &&
                a.completedByService &&
                !a.completedByUser &&
                ['Araç Hazır', 'Tamamlama Bekleniyor'].includes(s) &&
                button('send-reminder', 'Hatırlat')}
              {owner && s==='Araç Hazır' && !a.completedByService && button('confirm-completion','Teslim ettim')}
              {/* Mobile CarWashMyAppointments.tsx 4301, 4338-4347: the "Tamamla" of a "Tamamlama Bekleniyor" card stays while an issue is
                  open (only "Sorun Bildir" hides, 4348) and sends confirm-completion; the web asks its usual question first (2163-2203). */}
              {!owner && !receiveFirst && !a.completedByUser &&
                ['Araç Hazır','Tamamlama Bekleniyor'].includes(s) && button('confirm-completion','Tamamla')}
              {inOrder([
              <Fragment key="sorun">{delivery.showIssue && !receiveFirst &&
                [
                  'Onaylandı',
                  'İşlem Başladı',
                  'Araç Hazır',
                  'Tamamlama Bekleniyor',
                  'Tamamlandı',
                ].includes(s) &&
                (!a.issue || a.issue === 'none') && (
                  <IssueReport key={scope + '/' + a.id} busy={busy} leadGen={a.leadGen} initiallyOpen={issueTarget===scope+'/'+a.id}
                    submit={body => act('report-issue', 'Sorun Bildir', body)} />
                )}</Fragment>,
              // Distinct from the general issue report: vehicle damage within 48h of completion (app HasarBildirimModal).
              <Fragment key="hasar">{!owner && ['Tamamlandı', 'Ödeme Bekliyor'].includes(s) && (
                <DamageReport key={'hasar/' + String(account?.id ?? 0) + '/' + a.id} busy={busy} notify={notice}
                  userId={Number(account?.id || 0)}
                  appointment={{ id: a.id, status: s, noShowMarked: a.noShowMarked, completedDate: a.completedDate, updatedAt: a.updatedAt,
                    freeRebookUsed: a.freeRebookUsed, replacedByAppointment: a.replacedByAppointment,
                  damageReportedAt: a.damageReportedAt, damageReportResponseDeadline: a.damageReportResponseDeadline, damageReportStatus: a.damageReportStatus }}
                  recordStatus={recordStatus[a.id] ?? null}
                  onSubmitted={note => {
                    // DamageReport calls this only for a still-owned request; the list refresh keeps its own
                    // generation so a late answer never lands on another account.
                    const next = { ...localDamageRef.current, [a.id]: note }
                    localDamageRef.current = next
                    setLocalDamage(next)
                    const started = damageGen.current
                    void refreshDamage(next)
                    if (damageGen.current !== started) return
                    void reload()
                  }} />
              )}</Fragment>,
              <Fragment key="iptal">{(owner ? canServiceCancel(s, minutes) : canCustomerCancel(s, minutes)) &&
                !a.delivered &&
                !a.received &&
                (() => {
                  const policy = cancelPolicy(s, Number.isFinite(minutes) ? minutes : null)
                  const paidOnline = !owner && !a.leadGen && a.paid === 'paid' && a.price > 0 && !a.isTelafi
                  const refund = money(Math.round(a.price * policy.percent) / 100)
                  const refundChoice = card ? 'card_refund' : 'wallet_refund'
                  const reasons = owner ? SERVICE_CANCEL_REASONS : USER_CANCEL_REASONS
                  // Mobile ServiceCancelModal.tsx 66-94 (Önemli Uyarı): the telafi and the confirmed warning, the
                  // approaching one (a visit the business may not cancel here, the gate is 30 minutes) and the default.
                  // The window texts are 53 (title, subtitle), 101 (reason title), 144 (placeholder) and 187 (button).
                  const ownerWarning = !owner ? '' : a.isTelafi
                    ? '⚠️ TELAFİ RANDEVUSUNU iptal etmek üzeresiniz! Bu iptalle birlikte müşterinin ödediği tutar başka bir servise aktarılır ve bu randevudan ödeme alamazsınız. İşlem geri alınamaz.'
                    : s !== 'Onaylandı' && minutes > 0 && minutes <= 24 * 60
                      ? 'Yaklaşmakta olan bir randevunuzu iptal etmek üzeresiniz! Bu işlem servis puanınıza olumsuz yansıyacaktır ve müşteri memnuniyetsizliğine neden olabilir.'
                      : s === 'Onaylandı'
                        ? '⚠️ ONAYLANMIŞ randevuyu iptal etmek üzeresiniz! Müşteriye TAM İADE yapılacaktır; servis puanınıza NEGATİF etki yapacaktır; güvenilirlik skorunuz düşecektir. Bu işlem geri alınamaz.'
                        : 'Bu işlem servis puanınızı ve müşteri deneyimini olumsuz etkileyebilir. Sık yapılan iptaller güvenilirlik skorunuzu düşürür.'
                  return (
                    <details className={ACILIR}>
                      <summary className={'p-3 cursor-pointer text-red-500' + OZET + RENK.kirmizi}><IonCloseCircle size={16} className="shrink-0 lg:hidden" aria-hidden />{owner ? 'Randevuyu İptal Et' : 'Randevuyu iptal et'}</summary>
                      {owner && <>
                        <p className="text-sm lg:text-base">Bu randevuyu iptal etmek üzeresiniz</p>
                        <div role="note" className="rounded-xl border border-red-300/60 p-3 text-sm lg:text-base lg:p-4">
                          <strong className="block font-semibold">Önemli Uyarı</strong>
                          <p>{ownerWarning}</p>
                        </div>
                      </>}
                      <form
                        className="space-y-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const f = new FormData(e.currentTarget),
                            key = String(f.get('cancelReasonKey')),
                            custom = String(f.get('custom') || '').trim(),
                            choice = paidOnline && policy.choose ? String(f.get('cancelChoice') || '') : ''
                          if (paidOnline && policy.choose && choice !== refundChoice && choice !== 'free_rebooking')
                            return notice('İade veya ücretsiz randevu seçin.')
                          if (key === 'other' && !custom) return notice('Lütfen iptal sebebini yazın.')
                          act(owner ? 'service-cancel' : 'cancel', 'Randevuyu iptal et', {
                            cancelReason: key === 'other' ? custom : reasons.find((x) => x.key === key)?.label || '',
                            cancelReasonKey: key,
                            ...(choice ? { cancelChoice: choice } : {}),
                          }, undefined, undefined, paidOnline ? cancelRefundNote(choice, policy.percent, policy.rebookOnly) : '')
                        }}
                      >
                        <select name="cancelReasonKey" required defaultValue="" className={field + ' lg:min-h-12 lg:text-base'}>
                          <option value="" disabled>{owner ? 'İptal Sebebi Seçin' : 'İptal sebebi seçin'}</option>
                          {reasons.map((x) => (
                            <option key={x.key} value={x.key}>{x.short ?? x.label}</option>
                          ))}
                        </select>
                        <input name="custom" maxLength={200} placeholder="İptal sebebinizi yazın..." className={field + ' lg:min-h-12 lg:text-base'} />
                        {!owner && (
                          <p>
                            {paidOnline && <strong>Tahmini iade: {refund} (%{policy.percent}) · </strong>}
                            {a.isTelafi
                              ? 'Bu randevu ücretsiz telafi hakkınızla oluşturuldu; bu randevu için ödeme alınmadı. İptal ederseniz iade oluşmaz ve telafi hakkınız kullanılmış sayılır.'
                              : !paidOnline
                                ? 'Bu randevu için uygulama üzerinden iade edilecek bir ödeme bulunmuyor.'
                                : policy.message}{' '}
                            İptal güven puanını etkileyebilir.
                          </p>
                        )}
                        {paidOnline && policy.choose && (
                          <select key={policy.percent + refundChoice} name="cancelChoice" required defaultValue="" className={field + ' lg:min-h-12 lg:text-base'}>
                            <option value="" disabled>İade veya ücretsiz randevu seçin</option>
                            <option value={refundChoice}>
                              {card ? 'Karta' : 'Cüzdana'} {refund} iade
                            </option>
                            <option value="free_rebooking">Aynı serviste ücretsiz randevu (iade yok)</option>
                          </select>
                        )}
                        <Link className="block underline" href="/iptal-iade" target="_blank">
                          İptal ve iade koşulları
                        </Link>
                        <button disabled={busy} className={btn}>
                          {owner ? 'İptal Et' : 'İptali onayla'}
                        </button>
                      </form>
                    </details>
                  )
                })()}</Fragment>,
              <Fragment key="iptal-kapali">{owner && approved && !canServiceCancel(s, minutes) && !a.delivered && !a.received && (
                <p className="text-sm lg:text-base">Randevuya 30 dakikadan az kaldığı için işletme iptali kapalı.</p>
              )}</Fragment>,
              <Fragment key="diger">{tidy
                ? <CardMenu disabled={busy} pending={busy && pendingAction === a.id + '/Arşivle'} items={[
                    ...(canArchive ? [{ text: 'Arşivle', onPick: () => void act('archive', 'Arşivle', archiveBody) }] : []),
                    ...(canHide ? [{ text: 'Geçmişten kaldır', onPick: () => setHideTarget(a) }] : []),
                  ]} />
                : <>
                  {canArchive && button('archive', 'Arşivle', archiveBody)}
                  {canHide && <button type="button" className={'simge ' + btn + DUGME + RENK.kirmizi} disabled={busy} onClick={()=>setHideTarget(a)}><IonEyeOffOutline size={16} className="shrink-0 lg:hidden" aria-hidden />Geçmişten kaldır</button>}
                </>}</Fragment>,
              <Fragment key="not">{done && !owner && (
                <details className={formLg + ACILIR}>
                  <summary className={'simge cursor-pointer p-3' + formButtonLg + OZET + RENK.mavi}>{a.pastnote ? <IonCreateOutline size={16} className="shrink-0 lg:hidden" aria-hidden /> : <IonDocumentTextOutline size={16} className="shrink-0 lg:hidden" aria-hidden />}{a.pastnote ? 'Notu Düzenle' : 'Not Ekle'}</summary>
                  <form
                    className="space-y-2"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      const note = String(new FormData(e.currentTarget).get('note') || '').trim()
                      if (!note) return notice('Lütfen bir not girin.')
                      generation.current++
                      working(true)
                      try {
                        await api('appointment-note/' + a.id, 'PUT', { data: { pastnote: note } })
                        set((prev) => prev.map((x) => (x.id === a.id ? { ...x, pastnote: note } : x)))
                        notice('Not kaydedildi.')
                        requestRefresh(scope)
                      } catch {
                        notice('Not kaydedilemedi.')
                        requestRefresh(scope)
                      } finally {
                        working(false)
                      }
                    }}
                  >
                    <textarea name="note" rows={4} maxLength={2000} defaultValue={a.pastnote || ''} placeholder="Notunuzu buraya yazın..." className={field + ' lg:min-h-12 lg:text-base'} />
                    <button className={btn} disabled={busy}>Kaydet</button>
                  </form>
                </details>
              )}</Fragment>,
              <Fragment key="puan">{s==='Tamamlandı'&&!a.noShowMarked&&!( !owner&&reviewable[a.id]===false)&&<RatingDialog key={account.id+'-'+a.id+'-'+owner?.id}
                owner={!!owner} id={a.id} service={a.serviceId} user={account.id}
                name={(owner?a.customerName:a.serviceName)||''} given={given[a.id]} received={received[a.id]}
                allowed={reviewable[a.id]===true} disabled={busy} kutu={tidy && owner ? 'min-w-0 flex-1 basis-56' : undefined}
                saved={value=>{generation.current++;setGiven(prev=>({...prev,[a.id]:value}));setReviewable(prev=>({...prev,[a.id]:false}));showResult(a.id, actionResult('review', { owner: !!owner })!);requestRefresh(scope)}} />}</Fragment>,
              <Fragment key="puanlandi">{s==='Tamamlandı'&&!a.noShowMarked&&!owner&&reviewable[a.id]===false&&
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm lg:text-base font-semibold text-slate-700 max-lg:-order-2 max-lg:min-h-11 max-lg:min-w-[calc(50%-4px)] max-lg:flex-1 max-lg:justify-center max-lg:border max-lg:border-[#F8E7A5] max-lg:bg-[#FFF8DB] max-lg:px-2.5 max-lg:py-2 max-lg:text-[11px] max-lg:text-[#7A5A00]">
                  {given[a.id]>0 ? <>
                    <span className="inline-flex" role="img" aria-label={given[a.id]+' / 5'} style={{color:'#E5B000'}}>
                      {[1,2,3,4,5].map(value=>value<=given[a.id]?<IonStar key={value} size={16}/>:<IonStarOutline key={value} size={16}/>)}
                    </span>
                    <span>{given[a.id]}/5</span><span>Değerlendirildi</span>
                  </> : <span>Puanlandı</span>}
                </div>}</Fragment>,
              <Fragment key="yeniden">{(() => {
                // Same gate as the mobile actions: completed and not transferred (damageReportForActions).
                const replaced = typeof a.replacedByAppointment === 'object' && a.replacedByAppointment ? a.replacedByAppointment.id : a.replacedByAppointment
                const damage = !owner && ['Tamamlandı', 'Ödeme Bekliyor'].includes(s) &&
                  !(a.freeRebookUsed === true && typeof replaced === 'number')
                  ? damageReportStatus(
                      damageStatusFields(
                        { damageReportedAt: a.damageReportedAt, damageReportResponseDeadline: a.damageReportResponseDeadline, damageReportStatus: a.damageReportStatus },
                        localDamage[a.id],
                        recordStatus[a.id],
                      ),
                      localDamage[a.id],
                      now,
                    )
                  : null
                if (damage && !damage.isResolved) return <DamageReview key={'inceleme/' + String(account?.id ?? 0) + '/' + a.id} status={damage} plain={done} />
                if (!done || owner || !a.serviceId) return null
                return <Link className={btn + ' border border-blue-200 !bg-blue-50 !text-blue-600 dark:border-blue-500/30 dark:!bg-blue-500/10 dark:!text-blue-200' + plainLg + DUGME + ' max-lg:-order-1' + (pastView && reviewable[a.id] === true ? ' simge' : '')} href={'/randevu?serviceId=' + a.serviceId + (a.serviceKeys?.length ? '&hizmet=' + encodeURIComponent(a.serviceKeys.join(',')) : '')}
                  onClick={(e) => { if (!confirm('Yeniden Randevu\n' + (a.serviceName || 'Oto Yıkama'))) e.preventDefault() }}>
                  {pastView ? <IonRefresh size={16} className="shrink-0 lg:hidden" aria-hidden /> : <IonRefreshCircle size={16} className="shrink-0 lg:hidden" aria-hidden />}Yeniden Al
                </Link>
              })()}</Fragment>,
              ])}
        </>)
        return (
          <Fragment key={a.id}>
          {pastView && month && <h2 className="pt-2 text-sm lg:text-base font-bold text-th-fg-sub md:col-span-full">{month} · {monthCount(index)} randevu</h2>}
          <div className={pastView ? 'min-w-0 space-y-4' : 'space-y-4'}>
          {!pastView && month && <h2 className="pt-2 text-sm lg:text-base font-bold text-th-fg-sub md:col-span-full">{month}</h2>}
          <AppointmentDetail open={!split && detailId === a.id} id={a.id} close={() => setDetailId(null)}>
          <article id={'appointment-'+a.id} tabIndex={-1} className={panel+' focus:ring-2 focus:ring-brand-500 lg:p-5'+(pastView?' overflow-hidden':' max-lg:rounded-3xl')}>
            {detailId===a.id && <p role="status">{busy||refreshing?<Loader size="small" label="Güncelleniyor…" status={false} />:msg}</p>}
            {resultInDetail && result?.id === a.id && resultDialog}
            {hideInDetail && hideTarget?.id === a.id && hideDialog}
            {/* The past page draws the receipt of the mobile PastAppointments (FisKarti) in place of the generic header and lines. */}
            {pastView ? <FisKarti a={a} owner={!!owner} status={String(delivery.status || displayStatus)} /> : !wide ? (
              <RandevuKarti a={a} owner={!!owner} status={String(displayStatus)} delivery={delivery.status ? String(delivery.status) : undefined} delay={dateDelayTag}
                words={[...new Set([labels[a.paid], labels[a.refund]])].filter(Boolean).join(' · ')} waiting={!!owner && matchesVisitFilter(a, 'Aksiyon Bekleyen', new Date(now))}
                detail={embedded && detailId !== a.id && <button type="button" className="min-h-11 min-w-11 shrink-0 text-xs font-bold underline" onClick={() => setDetailId(a.id)}>Detay</button>} />
            ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <strong className="min-w-0 flex-1 break-words">{owner ? a.customerName || 'Müşteri #' + a.id : a.serviceName || 'Oto Yıkama Servisi'}</strong>
              {embedded && detailId !== a.id && (
                <button type="button" className="shrink-0 self-center underline min-h-11 lg:min-h-12 min-w-11" onClick={() => setDetailId(a.id)}>Detay</button>
              )}
              {/* A delivery sentence is a title of the mobile card, read in capitals there (buyukHarf); a status reads the words of the mobile
                  card badge (CarWashMyAppointments.tsx 3003, 3531, 5144; the table of constants/carwashStatus.ts 60-174): durumEtiketi.
                  Beside the desktop list (from lg) it is the coloured pill of the history page. */}
              {split
                ? <DurumHapi status={String(delivery.status || displayStatus)} owner={!!owner} teslimat={!!delivery.status} />
                : <b className={'shrink-0 text-brand-900 dark:text-brand-400' + (delivery.status ? ' uppercase' : '')}>{delivery.status || durumEtiketi(displayStatus, !!owner)}</b>}
            </div>
            )}
{owner && profiles[a.mine] && <CustomerTrust key={owner.id+"-"+a.mine} service={owner.id} profile={profiles[a.mine]} />}
            {!pastView && wide && (<>
            <p>
              {a.appointmentDate?.slice(0, 10).split('-').reverse().join('.')} · {a.timeSlot}{dateDelayTag && <> <strong>{dateDelayTag}</strong></>} ·{' '}
              {a.vehicleBrand} {a.vehicleModel} {a.vehiclePlate}
            </p>
            <p>
              {a.services.join(' • ')}{' '}
              {!owner && a.price > 0 && <strong>{a.price.toLocaleString('tr-TR')} ₺</strong>} {labels[a.paid]}{' '}
              {labels[a.refund]}
            </p>
            </>)}
            {/* The status boxes of the mobile customer card (CarWashMyAppointments.tsx 4263-4269, 4317-4332, 4438-4454,
                4505-4530, 4547-4567), inside the web card with the box of this list. */}
            {!owner && !pastView && <CustomerStatusBox a={a} status={String(displayStatus)} hasIssue={hasIssue} now={now} reveal={setRevealId} />}
            {payout && <p className="flex flex-wrap items-center gap-2 text-sm lg:text-base">
              {payout.label}
              {payout.free && <span className="rounded-lg bg-sky-500/10 px-2 py-1 text-xs lg:text-sm">AKTARILAN</span>}
              <strong className={'ml-auto tabular-nums ' + (payout.cancelled ? 'text-th-fg-muted line-through' : '')}>
                {payout.free ? 'Ücretsiz' : money(payout.net)}
              </strong>
            </p>}
            {owner && roster && (roster.assigned[a.id] || (s !== 'İptal' && s !== 'Reddedildi')) && (
              <AssignmentPicker key={scope} team={roster.team} selected={roster.assigned[a.id]} busy={busy}
                save={person => saveAssignment(a.id, person)} />
            )}
            {owner ? <PaymentRow a={a} /> : <PaymentStrip a={a} band={approved ? refundBand(minutes) : ''} />}
            {!owner && !!a.pastnote && <p className="rounded-xl border border-th-border/30 p-3 text-sm lg:text-base lg:p-4">{a.pastnote}</p>}
            {/* Explicit validity from the API (telafiNoteKind): refund notes always stay; the active
                right and the same-service restored notice hide once used, replaced or past the
                deadline, also while the page stays open. sameServiceOnly alone shows nothing. */}
            {!owner && a.telafiNote && (
              <TelafiNotice key={String(a.telafiNoteKind) + (a.telafi?.deadline ?? a.telafiNoteUntil)} title={a.telafiNote.title} text={a.telafiNote.text} kind={a.telafiNoteKind}
               valid={a.telafiNoteValid ?? !!a.telafi}
                until={a.telafiNoteKind === 'refund' ? null : a.telafi?.deadline ?? a.telafiNoteUntil} />
            )}
            {!owner && !!a.telafi && !['completed', 'requested'].includes(a.refund) && (
              <RebookCountdown until={a.telafi.deadline} all={a.telafi.all} />
            )}
            {a.review && (
              <p role="status" className="text-sm lg:text-base font-semibold">
                {owner
                  ? 'Teslim anlaşmazlığı inceleniyor. Karar size bildirilecek. Araç sizdeyse işlemi başlatabilirsiniz.'
                  : 'Servis aracın teslim edilmediğini bildirdi. Ekibimiz sizi arayıp durumu doğrulayacak.'}
              </p>
            )}
            {!owner && delivery.contact && (
              <div className="flex flex-wrap gap-2">
                <a className={btn + DUGME + RENK.yesil} href={'tel:+' + delivery.contact}><IonCall size={16} className="shrink-0 lg:hidden" aria-hidden />Servisi Ara</a>
                <a className={btn + DUGME + RENK.yesil} href={'https://wa.me/' + delivery.contact + '?text=' + encodeURIComponent('Merhaba, randevum için servise geldim ancak işlem henüz başlatılmadı.')} target="_blank" rel="noopener noreferrer"><IonLogoWhatsapp size={16} className="shrink-0 lg:hidden" aria-hidden />WhatsApp</a>
              </div>
            )}
            {!a.review && (a.delay > 0 ? (
              <p>{!owner && pastView && approved && !a.delivered && delayLabel ? <span className="uppercase">{delayLabel}</span>
                : owner ? a.delay + ' dk gecikme bildirildi' : a.delay + ' dakika gecikeceğinizi belirttiniz.'}</p>
            ) : (
              // The customer's sentences are those of the mobile card (CarWashMyAppointments 4665-4667). The expired
              // delay title (4687-4691) is the box of CustomerStatusBox in the live list; the history page, which has no
              // box, keeps it as a line.
              a.attendance === 'katilacak' && <p>{owner ? 'Katılım onaylandı' : 'Bu randevuya katılacağınızı belirttiniz.'}</p>
            ))}
            {pastView && <FisAyirici />}
            {pastView ? (
              <div className="flex flex-wrap items-center gap-2 pb-3">
                <FisFiyat a={a} etiket={odemeEtiketleri(a, labels)} />
                {/* mobile 652-665: one row of 34 px buttons, 12 px padding, 12 px text. Here the 44 px touch target stays (min-h-11); the padding and the text follow the phone. */}
                <div className={'ml-auto flex flex-wrap items-center gap-1.5 text-[12px] [&_button]:px-3 [&_a]:px-3' + openTop + (owner ? '' : ' lg:ml-0 lg:w-full' + (done ? ' max-lg:w-full max-lg:justify-end' : '')) + YALNIZ_SIMGE}>{actions}</div>
              </div>
            ) : (
              <div className={'flex flex-wrap gap-2' + openTop}>{actions}</div>
            )}
          </article>
          </AppointmentDetail>
          </div>
          </Fragment>
        )
      })}
    </>
  )
  async function hideVisit(id: number) {
    const session = token()
    if (busy || !session) return
    const role = owner ? 'service' : 'user'
    generation.current++
    working(true)
    try {
      const result = await api('appointments/' + id + '/hide-history', 'POST', { scope: role }, session)
      if (session !== token()) return
      if (result.success !== true || result.hiddenField !== 'hidden_by_' + role || Number(result.data?.id) !== id) throw Error()
      set(previous => previous.filter(row => row.id !== id))
      notice('Randevu geçmişten kaldırıldı.')
      window.dispatchEvent(new Event('th-booking'))
      requestRefresh(scope)
    } catch {
      if (session === token()) notice('Randevu kaldırılamadı. Listeyi yenileyin.')
      if (session === token()) requestRefresh(scope)
    } finally {
      if (session === token()) working(false)
    }
  }
  const refreshButton = (
    <button type="button" className="inline-flex min-h-11 lg:min-h-12 items-center gap-2 px-3 text-sm lg:text-base font-semibold disabled:opacity-60"
      disabled={busy || historyActions.busy} onClick={() => {
        failedReady.current.clear()
        notice('')
        window.dispatchEvent(new Event(appointmentRefresh))
      }}>
      <IonRefresh size={16} aria-hidden /> Yenile
    </button>
  )
  // UI-NOTLARI B.25: like the mobile Wallet header (Wallet.tsx:168), the refresh of the list page is an icon in the title row.
  const refreshIcon = (
    <button type="button" aria-label="Yenile" title="Yenile" className="hidden lg:inline-flex size-11 items-center justify-center rounded-xl border border-th-border/40 text-th-fg hover:bg-th-fg/5 disabled:opacity-60"
      disabled={busy || historyActions.busy} onClick={() => {
        failedReady.current.clear()
        notice('')
        window.dispatchEvent(new Event(appointmentRefresh))
      }}>
      <IonRefresh size={18} aria-hidden />
    </button>
  )
  // With a visit to act on the section takes the whole row of the panel grid, as before. With none (the list really
  // drawn: visible, which can differ from flow.actionIds) it is one column from lg, beside "Bugünün akışı", and
  // data-todo-idle tells the grid so (PanelDashboard.tsx moves its last link beside "Müşteri memnuniyeti").
  if (embedded) return (
    <section aria-label="Şimdi yapılacaklar" data-todo-idle={visible.length ? undefined : ''} className={'min-w-0 space-y-3' + (visible.length ? ' lg:col-span-2' : '')}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2">
          Şimdi yapılacaklar
          {visible.length > 0 && <span className="rounded-full bg-brand-500/15 px-3 text-sm lg:text-base">{visible.length}</span>}
        </h2>
        {refreshButton}
      </div>
      {!visible.length && <div className={panel + ' lg:p-5'}>
        <strong>Bekleyen işlem yok</strong>
        <p>Sizden işlem bekleyen randevu olduğunda burada görünür.</p>
      </div>}
      {statusLine}
      {cards}
    </section>
  )
  const partialNotice = owner && partial && <p role="status">Bazı müşteri puanları yüklenemedi.</p>
  // UI-NOTLARI B.24 — mobile CarWashMyAppointments.tsx:7942-7967: once the read went well and nothing is left, the
  // wash icon, a title, a line and (customer) "Randevu Oluştur"; a failed read keeps its error and Yenile (8055-8058).
  const listEmpty = !busy && !refreshing && !loadFailed && loadedScope === scope && !current.length && !showingOffers
  const emptyList = (
    <section aria-label="Boş randevular" className={panel + ' flex flex-col items-center py-10 text-center'}>
      <span aria-hidden className="grid place-items-center max-lg:mb-1 max-lg:size-20 max-lg:rounded-full max-lg:bg-[#FFF3CD] max-lg:text-[#E0A800] dark:max-lg:bg-brand-500/15 [&>svg]:size-10 lg:[&>svg]:size-16"><MciCarWash /></span>
      <h2 className="max-lg:text-lg max-lg:font-bold max-lg:tracking-tight">{owner ? 'Henüz randevu yok' : 'Henüz Randevunuz Yok'}</h2>
      <p>{owner
        ? 'Müşterileriniz randevu aldığında burada görünür. Fiyatlarınız ve çalışma saatleriniz tam olursa sizi daha kolay bulurlar.'
        : 'Aracınızın bakımı için ilk adımı atın ve parlak bir başlangıç yapın!'}</p>
      {!owner && <Link className={btn + ' gap-2'} href="/randevu"><IonAddCircle aria-hidden className="size-[18px]" />Randevu Oluştur</Link>}
    </section>
  )
  const businessSelect = (account.services?.length||0)>1&&<select aria-label="İşletme seç" className={field + ' lg:min-h-12 lg:text-base'} disabled={busy} value={owner?.id} onChange={e=>{generation.current++;set([]);setAssignments(null);setSelected(Number(e.target.value))}}>{account.services?.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>
  const pastFilterBar = (
    <div className="flex flex-wrap gap-2 max-lg:max-w-full max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden" role="group" aria-label="Geçmiş filtresi">
      {pastFilters.map((f) => (
        <button key={f.key} type="button" aria-pressed={past === f.key} onClick={() => setPast(f.key)}
          className={'rounded-full border px-3 py-1 text-sm lg:text-base ' + (past === f.key ? 'border-[#FFC507] bg-[#FFC507]/20 font-semibold max-lg:bg-[#FFC507] max-lg:text-[#5A5A5A]' : 'border-th-border/40 max-lg:border-[#F1EAD6] max-lg:bg-th-bg-alt dark:max-lg:border-white/15') + ' max-lg:min-h-11 max-lg:shrink-0 max-lg:whitespace-nowrap max-lg:text-xs max-lg:font-medium'}>
          {f.label} ({f.n})
        </button>
      ))}
    </div>
  )
  if (pastView) {
    // Empty texts only after a successful read; a failed one leaves the error line and Yenile.
    const settled = !busy && !refreshing && !loadFailed && !(ratingsFailed && past === 'puan') && loadedScope === scope
    const EmptyIcon = owner ? ClipboardList : HistoryIcon
    return (
      <AccountPage title={owner ? 'Servis Geçmişi' : 'Geçmiş Randevular'} icon={CalendarDays}
        subtitle={owner ? 'Tamamlanan müşteri işlemleri' : 'Tamamlanan işlemleriniz'}>
        {partialNotice}
        {businessSelect}
        {listed.length > 0 && <GecmisOzet summary={pastAppointmentSummary(listed, !!owner, reviewable)} />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {pastFilterBar}
          {refreshButton}
        </div>
        {statusLine}
        {visible.length > 0 && <div className="grid gap-4 md:grid-cols-2 md:items-start">{cards}</div>}
        {settled && !listed.length && (
          <section aria-label="Boş geçmiş" className={panel + ' flex flex-col items-center py-10 text-center'}>
            <EmptyIcon aria-hidden className="size-16 text-th-fg" />
            <h2>{owner ? 'Servis Geçmişi Boş' : 'Geçmiş Randevu Yok'}</h2>
            <p>{owner
              ? 'Tamamlanan veya arşivlenen müşteri randevuları burada görünecek.'
              : 'Tamamlanmış randevularınız burada görünecek.'}</p>
            {owner
              ? <p className="flex items-center gap-2 text-left">
                  <IonBusinessOutline aria-hidden className="size-5 shrink-0" />
                  Yeni kayıtlar müşterilerden gelen randevu talepleri tamamlandıkça oluşur.
                </p>
              : <Link className={btn} href="/oto-yikama">Randevu Oluştur</Link>}
          </section>
        )}
        {settled && listed.length > 0 && !visible.length && <p className="py-6 text-center">Bu filtrede randevu yok.</p>}
        {!hideInDetail && hideDialog}
      </AccountPage>
    )
  }
  // Mobile filter bar: one horizontal row of chips, label and count badge (CarWashMyAppointments 6578-6633);
  // without a scrollbar, as there (6575). UI-NOTLARI B.23.
  const chipBar = (
    <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-x-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Randevu durumu">
      {filters.map(label => {
        const [ChipIcon, tone, filled] = FILTER_LOOK[label] || FILTER_LOOK.Tümü, on = tab === label
        const count = label === 'Tümü' ? current.length : current.filter(row => matchesVisitFilter(row, label, instant)).length
        return (
        <button key={label} type="button" aria-pressed={tab === label} style={{ '--ton': tone, '--dolu': filled } as React.CSSProperties}
          className={'shrink-0 whitespace-nowrap rounded-full border px-3 py-2 text-sm lg:text-base ' + (tab === label ? 'border-brand-500 bg-brand-500/15 font-semibold' : 'border-th-border/40')
            + ' max-lg:inline-flex max-lg:min-h-11 max-lg:items-center max-lg:gap-[5px] max-lg:border-[1.5px] max-lg:py-[7px] max-lg:text-xs max-lg:font-semibold'
            + (on ? ' max-lg:border-[color:var(--dolu)] max-lg:bg-[color:var(--dolu)] max-lg:text-white' : ' max-lg:border-[#FEF3C7] max-lg:bg-th-bg-alt max-lg:text-th-fg-sub dark:max-lg:border-white/15')}
          onClick={() => select(label)}>
          <ChipIcon size={14} className={'shrink-0 lg:hidden' + (on ? '' : ' text-[color:var(--ton)]')} aria-hidden />
          {/* Mobile 2.3.0: the count is a badge after the word and a chip without visits has none. The "(n)" stays the
              button's text (read aloud, and the layout from lg); on the phone it has no size and the badge draws it. */}
          <span>{label}<span className="max-lg:text-[0px]"> ({count})</span></span>
          {count > 0 && <span aria-hidden data-n={count} className={'rounded-full px-1.5 py-px text-[11px] font-bold leading-4 before:content-[attr(data-n)] lg:hidden '
            + (on ? 'bg-white/25 text-white' : 'bg-black/[0.06] text-th-fg-sub dark:bg-white/10')} />}
        </button>
        )
      })}
    </div>
  )
  // Left column from lg: one button per visit; Enter/Space choose, the arrow keys move.
  const move = (event: React.KeyboardEvent, index: number) => {
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1
      : event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1 : -1
    if (target < 0) return
    event.preventDefault()
    const next = visible[Math.max(0, Math.min(visible.length - 1, target))]
    if (!next) return
    pick(next.id)
    document.getElementById('appointment-row-' + next.id)?.focus()
  }
  const rowsColumn = split && (
    <ul aria-label="Randevu listesi" className="space-y-2">
      {visible.map((a, index) => (
        <li key={a.id}>
          <button type="button" id={'appointment-row-' + a.id} data-appointment={a.id}
            aria-current={a.id === chosen?.id ? 'true' : undefined} onClick={() => pick(a.id)}
            onKeyDown={event => move(event, index)}
            className={panel + ' w-full text-left aria-[current=true]:border-[#FFC507] aria-[current=true]:bg-[#FFC507]/15 dark:aria-[current=true]:bg-[#FFC507]/10 aria-[current=true]:ring-2 aria-[current=true]:ring-[#FFC507] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-th-bg lg:p-4'}>
            <span className="flex items-center justify-between gap-2">
              <strong className="min-w-0 break-words">{owner ? a.customerName || 'Müşteri #' + a.id : a.serviceName || 'Oto Yıkama Servisi'}</strong>
              <DurumHapi status={shownStatus(a, !!owner, now)} owner={!!owner} />
            </span>
            {/* The wider column holds the date and the price (owner: the business) on one line; a long pair wraps, the second part still on the right. */}
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm lg:text-base">
              <span className="min-w-0">
                {a.appointmentDate?.slice(0, 10).split('-').reverse().join('.')} · {a.timeSlot} · {a.vehicleBrand} {a.vehicleModel}
              </span>
              <span className="ml-auto text-th-fg-muted">
                {owner ? a.serviceName : a.price > 0 ? a.price.toLocaleString('tr-TR') + ' ₺' : labels[a.paid]}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
  const offerCards = (list: Appointment[], expanded: boolean) => list.map(a =>
    <div key={a.id}>
    <AppointmentDetail open={!expanded && a.id === detailId} id={a.id} close={() => setDetailId(null)}>
      <article id={'appointment-' + a.id} tabIndex={-1} className={panel + ' break-words lg:p-5'}>
        <h2 className="font-semibold">{a.customerName || 'Müşteri'} · #{a.id}</h2>
        {a.categoryName && <p>{a.categoryName}</p>}
        <p>{[a.offerDetails?.vehicle?.brand || a.vehicleBrand, a.offerDetails?.vehicle?.model || a.vehicleModel,
          a.offerDetails?.vehicle?.year, a.offerDetails?.vehicle?.plate || a.vehiclePlate].filter(Boolean).join(' ')}</p>
        <p>{a.primary ? a.primary.date.split('-').reverse().join('.') + ' · ' + a.primary.timeSlot
          : new Date(a.offerMatchedAt!).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}</p>
        <p>Teklif Fiyatı <strong>{money(a.offerPrice)}</strong></p>
        {a.offerDetails?.total != null && <p>Tutar <strong>{money(a.offerDetails.total)}</strong></p>}
        {expanded || a.id === detailId ? <>
          <p>{a.serviceName} · {a.status}</p>
          {a.services.length > 0 && <p>{a.services.join(' · ')}</p>}
          {a.offerDetails ? <OfferInfo owner info={a.offerDetails} name={a.customerName || 'Müşteri'}
            category={a.categoryName || ''} note={a.note} /> : a.note && <p>{a.note}</p>}
          {a.pastnote && <p>{a.pastnote}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="min-h-11 lg:min-h-12 text-sm lg:text-base underline" disabled={busy || historyActions.busy}
              onClick={() => hideOffers([a.id])}>Geçmişten kaldır</button>
          </div>
        </> : <div className="flex flex-wrap gap-3">
          <button type="button" className={btn} onClick={() => setDetailId(a.id)}>Randevu detayı</button>
          <button type="button" className="min-h-11 lg:min-h-12 text-sm lg:text-base underline" disabled={busy || historyActions.busy}
            onClick={() => hideOffers([a.id])}>Geçmişten kaldır</button>
        </div>}
      </article>
    </AppointmentDetail>
    </div>)
  return (
    // Mobile CarWashMyAppointments.tsx:8021-8023: customer "Randevularım" / "Oto Yıkama", owner "Randevular" / "İşletmenizin randevuları".
    <AccountPage title={owner ? 'Randevular' : 'Randevularım'} subtitle={owner ? 'İşletmenizin randevuları' : 'Oto Yıkama'} icon={CalendarDays} back={false}
      actions={<>
        {refreshIcon}
        {!owner && <>
          <Link className={btn + ' max-lg:hidden'} href="/randevu">Randevu Al</Link>
          <Link href="/randevu" aria-label="Randevu Oluştur" title="Randevu Oluştur"
            className="flex flex-col items-center gap-1 text-[#5A5A5A] min-[360px]:absolute min-[360px]:right-14 min-[360px]:top-[22px] min-[360px]:w-11 lg:hidden">
            <span className="grid size-11 place-items-center rounded-full bg-[#FFEDAA]">
              <IonAddCircle aria-hidden className="size-6" />
            </span>
            <span className="whitespace-nowrap text-[10px] font-semibold leading-3">Randevu Oluştur</span>
          </Link>
        </>}
      </>}>
      {partialNotice}
      {businessSelect}
      <div className="flex flex-wrap items-center justify-between gap-1">
        {/* The offers keep their own address (#teklifler) beside the list; no history tab, that is the /gecmis page. */}
        {hasOffers && <button type="button" aria-pressed={showingOffers}
          className={'min-h-11 lg:min-h-12 rounded-xl px-3 text-sm lg:text-base font-semibold ' + (showingOffers ? btn : 'text-th-fg-sub hover:text-th-fg transition-colors')}
          onClick={() => select(showingOffers ? 'Tümü' : offerTab)}>
          {showingOffers ? 'Randevular' : 'Geçmiş Servis Teklifleri'}
        </button>}
      </div>
      {!showingOffers && chipBar}
      {offers ? <>
        <p role="status">{busy || refreshing || historyActions.busy ? <Loader size="small" label="Güncelleniyor…" status={false} /> : historyActions.message || msg || (!offers.length ? 'Geçmiş servis teklifi yok.' : '')}</p>
        {offers.length > 1 && <button type="button" className="min-h-11 lg:min-h-12 underline" disabled={busy || historyActions.busy}
          onClick={() => hideOffers(offers.map(a => a.id))}>Tümünü geçmişten kaldır</button>}
        {offerSplit && chosenOffer ? <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <ul aria-label="Teklif listesi" className="space-y-2">
          {offers.map(a => <li key={a.id}>
            <button type="button" id={'appointment-row-' + a.id} data-appointment={a.id}
              aria-current={a.id === chosenOffer.id ? 'true' : undefined} onClick={() => pick(a.id)}
              className={panel + ' w-full text-left aria-[current=true]:border-[#FFC507] aria-[current=true]:bg-[#FFC507]/15 dark:aria-[current=true]:bg-[#FFC507]/10 aria-[current=true]:ring-2 aria-[current=true]:ring-[#FFC507] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:p-4'}>
              <span className="flex items-center justify-between gap-2">
                <strong className="min-w-0 break-words">{a.customerName || 'Müşteri #' + a.id}</strong>
                <b className="shrink-0 text-brand-500">{money(a.offerPrice)}</b>
              </span>
              <span className="block text-sm lg:text-base">{a.primary ? a.primary.date.split('-').reverse().join('.') + ' · ' + a.primary.timeSlot
                : new Date(a.offerMatchedAt!).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}</span>
              <span className="block text-sm lg:text-base text-th-fg-muted">{[a.offerDetails?.vehicle?.brand || a.vehicleBrand, a.offerDetails?.vehicle?.model || a.vehicleModel].filter(Boolean).join(' ')}</span>
            </button>
          </li>)}
        </ul>
        <div aria-label="Seçili teklif" className="lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto">
          {offerCards([chosenOffer], true)}
        </div>
        </div> : <div className='grid gap-4 md:grid-cols-2 md:items-start'>{offerCards(offers, false)}</div>}
      </> : listEmpty ? <>{statusLine}{emptyList}</> : split
        ? <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            {rowsColumn}
            <div aria-label="Seçili randevu" className="lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto">
              {statusLine}
              {cards}
            </div>
          </div>
        : <>{statusLine}<div className="grid gap-4 md:grid-cols-2 md:items-start">{cards}</div></>}
    </AccountPage>
  )
}

// The status boxes of the mobile customer card (CarWashMyAppointments.tsx 4505-4508, 4524-4530, 4547-4567 with the
// note of 3146-3150, 4263-4269, 4317-4332): the title in capitals, the countdown of the card and a one-line note. The
// countdown is the compact one (AppointmentCountdowns.tsx 73-77) in the minute steps of the list clock and the delay box in
// seconds (436-460, 555-575); the thresholds
// are those of the list itself (visitTiming: "Yaklaşıyor" within two hours, 2943-2947). A record transferred to a new
// visit (4407-4456) shows its box and the button that brings the new visit into view. While an issue is open the note
// ends "Sorun çözüldüyse hizmeti tamamlayabilirsiniz" (4320): the mobile card keeps its "Tamamla" there too (4338-4347).
function CustomerStatusBox({ a, status, hasIssue, now, reveal }: {
  a: Appointment; status: string; hasIssue: boolean; now: number; reveal: (id: number) => void
}) {
  const replaced = typeof a.replacedByAppointment === 'object' && a.replacedByAppointment ? a.replacedByAppointment.id : a.replacedByAppointment
  const box = (title: string, note: string, left = '', extra = '') => (
    <div style={tonStili(status)} className={'w-full rounded-xl border border-th-border/20 p-3 text-sm lg:text-base lg:p-4 max-lg:rounded-[14px] max-lg:px-[11px] max-lg:py-2.5 max-lg:text-center max-lg:text-[10.5px] max-lg:leading-[15px] ' + TON_KUTU + extra}>
      <strong className={'block font-semibold uppercase max-lg:font-extrabold ' + TON_YAZI}>{title}</strong>
      {left && <span className={'block tabular-nums max-lg:mx-auto max-lg:my-[5px] max-lg:w-fit max-lg:rounded-lg max-lg:border max-lg:px-2.5 max-lg:py-1 max-lg:text-xs max-lg:font-extrabold ' + TON_KUTU + ' ' + TON_YAZI}>{left}</span>}
      <p className="text-th-fg-sub max-lg:!text-[10.5px] max-lg:!leading-[15px]">{note}</p>
    </div>
  )
  if (typeof replaced === 'number') return (
    <div className="w-full space-y-2 rounded-xl border border-th-border/20 p-3 text-sm lg:text-base lg:p-4">
      <strong className="block font-semibold">İşlem #{replaced} numaralı randevuya aktarıldı</strong>
      <p className="text-th-fg-sub">Ücretsiz telafi hakkınızla yeni bir randevu oluşturduğunuz için bu kayıt aktarıldı. Değerlendirme yeni randevu üzerinden yapılabilir.</p>
      <button type="button" className={btn + DUGME + RENK.mavi + ' max-lg:w-full'} onClick={() => reveal(replaced)}><IonEyeOutline size={16} className="shrink-0 lg:hidden" aria-hidden />Yeni Randevuyu Görüntüle</button>
    </div>
  )
  const left = remainingLabel(visitStart(a) - now)
  // Mobile 4549-4564 (the "Yaklaşıyor" box): the countdown, then "+N dk" when a delay was reported. The "+N dk" of the date
  // line (3561-3562) is the card's own; the delay box (4675-4709) counts alone.
  const delayTag = a.delay > 0 ? `+${a.delay} dk` : ''
  const withDelay = (time: string) => [time, delayTag].filter(Boolean).join(' ')
  if (a.status === 'Beklemede') return box('TALEBİNİZ SERVİS TARAFINDAN İNCELENİYOR', 'Servis yanıt verdiğinde anlık olarak bilgilendirileceksiniz.')
  if (a.status === 'Onaylandı' && status === 'Yaklaşıyor') return box('RANDEVUNUZ YAKLAŞIYOR',
    a.delay > 0
      ? `Yeni varış planınıza göre servise bu kalan süreden ${a.delay} dakika gecikmeli ulaşmanız bekleniyor.`
      : a.attendance === 'katilacak'
        ? 'Planlanan saate göre hazırlığınızı tamamlayıp servise doğru yola çıkabilirsiniz.'
        : 'Servise zamanında ulaşmanız için bu süreyi dikkate alınız.',
    withDelay(left))
  if (a.status === 'Onaylandı' && status === 'Onaylandı') return box('RANDEVUNUZA KALAN SÜRE', 'Servise zamanında ulaşmanız için planınızı buna göre yapabilirsiniz.', left)
  // Mobile 4675-4708 (the "Gecikmeli" box): the title in capitals, the countdown badge in seconds while a phase has time
  // left (4693-4701) and the note of each phase; the thresholds and the texts are those of delayNotice (appointmentRules).
  if (a.status === 'Onaylandı' && status === 'Gecikmeli') {
    const delay = delayNotice(a, now)
    if (delay) return box(delay.title, delay.note, delayRemainingLabel(delay.remaining))
  }
  // Mobile 4363-4380 and 4460-4492: two boxes the web card did not have; phone only.
  if (a.status === 'Tamamlandı') return box('Randevunuz başarıyla tamamlandı', 'Deneyiminizi değerlendirerek puan kazanabilir ve yeniden randevu alabilirsiniz.', '', ' lg:hidden')
  if (a.status === 'İşlem Başladı') {
    const ready = autoReadyAt(a)
    return box('Servis aracınızın işlemine başladı', ready ? 'Tahmini tamamlanmaya kalan süre.' : '', ready ? remainingLabel(ready - now) : '', ' lg:hidden')
  }
  if (a.completedByUser) return null
  if (a.status === 'Araç Hazır') return box('ARACINIZ HAZIR, TESLİM ALMANIZ BEKLENİYOR', 'Otomatik tamamlanma süresi dolmadan durumunuzu bildiriniz.', remainingLabel(completionDeadlineMs(a) - now))
  if (a.status === 'Tamamlama Bekleniyor') return hasIssue
    ? box('SORUN İNCELENİYOR', 'Bildirdiğiniz sorun inceleniyor; otomatik tamamlama durduruldu. Sorun çözüldüyse hizmeti tamamlayabilirsiniz.')
    : box('KARARINIZ BEKLENİYOR', 'Hizmeti onaylayabilir veya sorun bildirimi açabilirsiniz. Süre dolarsa sistem otomatik tamamlar.', remainingLabel(completionDeadlineMs({ ...a, completedByService: true }) - now))
  return null
}

// Mobile reference: FreeRebookCountdown in components/appointments/DetailCountdowns.tsx.
// Note box for telafi situations; one timeout at the deadline hides it while the page stays open.
function TelafiNotice({ title, text, kind, valid, until }: {
  title: string; text: string; kind?: 'refund' | 'same_service' | 'right' | null; valid?: boolean | null; until?: number | null
}) {
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    if (!valid || kind === 'refund' || !until) return
    const left = until - Date.now()
    if (left <= 0) return
    const timer = setTimeout(() => setExpired(true), Math.min(left + 50, 2147483647))
    return () => clearTimeout(timer)
  }, [valid, kind, until])
  if (!valid) return null
  if (kind !== 'refund' && until && (expired || until <= Date.now())) return null
  return (
    <div className="rounded-xl border border-amber-400/40 p-3 lg:p-4">
      <strong>{title}</strong>
      <p className="text-sm lg:text-base">{text}</p>
    </div>
  )
}

function RebookCountdown({ until, all }: { until: number; all: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const left = Math.floor((until - now) / 1000)
  if (!until || left <= 0) return null
  const part = (n: number) => String(n).padStart(2, '0')
  return (
    <div role="timer" className="flex items-center justify-between gap-3 rounded-xl border border-red-400/40 p-3 lg:p-4">
      <div>
        <strong className="text-red-500">Ücretsiz yenileme hakkı</strong>
        <p className="text-sm lg:text-base">
          {all
            ? 'Bu süre içinde kredinizi dilediğiniz serviste kullanabilirsiniz.'
            : 'Bu süre içinde aynı servisten ücretsiz randevu alabilirsiniz.'}
        </p>
      </div>
      <b className="tabular-nums text-red-500">
        {part(Math.floor(left / 3600))}:{part(Math.floor((left % 3600) / 60))}:{part(left % 60)}
      </b>
    </div>
  )
}


function AppointmentDetail({open, id, close, children}: {
  open: boolean; id: number; close: () => void; children: React.ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const node = dialog.current, content = holder.current
    const place = slot.current
    if (!node || !content) return
    if (!open) return
    node.showModal()
    // The card is moved, not re-rendered under another parent: its form state survives the open/close.
    node.append(content)
    return () => {
      node.close()
      place?.after(content)
      document.getElementById('appointment-' + id)?.focus({preventScroll:true})
    }
  }, [open, id])
  return (
    <>
      <span ref={slot} hidden />
      <div ref={holder}>{children}</div>
      <dialog ref={dialog} aria-label={'Randevu detayı #' + id}
        className="m-auto max-h-[85dvh] w-[94vw] max-w-xl rounded-2xl bg-th-bg text-th-fg backdrop:bg-black/50"
        onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
        <header className="flex items-center justify-between px-4 py-2">
          <h2 className="font-semibold">Randevu detayı #{id}</h2>
          <button type="button" className="min-h-11 lg:min-h-12 underline" onClick={close}>Kapat</button>
        </header>
      </dialog>
    </>
  )
}


function slotLabel(slot: ProposalSlot) {
  return slot.date.slice(0,10).split('-').reverse().join('.') + ' · ' + slot.timeSlot
}

function DateChoices({visit,busy,hours,onSelect}: {
  visit: Appointment
  busy: boolean
  hours: ProposalHours | null | undefined
  onSelect: (slot: ProposalSlot, custom: boolean, index: number) => void
}) {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [warning, warn] = useState('')
  const remaining = Math.max(0, MAX_DATE_PROPOSALS - (visit.proposals || 0))
  const slots = visit.slots || []
  const days = proposalDays(hours ?? null)
  const times = proposalTimes(date, visit.duration, hours ?? null)
  return <details className="w-full space-y-3">
    <summary className={'cursor-pointer py-3 font-semibold' + OZET + RENK.mavi}>
      <IonCalendarOutline size={16} className="shrink-0 lg:hidden" aria-hidden />{visit.status === 'Tarih Belirlendi' ? 'Öneriyi Değiştir' : slots.length > 1 ? 'Tarih Seç / Farklı Tarih Öner' : 'Farklı Tarih Öner'}
    </summary>
    {/* Mobile DateSelectionModal.tsx 109-110: the title and the sentence of the customer's dates; 225 "Müşterinin tarihlerine dön". */}
    {slots.length > 0 && <p className="text-sm lg:text-base">Müşterinin Tarihleri · Birini seçerseniz randevu hemen onaylanır</p>}
    {slots.map((slot,i) => <button type="button" key={slot.date+slot.timeSlot} className={btn+' w-full'} disabled={busy}
      onClick={()=>onSelect(slot,false,i)}>
      {i ? 'Alternatif '+i : 'Tercih'} · {slotLabel(slot)}
    </button>)}
    {remaining === 0 ? <p>Öneri hakkı doldu (3/3)</p> : hours === undefined ? <p><Loader size="small" label="Çalışma saatleri yükleniyor…" /></p> :
      <form className="space-y-2" onSubmit={event=>{
        event.preventDefault()
        if (!proposalTimes(date,visit.duration,hours).includes(time)) {
          setTime('')
          warn('Bu saat artık uygun değil. Lütfen yeni bir saat seçin.')
          return
        }
        onSelect({date,timeSlot:time},true,0)
      }}>
        <p>Farklı Tarih Öner · Müşteri onaylarsa randevu kesinleşir · kalan öneri hakkı {remaining}</p>
        <select className={field + ' lg:min-h-12 lg:text-base'} aria-label="Önerilen tarih" required value={date}
          onChange={event=>{setDate(event.target.value);setTime('');warn('')}}>
          <option value="">Tarih seçin</option>
          {days.map(d=><option key={d.date} value={d.date} disabled={d.closed}>
            {d.date.split('-').reverse().join('.')}{d.closed?' · Kapalı':''}
          </option>)}
        </select>
        {/* DateSelectionModal.tsx 208: the sentence of the empty hour list before a day is chosen. */}
        {!date && <p className="text-sm lg:text-base">Önce bir gün seçin</p>}
        <select className={field + ' lg:min-h-12 lg:text-base'} aria-label="Önerilen saat" required disabled={!date} value={time}
          onChange={event=>{setTime(event.target.value);warn('')}}>
          <option value="">Saat seçin</option>
          {times.map(t=><option key={t} value={t}>{t}</option>)}
        </select>
        {date && !times.length && <p>Bu gün için uygun saat yok</p>}
        {warning && <p role="alert">{warning}</p>}
        <button className={btn} disabled={busy || !times.includes(time)}>Tarihi Öner</button>
      </form>}
  </details>
}
