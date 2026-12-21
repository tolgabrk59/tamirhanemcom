'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { api } from '@/lib/mobil'
import {
  bankLink, bankWasOpened, markBankOpened, isPaid, paymentId, payMoney, resultView, settle, storePending,
  STUCK_TEXT, STUCK_TITLE, VERIFYING_TEXT, waitForPayment, type PaymentState,
} from '@/lib/paymentReturn'

type Phase =
  | { kind: 'loading' | 'checking' | 'unknown' }
  | { kind: 'ready'; link: string; amount: number | null }
  | { kind: 'result'; result: PaymentState; paid: boolean }

type Props = { id: number; userId: number; jwt: string; onBack: () => void }

export default function CardPayment({id, userId, jwt, onBack}: Props) {
  const [phase, setPhase] = useState<Phase>({kind:'loading'})
  const [attempt, retry] = useState(0)
  const opened = useRef(false)
  const [bankOpened, setBankOpened] = useState(false)

  useEffect(() => {
    let active = true
    const status = () => api('/api/payment/status?id=' + id, 'GET', undefined, jwt)
    async function verify() {
      setPhase({kind: attempt ? 'checking' : 'loading'})
      let result: PaymentState | null = null
      if (!attempt && !bankWasOpened(userId, id)) {
        try {
          const initial = await status()
          if (!active) return
          result = settle(initial)
          if (!result && initial.status === 'pending') {
            const link = bankLink(initial.redirectUrl)
            if (link) {
              setPhase({kind:'ready', link, amount:initial.amount})
              return
            }
          }
        } catch { /* A temporary failure is not a payment refusal. */ }
      }
      if (!active) return
      if (!result) {
        setPhase({kind:'checking'})
        result = await waitForPayment(status, {cancelled: () => !active})
      }
      if (!active || result.status === 'cancelled') return
      if (result.status === 'pending') {
        setPhase({kind:'unknown'})
        return
      }
      let paid = false
      const appointment = paymentId(result.appointmentId)
      if (result.status === 'success' && appointment) {
        setPhase({kind:'checking'})
        try {
          const record = await api('/api/payment/status?appointment=' + appointment, 'GET', undefined, jwt)
          paid = isPaid(record.payment_status)
        } catch { /* Keep the reference so verification can be retried. */ }
      }
      if (!active) return
      if (paid || result.status === 'failed') storePending(userId, id, 'clear')
      setPhase({kind:'result', result, paid})
    }
    void verify()
    return () => { active = false }
  }, [attempt, id, userId, jwt])

  useEffect(() => {
    function returned() {
      if (!opened.current || document.visibilityState !== 'visible') return
      opened.current = false
      retry(n => n + 1)
    }
    window.addEventListener('focus', returned)
    document.addEventListener('visibilitychange', returned)
    return () => {
      window.removeEventListener('focus', returned)
      document.removeEventListener('visibilitychange', returned)
    }
  }, [])

  const outcome = phase.kind === 'result'
    ? resultView(phase.result.status, phase.paid ? 'paid' : 'unpaid', phase.result.error)
    : null
  const check = () => { opened.current = false; retry(n => n + 1) }
  const verifying = phase.kind === 'loading' || phase.kind === 'checking'
  return (
    <section className="mx-auto max-w-xl px-4 py-12">
      <div className="glass-card space-y-5 p-6 text-center" role="status">
        {verifying && <p>{VERIFYING_TEXT}</p>}
        {phase.kind === 'ready' && <>
          <h1 className="text-xl font-bold">Ödenecek Tutar {payMoney(phase.amount)}</h1>
          <p className="text-sm">&quot;Öde&quot; demeniz <Link className="underline" href="/mesafeli-satis-sozlesmesi" target="_blank">Mesafeli Hizmet Sözleşmesi</Link> ve <Link className="underline" href="/iptal-iade" target="_blank">İptal/İade Politikası</Link>&apos;nı kabul ettiğiniz anlamına gelir.</p>
          {!bankOpened && <a className="btn-gold p-3" href={phase.link} target="_blank" rel="noopener noreferrer"
            onClick={() => { markBankOpened(userId, id); opened.current = true; setBankOpened(true) }}>Güvenli ödemeye geç</a>}
          <p>Ödeme sayfasından döndüğünüzde sonuç burada doğrulanacak.</p>
        </>}
        {phase.kind === 'unknown' && <><h1 className="text-xl font-bold">{STUCK_TITLE}</h1><p>{STUCK_TEXT}</p></>}
        {outcome && <><h1 className="text-xl font-bold">{outcome.title}</h1><p>{outcome.message}</p></>}
        {phase.kind === 'result' && phase.paid && <p>Randevu No <strong>#{phase.result.appointmentId}</strong></p>}
        <div className="flex flex-col gap-3">
          {!verifying && (!outcome || outcome.kind === 'recovery') &&
            <button type="button" className="btn-ghost p-3" onClick={check}>Durumu Tekrar Kontrol Et</button>}
          {outcome?.kind === 'failed' && <button type="button" className="btn-gold p-3" onClick={onBack}>Tekrar Dene</button>}
          {!verifying && (!outcome || outcome.kind === 'recovery') && <button type="button" className="underline" onClick={onBack}>Randevu ekranına dön</button>}
          <Link href="/profilim/randevular">Randevularıma Git</Link>
          <Link href="/profilim/odeme/gecmis">Ödeme Geçmişi</Link>
          <Link href="/oto-yikama">Ana Sayfaya Dön</Link>
        </div>
      </div>
    </section>
  )
}
