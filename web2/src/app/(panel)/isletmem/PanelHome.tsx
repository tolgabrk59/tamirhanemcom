'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/mobil'
import { parseEarningsSummary, type EarningsSummary } from '@/lib/earningsRules'
import { setupMissing, unansweredCount, type Block, type Rating } from '@/lib/panelRules'
import type { Appointment as Row } from '../profilim/randevular/AppointmentList'
import { BusinessPage, useBusiness, useRouteData, type Loader, type LoadState } from './BusinessProvider'
import PanelDashboard from './PanelDashboard'
import { PanelExtras, SetupComplete } from './PanelExtras'
import PanelHero from './PanelHero'
import PanelSetup from './PanelSetup'
import { Loader as LoadingSpinner } from '@/components/shared/Loader'

const flat = <T,>(v: T & { attributes?: T }) => ({ ...v, ...v.attributes })
/** Returning to the tab reads the panel again, but not on every quick switch. */
const REREAD_AFTER = 5000

/** /isletmem: setup steps, or the daily dashboard once they are done. */
export default function PanelHome() {
  const { session, s, service, serviceState, busy, refresh, setupSeen } = useBusiness()
  const { account } = session
  const [closedState, setClosedState] = useState<LoadState>('loading')
  const [visitsState, setVisitsState] = useState<LoadState>('loading')
  // The last read failed; a list that was read before stays "ready".
  const [closedFailed, failClosed] = useState(false),
    [visitsFailed, failVisits] = useState(false)
  const [slots, blocks] = useState<Block[]>([]),
    [rows, list] = useState<Row[]>([]),
    // The server's earnings summary. A failed reread keeps the last one that was read; without one the
    // amounts are 0 as on mobile (ServisPaneli.tsx:302-307, 392-394: a reply that is not ok changes nothing, no notice).
    [summary, earned] = useState<EarningsSummary | null>(null),
    [summaryFailed, failSummary] = useState(false),
    [ratings, reviews] = useState<Rating[] | null>(null),
    [ratingsFailed, failRatings] = useState(false),
    [unanswered, questions] = useState<number | null>(null),
    [questionsFailed, failQuestions] = useState(false)
  const readAt = useRef(0)

  // What was read before stays on the screen while it is read again.
  useRouteData(useCallback<Loader>((id, live) => {
    readAt.current = Date.now()
    failQuestions(false)
    return [
      api('saat-kapatmalari/benim?service=' + id).then(r => {
        if (!Array.isArray(r.data)) throw new Error('Kapalı saatler alınamadı.')
        if (!live()) return
        blocks(r.data)
        setClosedState('ready')
        failClosed(false)
      }).catch(() => {
        if (!live()) return
        setClosedState(old => old === 'ready' ? old : 'error')
        failClosed(true)
      }),
      api('/api/user/appointments?history=1&serviceId=' + id).then(r => {
        if (!live()) return
        list(r.data.filter((v: Row) => v.serviceId === id))
        setVisitsState('ready')
        failVisits(false)
      }, error => {
        if (live()) {
          setVisitsState(old => old === 'ready' ? old : 'error')
          failVisits(true)
        }
        throw error
      }),
      api('business-earnings/' + id).then(r => {
        const data = parseEarningsSummary(r.data, id)
        if (!data) throw new Error('Hakediş özeti doğrulanamadı.')
        if (!live()) return
        earned(data)
        failSummary(false)
      }).catch(() => { if (live()) failSummary(true) }),
      api('business-reviews/' + id + '/1').then(r => {
        if (!live()) return
        reviews((r.data || []).map(flat))
        failRatings(false)
      }, error => {
        if (live()) failRatings(true)
        throw error
      }),
      api('questions/service-questions').then(r => live() && questions(unansweredCount((r.data || []).filter((q: { service?: { id: number } }) => q.service?.id === id))), error => {
        if (live()) failQuestions(true)
        throw error
      }),
    ]
  }, []))

  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || busy || Date.now() - readAt.current < REREAD_AFTER) return
      readAt.current = Date.now()
      void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [busy, refresh])

  const setupBlocked = !!service && setupMissing(service).length > 0
  const [celebrate, setCelebrate] = useState(false)
  useEffect(() => {
    if (!service) {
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
  }, [service, setupBlocked, setupSeen, s.id])

  const suggestions = service && account && <PanelExtras service={service} userId={account.id} setup={setupBlocked} onChanged={refresh} />
  return (
    // The hero and the setup scene bring the title. A long business name wraps instead of being cut.
    <BusinessPage variant="list" title={service ? undefined : s.name} back={false} className="[&_h1]:overflow-visible [&_h1]:whitespace-normal [&_h1]:break-words max-lg:[&>p[role=status]:first-child:empty+:is([data-panel-hero],[data-setup])]:-mt-4 md:max-lg:[&>p[role=status]:first-child:empty+:is([data-panel-hero],[data-setup])]:-mt-6">
      {(serviceState === 'error' || closedFailed) && (
        <p role="alert">İşletme veya kapalı saat bilgileri alınamadı. <button type="button" className="min-h-11 underline" onClick={() => void refresh()}>Tekrar dene</button></p>
      )}
      {!service && serviceState !== 'error' && <LoadingSpinner label="Panel hazırlanıyor…" className="flex justify-center" />}
      {service && setupBlocked && <PanelSetup service={service} name={s.name}>{suggestions}</PanelSetup>}
      {celebrate && service && !setupBlocked && <SetupComplete name={s.name} />}
      {service && !setupBlocked && <PanelHero name={s.name} service={service} />}
      {service && !setupBlocked && (
        <PanelDashboard
          service={service}
          session={session}
          refresh={refresh}
          visitsState={visitsState}
          visitsFailed={visitsFailed}
          appointments={rows}
          summary={summary?.servisId === s.id ? summary : null}
          summaryFailed={summaryFailed}
          ratings={ratings}
          ratingsFailed={ratingsFailed}
          unanswered={unanswered}
          questionsFailed={questionsFailed}
          blocks={slots}
          hoursState={closedState}
        >{suggestions}</PanelDashboard>
      )}
    </BusinessPage>
  )
}
