'use client'
import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import type { LucideIcon } from '@/components/icons'
import { MciArrowLeft } from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import PanelBack from '@/components/panel/PanelBack'
import PanelPage from '@/components/panel/PanelPage'
import { PHONE_ACTIONS, PHONE_BACK, PHONE_BAR, PHONE_BLEED, PHONE_H1, PHONE_SUB, PHONE_TITLE, PHONE_TITLE_BLOCK, phonePullTop } from '@/components/panel/phoneBar'
import { useGoBack } from '@/components/panel/useGoBack'

type Props = {
  title: string
  /** Kept for its callers; the title is the app's 20px bar title on every phone page now, so it no longer changes anything. */
  mobileTitle?: boolean
  subtitle?: string
  /** Kept for its callers; not drawn: the app's header carries no icon beside the title. */
  icon?: LucideIcon
  // true: history.back (profilim when there is no history); string: fixed href; false: no back link
  back?: boolean | string
  onBack?: () => void
  actions?: ReactNode
  className?: string
  children: ReactNode
}

// Shared shell for the mobile-mirrored account pages (back, title, body). The title row is the app's header on the phone
// (PHONE_BAR: centred title on the yellow bar, a round Geri at its left) and from lg one row like PanelPage's: arrow,
// title, actions. The icon is no longer drawn: the app's header has none either.
export default function AccountPage({ title, subtitle, back = true, onBack, actions, className, children }: Props) {
  const router = useRouter()
  const goBack = useGoBack()
  const go = () => {
    if (onBack) return onBack()
    if (typeof back === 'string') return router.push(back)
    goBack()
  }
  return (
    <section data-account-panel className="bg-th-bg">
      <PanelPage variant="list" className={cn('space-y-5', className)}>
        <div data-panel-title="" className={cn('flex items-center gap-3', PHONE_BAR, PHONE_BLEED, phonePullTop((className ?? '').split(/\s+/)))}>
          {/* The app's round Geri on the phone (the same go: onBack, the fixed href, or the shared helper); from lg the arrow. */}
          <button type="button" onClick={go} aria-label="Geri" className={PHONE_BACK}>
            <MciArrowLeft size={24} aria-hidden />
          </button>
          {back && <PanelBack onClick={go} />}
          <div className={cn('min-w-0 flex-1', PHONE_TITLE_BLOCK)}>
            <h1 className={cn('font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-th-fg lg:truncate', PHONE_H1, 'max-lg:text-[#5A5A5A]')}>{title}</h1>
            {/* "!": [data-account-panel] p in globals.css outranks a plain utility, which left the desktop line at 14px. */}
            {subtitle && <p className={cn('text-sm lg:!text-base !text-th-fg-sub', PHONE_SUB, 'max-lg:!text-[#5A5A5A]')}>{subtitle}</p>}
          </div>
          {actions && <div data-panel-actions="" className={cn('flex items-center gap-2 ml-auto', PHONE_ACTIONS)}>{actions}</div>}
        </div>
        {children}
      </PanelPage>
    </section>
  )
}

/** Name and photo for the summary card; a failed read leaves "Kullanıcı" and the neutral avatar. */
export function usePerson(enabled = true) {
  const [person, setPerson] = useState({ name: 'Kullanıcı', image: '' })
  const reload = useCallback(async () => {
    if (!enabled) return
    try {
      const { user } = await api('/api/auth/profile')
      setPerson({ name: user?.name || 'Kullanıcı', image: user?.avatar || '' })
    } catch { /* The page itself does not depend on the profile. */ }
  }, [enabled])
  useEffect(() => { void reload() }, [reload])
  return { person, reload }
}

/** Round photo with the mobile yellow ring; the icon stands in for a missing or broken photo. */
export function AccountPhoto({ src, icon: Icon, className }: { src?: string | null; icon: LucideIcon; className?: string }) {
  const [broken, setBroken] = useState('')
  const box = cn('size-11 shrink-0 rounded-full border-2 border-brand-500', className)
  return src && src !== broken
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" loading="lazy" onError={() => setBroken(src)} className={cn(box, 'object-cover')} />
    : <span aria-hidden data-photo-placeholder className={cn(box, 'flex items-center justify-center bg-white text-th-fg dark:bg-th-bg')}><Icon className="size-1/2" /></span>
}

type Stat = { icon: ComponentType<{ className?: string }>; tone: string; value: string | number; label: string }

/** Mobile "Profil Özeti"; "!" outranks the [data-account-panel] h2/p rules of globals.css. Yellow card with photo, name and three figures. */
export function ProfileSummary({ name, image, icon, subtitle, stats, children }: {
  name: string
  image?: string
  icon: LucideIcon
  subtitle: string
  stats: Stat[]
  children?: ReactNode
}) {
  const line = 'border-[rgba(255,213,102,0.45)] dark:border-brand-500/20'
  return (
    <section aria-label="Profil Özeti" className="rounded-[18px] border border-[rgba(255,213,102,0.35)] bg-[rgba(255,244,214,0.9)] p-4 shadow-[0_8px_20px_rgba(251,195,0,0.12)] lg:rounded-2xl dark:border-brand-500/20 dark:bg-brand-500/10">
      <h2 className="mb-2.5 !text-sm !font-bold !text-amber-500">Profil Özeti</h2>
      <div className="flex flex-col items-center gap-2 text-center lg:gap-1">
        <AccountPhoto src={image} icon={icon} className="mb-1 size-12 border-brand-500/60" />
        <p className="max-w-full break-words !text-[15px] !font-bold !text-th-fg">{name}</p>
        <p className="!text-xs !font-medium !text-th-fg-sub">{subtitle}</p>
      </div>
      <dl className={cn('mt-3 grid grid-cols-3 divide-x border-t pt-3', line, 'divide-[rgba(255,213,102,0.4)] dark:divide-brand-500/20')}>
        {stats.map(({ icon: Icon, tone, value, label }) => (
          <div key={label} className="flex min-w-0 items-center justify-center gap-1 px-1">
            <span aria-hidden className="shrink-0"><Icon className={cn('size-[18px]', tone)} /></span>
            <div className="flex min-w-0 flex-col-reverse text-center">
              <dt className="text-[10px] font-semibold text-th-fg-sub">{label}</dt>
              <dd className="text-base font-extrabold leading-tight text-th-fg">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
      {children && <div className={cn('mt-3 border-t pt-3', line)}>{children}</div>}
    </section>
  )
}

/** Mobile green list section around the white rows; from lg the ground is the card colour and only the title stays green (a darker one: 4.5:1 on white). */
export function ListSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-[18px] border border-emerald-500/30 bg-[rgba(220,252,231,0.95)] px-4 py-3.5 shadow-[0_8px_18px_rgba(16,185,129,0.08)] dark:bg-emerald-500/10 lg:rounded-2xl lg:border-th-border/10 lg:bg-white lg:shadow-sm lg:dark:bg-th-bg">
      <h2 className="mb-3 !text-[15px] !font-bold !text-emerald-500 lg:!text-emerald-700 lg:dark:!text-emerald-400">{title}</h2>
      {children}
    </section>
  )
}
