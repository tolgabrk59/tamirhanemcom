'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAccount, useRole } from '@/lib/mobil'
import MobileTabs, { useAppointmentBadge } from '@/components/layout/MobileTabs'
import { useAppointmentEvents } from '@/lib/appointmentEvents'
import { isTabBarPath } from '@/lib/panelTabs'

type PanelNavState = { role: 'guest' | 'customer' | 'owner'; checking: boolean; count: number; path: string }
const PanelNavContext = createContext<PanelNavState>({ role: 'guest', checking: true, count: 0, path: '' })

/** From lg the rail stands on every page; below lg the bar is on the tab roots only (panelTabs.ts isTabBarPath). Read after mount: the server knows no viewport. */
function useDesktop() {
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(min-width: 1024px)')
    const update = () => setDesktop(query.matches)
    update()
    // Safari before 14 has no addEventListener on a MediaQueryList: the legacy pair there, and only the first
    // reading where neither exists. Without this the effect would throw and take the shell down.
    if (typeof query.addEventListener !== 'function') {
      if (typeof query.addListener !== 'function') return
      query.addListener(update)
      return () => query.removeListener(update)
    }
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return desktop
}

/**
  The one live piece of the panel navigation: role and the appointment badge are read here once
  (one request, one socket) and handed to the rail and the tab bar through context. The page itself
  (children of the shell) is not wrapped: it stays server-rendered. The socket is open on every page at
  every width (the app keeps it global: its past appointments, inbox, discount rights and bell refresh from
  its events on a sub page too) and depends on the account only, so a route change leaves it standing.
  The count is asked where it is shown: on the pages of the bar, and from lg on every page for the rail;
  a sub page below lg only skips that request.
*/
export function PanelNav({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const { account } = useAccount()
  const { role, checking } = useRole()
  const desktop = useDesktop()
  useAppointmentEvents(account)
  // Asked on the bar's pages; from lg on every page, where the rail shows the count too. live: false — the
  // socket is the one opened above; the hook's own stays closed (the public site bar keeps its default).
  const [count] = useAppointmentBadge(account, role === 'owner', path, isTabBarPath(path, role === 'owner') || desktop, false)
  return <PanelNavContext.Provider value={{ role, checking, count, path }}>{children}</PanelNavContext.Provider>
}

export default PanelNav

export const usePanelNav = () => useContext(PanelNavContext)

/**
  The phone tab bar: count from the context (no second query), sized fallback while useSearchParams settles.
  Drawn on the tab roots only (panelTabs.ts isTabBarPath; for the owner his Kazanç tab too): a sub page gets no bar, no fallback and no strip,
  and the shell keeps no room for it there.
*/
export function PanelTabBar() {
  const { count, path, role } = usePanelNav()
  if (!isTabBarPath(path, role === 'owner')) return null
  return (
    <MobileTabs
      tone="panel"
      badge={count}
      fallback={<div aria-hidden className="lg:hidden fixed bottom-0 inset-x-0 h-[65px] rounded-t-[20px] bg-gradient-to-r from-[#FFD32E] to-[#FFC507]" data-panel-bar />}
    />
  )
}

/** Footer item for guests: the public site. A signed-in user (or one still being checked) has no way out to '/'. */
export function PublicSiteLink() {
  const { account, error, checking } = useAccount()
  if (account || error || checking) return null
  return (
    <li>
      <Link href="/" className="font-semibold hover:text-th-fg-sub lg:hover:text-th-fg transition-colors" prefetch={false}>Normal Site</Link>
    </li>
  )
}
