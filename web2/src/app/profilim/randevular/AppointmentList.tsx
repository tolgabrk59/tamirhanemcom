'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { datePayload, proposalDays, proposalTimes, type ProposalHours, type ProposalSlot } from '@/lib/appointmentRules'
import {
  SERVICE_CANCEL_REASONS, USER_CANCEL_REASONS, NO_SHOW_REASONS, START_DURATIONS, ISSUE_MIN_LENGTH, MAX_DATE_PROPOSALS,
  cancelPolicy, canCustomerCancel, canServiceCancel, canStart, visitTiming, nextVisitChange, refundBand, canStillSubmit, slotRange,
} from '@/lib/appointmentRules'
import Link from 'next/link'
import OfferInfo from '../teklifler/OfferInfo'
import { useOfferHistory } from '../teklifler/useOfferHistory'
import type { OfferDetails } from '@/lib/pastOffer'
import { deliveryView, noShowConfirmation } from '@/lib/noShowVisibility'
import { inVisitHistory, pastServiceOffers, customerFilters, ownerFilters, matchesVisitFilter, visitPriority } from '@/lib/panelRules'
import { appointmentRefresh } from '@/lib/appointmentEvents'
import { CalendarDays, RefreshCw } from 'lucide-react'
import AccountPage from '@/components/account/AccountPage'
import { api, login, token, useAccount, mobileButton as btn, field, panel } from '@/lib/mobil'
import { ownerReviewChecks } from '@/lib/review-checks'
import RatingDialog from './RatingDialog'
import {receivedRatings} from '@/lib/review-checks'
import CustomerTrust from './CustomerTrust'
import {loadTrust, type Trust} from './TrustBadge'
import { PaymentRow, PaymentStrip, primePayments } from './PaymentStatus'
import { autoReadyAt, extensionPlan, delayReportAt, primeIds, ownerCardPrice, money, type OwnerPriceFields } from '@/lib/paymentStatus'
export type Appointment = OwnerPriceFields & {
  panelSlot?: ProposalSlot | null
  preferredDateTime?: string | null
  processStartedAt?: string | null
  autoCompletedAt?: string | null
  primary?: ProposalSlot | null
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
  delayReportedAt?: string|null; claimed?: boolean; isTelafi?: boolean; slots?: {date:string;timeSlot:string}[]; proposals?: number
  percent: number
  id: number
  status: string
  appointmentDate: string
  timeSlot: string
  serviceId: number
  serviceName: string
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
}
function appointmentConfirmation(
  appointment: Pick<Appointment, 'id' | 'isTelafi' | 'sameServiceOnly'>,
  owner: boolean,
  action: string,
  title: string,
) {
  const heading = title + ' • Randevu #' + appointment.id
  const question = 'İşlemi onaylıyor musunuz?'
  if (!owner || !appointment.isTelafi || (action !== 'reject' && action !== 'service-cancel')) {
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
}

type Technician = { id: number; name: string; expertise?: string }
type AssignmentData = { scope: string; team: Technician[]; assigned: Record<number, Technician> }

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
    <details ref={menu} className="min-w-0 break-words rounded-xl border border-th-border/30 p-3" onToggle={e => {
      if (!e.currentTarget.open) setError('')
    }}>
      <summary className="cursor-pointer font-semibold">Personel · {displayed?.name || 'Ata'}</summary>
      <div className="mt-3 space-y-2">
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
          <Link className={team.length ? 'underline' : btn} href="/isletmem?bolum=ayarlar#personel">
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
    <summary className="cursor-pointer p-3">Süre uzat</summary>
    <form className="space-y-3 p-2" onSubmit={event=>{event.preventDefault();if(!busy && plan.valid)submit(extra)}}>
      <div className="flex flex-wrap gap-2">
        {[15,30,45,60].map(n=><button type="button" key={n} disabled={busy || n>plan.max} aria-pressed={extra===n}
          className="min-h-11 rounded-xl border px-3 aria-pressed:bg-amber-300 aria-pressed:text-black disabled:opacity-40"
          onClick={()=>setValue(String(n))}>+{n} dk</button>)}
      </div>
      <label className="block">Ek süre (dakika)
        <input type="number" min={5} max={plan.max} required disabled={busy} className={field}
          value={value} onChange={event=>setValue(event.target.value)}/>
      </label>
      <p role="status">Tahmini bitiş {clock(plan.end)}{plan.next!==null && ' → '+clock(plan.next)}</p>
      <p className="text-sm">{plan.max<5?'Toplam süre 8 saati geçemez. İşlem bitince Araç hazır düğmesini kullanın.':
        !plan.valid?`5 ile ${plan.max} dakika arasında tam sayı girin. Toplam süre 8 saati geçemez.`:'Yeni bitiş saati müşteriye bildirilecek.'}</p>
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
    <details ref={details} onToggle={event => {
      if (event.currentTarget.open) return
      setDescription('')
      setCategory('service_quality')
      setOffPlatform(false)
    }}>
      <summary className="cursor-pointer p-3">Sorun bildir</summary>
      <p className="p-2 text-sm">Bildiriminiz risk inceleme ekibine iletilir. {leadGen?'Otomatik tamamlama':'Hakediş ve otomatik tamamlama'} inceleme sonuçlanana kadar durdurulur.</p>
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
                  className={'min-h-11 rounded-xl border px-3 py-2 text-sm ' + (active
                    ? 'border-brand-500 bg-brand-500/10 font-semibold'
                    : 'border-th-border/20')}
                  onClick={() => { setCategory(key); setOffPlatform(false) }}>
                  {label}
                </button>
              )
            })}
          </div>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="offPlatform" checked={offPlatform}
              onChange={event => setOffPlatform(event.target.checked)} />
            Servis uygulama dışı / nakit ödeme önerdi
          </label>
          {offPlatform && <p className="text-sm">Bu bilgi uyum incelemesi için ayrıca işaretlenir.</p>}
          <label className="block">Sorunu açıklayın
            <textarea name="description" required minLength={ISSUE_MIN_LENGTH} maxLength={ISSUE_MAX_LENGTH}
              className={field} rows={5} value={description} onChange={event => setDescription(event.target.value)} />
          </label>
          <div className="flex justify-between text-xs text-th-fg-sub">
            <span>En az {ISSUE_MIN_LENGTH} karakter</span>
            <span>{description.length}/{ISSUE_MAX_LENGTH}</span>
          </div>
        </fieldset>
        <button className={btn} disabled={!ready}>Bildirimi gönder</button>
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

export default function AppointmentList({ session, embedded }: Props) {
  const { account, error, setSelected } = session
  const owner = account?.service
  const hasOffers = !!owner?.service_type && owner.service_type !== 'car_wash'
  const panelRows = embedded?.rows
  const refreshPanel = embedded?.refresh
  const [pendingReview, setPendingReview] = useState<Appointment | null>(null)
  const [rows, set] = useState<Appointment[]>([]),
    [busy, working] = useState(false),
    [msg, notice] = useState(''),
    [tab, select] = useState('Aktif'),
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
    const r = panelRows ? { data: panelRows } : await api('/api/user/appointments?history=1'+(owner?'&serviceId='+owner.id:''))
    if(current!==generation.current)return
    setLoadedScope(scope)
    set(r.data.filter((a: Appointment) => !owner || a.serviceId === owner.id))
    void primePayments(primeIds(r.data.filter((a: Appointment) => !owner || a.serviceId === owner.id), !!owner), owner ? undefined : 'musteri')
    const completed=panelRows ? [] : r.data.filter((a:Appointment)=>!a.noShowMarked&&a.status==='Tamamland\u0131'&&(!owner||a.serviceId===owner.id)) as Appointment[]
    setReviewable({})
    setGiven({})
    setReceived({})
    if(owner){
      const ids = r.data.filter((a:Appointment)=>a.serviceId===owner.id&&!a.hiddenByService).map((a:Appointment)=>a.mine)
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
      const ratings=await api('/api/user/ratings?scope=appointments')
      if(current!==generation.current)return
      setGiven(Object.fromEntries(ratings.data.filter((v:{rating:number})=>v.rating>0).map((v:{appointmentId:number;rating:number})=>[v.appointmentId,v.rating])))
      const rated=new Set(ratings.data.map((v:{appointmentId:number})=>v.appointmentId))
      setReviewable(Object.fromEntries(completed.map(a=>[a.id,!rated.has(a.id)])))
    }
  }, [owner, account, scope, panelRows])
  const reload = refreshPanel ?? load
  const [requestedScope, requestRefresh] = useState('')
  useEffect(() => {
    if (!scope) return
    const request = () => requestRefresh(scope)
    window.addEventListener(appointmentRefresh, request)
    return () => window.removeEventListener(appointmentRefresh, request)
  }, [scope])
  // Coalesce incoming changes while a confirmation or a previous read is in flight.
  useEffect(() => {
    if (!requestedScope || busy || historyActions.busy) return
    requestRefresh('')
    if (requestedScope !== scope) return
    working(true)
    const refresh = reload()
    const current = generation.current
    refresh.catch(e => {
      if (current === generation.current) notice(e.message)
    }).finally(() => {
      if (current === generation.current) working(false)
    })
  }, [busy, requestedScope, scope, reload, historyActions.busy])
  useEffect(() => {
    if (panelRows) return
    const syncHistory = () => {
      if (location.hash === '#gecmis') {
        select('Geçmiş')
        setPast('hepsi')
      } else if (location.hash === '#teklifler') select(hasOffers ? offerTab : 'Aktif')
      else if (!location.hash) select('Aktif')
    }
    syncHistory()
    window.addEventListener('hashchange', syncHistory)
    return () => window.removeEventListener('hashchange', syncHistory)
  }, [panelRows, scope, hasOffers])
  const [detailId, setDetailId] = useState<number | null>(null)
  const actionLock=useRef<symbol|null>(null)
  const [pendingAction,setPendingAction]=useState('')
  const [issueTarget,setIssueTarget]=useState('')
  useEffect(()=>{setIssueTarget('');notice('')},[scope])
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
    const timer = setInterval(() => refreshClock(value => value + 1), 60000)
    return () => clearInterval(timer)
  }, [panelRows])
  const [, refreshClock] = useState(0)
  const now = Date.now()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    function schedule() {
      clearTimeout(timer)
      const current = Date.now()
      const next = nextVisitChange(rows, current)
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
    const param = url.searchParams.get('appointmentId')
    if (!param) return
    const id = Number(param)
    const target = rows.find(row => row.id === id && !(owner ? row.hiddenByService : row.hiddenByUser))
    const card = document.getElementById('appointment-' + id)
    if (target && !card && tab !== 'Tümü') {
      select('Tümü')
      return
    }
    url.searchParams.delete('appointmentId')
    url.searchParams.delete('openAt')
    history.replaceState(null, '', url.pathname + url.search + url.hash)
    if (!target || !card) return
    card.scrollIntoView({block:'center'})
    card.focus({preventScroll:true})
    setDetailId(id)
  }, [scope, loadedScope, rows, tab, owner, panelRows])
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
  const listed = tab === 'Geçmiş'
    ? accessible.filter(a => inVisitHistory(a, now)).sort((a, b) =>
      Date.parse(b.panelSlot?.date || b.createdAt || '') - Date.parse(a.panelSlot?.date || a.createdAt || ''))
    : (tab === 'Tümü' ? accessible : current.filter(a =>
      tab === 'Aktif' ? !terminal.includes(a.status) : matchesVisitFilter(a, tab, instant)))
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
    : showingOffers ? [] : tab !== 'Geçmiş' ? listed : listed.filter((a) => (past === 'tamam' ? finished(a) : past === 'puan' ? unrated(a) : past === 'iptal' ? !finished(a) : true))
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
  const monthOf = (a: Appointment) => {
    const d = String(a.panelSlot?.date || a.appointmentDate || a.createdAt || '').slice(0, 7)
    return /^\d{4}-\d{2}$/.test(d) ? MONTHS[Number(d.slice(5)) - 1] + ' ' + d.slice(0, 4) : ''
  }
  const offers = showingOffers && owner
    ? pastServiceOffers(loadedScope === scope ? rows : [], owner.id, now) : null
  function hideOffers(ids: number[]) {
    void historyActions.hide(ids, removed => {
      set(previous => previous.filter(row => !removed.has(row.id)))
    })
  }
  const cards = (
    <>
      <p role="status" className="sticky top-16 bg-th-bg z-10">
        {busy ? 'Güncelleniyor…' : msg || (!embedded && !visible.length ? 'Bu bölümde randevu yok.' : '')}
      </p>
      {visible.map((row, index) => {
        // Embedded cards read the parent snapshot until it is replaced by the next GET.
        const a = row === pendingReview ? { ...row, review: true } : row
        const month = tab === 'Geçmiş' && monthOf(a) !== (index ? monthOf(visible[index - 1]) : '') ? monthOf(a) : ''
        const s = a.status,
          done = terminal.includes(s),
          approved = s === 'Onaylandı'
        const payout = owner ? ownerCardPrice(a) : null
        const timing = visitTiming(a, now)
        const { minutes, approaching, noShow, delayLabel } = timing
        const delivery = deliveryView(a, !!owner, minutes)
        const displayStatus = !owner && approved
          ? approaching ? 'Yaklaşıyor' : minutes <= 0 ? (a.delay && !a.delivered ? 'Gecikmeli' : 'İşlem Bekliyor') : s
          : s
        const card = a.paymentMethod === 'card'
        const hasIssue=!!a.issue && a.issue!=='none'
        const receiveFirst=!owner && s==='Araç Hazır' && !a.received
        async function act(key: string, title: string, body: object = {}, chosen?: { date: string; timeSlot: string }, afterReceipt?: 'complete'|'issue') {
          if (busy || actionLock.current) return
          const requestGeneration = generation.current
          const requestToken = token()
          const isCurrent = () => generation.current === requestGeneration && token() === requestToken
          if (!requestToken) return
          const prompt = key === 'no-show' && owner
            ? noShowConfirmation(a, a.id)
            : appointmentConfirmation(a, !!owner, key, title)
          const direct=owner && s==='Beklemede' && key==='accept' && !a.primary
          if ((!direct && !confirm(prompt)) || !isCurrent()) return
          let pausedTimer=''
          if(owner && s==='İşlem Başladı' && (key==='extend-duration'||key==='update-progress')){
            const at=autoReadyAt(a)
            const timerKey=[scope,a.id,s,at].join('/')
            if(autoUpdating.current.has(timerKey)){
              notice('Araç hazır bilgisi güncelleniyor. Lütfen bekleyin.')
              return
            }
            if(key==='extend-duration' && !extensionPlan(a,Number((body as {extraMinutes?:number}).extraMinutes),Date.now())?.valid){
              notice('Ek süre geçersiz. Toplam süre 8 saati geçemez.')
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
            let message = r.message || String(r.data?.message || '') || 'İşlem kaydedildi.'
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
                    message=result.message || 'Randevu tamamlandı.'
                  }catch{
                    if(!isCurrent())return
                    message='Teslim kaydedildi. Tamamlama doğrulanamadı. Güncel durumu kontrol edin.'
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
                } catch {
                  message = 'Müşteri bilgilendirildi, ancak saat kapatılamadı. Kapalı Saatler ekranından yeniden deneyebilirsiniz.'
                }
            }
            if (!isCurrent()) return
            notice(message)
            window.dispatchEvent(new Event('th-booking'))
            await reload()
          } catch (e) {
            if (isCurrent()) {
              notice((e as Error).message)
              if(pausedTimer){
                // Resume only after checking whether the server applied the write.
                try {
                  await reload()
                } catch {
                  notice('Güncel süre alınamadı. Otomatik geçiş durduruldu. Sayfayı yenileyin.')
                }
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
        function button(key: string, title: string, body?: object, chosen?: ProposalSlot) {
          const transition=key==='accept'||key==='matchDate'||key==='reject'
          const pending=busy && pendingAction===a.id+'/'+(chosen?'Randevuyu Onayla · '+slotLabel(chosen):title)
          const tone=key==='reject'?'!bg-red-100 !text-red-800':'!bg-green-100 !text-green-800'
          return (
            <button key={title} className={transition?btn+' gap-2 '+tone:btn} disabled={busy} aria-busy={pending}
              onClick={() => act(key, chosen?'Randevuyu Onayla · '+slotLabel(chosen):title, body, chosen)}>
              {pending && <RefreshCw aria-hidden="true" className="size-4 animate-spin"/>}
              {title}
            </button>
          )
        }
        return (
          <div key={a.id} className="space-y-4">
          {month && <h2 className="pt-2 text-sm font-bold text-th-fg-sub">{month}</h2>}
          <AppointmentDetail open={detailId === a.id} id={a.id} close={() => setDetailId(null)}>
          <article id={'appointment-'+a.id} tabIndex={-1} className={panel+' focus:ring-2 focus:ring-brand-500'}>
            {detailId===a.id && <p role="status">{busy?'Güncelleniyor…':msg}</p>}
            <div className="flex justify-between gap-2">
              <strong>{a.serviceName || 'Randevu #' + a.id}</strong>
              {embedded && detailId !== a.id && (
                <button type="button" className="underline min-h-11" onClick={() => setDetailId(a.id)}>Detay</button>
              )}
              <b className="text-brand-500">{delivery.status || displayStatus}</b>
            </div>
            {owner && <CustomerTrust key={owner.id+"-"+a.mine} service={owner.id} name={a.customerName} profile={profiles[a.mine]} />}
            <p>
              {a.appointmentDate?.slice(0, 10).split('-').reverse().join('.')} · {a.timeSlot} ·{' '}
              {a.vehicleBrand} {a.vehicleModel} {a.vehiclePlate}
            </p>
            <p>
              {a.services.join(' • ')}{' '}
              {!owner && a.price > 0 && <strong>{a.price.toLocaleString('tr-TR')} ₺</strong>} {labels[a.paid]}{' '}
              {labels[a.refund]}
            </p>
            {payout && <p className="flex flex-wrap items-center gap-2 text-sm">
              {payout.label}
              {payout.free && <span className="rounded-lg bg-sky-500/10 px-2 py-1 text-xs">AKTARILAN</span>}
              <strong className={'ml-auto tabular-nums ' + (payout.cancelled ? 'text-th-fg-muted line-through' : '')}>
                {payout.free ? 'Ücretsiz' : money(payout.net)}
              </strong>
            </p>}
            {owner && roster && (roster.assigned[a.id] || (s !== 'İptal' && s !== 'Reddedildi')) && (
              <AssignmentPicker key={scope} team={roster.team} selected={roster.assigned[a.id]} busy={busy}
                save={person => saveAssignment(a.id, person)} />
            )}
            {owner ? <PaymentRow a={a} /> : <PaymentStrip a={a} band={approved ? refundBand(minutes) : ''} />}
            {!owner && !!a.pastnote && <p className="rounded-xl border border-th-border/30 p-3 text-sm">{a.pastnote}</p>}
            {!owner && a.telafiNote && (
              <div className="rounded-xl border border-amber-400/40 p-3">
                <strong>{a.telafiNote.title}</strong>
                <p className="text-sm">{a.telafiNote.text}</p>
              </div>
            )}
            {!owner && !!a.telafi && !['completed', 'requested'].includes(a.refund) && (
              <RebookCountdown until={a.telafi.deadline} all={a.telafi.all} />
            )}
            {a.review && (
              <p role="status" className="text-sm font-semibold">
                {owner
                  ? 'Teslim anlaşmazlığı inceleniyor. Karar size bildirilecek. Araç sizdeyse işlemi başlatabilirsiniz.'
                  : 'Servis aracın teslim edilmediğini bildirdi. Ekibimiz sizi arayıp durumu doğrulayacak.'}
              </p>
            )}
            {!owner && delivery.contact && (
              <div className="flex flex-wrap gap-2">
                <a className={btn} href={'tel:+' + delivery.contact}>Servisi Ara</a>
                <a className={btn} href={'https://wa.me/' + delivery.contact + '?text=' + encodeURIComponent('Merhaba, aracımı teslim ettim ancak işlem henüz başlatılmadı.')} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              </div>
            )}
            {!a.review && (a.delay > 0 ? (
              <p>{!owner && approved && !a.delivered && delayLabel ? delayLabel : a.delay + ' dk gecikme bildirildi'}</p>
            ) : (
              a.attendance === 'katilacak' && <p>Katılım onaylandı</p>
            ))}
            <div className="flex flex-wrap gap-2">
              {owner && s === 'Beklemede' && (
                a.primary ? button('matchDate','Onayla',datePayload(a.primary,false),a.primary) : button('accept','Onayla')
              )}
              {owner && s === 'Beklemede' && button('reject','Reddet')}
              {s === 'Tarih Belirlendi' && <div className="w-full rounded-xl border border-th-border/20 p-3">
                <strong>{owner ? 'Öneriniz' : 'Servisin önerisi'} · {slotLabel({date:a.appointmentDate,timeSlot:a.timeSlot})}</strong>
                {owner ? <p>Müşterinin onayı bekleniyor. Öneri hakkı: {a.proposals || 0}/{MAX_DATE_PROPOSALS}.</p>
                  : (a.slots || []).map((slot,i) => <p key={i}>{i ? 'Alternatif ' + i : 'Tercihiniz'} · {slotLabel(slot)}</p>)}
              </div>}
              {/* Mobile list card: the customer's own choices stay visible while the request is pending. */}
              {!owner && s === 'Beklemede' && (a.slots || []).length > 1 && <div className="w-full rounded-xl border border-th-border/20 p-3">
                {(a.slots || []).map((slot,i) => <p key={i}>{i ? 'Alternatif ' + i : 'Tercihiniz'} · {slotLabel(slot)}</p>)}
              </div>}
              {!owner && s === 'Tarih Belirlendi' && <>
                {button('accept','Onayla')}
                <details>
                  <summary className="cursor-pointer p-3">Reddet</summary>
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
                <summary className="cursor-pointer py-3 font-semibold">Aracımı teslim aldım</summary>
                <p className="text-sm">Seçiminizle birlikte aracı teslim aldığınız kaydedilir.</p>
                <div className="flex flex-wrap gap-2">
                  {!hasIssue && !a.completedByUser && <button type="button" className={btn} disabled={busy}
                    onClick={()=>act('vehicle-received','Aracı teslim aldım ve hizmeti onaylıyorum',{},undefined,'complete')}>Tamamla</button>}
                  {delivery.showIssue && !hasIssue && <button type="button" className={btn} disabled={busy}
                    onClick={()=>act('vehicle-received','Teslimi kaydet ve sorun bildirim formunu aç',{},undefined,'issue')}>Sorun bildir</button>}
                  {button('vehicle-received','Daha sonra karar vereceğim')}
                </div>
                <p className="text-sm">Daha sonra karar verirseniz 24 saat içinde işlem yapmadığınızda randevu otomatik tamamlanır.</p>
              </details>}
              {owner && approved && !a.completedByService && canStart(minutes) && (
                <details>
                  <summary className="cursor-pointer p-3">İşleme başla</summary>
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
                    <input name="minutes" type="number" min={5} max={480} required placeholder="Özel süre (5–480 dk)" className={field} />
                    <button className={btn} disabled={busy}>Bu süreyle başlat</button>
                  </form>
                </details>
              )}
              {owner && approved && !a.completedByService && !canStart(minutes) && <p className="text-sm">İşlem, randevu saatine 15 dakika kala başlatılabilir.</p>}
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
                    <details>
                      <summary className="cursor-pointer p-3">Gecikeceğim</summary>
                      {[15, 30, 45, 60].map((n) =>
                        button('report-delay', n + ' dk', { gecikme_suresi_dk: n }),
                      )}
                    </details>
                  )}
                  {timing.canDecline && (
                    <details>
                      <summary className="cursor-pointer p-3">Katılamayacağım · İptal ve telafi</summary>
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
                        <select name="reason" required defaultValue="" className={field}>
                          <option value="" disabled>Sebep seçin</option>
                          {NO_SHOW_REASONS.map((x) => (
                            <option key={x.key} value={x.key}>{x.label}</option>
                          ))}
                        </select>
                        <input name="custom" maxLength={200} placeholder="Diğer ise açıklayın" className={field} />
                        <button className={btn} disabled={busy}>Bildir</button>
                      </form>
                    </details>
                  )}
                  {minutes < -30 && !a.delay && <p>İşlem başlatma süresi doldu</p>}
                  {minutes <= 0 && button('vehicle-delivered', 'Aracımı Teslim Ettim')}
                </>
              )}
              {delivery.showProgress && !a.reported &&
                button('customer-report-progress', 'Aracım işlemde')}
              {owner && approved && a.claimed && !a.review && (
                <div className="w-full space-y-2">
                  <p role="status">Müşteri aracı teslim ettiğini bildirdi. Araç sizdeyse işlemi başlatın.</p>
                  {delivery.contact && <a className={btn} href={'tel:+' + delivery.contact}>Müşteriyi Ara</a>}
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
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="contacted" disabled={busy} />
                      Müşteriyle görüştüm
                    </label>
                  )}
                  <button type="submit" className={btn} disabled={busy}>
                    {a.claimed ? 'Teslim anlaşmazlığını bildir' : 'Kullanıcı gelmedi'}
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
                )}
              {!owner &&
                !!a.telafi && a.telafi.deadline > now &&
                !['completed', 'requested'].includes(a.refund) && (
                  <>
                    <Link className={btn} href={a.telafi.source === 'servis_iptal'
                      ? '/randevu?telafi=' + a.id
                      : '/randevu?serviceId=' + a.serviceId + '&telafi=' + a.id}>
                      Ücretsiz Yeniden Randevu Al
                    </Link>
                    {a.telafi.all && a.telafi.source !== 'servis_iptal' && (
                      <Link className={btn} href={'/randevu?telafi=' + a.id}>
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
              {!owner && !receiveFirst && !hasIssue && !a.completedByUser &&
                ['Araç Hazır','Tamamlama Bekleniyor'].includes(s) && button('confirm-completion','Tamamla')}
              {delivery.showIssue && !receiveFirst &&
                [
                  'Onaylandı',
                  'İşlem Başladı',
                  'Araç Hazır',
                  'Tamamlama Bekleniyor',
                  'Tamamlandı',
                ].includes(s) &&
                (!a.issue || a.issue === 'none') && (
                  <IssueReport key={scope + '/' + a.id} busy={busy} leadGen={a.leadGen} initiallyOpen={issueTarget===scope+'/'+a.id}
                    submit={body => act('report-issue', 'Sorun bildir', body)} />
                )}
              {(owner ? canServiceCancel(s, minutes) : canCustomerCancel(s, minutes)) &&
                !a.delivered &&
                !a.received &&
                (() => {
                  const policy = cancelPolicy(s, Number.isFinite(minutes) ? minutes : null)
                  const paidOnline = !owner && !a.leadGen && a.paid === 'paid' && a.price > 0 && !a.isTelafi
                  const refund = money(Math.round(a.price * policy.percent) / 100)
                  const refundChoice = card ? 'card_refund' : 'wallet_refund'
                  const reasons = owner ? SERVICE_CANCEL_REASONS : USER_CANCEL_REASONS
                  return (
                    <details>
                      <summary className="p-3 cursor-pointer text-red-500">Randevuyu iptal et</summary>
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
                          })
                        }}
                      >
                        <select name="cancelReasonKey" required defaultValue="" className={field}>
                          <option value="" disabled>İptal sebebi seçin</option>
                          {reasons.map((x) => (
                            <option key={x.key} value={x.key}>{x.label}</option>
                          ))}
                        </select>
                        <input name="custom" maxLength={200} placeholder="Diğer ise açıklayın" className={field} />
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
                          <select key={policy.percent + refundChoice} name="cancelChoice" required defaultValue="" className={field}>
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
                          İptali onayla
                        </button>
                      </form>
                    </details>
                  )
                })()}
              {owner && approved && !canServiceCancel(s, minutes) && !a.delivered && !a.received && (
                <p className="text-sm">Randevuya 30 dakikadan az kaldığı için işletme iptali kapalı.</p>
              )}
              {done && !(owner?a.archivedByService:a.archivedByUser) && button("archive","Arşivle",{scope:owner?"service":"user"})}
              {done && tab==="Geçmiş" && (owner || !finished(a) || reviewable[a.id] === false) && button("hide-history","Geçmişten kaldır",{scope:owner?"service":"user"})}
              {(done || tab === 'Geçmiş') && !owner && (
                <details>
                  <summary className="cursor-pointer p-3">{a.pastnote ? 'Notu Düzenle' : 'Not Ekle'}</summary>
                  <form
                    className="space-y-2"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      const note = String(new FormData(e.currentTarget).get('note') || '').trim()
                      if (!note) return notice('Lütfen bir not girin.')
                      working(true)
                      try {
                        await api('appointment-note/' + a.id, 'PUT', { data: { pastnote: note } })
                        set((prev) => prev.map((x) => (x.id === a.id ? { ...x, pastnote: note } : x)))
                        notice('Not kaydedildi.')
                      } catch {
                        notice('Not kaydedilemedi.')
                      } finally {
                        working(false)
                      }
                    }}
                  >
                    <textarea name="note" rows={4} maxLength={2000} defaultValue={a.pastnote || ''} placeholder="Notunuzu buraya yazın..." className={field} />
                    <button className={btn} disabled={busy}>Kaydet</button>
                  </form>
                </details>
              )}
              {s==='Tamamlandı'&&!a.noShowMarked&&<RatingDialog key={account.id+'-'+a.id+'-'+owner?.id}
                owner={!!owner} id={a.id} service={a.serviceId} user={account.id}
                name={(owner?a.customerName:a.serviceName)||''} given={given[a.id]} received={received[a.id]}
                allowed={reviewable[a.id]===true} disabled={busy}
                saved={value=>{setGiven(prev=>({...prev,[a.id]:value}));setReviewable(prev=>({...prev,[a.id]:false}));notice('Değerlendirmeniz başarıyla kaydedildi.')}} />}
              {(done || tab === 'Geçmiş') && !owner && a.serviceId && (
                <Link className={btn} href={'/randevu?serviceId=' + a.serviceId + (a.serviceKeys?.length ? '&hizmet=' + encodeURIComponent(a.serviceKeys.join(',')) : '')}
                  onClick={(e) => { if (!confirm('Yeniden Randevu\n' + (a.serviceName || 'Oto Yıkama'))) e.preventDefault() }}>
                  Tekrar Al
                </Link>
              )}
            </div>
          </article>
          </AppointmentDetail>
          </div>
        )
      })}
    </>
  )
  const refreshButton = (
    <button type="button" className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold disabled:opacity-60"
      disabled={busy || historyActions.busy} onClick={() => {
        failedReady.current.clear()
        notice('')
        window.dispatchEvent(new Event(appointmentRefresh))
      }}>
      <RefreshCw size={16} aria-hidden /> Yenile
    </button>
  )
  if (embedded) return (
    <section aria-label="Şimdi yapılacaklar" className="min-w-0 space-y-3 lg:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2">
          Şimdi yapılacaklar
          {visible.length > 0 && <span className="rounded-full bg-brand-500/15 px-3 text-sm">{visible.length}</span>}
        </h2>
        {refreshButton}
      </div>
      {!visible.length && <div className={panel}>
        <strong>Bekleyen işlem yok</strong>
        <p>Sizden işlem bekleyen randevu olduğunda burada görünür.</p>
      </div>}
      {cards}
    </section>
  )
  return (
    <AccountPage title="Randevular" subtitle={owner ? 'İşletmenizin randevuları' : 'Randevularınızı buradan yönetin'} icon={CalendarDays}
      actions={!owner ? <Link className={btn} href="/randevu">Randevu Al</Link> : undefined}>
      {owner && partial && <p role="status">Bazı müşteri puanları yüklenemedi.</p>}
      {(account.services?.length||0)>1&&<select aria-label="İşletme seç" className={field} disabled={busy} value={owner?.id} onChange={e=>{generation.current++;set([]);setAssignments(null);setSelected(Number(e.target.value))}}>{account.services?.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-th-border/15 bg-th-overlay/[0.04] p-1">
          {['Aktif', 'Geçmiş', 'Tümü', ...(hasOffers ? [offerTab] : [])].map((x) => (
            <button key={x} aria-pressed={tab === x} className={tab === x ? btn + ' rounded-xl' : 'px-4 py-2 rounded-xl text-sm font-semibold text-th-fg-sub hover:text-th-fg transition-colors'} onClick={() => select(x)}>
              {x}
            </button>
          ))}
        </div>
        {refreshButton}
      </div>
      {!showingOffers && <div className="flex flex-wrap gap-2" role="group" aria-label="Randevu durumu">
        {filters.map(label => (
          <button key={label} type="button" aria-pressed={tab === label}
            className={'rounded-full border px-3 py-2 text-sm ' + (tab === label ? 'border-brand-500 bg-brand-500/15 font-semibold' : 'border-th-border/40')}
            onClick={() => select(label)}>
            {label} ({current.filter(row => matchesVisitFilter(row, label, instant)).length})
          </button>
        ))}
      </div>}
      {tab === 'Geçmiş' && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Geçmiş filtresi">
          {pastFilters.map((f) => (
            <button key={f.key} type="button" aria-pressed={past === f.key} onClick={() => setPast(f.key)}
              className={'rounded-full border px-3 py-1 text-sm ' + (past === f.key ? 'border-[#FFC507] bg-[#FFC507]/20 font-semibold' : 'border-th-border/40')}>
              {f.label} ({f.n})
            </button>
          ))}
        </div>
      )}
      {offers ? <>
        <p role="status">{busy || historyActions.busy ? 'Güncelleniyor…' : historyActions.message || msg || (!offers.length ? 'Geçmiş servis teklifi yok.' : '')}</p>
        {offers.length > 1 && <button type="button" className="min-h-11 underline" disabled={busy || historyActions.busy}
          onClick={() => hideOffers(offers.map(a => a.id))}>Tümünü geçmişten kaldır</button>}
        {offers.map(a => <AppointmentDetail key={a.id} open={a.id === detailId} id={a.id} close={() => setDetailId(null)}>
        <article id={'appointment-' + a.id} tabIndex={-1} className={panel + ' break-words'}>
          <h2 className="font-semibold">{a.customerName || 'Müşteri'} · #{a.id}</h2>
          {a.categoryName && <p>{a.categoryName}</p>}
          <p>{[a.offerDetails?.vehicle?.brand || a.vehicleBrand, a.offerDetails?.vehicle?.model || a.vehicleModel,
            a.offerDetails?.vehicle?.year, a.offerDetails?.vehicle?.plate || a.vehiclePlate].filter(Boolean).join(' ')}</p>
          <p>{a.primary ? a.primary.date.split('-').reverse().join('.') + ' · ' + a.primary.timeSlot
            : new Date(a.offerMatchedAt!).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}</p>
          <p>Teklif Fiyatı <strong>{money(a.offerPrice)}</strong></p>
          {a.offerDetails?.total != null && <p>Tutar <strong>{money(a.offerDetails.total)}</strong></p>}
          {a.id === detailId ? <>
            <p>{a.serviceName} · {a.status}</p>
            {a.services.length > 0 && <p>{a.services.join(' · ')}</p>}
            {a.offerDetails ? <OfferInfo owner info={a.offerDetails} name={a.customerName || 'Müşteri'}
              category={a.categoryName || ''} note={a.note} /> : a.note && <p>{a.note}</p>}
            {a.pastnote && <p>{a.pastnote}</p>}
          </> : <div className="flex flex-wrap gap-3">
            <button type="button" className={btn} onClick={() => setDetailId(a.id)}>Randevu detayı</button>
            <button type="button" className="min-h-11 text-sm underline" disabled={busy || historyActions.busy}
              onClick={() => hideOffers([a.id])}>Geçmişten kaldır</button>
          </div>}
        </article>
        </AppointmentDetail>)}
      </> : cards}
    </AccountPage>
  )
}

// Mobile reference: FreeRebookCountdown in components/appointments/DetailCountdowns.tsx.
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
    <div role="timer" className="flex items-center justify-between gap-3 rounded-xl border border-red-400/40 p-3">
      <div>
        <strong className="text-red-500">Ücretsiz yenileme hakkı</strong>
        <p className="text-sm">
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
  useEffect(() => {
    if (!open || !dialog.current) return
    const node = dialog.current
    node.showModal()
    return () => {
      node.close()
      document.getElementById('appointment-' + id)?.focus({preventScroll:true})
    }
  }, [open, id])
  if (!open) return children
  return (
    <dialog ref={dialog} aria-label={'Randevu detayı #' + id}
      className="m-auto max-h-[85dvh] w-[94vw] max-w-xl rounded-2xl bg-th-bg text-th-fg backdrop:bg-black/50"
      onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
      <header className="flex items-center justify-between px-4 py-2">
        <h2 className="font-semibold">Randevu detayı #{id}</h2>
        <button type="button" className="min-h-11 underline" onClick={close}>Kapat</button>
      </header>
      {children}
    </dialog>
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
    <summary className="cursor-pointer py-3 font-semibold">
      {visit.status === 'Tarih Belirlendi' ? 'Öneriyi Değiştir' : slots.length > 1 ? 'Tarih Seç / Farklı Tarih Öner' : 'Farklı Tarih Öner'}
    </summary>
    {slots.map((slot,i) => <button type="button" key={slot.date+slot.timeSlot} className={btn+' w-full'} disabled={busy}
      onClick={()=>onSelect(slot,false,i)}>
      {i ? 'Alternatif '+i : 'Müşterinin tercihi'} · {slotLabel(slot)}
    </button>)}
    {remaining === 0 ? <p>Öneri hakkı doldu (3/3)</p> : hours === undefined ? <p>Çalışma saatleri yükleniyor…</p> :
      <form className="space-y-2" onSubmit={event=>{
        event.preventDefault()
        if (!proposalTimes(date,visit.duration,hours).includes(time)) {
          setTime('')
          warn('Bu saat artık uygun değil. Lütfen yeni bir saat seçin.')
          return
        }
        onSelect({date,timeSlot:time},true,0)
      }}>
        <p>Farklı tarih öner · Kalan öneri hakkı: {remaining}</p>
        <select className={field} aria-label="Önerilen tarih" required value={date}
          onChange={event=>{setDate(event.target.value);setTime('');warn('')}}>
          <option value="">Tarih seçin</option>
          {days.map(d=><option key={d.date} value={d.date} disabled={d.closed}>
            {d.date.split('-').reverse().join('.')}{d.closed?' · Kapalı':''}
          </option>)}
        </select>
        <select className={field} aria-label="Önerilen saat" required disabled={!date} value={time}
          onChange={event=>{setTime(event.target.value);warn('')}}>
          <option value="">Saat seçin</option>
          {times.map(t=><option key={t} value={t}>{t}</option>)}
        </select>
        {date && !times.length && <p>Bu tarihte uygun saat yok.</p>}
        {warning && <p role="alert">{warning}</p>}
        <button className={btn} disabled={busy || !times.includes(time)}>Tarihi Öner</button>
      </form>}
  </details>
}
