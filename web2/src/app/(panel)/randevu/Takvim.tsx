'use client'
// The month calendar of the mobile date step (CarWashAppointment.tsx:5572-5608) and its quick day chips (5437-5570),
// phone only: from lg (and for a keyboard on the phone) the native date input stays.
import { useEffect, useState } from 'react'
import { IonChevronForward } from '@/components/icons/mobil'
import { cn } from '@/lib/utils'

const GUNLER = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const utc = (day: string) => new Date(day + 'T00:00:00Z')
const plus = (day: string, n: number) => new Date(utc(day).getTime() + n * 86400000).toISOString().slice(0, 10)
export const gunAdi = (day: string) => utc(day).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' })

export default function Takvim({ value, min, max, closed, onPick }: {
  value: string; min: string; max: string; closed: (day: string) => boolean; onPick: (day: string) => void
}) {
  const [month, setMonth] = useState((value || min).slice(0, 7))
  useEffect(() => { if (value) setMonth(value.slice(0, 7)) }, [value])
  const first = month + '-01'
  const [year, no] = month.split('-').map(Number)
  const blanks = (utc(first).getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(year, no, 0)).getUTCDate()
  const move = (n: number) => setMonth(new Date(Date.UTC(year, no - 1 + n, 1)).toISOString().slice(0, 7))
  const range = Array.from({ length: 31 }, (_, i) => plus(min, i)).filter(day => day <= max)
  const quick = [
    { label: 'Bugün', day: min },
    { label: 'Yarın', day: plus(min, 1) },
    { label: 'Hafta Sonu', day: range.find(day => [0, 6].includes(utc(day).getUTCDay())) },
    { label: 'İlk Müsait', day: range.find(day => !closed(day)) },
  ]
  return (
    <div className="lg:hidden">
      <div role="group" aria-label="Hızlı tarih" className="mb-2.5 flex gap-1.5">
        {quick.map(({ label, day }) => (
          <button key={label} type="button" disabled={!day || closed(day)} onClick={() => day && onPick(day)}
            className="min-h-11 flex-1 rounded-[10px] border border-slate-400/25 bg-th-bg-alt px-1 text-[11px] font-semibold text-th-fg-sub active:border-[#FBC300]/70 active:bg-[#FBC300]/15 disabled:opacity-45">
            {label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Takvim" className="rounded-2xl border border-slate-400/15 bg-th-bg-alt p-2 shadow-[0_4px_12px_rgba(90,90,90,0.05)]">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Önceki ay" disabled={month <= min.slice(0, 7)} onClick={() => move(-1)} className="grid size-11 place-items-center text-[#FBC300] disabled:opacity-30">
            <IonChevronForward size={20} className="rotate-180" aria-hidden />
          </button>
          <strong aria-live="polite" className="text-base font-semibold">{utc(first).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</strong>
          <button type="button" aria-label="Sonraki ay" disabled={month >= max.slice(0, 7)} onClick={() => move(1)} className="grid size-11 place-items-center text-[#FBC300] disabled:opacity-30">
            <IonChevronForward size={20} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {GUNLER.map(name => <span key={name} aria-hidden className="py-1 text-xs text-th-fg-sub">{name}</span>)}
          {Array.from({ length: blanks }, (_, i) => <span key={'bos' + i} />)}
          {Array.from({ length: count }, (_, i) => {
            const day = month + '-' + String(i + 1).padStart(2, '0')
            const off = day < min || day > max || closed(day), on = day === value
            return (
              <button key={day} type="button" disabled={off} aria-pressed={on} aria-label={gunAdi(day)} onClick={() => onPick(day)}
                className="grid h-11 place-items-center text-sm disabled:text-th-fg-muted disabled:opacity-60">
                <span className={cn('grid size-8 place-items-center rounded-full', on ? 'bg-[#FBC300] font-semibold text-[#5A5A5A]' : day === min && 'font-bold text-amber-800 dark:text-brand-500')}>{i + 1}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
