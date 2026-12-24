'use client'

import { createContext, useContext } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAccount, useRole } from '@/lib/mobil'
import MobileTabs, { useAppointmentBadge } from '@/components/layout/MobileTabs'

type PanelNavState = { role: 'guest' | 'customer' | 'owner'; checking: boolean; count: number; path: string }
const PanelNavContext = createContext<PanelNavState>({ role: 'guest', checking: true, count: 0, path: '' })

/**
  The one live piece of the panel navigation: role and the appointment badge are read here once
  (one request, one socket) and handed to the rail and the tab bar through context. The page itself
  (children of the shell) is not wrapped: it stays server-rendered.
*/
export function PanelNav({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const { account } = useAccount()
  const { role, checking } = useRole()
  const [count] = useAppointmentBadge(account, role === 'owner', path)
  return <PanelNavContext.Provider value={{ role, checking, count, path }}>{children}</PanelNavContext.Provider>
}

export default PanelNav

export const usePanelNav = () => useContext(PanelNavContext)

/** The phone tab bar: count from the context (no second query), sized fallback while useSearchParams settles. */
export function PanelTabBar() {
  const { count } = usePanelNav()
  return (
    <MobileTabs
      tone="panel"
      badge={count}
      fallback={<div aria-hidden className="lg:hidden fixed bottom-0 inset-x-0 h-[65px] rounded-t-[20px] bg-gradient-to-r from-[#FFD32E] to-[#FFC507]" />}
    />
  )
}

/** Footer item for guests: the public site. A signed-in user (or one still being checked) has no way out to '/'. */
export function PublicSiteLink() {
  const { account, error, checking } = useAccount()
  if (account || error || checking) return null
  return (
    <li>
      <Link href="/" className="font-semibold hover:text-th-fg-sub transition-colors">Normal Site</Link>
    </li>
  )
}
