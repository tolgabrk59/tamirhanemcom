'use client'
// Mobile reference: components/servisPaneli/IsletmeKurulumu.tsx.
import type { ReactNode } from 'react'
import Link from 'next/link'
import { MciArrowRight, MciCamera, MciCarWash, MciCheck, MciChevronRight, MciClockOutline, MciLockOutline, MciMapMarker, MciPencilOutline, MciTagMultiple } from '@/components/icons/mobil'
import { setupSteps, type SetupStep } from '@/lib/panelRules'
import { avatarError } from '@/lib/profileRules'
import { cn } from '@/lib/utils'
import { uploadImage, useBusiness, type BusinessService } from './BusinessProvider'
import { logoUrl } from './PanelHero'

const sections = { fiyat: 'fiyatlar', saat: 'calisma-saatleri', iletisim: 'servis-bilgileri' } as const
const icons = { foto: MciCamera, fiyat: MciTagMultiple, saat: MciClockOutline, iletisim: MciMapMarker }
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
    <div data-setup className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section data-setup-scene className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFE27A] via-[#FBC300] to-[#FBC300] px-6 py-8 text-center text-mobile-ink max-lg:-mx-4 max-lg:rounded-b-[34px] max-lg:rounded-t-none max-lg:px-7 max-lg:pb-[30px] max-lg:pt-5 md:max-lg:-mx-6 lg:sticky lg:top-6">
        <span aria-hidden className="absolute -right-16 -top-20 size-56 rounded-full bg-white/20" />
        <div className="relative">
          <span className="block text-xs font-bold tracking-widest max-lg:text-[11px] max-lg:font-semibold max-lg:tracking-[2px]">İŞLETME KURULUMU</span>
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
                : <MciCarWash aria-hidden size={34} className="text-[#B45309]" />}
            </span>
            <span className="absolute -bottom-3 rounded-full bg-white px-3 py-1 text-sm font-extrabold shadow max-lg:rounded-xl max-lg:text-[13px] max-lg:font-bold max-lg:shadow-none">{done} / {steps.length}</span>
          </div>
          <h1 className="mt-7 font-display text-2xl font-extrabold max-lg:text-[22px] max-lg:font-bold max-lg:leading-7">{name}</h1>
          <span className="mx-auto mt-2 block max-w-sm text-sm font-medium max-lg:mt-1.5 max-lg:font-normal">
            {done === 0
              ? 'İşletmenizi yayına hazırlayalım. Dört kısa adımdan sonra paneliniz açılır.'
              : steps.length - done + ' adım kaldı. Tamamlayınca paneliniz açılır.'}
          </span>
          <span aria-hidden className="mt-4 flex justify-center gap-2 max-lg:gap-1.5">
            {steps.map(step => <span key={step.key} className={cn('h-2 rounded-full max-lg:h-1 max-lg:w-[22px]', step.key === next ? 'w-6 bg-mobile-ink max-lg:bg-white' : step.done ? 'w-2 bg-emerald-600' : 'w-2 bg-white/70 max-lg:bg-mobile-text/15')} />)}
          </span>
        </div>
      </section>

      <div className="min-w-0 space-y-6">
        <section aria-labelledby="setup-steps" className="space-y-3">
          <div className="flex items-center justify-between gap-2"><h2 id="setup-steps" className="max-lg:!text-base">Zorunlu adımlar</h2><span className="text-sm text-th-fg-sub max-lg:text-xs max-lg:font-medium">{done} / {steps.length}</span></div>
          <ol className="space-y-3 max-lg:space-y-2.5">
            {steps.map((step, i) => {
              const active = step.key === next
              const content = <StepContent step={step} number={i + 1} active={active} waiting={busy && step.key === 'foto'} />
              const look = cn('block cursor-pointer rounded-2xl border bg-white p-4 text-left transition-colors hover:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-th-bg max-lg:rounded-[20px] max-lg:p-3.5',
                active ? 'border-[#FBC300] shadow-lg max-lg:border-[1.5px] max-lg:border-[#FFDF6B]' : 'border-mobile-line dark:border-th-border/30')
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
        <div className="flex items-start gap-2 text-sm text-th-fg-sub max-lg:items-center max-lg:gap-2.5 max-lg:px-1.5 max-lg:text-xs">
          <MciLockOutline aria-hidden size={18} className="mt-0.5 shrink-0" />
          Randevular, kazanç ve bugünün akışı zorunlu adımlar tamamlanınca açılır.
        </div>
      </div>
    </div>
  )
}

function StepContent({ step, number, active, waiting }: { step: SetupStep; number: number; active: boolean; waiting: boolean }) {
  const Icon = step.done ? MciCheck : icons[step.key]
  const End = step.done ? MciPencilOutline : MciChevronRight
  return <>
    <span className="flex items-center gap-3 max-lg:gap-[13px]">
      <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center max-lg:size-6', step.done ? 'text-emerald-600 dark:text-emerald-400' : 'text-th-fg')}><Icon size={28} className="max-lg:size-[22px]" /></span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-wide max-lg:gap-[7px] max-lg:text-[10px] max-lg:font-semibold max-lg:tracking-[1px]">
          {step.done ? <span className="text-emerald-700 dark:text-emerald-400">TAMAMLANDI</span> : <span className="text-th-fg-sub">{number}. ADIM</span>}
          {active && <span className="rounded-full bg-[#FBC300] px-2 py-0.5 text-mobile-ink max-lg:rounded-[5px] max-lg:bg-[#FFF4CC] max-lg:px-1.5 max-lg:text-[9px] max-lg:font-bold max-lg:text-[#B45309]">SIRADAKİ</span>}
        </span>
        <strong className={cn('block text-base text-th-fg max-lg:text-[15px] max-lg:font-semibold max-lg:leading-5', step.done && 'max-lg:font-medium max-lg:text-th-fg-sub')}>{step.title}</strong>
        {!step.done && <span className="block text-sm font-normal text-th-fg-sub max-lg:mt-0.5 max-lg:text-[13px] max-lg:leading-[18px]">{step.text}</span>}
      </span>
      {!active && <End aria-hidden size={18} className="shrink-0 text-th-fg-sub" />}
    </span>
    {active && (
      <span data-step-button className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl max-lg:mt-3.5 max-lg:gap-1.5 max-lg:rounded-[14px] bg-mobile-brand px-4 text-sm font-bold text-mobile-ink">
        {waiting ? 'Yükleniyor…' : <>{step.button} <MciArrowRight aria-hidden size={16} /></>}
      </span>
    )}
  </>
}
