'use client'
// Mobile reference: frontend/components/carwash/UcretsizHakModali.tsx.
import Link from 'next/link'
import { IonArrowForward, IonClose, IonShieldCheckmark, MciCarWash, MciCheckDecagram, MciGiftOpen, MciInformationOutline, MciMapMarkerMultiple, MciMapMarkerPath, MciTimerSand } from '@/components/icons/mobil'
import { useCallback, useEffect, useState } from 'react'

export type ActiveRight = {
  keys: string[]
  id: number
  service: string
  serviceId: number | null
  services: string[]
  all: boolean
  credit: number
  value: number
  deadline: number
  source: 'noshow' | 'telafi_red' | 'gec_iptal'
}

const DEFER_KEY = 'ucretsizHakErtelendi_'
const money = (value: number) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(value || 0)

function today() {
  const d = new Date()
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}

function deferred(id: number) {
  try {
    return localStorage.getItem(DEFER_KEY + id) === today()
  } catch {
    return false
  }
}

function remaining(deadline: number): { text: string; urgent: boolean } {
  const left = deadline - Date.now()
  if (left <= 0) return { text: 'Süre doldu', urgent: true }
  const days = Math.floor(left / 86400000)
  const hours = Math.floor((left % 86400000) / 3600000)
  const minutes = Math.floor((left % 3600000) / 60000)
  if (days > 0) return { text: days + ' gün ' + hours + ' saat kaldı', urgent: false }
  if (hours > 0) return { text: hours + ' saat ' + minutes + ' dk kaldı', urgent: hours < 6 }
  return { text: minutes + ' dk kaldı', urgent: true }
}

export default function TelafiReminder({ active }: { active: ActiveRight }) {
  const [right, setRight] = useState<ActiveRight | null>(null)
  const [, tick] = useState(0)

  useEffect(() => {
    if (deferred(active.id)) return
    const key = 'telafiShown_' + active.id
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {}
    setRight(active)
  }, [active])

  // "Different appointment" is not asked again on the same day for this right.
  const defer = useCallback(() => {
    setRight((current) => {
      if (current)
        try {
          localStorage.setItem(DEFER_KEY + current.id, today())
        } catch {}
      return null
    })
  }, [])

  useEffect(() => {
    if (!right) return undefined
    const timer = setInterval(() => tick((n) => n + 1), 30000)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') defer()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [right, defer])

  if (!right) return null
  const time = right.deadline ? remaining(right.deadline) : null
  const until = right.deadline
    ? new Date(right.deadline).toLocaleString('tr-TR', {
        day: 'numeric',
        month: 'long',
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null
  const sameHref =
    '/randevu?' + (right.serviceId ? 'serviceId=' + right.serviceId + '&' : '') + 'telafi=' + right.id
  const close = () => setRight(null)

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-[rgba(90,90,90,0.45)] sm:items-center sm:p-4"
      onClick={defer}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="telafi-reminder-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white text-[#5A5A5A] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative overflow-hidden bg-gradient-to-br from-[#FFF4CC] via-[#FFE38A] to-[#FFD54A] px-6 pb-12 pt-4 text-center">
          <button
            type="button"
            aria-label="Kapat"
            onClick={defer}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-lg leading-none"
          >
            <IonClose size={16} aria-hidden />
          </button>
          <div aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center">
            <MciGiftOpen size={44} />
          </div>
          <h2 id="telafi-reminder-title" className="mt-2 text-lg font-semibold">
            Ücretsiz randevu hakkınız var
          </h2>
          <p className="mt-1 text-sm text-[#7A6A3A]">
            {right.all
              ? 'Hakkınızı dilediğiniz oto yıkamada kullanabilirsiniz.'
              : 'Aynı hizmetleri yalnız bu serviste ücretsiz alabilirsiniz.'}
          </p>
        </div>

        <div className="relative z-10 mx-4 -mt-8 rounded-2xl border border-[#FBEBC0] bg-white shadow-md">
          <div className="px-3 pb-2 pt-3">
            <p className="text-[10px] font-medium tracking-wide text-[#94A3B8]">
              {right.all ? 'GEÇERLİ OLDUĞU YER' : 'SERVİS'}
            </p>
            <p className="truncate text-sm font-semibold">
              {right.all ? <MciMapMarkerMultiple size={16} className="mr-1.5 inline" aria-hidden /> : <MciCarWash size={16} className="mr-1.5 inline" aria-hidden />}
              {right.all ? 'Tüm oto yıkamalar' : right.service}
            </p>
            {right.services.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {right.services.slice(0, 3).map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#047857]"
                  >
                    <MciCheckDecagram size={11} aria-hidden /> {name}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="mx-3 border-t border-dashed border-[#F3D98A]" />
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 pt-2">
            <div>
              <p className="text-[10px] font-medium tracking-wide text-[#94A3B8]">
                {right.all ? 'KREDİNİZ' : 'HAKKINIZIN DEĞERİ'}
              </p>
              {right.all ? (
                <p className="text-base font-bold text-[#10B981]">{money(right.credit)}</p>
              ) : (
                <p className="flex items-baseline gap-2">
                  <span className="text-base font-bold tracking-wide text-[#10B981]">ÜCRETSİZ</span>
                  {right.value > 0 && (
                    <span className="text-xs text-[#94A3B8] line-through">{money(right.value)}</span>
                  )}
                </p>
              )}
            </div>
            {time && (
              <span
                className={
                  'inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold ' +
                  (time.urgent
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#FDE7A7] bg-[#FFF8E1] text-[#B7791F]')
                }
              >
                <MciTimerSand size={11} aria-hidden /> {time.text}
              </span>
            )}
          </div>
        </div>

        {(right.all || right.source !== 'gec_iptal') && (
          <p className="mx-4 mt-3 rounded-xl bg-[#F3F8FF] px-3 py-2 text-xs leading-relaxed text-[#64748B]">
            <MciInformationOutline size={14} className="mr-1.5 inline text-[#3B82F6]" aria-hidden />
            {right.source !== 'gec_iptal' && !right.all ? (
              <>
                Farklı hizmette <strong className="text-[#5A5A5A]">{money(right.credit)}</strong>{' '}
                kredi kullanılır. Artan tutar cüzdanda kalır; fark ödemesi yakında.
              </>
            ) : (
              <>
                Kredinizi dilediğiniz hizmette kullanın: pahalıysa yalnız farkı ödersiniz, ucuzsa
                artan tutar cüzdanınızda kalır.
              </>
            )}
          </p>
        )}

        {until && (
          <p className="mt-2 text-center text-xs text-[#64748B]">
            Son kullanma: <strong className="text-[#5A5A5A]">{until}</strong>
          </p>
        )}

        <div className="px-4 pb-5 pt-3">
          <Link
            href={sameHref}
            onClick={close}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#FFD54A] via-[#FFC507] to-[#FFB300] text-sm font-semibold text-[#5A5A5A] shadow-md"
          >
            {right.all ? 'Aynı Serviste Kullan' : 'Ücretsiz Hakkımı Kullan'} <IonArrowForward size={14} aria-hidden />
          </Link>
          {right.all && (
            <Link
              href={'/randevu?telafi=' + right.id}
              onClick={close}
              className="mt-2 flex h-11 items-center justify-center gap-1.5 rounded-full border border-[#CFE0FB] bg-[#F3F8FF] text-sm font-semibold text-[#2563EB]"
            >
              <MciMapMarkerPath size={15} aria-hidden /> Başka Serviste Kullan
            </Link>
          )}
          <button
            type="button"
            onClick={defer}
            className="mt-1 h-10 w-full rounded-full text-sm font-medium text-[#64748B]"
          >
            Hayır, farklı bir randevu alacağım
          </button>
          <p className="text-center text-[10px] text-[#94A3B8]">
            <IonShieldCheckmark size={10} className="mr-1 inline" aria-hidden />
            Hakkınız süresi dolana kadar Randevularım’da saklanır.
          </p>
        </div>
      </div>
    </div>
  )
}
