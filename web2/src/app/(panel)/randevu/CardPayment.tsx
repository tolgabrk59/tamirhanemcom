'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { api } from '@/lib/mobil'
import {
  bankWasOpened, dropReturnParam, embeddableBankUrl, FORM_POLL_MS, iframeIsExpanded, isMissingPayment, isPaid,
  loadPaymentSummary, markBankOpened, paymentFrameTargets, paymentId, paymentMessageSignal, POLL_MS, POLL_TRIES,
  resultView, settle, storePending, STUCK_TEXT, STUCK_TITLE, waitForPayment, type PaymentState,
} from '@/lib/paymentReturn'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import PanelPage from '@/components/panel/PanelPage'
import { Loader } from '@/components/shared/Loader'
import {
  NeutralPaymentScreen, PaymentCard, PaymentFailureScreen, PaymentProcessingOverlay, PaymentReturnCover,
  PaymentSuccessScreen, PaymentSummaryCard,
} from './PaymentScreens'
import styles from './PaymentScreens.module.css'

type Phase =
  | { kind: 'loading' }
  | { kind: 'unknown' }
  | { kind: 'checking'; step: 0 | 2 }
  | { kind: 'ready'; link: string; amount: number | null }
  | { kind: 'result'; result: PaymentState; paid: boolean }

type Props = {
  id: number
  userId: number
  jwt: string
  onBack: () => void
  /** The record does not exist for this account; its stored reference is already gone. */
  onMissing: () => void
}

// Mobile reference: PaymentScreen.tsx handleCancel.
const LEAVE_TITLE = 'Ödeme Ekranından Çık'
const LEAVE_TEXT = 'Bu sayfadan çıkmak tamamlanmış bir ödemeyi iptal etmez. Ödeme yaptıysanız yeni işlem başlatmadan Randevularım veya Ödeme Geçmişi bölümünü kontrol edin.'

/** Our own page inside the bank frame (303 return): it only tells the page above to ask the server. */
export function PaymentFrameReturn({ id }: { id: number }) {
  useEffect(() => {
    for (const target of paymentFrameTargets(window.location.origin))
      window.parent.postMessage({ kaynak: 'tamirhanem-web-odeme', odeme: id }, target)
  }, [id])
  return <PaymentReturnCover />
}

export default function CardPayment({ id, userId, jwt, onBack, onMissing }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [attempt, retry] = useState(0)
  const [summary] = useState(() => loadPaymentSummary(userId, id))
  const [newTab, setNewTab] = useState(false)
  const [expanded, setExpanded] = useState(false)
  // The bank flow reported its end: the form stays mounted under the overlay while the server is asked.
  const [returned, setReturned] = useState(false)
  const [leaving, setLeaving] = useState<AlertState>(null)
  const awaitingFocus = useRef(false)
  const frame = useRef<HTMLIFrameElement | null>(null)
  const loads = useRef(0)
  // A renewed session must not restart the form, so the running effects read the latest values here.
  const latest = useRef({ jwt, onMissing })
  useEffect(() => { latest.current = { jwt, onMissing } }, [jwt, onMissing])
  // Raised by every new result and by unmounting: an older answer then writes nothing.
  const turn = useRef(0)
  useEffect(() => () => { turn.current += 1 }, [])

  const status = useCallback((): Promise<PaymentState & { redirectUrl?: unknown }> =>
    api('/api/payment/status?id=' + id, 'GET', undefined, latest.current.jwt, AbortSignal.timeout(10000)), [id])

  const dismiss = useCallback(() => {
    storePending(userId, id, 'clear')
    dropReturnParam(id)
    latest.current.onMissing()
  }, [id, userId])

  const finish = useCallback(async (result: PaymentState) => {
    const mine = ++turn.current
    let paid = false
    const appointment = paymentId(result.appointmentId)
    if (result.status === 'success' && appointment) {
      setPhase({ kind: 'checking', step: 2 })
      try {
        const record = await api('/api/payment/status?appointment=' + appointment, 'GET', undefined, latest.current.jwt, AbortSignal.timeout(10000))
        paid = isPaid(record.payment_status)
      } catch { /* Any failure here, 404 included, keeps the reference so verification can be retried. */ }
    }
    if (mine !== turn.current) return
    if (paid || result.status === 'failed') storePending(userId, id, 'clear')
    setPhase({ kind: 'result', result, paid })
  }, [id, userId])

  useEffect(() => {
    let active = true
    async function verify() {
      let missing = false
      const ask = async () => {
        try { return await status() } catch (error) {
          missing = isMissingPayment(error)
          throw error
        }
      }
      let result: PaymentState | null = null
      if (!attempt && !bankWasOpened(userId, id)) {
        try {
          const initial = await ask()
          if (!active) return
          result = settle(initial)
          const link = !result && initial.status === 'pending' ? embeddableBankUrl(initial.redirectUrl) : null
          if (link) {
            setPhase({ kind: 'ready', link, amount: initial.amount ?? null })
            return
          }
        } catch { /* A temporary failure is not a payment refusal. */ }
        if (!active) return
      }
      if (!result && !missing) {
        setPhase({ kind: 'checking', step: 0 })
        result = await waitForPayment(ask, { cancelled: () => !active || missing })
        if (!active) return
      }
      if (missing) dismiss()
      else if (result?.status === 'pending') setPhase({ kind: 'unknown' })
      else if (result) await finish(result)
    }
    void verify()
    return () => { active = false }
  }, [attempt, dismiss, finish, id, status, userId])

  // While the form is open: a slow poll (channel c), and a fast one once a return message (a, b) arrives.
  // A message only makes the page ask; what is shown is always the server's answer.
  useEffect(() => {
    if (phase.kind !== 'ready') return
    let active = true
    let running = false
    let again = false
    let fast = false
    let tries = 0
    let timer: number | undefined
    async function ask() {
      window.clearTimeout(timer)
      if (!active || document.hidden) return
      if (running) { again = true; return }
      running = true
      let result: PaymentState | null = null
      let missing = false
      try { result = settle(await status()) } catch (error) { missing = isMissingPayment(error) }
      running = false
      if (!active) return
      if (missing || result) {
        active = false
        if (result) void finish(result)
        else dismiss()
        return
      }
      if (fast && ++tries >= POLL_TRIES) { setPhase({ kind: 'unknown' }); return }
      if (again) { again = false; void ask(); return }
      timer = window.setTimeout(ask, fast ? POLL_MS : FORM_POLL_MS)
    }
    function message(event: MessageEvent) {
      if (fast || !paymentMessageSignal(event.data, event.origin, id, window.location.origin, event.source, frame.current?.contentWindow)) return
      fast = true
      markBankOpened(userId, id)
      setReturned(true)
      void ask()
    }
    timer = window.setTimeout(ask, FORM_POLL_MS)
    window.addEventListener('message', message)
    document.addEventListener('visibilitychange', ask)
    return () => {
      active = false
      window.clearTimeout(timer)
      window.removeEventListener('message', message)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [dismiss, finish, id, phase.kind, status, userId])

  useEffect(() => {
    function back() {
      if (!awaitingFocus.current || document.visibilityState !== 'visible') return
      awaitingFocus.current = false
      retry(value => value + 1)
    }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])

  useEffect(() => {
    if (phase.kind !== 'ready') return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [phase.kind])

  const closeAlert = useCallback(() => setLeaving(null), [])
  const check = () => { awaitingFocus.current = false; retry(value => value + 1) }

  if (phase.kind === 'loading') return <PanelPage variant="split"><Loader label="Ödeme sayfası hazırlanıyor…" className="flex justify-center py-10" /></PanelPage>
  if (phase.kind === 'checking') return <PaymentProcessingOverlay step={phase.step} />
  if (phase.kind === 'unknown') return <PanelPage variant="split"><NeutralPaymentScreen title={STUCK_TITLE} message={STUCK_TEXT} onCheck={check} /></PanelPage>
  if (phase.kind === 'result') {
    const { result, paid } = phase
    const view = resultView(result.status, paid ? 'paid' : 'unpaid', result.error)
    return (
      <PanelPage variant="split">
        {view.kind === 'success' && <PaymentSuccessScreen amount={result.amount ?? null} appointmentId={paymentId(result.appointmentId)} summary={summary} />}
        {view.kind === 'failed' && <PaymentFailureScreen message={view.message} onRetry={() => { dropReturnParam(id); onBack() }} />}
        {view.kind === 'recovery' && <NeutralPaymentScreen title={view.title} message={view.message} onCheck={check} />}
      </PanelPage>
    )
  }

  const leave = () => setLeaving({
    title: LEAVE_TITLE,
    message: LEAVE_TEXT,
    buttons: [{ text: 'Ödemeye Devam Et', style: 'cancel' }, { text: 'Sayfadan Çık', style: 'destructive', onPress: onBack }],
  })
  return (
    <>
      <div inert={returned}>
        <PanelPage variant="split" title="Ödeme" subtitle="Randevunuzu tamamlamak için ödemenizi yapın." back onBack={leave}>
          <div className={styles.columns}>
            <PaymentCard>
              {newTab ? (
                <div className={styles.moved} role="status">
                  <p>Ödeme formu yeni sekmede açıldı. Ödeme sayfasından döndüğünüzde sonuç burada doğrulanacak.</p>
                  <button type="button" className={styles.secondary} onClick={check}>Durumu Tekrar Kontrol Et</button>
                </div>
              ) : <>
                <div className={`${styles.frameBox} ${expanded ? styles.full : ''}`}>
                  <iframe
                    ref={frame}
                    src={phase.link}
                    title="NomuPay ödeme formu"
                    allow="payment"
                    onLoad={() => {
                      loads.current += 1
                      if (!iframeIsExpanded(loads.current)) return
                      markBankOpened(userId, id)
                      setExpanded(true)
                    }}
                  />
                </div>
                <a
                  className={styles.fallback}
                  href={phase.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => { markBankOpened(userId, id); awaitingFocus.current = true; setNewTab(true) }}
                >Form açılmıyorsa yeni sekmede aç</a>
              </>}
              <p className={styles.legal}>
                &quot;Öde&quot; demeniz <Link href="/mesafeli-satis-sozlesmesi" target="_blank">Mesafeli Hizmet Sözleşmesi</Link> ve <Link href="/iptal-iade" target="_blank">İptal/İade Politikası</Link>&apos;nı kabul ettiğiniz anlamına gelir.
              </p>
            </PaymentCard>
            <PaymentSummaryCard summary={summary} amount={phase.amount} />
          </div>
        </PanelPage>
      </div>
      {returned && <PaymentProcessingOverlay step={0} />}
      <AppAlert alert={returned ? null : leaving} onClose={closeAlert} />
    </>
  )
}
