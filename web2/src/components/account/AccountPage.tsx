'use client'
import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { type LucideIcon } from '@/components/icons'
import { api } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import PanelBack from '@/components/panel/PanelBack'
import PanelPage from '@/components/panel/PanelPage'
import { useGoBack } from '@/components/panel/useGoBack'

type Props = {
  title: string
  /** Mobile header look: 20px title that may take a second line, and no gap for the back link hidden below lg. */
  mobileTitle?: boolean
  subtitle?: string
  icon?: LucideIcon
  // true: history.back (profilim when there is no history); string: fixed href; false: no back link
  back?: boolean | string
  onBack?: () => void
  actions?: ReactNode
  className?: string
  children: ReactNode
}

// Shared shell for the mobile-mirrored account pages (back link, icon title, body). From lg the header is one row like
// PanelPage's: arrow, title, actions, without the icon box.
export default function AccountPage({ title, mobileTitle, subtitle, icon: Icon, back = true, onBack, actions, className, children }: Props) {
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
        <div className="space-y-5 lg:flex lg:items-center lg:gap-3 lg:space-y-0">
          {back && <PanelBack onClick={go} phone={!!onBack} />}
          <div className={cn('flex flex-wrap items-center gap-3 lg:min-w-0 lg:flex-1', mobileTitle && !onBack && '!mt-0')}>
            {Icon && (
              <div className="w-9 h-9 rounded-[10px] bg-mobile-icon dark:bg-brand-500/15 flex items-center justify-center lg:hidden">
                <Icon className="w-5 h-5 text-brand-950 dark:text-gold" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className={mobileTitle ? 'text-xl font-black text-th-fg lg:font-display lg:text-3xl lg:font-extrabold lg:tracking-tight' : 'font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-th-fg truncate'}>{title}</h1>
              {subtitle && <p className="text-sm lg:text-base text-th-fg-sub">{subtitle}</p>}
            </div>
            {actions}
          </div>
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
    : <span aria-hidden data-photo-placeholder className={cn(box, 'flex items-center justify-center bg-white text-orange-500 dark:bg-th-bg')}><Icon className="size-1/2" /></span>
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
    <section aria-label="Profil Özeti" className="rounded-2xl border border-[rgba(255,213,102,0.35)] bg-[rgba(255,244,214,0.9)] p-4 shadow-[0_8px_20px_rgba(255,197,7,0.12)] dark:border-brand-500/20 dark:bg-brand-500/10">
      <h2 className="mb-2.5 !text-sm !font-bold !text-amber-500">Profil Özeti</h2>
      <div className="flex flex-col items-center gap-1 text-center">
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
    <section aria-label={title} className="min-w-0 rounded-2xl border border-emerald-500/30 bg-[rgba(220,252,231,0.95)] px-4 py-3.5 shadow-[0_8px_18px_rgba(16,185,129,0.08)] dark:bg-emerald-500/10 lg:border-th-border/10 lg:bg-white lg:shadow-sm lg:dark:bg-th-bg">
      <h2 className="mb-3 !text-[15px] !font-bold !text-emerald-500 lg:!text-emerald-700 lg:dark:!text-emerald-400">{title}</h2>
      {children}
    </section>
  )
}
