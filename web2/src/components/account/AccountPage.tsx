'use client'
import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  title: string
  subtitle?: string
  icon?: LucideIcon
  // true: history.back (profilim when there is no history); string: fixed href; false: no back link
  back?: boolean | string
  onBack?: () => void
  actions?: ReactNode
  className?: string
  children: ReactNode
}

// Shared shell for the mobile-mirrored account pages (back link, icon title, body).
export default function AccountPage({ title, subtitle, icon: Icon, back = true, onBack, actions, className, children }: Props) {
  const router = useRouter()
  const goBack = () => {
    if (onBack) return onBack()
    if (typeof back === 'string') return router.push(back)
    if (history.length > 1) router.back()
    else router.push('/profilim')
  }
  return (
    <section data-account-panel className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16">
      <div className={cn('max-w-3xl mx-auto px-4 py-6 space-y-5', className)}>
        {back && (
          <button
            type="button"
            onClick={goBack}
            className="flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold transition-colors duration-200 group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200" />
            Geri
          </button>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {Icon && (
            <div className="w-10 h-10 rounded-xl bg-brand-500/15 flex items-center justify-center">
              <Icon className="w-5 h-5 text-brand-950 dark:text-gold" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-th-fg truncate">{title}</h1>
            {subtitle && <p className="text-sm text-th-fg-sub">{subtitle}</p>}
          </div>
          {actions}
        </div>
        {children}
      </div>
    </section>
  )
}
