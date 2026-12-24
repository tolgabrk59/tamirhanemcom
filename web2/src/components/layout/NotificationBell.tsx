'use client'

import { useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import type { Account } from '@/lib/business-selection'
import { portalRoot } from '@/lib/portalRoot'
import { useUnreadCount } from '@/lib/notification-badge'
import NotificationPanel from './NotificationPanel'

export default function NotificationBell({ account, compact }: { account: Account | null; compact?: boolean }) {
  const path = usePathname()
  const business = path === '/isletmem' && !!account?.service
  const count = useUnreadCount(business)
  const limit = business ? 9 : 99
  const badge = count > limit ? limit + '+' : count || ''
  const style = compact ? 'relative p-2 text-brand-950'
    : 'relative w-10 h-10 rounded-xl flex items-center justify-center border border-th-border/10 hover:border-brand-500/30 bg-th-overlay/[0.04] hover:bg-th-overlay/[0.08] text-th-fg-sub hover:text-brand-500 transition-all duration-300'
  const icon = <>
    <Bell size={compact ? 20 : 18} />
    {badge && <span className="absolute -top-1 -right-1 min-w-4 px-1 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{badge}</span>}
  </>
  if (business || path === '/oto-yikama') {
    if (!account) return null
    return <PanelTrigger key={[path, account.id, account.service?.id].join('/')} account={account} className={style}
      label={count ? 'Bildirimler, ' + count + ' okunmamış' : 'Bildirimler'}>{icon}</PanelTrigger>
  }
  return <Link href="/profilim/bildirimler" aria-label="Bildirimler" className={style}>{icon}</Link>
}

function PanelTrigger({ account, className, label, children }: {
  account: Account; className: string; label: string; children: React.ReactNode
}) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    show(false)
    requestAnimationFrame(() => trigger.current?.focus({preventScroll:true}))
  }, [])
  return <>
    <button ref={trigger} type="button" className={className} aria-label={label} aria-haspopup="dialog"
      aria-expanded={open} onClick={() => show(true)}>{children}</button>
    {open && createPortal(<NotificationPanel account={account} close={close} />, portalRoot())}
  </>
}
