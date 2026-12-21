'use client'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState, useEffect, useCallback, useRef } from 'react'
import Settings from './Settings'
import BusinessRecords from './BusinessRecords'
import EarningsPending from './EarningsPending'
import { PanelExtras, SetupComplete } from './PanelExtras'
import PanelSetup from './PanelSetup'
import PanelDashboard from './PanelDashboard'
import PanelStaff, { type Person, type JobCounts } from './PanelStaff'
import PanelClosedHours from './PanelClosedHours'
import Link from 'next/link'
import { useAccount, api, field, panel, mobileButton as btn, login } from '@/lib/mobil'
import { setupMissing, unansweredCount, type Block, type Rating, type Service, type Settlement } from '@/lib/panelRules'
import type { Appointment as Row } from '../profilim/randevular/AppointmentList'
export default function Business() {
  return <Suspense fallback={<p className="p-4">Yükleniyor…</p>}><BusinessPanel /></Suspense>
}

function BusinessPanel() {
  const section = useSearchParams().get('bolum')
  const mode = section === 'ayarlar' || section === 'kazanc' ? section : 'panel'
  const session = useAccount()
  const { account, error, setSelected } = session,
    s = account?.service
  const [hoursState, setHoursState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [hoursNotice, setHoursNotice] = useState('')
  const [visitsState, setVisitsState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [service, detail] = useState<Service | null>(null),
    [people, team] = useState<Person[]>([]),
    [counts, jobs] = useState<JobCounts>({}),
    [slots, blocks] = useState<Block[]>([]),
    [rows, list] = useState<Row[]>([]),
    [settlements, ledger] = useState<Settlement[]>([]),
    [ratings, reviews] = useState<Rating[]>([]),
    [unanswered, questions] = useState<number | null>(null),
    [msg, notice] = useState(''),
    [busy, lock] = useState(false)

  const previousMode = useRef(mode)
  const generation=useRef(0)
  const flat = <T,>(v: T & { attributes?: T }) => ({ ...v, ...v.attributes })
  const refresh = useCallback(async () => {
    if (!s) return
    const current=++generation.current
    const live = () => current===generation.current
    setHoursState('loading')
    const serviceRequest = api('services/'+s.id).then((r) => {
      const data = r.data ?? r
      if (Number(data.id) !== s.id) throw new Error('İşletme bilgileri alınamadı.')
      if (live()) detail({ ...(data.attributes || data), id: s.id })
    })
    const hoursRequest = api('saat-kapatmalari/benim?service='+s.id).then((r) => {
      if (!Array.isArray(r.data)) throw new Error('Kapalı saatler alınamadı.')
      if (live()) blocks(r.data)
    })
    const results = await Promise.allSettled([
      Promise.all([serviceRequest, hoursRequest]).then(
        () => { if (live()) setHoursState('ready') },
        () => { if (live()) setHoursState('error') },
      ),
      api('technicians?service='+s.id+'&view=management').then((r) => live() && team(r.data.map(flat))),
      api('technicians/atamalar?service='+s.id).then((r) => live() && jobs(r.data?.sayilar || {})).catch(() => live() && jobs({})),
      api('/api/user/appointments?history=1&serviceId='+s.id).then((r) =>
        {
          if (!live()) return
          list(r.data.filter((v: Row) => v.serviceId === s.id))
          setVisitsState('ready')
        }, error => {
          if (live()) setVisitsState('error')
          throw error
        },
      ),
      (async () => {
        const all: Settlement[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await api('business-settlements/'+s.id+'/'+page)
          all.push(...(r.data || []).map(flat))
          if (page >= Number(r.meta?.pagination?.pageCount || 1)) break
        }
        if (live()) ledger(all)
      })(),
      api('business-reviews/'+s.id+'/1').then((r) => live() && reviews((r.data || []).map(flat))),
      api('questions/service-questions').then((r) => live() && questions(unansweredCount((r.data || []).filter((q: {service?: {id:number}}) => q.service?.id === s.id)))),
    ])
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected")
    if (live() && failures.length) notice(failures.map(r => String(r.reason?.message || r.reason)).join("; "))
  }, [s])
  useEffect(() => {
    if (mode === 'kazanc') return
    if (mode === 'panel' && previousMode.current !== mode) detail(null)
    refresh().catch((e) => notice(e.message))
    const invalidate = () => { generation.current++ }
    return invalidate
  }, [refresh, mode])
  useEffect(() => { previousMode.current = mode }, [mode])
  const reset = () => { setHoursState('loading'); setHoursNotice(''); setVisitsState('loading'); notice(''); detail(null); team([]); jobs({}); blocks([]); list([]); ledger([]); reviews([]); questions(null) }
  async function save(path: string, method: string, data?: object, form?: HTMLFormElement) {
    if (!s || busy) return false
    const hours = path.startsWith('saat-kapatmalari')
    if (hours) setHoursNotice('')
    lock(true)
    try {
      const r = await api(hours ? path+'?service='+s.id : path, method, data)
      form?.reset()
      if (hours) {
        setHoursNotice(r?.zatenKapali ? 'Zaten kapalı · Bu aralık daha önce kapatılmış.' :
          method === 'DELETE' ? 'Saat yeniden açıldı.' : 'Saat kapatıldı.')
      } else notice('Kaydedildi')
      await refresh()
      return true
    } catch (e) {
      if (hours) setHoursNotice((e as Error).message)
      else notice((e as Error).message)
      return false
    } finally {
      lock(false)
    }
  }
  const setupBlocked = !!service && setupMissing(service).length > 0
  const setupSeen = useRef<number | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  useEffect(() => {
    if (mode !== 'panel' || !service || !s || service.id !== s.id) {
      setCelebrate(false)
      return
    }
    if (setupBlocked) {
      setupSeen.current = s.id
      setCelebrate(false)
    } else if (setupSeen.current === s.id) {
      setupSeen.current = null
      setCelebrate(true)
    }
  }, [mode, service, setupBlocked, s])
  if (!s)
    return (
      <div className="p-8">
        {error || 'İşletme hesabı gerekiyor.'}{' '}
        {!account && (
          <button className={btn} onClick={login}>
            Giriş yap
          </button>
        )}
      </div>
    )
  return (
    <div data-owner-panel className="max-w-6xl mx-auto p-4 lg:py-8 space-y-5">
      <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-th-fg">{s.name}</h1>
      {(account?.services?.length||0)>1&&<select className={field} aria-label="İşletme seç" value={s.id} disabled={busy} onChange={e=>{generation.current++;reset();setSelected(Number(e.target.value))}}>{account?.services?.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-th-border/15 bg-th-overlay/[0.04] p-1">
        {Object.entries({ panel: 'Panel', kazanc: 'Kazanç', ayarlar: 'İşletmem' }).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={k === mode}
            className={k === mode ? btn + ' rounded-xl' : 'px-4 py-2 rounded-xl text-sm font-semibold text-th-fg-sub hover:text-th-fg transition-colors'}
            onClick={() => {
              history.replaceState(null,'','?bolum='+k)
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <p role="status" className="text-sm text-th-fg-sub empty:m-0">{busy ? 'Kaydediliyor…' : msg}</p>
      {mode === 'panel' && hoursState === 'error' && (
        <p role="alert">İşletme veya kapalı saat bilgileri alınamadı. <button className="underline" onClick={() => void refresh()}>Tekrar dene</button></p>
      )}
      {mode === 'panel' && !service && hoursState !== 'error' && <p>Yükleniyor…</p>}
      {mode === 'panel' && service && setupBlocked && (
        <PanelSetup key={s.id} service={service} name={s.name} onChanged={refresh} />
      )}
      {mode === 'panel' && service && service.id === s.id && account && (
        <PanelExtras key={'extras-'+s.id} service={service} userId={account.id} setup={setupBlocked} onChanged={refresh} />
      )}
      {celebrate && mode === 'panel' && !setupBlocked && service?.id === s.id && <SetupComplete name={s.name} />}
      {mode === 'panel' && service && !setupBlocked && (
        <PanelDashboard
          service={service}
          key={s.id}
          session={session}
          refresh={refresh}
          visitsState={visitsState}
          appointments={rows}
          settlements={settlements}
          ratings={ratings}
          unanswered={unanswered}
          staffCount={people.length}
          blocks={hoursState === 'ready' ? slots : []}
          hoursState={hoursState}
        />
      )}
      {mode === 'kazanc' && <EarningsView key={s.id} id={s.id} />}
      {mode === 'ayarlar' && (
        <div className="max-w-3xl space-y-5">
          <Settings key={'settings-'+s.id} id={s.id} />
          <div id="yorumlar" data-business-section tabIndex={-1} className="scroll-mt-24">
            <BusinessRecords key={s.id} accountId={account?.id} id={s.id} kind="reviews" />
          </div>
          <div id="personel" data-business-section tabIndex={-1} className="scroll-mt-24" key={'staff-'+s.id}>
            {service?.id === s.id ? (
              <PanelStaff people={people} counts={counts} busy={busy} serviceId={s.id} wash={service.service_type === 'car_wash'} onSave={save} />
            ) : hoursState === 'error' ? (
              <button className="underline" onClick={() => void refresh()}>İşletme bilgilerini yeniden yükle</button>
            ) : <p>İşletme bilgileri yükleniyor…</p>}
          </div>
          <div id="kapali" data-business-section tabIndex={-1} className="scroll-mt-24" key={'hours-'+s.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status">{hoursState === 'loading' ? 'Çalışma saatleri yükleniyor…' : hoursNotice}</p>
            <button type="button" className="underline" disabled={busy || hoursState === 'loading'} onClick={() => { setHoursNotice(''); void refresh() }}>
              Saatleri yenile
            </button>
          </div>
          {hoursState === 'error' && <p role="alert">Çalışma saatleri veya kapalı saatler alınamadı. Lütfen yeniden deneyin.</p>}
          {hoursState === 'ready' && service?.id === s.id && <PanelClosedHours
            service={service}
            blocks={slots}
            busy={busy}
            onClose={(data) => save('saat-kapatmalari', 'POST', data)}
            onOpen={(id) => save('saat-kapatmalari/' + id, 'DELETE')}
          />}
          </div>
          <div className={panel}>
            <Link className="block" href="/profilim">
              Hesap ve bildirimler
            </Link>
            <Link className="block" href="/profilim/randevular#gecmis">
              Geçmiş Randevular
            </Link>
            <Link className="block" href="/isletmem/sorular">
              Müşteri Soruları
            </Link>
            <Link href="/yardim">Yardım Merkezi</Link>
          </div>
        </div>
      )}
    </div>
  )
}


function EarningsView({ id }: { id: number }) {
  const [rows, setRows] = useState<Row[]>([])
  const [historyState, setHistoryState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [revision, setRevision] = useState(0)
  const [mode,setMode]=useState<'loading'|'enabled'|'lead_gen'|'error'>('loading')
  useEffect(()=>{
    const controller=new AbortController()
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])
    api('app-config','GET',undefined,undefined,signal).then(result=>{
      if(controller.signal.aborted)return
      const value=result?.features?.paymentMode
      setMode(value==='enabled'||value==='lead_gen'?value:'error')
    }).catch(()=>{if(!controller.signal.aborted)setMode('error')})
    return ()=>controller.abort()
  },[revision])
  const [historyRevision, setHistoryRevision] = useState(0)
  const reloadHistory = useCallback(() => setHistoryRevision(value => value + 1), [])
  const reload = useCallback(() => {
    setRevision(value => value + 1)
    reloadHistory()
  }, [reloadHistory])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const onFocus = () => {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(reload, 150)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [reload])

  useEffect(() => {
    let active = true
    setHistoryState('loading')
    api('/api/user/appointments?history=1&serviceId=' + id).then(result => {
      if (!active) return
      setRows(result.data.filter((row: Row) => row.serviceId === id))
      setHistoryState('ready')
    }).catch(() => { if (active) setHistoryState('error') })
    return () => { active = false }
  }, [id, historyRevision])

  const paid = rows.filter(row => row.status === 'Tamamlandı' && row.paid === 'paid')
  return (
    <div className={panel + ' max-w-3xl'}>
      <button type="button" className={btn} onClick={reload}>Kazançları yenile</button>
      {mode==='loading' ? <p role="status">Ödeme ayarları kontrol ediliyor…</p> :
      mode==='error' ? <p role="alert">Ödeme ayarları doğrulanamadı. Kazançları yenileyin.</p> :
      mode==='lead_gen' ? (
        <section className={panel}>
          <h2 className="font-bold">Ödeme Takibi</h2>
          <p>Komisyon ve hesaplaşma takibi şu anda kapalı. Lead-gen modda randevu başına komisyon alınmıyor — aysonu B2B mutabakat ile fatura kesilecektir.</p>
        </section>
      ) : (
        <>
          <EarningsPending id={id} revision={revision} onCompleted={reloadHistory} />
          <BusinessRecords revision={historyRevision} id={id} kind="settlements" appointments={rows} />
        </>
      )}
      <h2>Ödenmiş ve tamamlanmış randevular</h2>
      {historyState === 'error' ? <p role="alert">Randevu geçmişi alınamadı. Kazançları yenileyin.</p>
        : historyState === 'loading' ? <p role="status">Geçmiş yükleniyor…</p> : (
          <>
            <strong className="text-2xl">
              {paid.reduce((n, a) => n + a.price, 0).toLocaleString('tr-TR')} ₺ brüt
            </strong>
            <p>Komisyon ve banka mutabakatı hariç.</p>
            {paid.map(a => (
              <p key={a.id}>#{a.id} · {a.appointmentDate.slice(0, 10)} · {a.price} ₺</p>
            ))}
          </>
        )}
    </div>
  )
}
