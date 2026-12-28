'use client'
// Mobile reference: components/servisPaneli/IsletmeKurulumu.tsx.
import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight, Camera, CarFront, Check, ChevronRight, Clock, Lock, MapPin, Pencil, Tags } from '@/components/icons'
import { setupSteps, type SetupStep } from '@/lib/panelRules'
import { avatarError } from '@/lib/profileRules'
import { cn } from '@/lib/utils'
import { uploadImage, useBusiness, type BusinessService } from './BusinessProvider'
import { logoUrl } from './PanelHero'

const sections = { fiyat: 'fiyatlar', saat: 'calisma-saatleri', iletisim: 'servis-bilgileri' } as const
const looks = {
  foto: { Icon: Camera, fill: 'from-[#F9A8D4] to-[#EC4899]' },
  fiyat: { Icon: Tags, fill: 'from-[#FCD34D] to-[#F59E0B]' },
  saat: { Icon: Clock, fill: 'from-[#93C5FD] to-[#3B82F6]' },
  iletisim: { Icon: MapPin, fill: 'from-[#6EE7B7] to-[#10B981]' },
}
const RADIUS = 58
const AROUND = 2 * Math.PI * RADIUS
const FAILED = 'Tamamlanamadı'

/** children: the optional suggestions, between the steps and the closing note. */
export default function PanelSetup({ service, name, children }: { service: BusinessService; name: string; children?: ReactNode }) {
  const { busy, save, say } = useBusiness()
  const steps = setupSteps(service)
  const done = steps.filter(step => step.done).length
  const next = steps.find(step => !step.done)?.key
  const logo = logoUrl(service)

  function upload(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    const invalid = avatarError(file)
    if (invalid) say({ title: FAILED, message: invalid, tone: 'error' })
    else void save('services/' + service.id, 'PUT', async () => ({ data: { ProfilePicture: await uploadImage(file) } }), { done: '', errorTitle: FAILED })
    input.value = ''
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section data-setup-scene className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFE27A] via-[#FFC507] to-[#F7B500] px-6 py-8 text-center text-mobile-ink lg:sticky lg:top-6">
        <span aria-hidden className="absolute -right-16 -top-20 size-56 rounded-full bg-white/20" />
        <div className="relative">
          <span className="block text-xs font-bold tracking-widest">İŞLETME KURULUMU</span>
          <div className="relative mx-auto mt-5 grid size-[132px] place-items-center rounded-full bg-white shadow-lg">
            <svg aria-hidden width={132} height={132} className="absolute inset-0 -rotate-90">
              <circle cx={66} cy={66} r={RADIUS} fill="none" stroke="rgba(90,90,90,0.12)" strokeWidth={8} />
              <circle data-ring cx={66} cy={66} r={RADIUS} fill="none" stroke={done ? '#10B981' : 'none'} strokeWidth={8} strokeLinecap="round"
                strokeDasharray={AROUND} strokeDashoffset={AROUND * (1 - done / steps.length)} className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none" />
            </svg>
            <span className="grid size-[92px] place-items-center overflow-hidden rounded-full bg-[#FFF8E1]">
              {logo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logo} alt="" className="size-full object-cover" />
                : <CarFront aria-hidden size={34} className="text-[#B45309]" />}
            </span>
            <span className="absolute -bottom-3 rounded-full bg-white px-3 py-1 text-sm font-extrabold shadow">{done} / {steps.length}</span>
          </div>
          <h1 className="mt-7 font-display text-2xl font-extrabold">{name}</h1>
          <span className="mx-auto mt-2 block max-w-sm text-sm font-medium">
            {done === 0
              ? 'İşletmenizi yayına hazırlayalım. Dört kısa adımdan sonra paneliniz açılır.'
              : steps.length - done + ' adım kaldı. Tamamlayınca paneliniz açılır.'}
          </span>
          <span aria-hidden className="mt-4 flex justify-center gap-2">
            {steps.map(step => <span key={step.key} className={cn('h-2 rounded-full', step.key === next ? 'w-6 bg-mobile-ink' : step.done ? 'w-2 bg-emerald-600' : 'w-2 bg-white/70')} />)}
          </span>
        </div>
      </section>

      <div className="min-w-0 space-y-6">
        <section aria-labelledby="setup-steps" className="space-y-3">
          <div className="flex items-center justify-between gap-2"><h2 id="setup-steps">Zorunlu adımlar</h2><span className="text-sm text-th-fg-sub">{done} / {steps.length}</span></div>
          <ol className="space-y-3">
            {steps.map((step, i) => {
              const active = step.key === next
              const content = <StepContent step={step} number={i + 1} active={active} waiting={busy && step.key === 'foto'} />
              const look = cn('block cursor-pointer rounded-2xl border bg-white p-4 text-left transition-colors hover:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-th-bg',
                active ? 'border-[#FFC507] shadow-lg' : 'border-mobile-line dark:border-th-border/30')
              return (
                <li key={step.key} data-step={step.key}>
                  {step.key === 'foto' ? (
                    <label className={cn(look, busy && 'pointer-events-none opacity-60')}>
                      {content}
                      <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label={step.title + ', ' + step.button} disabled={busy} onChange={event => upload(event.target)} />
                    </label>
                  ) : <Link href={'/isletmem/' + sections[step.key]} className={look}>{content}</Link>}
                </li>
              )
            })}
          </ol>
        </section>
        {children}
        <div className="flex items-start gap-2 text-sm text-th-fg-sub">
          <Lock aria-hidden size={18} className="mt-0.5 shrink-0" />
          Randevular, kazanç ve bugünün akışı zorunlu adımlar tamamlanınca açılır.
        </div>
      </div>
    </div>
  )
}

function StepContent({ step, number, active, waiting }: { step: SetupStep; number: number; active: boolean; waiting: boolean }) {
  const { Icon, fill } = looks[step.key]
  const End = step.done ? Pencil : ChevronRight
  return <>
    <span className="flex items-center gap-3">
      <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white', step.done ? 'from-[#34D399] to-[#10B981]' : fill)}>{step.done ? <Check size={22} /> : <Icon size={21} />}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-wide">
          {step.done ? <span className="text-emerald-700 dark:text-emerald-400">TAMAMLANDI</span> : <span className="text-th-fg-sub">{number}. ADIM</span>}
          {active && <span className="rounded-full bg-[#FFC507] px-2 py-0.5 text-mobile-ink">SIRADAKİ</span>}
        </span>
        <strong className="block text-base text-th-fg">{step.title}</strong>
        {!step.done && <span className="block text-sm font-normal text-th-fg-sub">{step.text}</span>}
      </span>
      {!active && <End aria-hidden size={18} className="shrink-0 text-th-fg-sub" />}
    </span>
    {active && (
      <span data-step-button className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-mobile-brand px-4 text-sm font-bold text-mobile-ink">
        {waiting ? 'Yükleniyor…' : <>{step.button} <ArrowRight aria-hidden size={16} /></>}
      </span>
    )}
  </>
}
