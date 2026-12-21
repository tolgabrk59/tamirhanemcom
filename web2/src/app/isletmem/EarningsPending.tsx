'use client'
// Mobile reference: app/(user)/OdemeTakibi.tsx "Bekleyen" tab and components/payment/OdemeTakibiKartlari.tsx BekleyenKart.
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, panel, mobileButton as btn } from '@/lib/mobil'
import { PENDING_STATUSES, appointmentTimeLabel, earningsSlot, pendingDeadline, calcEarnings, pendingAction } from '@/lib/earningsRules'

import Link from 'next/link'
import { remainingText } from '@/lib/paymentStatus'
import { PaymentDialog } from '../profilim/randevular/PaymentStatus'

type Row = {
  updatedAt?: string
  customerPhone?: string
  serviceItems?: {name: string; price: number}[]
  id: number
  status: string
  price: number
  paymentMethod?: string | null
  creditServiceAmount?: number | null
  commissionRate?: number | null
  commissionAmount?: number | null
  commission_rate?: number | null
  commission_amount?: number | null
  appointmentDate?: string
  timeSlot?: string
  panelSlot?: { date: string; timeSlot?: string } | null
  services: string[]
  customerName?: string
  vehicleBrand?: string
  vehicleModel?: string
  vehiclePlate?: string
  completedByService?: boolean
  completedByUser?: boolean
}

const money = (n: number) => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })
export default function EarningsPending({ id, revision, onCompleted }: {
  id: number
  revision: number
  onCompleted: () => void
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [payment, showPayment] = useState<Row | null>(null)
  const [busy, setBusy] = useState(0)
  const [reminder, setReminder] = useState<number | null>(null)
  const [reminded, setReminded] = useState<number[]>([])
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(() => Date.now())

  const loaded = useRef(-1)
  const request = useRef(0)
  const load = useCallback(async () => {
    const current = ++request.current
    setLoading(true)
    setError('')
    try {
      const r = await api('/api/user/appointments?serviceId=' + id)
      if (current !== request.current) return
      const list: Row[] = (r.data || []).filter((a: Row) => PENDING_STATUSES.includes(a.status))
      setRows(list)
    } catch (e) {
      if (current === request.current) setError((e as Error).message)
    } finally {
      if (current === request.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (!busy && reminder === null && !payment && revision !== loaded.current) {
      loaded.current = revision
      setNow(Date.now())
      void load()
    }
  }, [load, busy, payment, reminder, revision])

  useEffect(() => {
    // Mobile OdemeTakibi updates the pending-card clock every second.
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  async function act(row: Row, kind: 'complete' | 'remind') {
    if (busy) return
    if (kind === 'remind' && reminded.includes(row.id)) return
    if (kind === 'complete' && !confirm('Tamamla • Randevu #' + row.id + '\nİşlemi onaylıyor musunuz?')) return
    setBusy(row.id)
    setNotice('')
    try {
      const r = await api('appointments/' + row.id + '/' + (kind === 'complete' ? 'confirm-completion' : 'send-reminder'), 'POST', {})
      if (kind === 'remind') {
        if (r.success !== true || Number(r.data?.appointmentId) !== row.id || !r.data?.smsSent || !r.data?.notificationCreated)
          throw new Error('Hatırlatma doğrulanamadı. Tekrar göndermeden önce randevuyu kontrol edin.')
        setReminded(list => [...list, row.id])
      } else {
        const appointment = r.appointment
        if (r.success !== true || Number(appointment?.id) !== row.id ||
            appointment.serviceCompletionConfirmed!==true ||
            !['İşlem Başladı','Araç Hazır','Tamamlandı'].includes(appointment.status)) {
          setNotice('Tamamlama yanıtı doğrulanamadı. Randevuyu kontrol edin.')
          await load()
          return
        }
        if (appointment.status === 'Tamamlandı') onCompleted()
        setNotice(r.message || 'Tamamlama onayınız kaydedildi.')
        setRows(current => current.map(item => item.id === row.id ? {
          ...item,
          status: appointment.status || item.status,
          completedByService: true,
          completedByUser: appointment.userCompletionConfirmed || item.completedByUser,
          updatedAt: appointment.updatedAt || new Date().toISOString(),
        } : item).filter(item => item.status !== 'Tamamlandı'))
      }
    } catch (e) {
      setReminder(null)
      setNotice((e as Error).message)
    } finally {
      setBusy(0)
    }
  }

  const reminderRow = rows.find(row => row.id === reminder)
  const items = rows
    .map((row) => ({ row, earnings: calcEarnings(row, now) }))

  const expected = items.reduce((n, x) => n + x.earnings.expected, 0)
  const minimum = items.reduce((n, x) => n + x.earnings.minimum, 0)

  return (
    <section className={panel}>
      <h2 className="font-bold">Bekleyen Hakediş</h2>
      {notice && <p role="status">{notice}</p>}
      {loading ? (
        <p>Yükleniyor...</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !items.length ? (
        <p>Bekleyen randevu yok.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <p>Beklenen kazanç: <strong>{money(expected)}</strong></p>
            <p>Minimum garanti: {money(minimum)}</p>
          </div>
          {items.map(({ row, earnings }) => {
            const slot = earningsSlot(row)
            const action = pendingAction(row, earnings.hoursLeft)
            const deadline = pendingDeadline(row)
            return (
              <article key={row.id} className="border-b border-th-border/30 py-2">
                <strong>#{row.id} · {row.status}</strong>
                <p>
                  {slot && <>{slot.date.slice(0, 10).split('-').reverse().join('.')} {slot.timeSlot} · </>} {row.customerName || 'Müşteri'} ·{' '}
                  {[row.vehicleBrand, row.vehicleModel, row.vehiclePlate].filter(Boolean).join(' ')}
                </p>
                <p>{row.services.join(' • ')}</p>
                <p>
                  Hizmet {money(earnings.amount)} · Beklenen kazanç <strong>{money(earnings.expected)}</strong>
                  {earnings.credit ? ' (kredi ödemesi)' : ' · Platform ' + money(earnings.platform)}
                </p>
                <p className="text-sm">
                  {earnings.label}
                  {earnings.level === 'kismi' || earnings.level === 'yuksek' ? ' ' + money(earnings.minimum) + ' (%' + earnings.percent + ')' : ''}
                </p>
                <p>{earnings.hoursLeft === 999 ? 'Tarih belirsiz' : appointmentTimeLabel(earnings.hoursLeft)}</p>
                {deadline !== null && (
                  <div className="my-2 rounded-xl bg-sky-500/10 p-3">
                    <p role="timer" className="tabular-nums font-semibold">Otomatik tamamlanmaya {remainingText(deadline - now)}</p>
                    <p className="text-sm">Müşteri onaylarsa hemen tamamlanır. Ödeme tamamlanmadan 24 saat sonra aktarılır.</p>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                {action === 'complete' && (
                  <button className={btn} disabled={!!busy} onClick={() => act(row, 'complete')}>Tamamla</button>
                )}
                {action === 'remind' && (
                  <button className={btn} disabled={!!busy || reminded.includes(row.id)} onClick={() => setReminder(row.id)}>
                    {reminded.includes(row.id) ? 'Hatırlatıldı' : 'Müşteriye hatırlat'}
                  </button>
                )}
                  <button type="button" className="min-h-11 underline" onClick={() => showPayment(row)}>Ödeme durumu</button>
                  <Link className="underline" href={'/profilim/randevular?appointmentId=' + row.id}>Randevuyu aç</Link>
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer py-2">Detaylar</summary>
                  {row.serviceItems?.map((item, i) => <p key={i}>{item.name} · {item.price > 0 ? money(item.price) : 'Ücretsiz'}</p>)}
                  <p>Randevu #{row.id}{slot && <> · {slot.date.slice(0,10)} {slot.timeSlot}</>}</p>
                  <p>Araç {row.vehicleBrand} {row.vehicleModel} · {row.vehiclePlate}</p>
                  {row.customerPhone && <p>Telefon {row.customerPhone}</p>}
                  <p>Ödeme · {row.paymentMethod === 'wallet' ? 'Platform kredisi' : row.paymentMethod === 'card' ? 'Kart' : 'Serviste'}</p>
                </details>
              </article>
            )
          })}
        </>
      )}
      {reminderRow && (
        <ReminderDialog
          id={reminderRow.id}
          sent={reminded.includes(reminderRow.id)}
          busy={!!busy}
          close={() => setReminder(null)}
          send={() => act(reminderRow, 'remind')}
        />
      )}
      {payment && <PaymentDialog a={payment} role="servis" onClose={() => showPayment(null)} />}
    </section>
  )
}


function ReminderDialog({ id, sent, busy, close, send }: {
  id: number
  sent: boolean
  busy: boolean
  close: () => void
  send: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="earnings-reminder-title"
      className="m-auto w-[92vw] max-w-sm rounded-2xl bg-th-bg text-th-fg backdrop:bg-black/50"
      onCancel={event => { if (busy) event.preventDefault(); else close() }}
      onClick={event => { if (!busy && event.target === event.currentTarget) close() }}
    >
      <div className="space-y-4 p-5 text-sm">
        <h3 id="earnings-reminder-title" className="text-lg font-bold" aria-live="polite">
          {sent ? 'Hatırlatma Gönderildi' : 'Müşteriye Hatırlat'}
        </h3>
        <p>Randevu #{id}</p>
        <p>{sent
          ? 'Müşteriye SMS gönderildi ve uygulama bildirimi oluşturuldu.'
          : 'Müşteriye SMS ve uygulama bildirimi gönderilecek.'}</p>
        <p className="text-th-fg-sub">Müşteri onaylarsa randevu hemen tamamlanır. Ödemeniz 24 saatlik itiraz süresinden sonra hesabınıza aktarılır.</p>
        {sent ? <button className={btn + ' w-full'} onClick={close}>Tamam</button> : (
          <div className="flex justify-end gap-3">
            <button className="min-h-11 px-3" onClick={close} disabled={busy}>Vazgeç</button>
            <button className={btn} onClick={send} disabled={busy}>{busy ? 'Gönderiliyor…' : 'Gönder'}</button>
          </div>
        )}
      </div>
    </dialog>
  )
}
