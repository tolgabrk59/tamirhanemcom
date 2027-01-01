'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Suspense } from 'react'
import { Moon, Sun } from '@/components/icons'
import { IonPerson, MciLogin } from '@/components/icons/mobil'
import { ASSISTANT_IMAGE, TabBadge, tabLabel } from '@/components/layout/MobileTabs'
import NotificationBell from '@/components/layout/NotificationBell'
import { useTitleBell } from '../../app/(panel)/isletmem/titleBell'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useAccount, login } from '@/lib/mobil'
import { isTabSelected, panelTabs, roleHome, type PanelTab } from '@/lib/panelTabs'
import { cn } from '@/lib/utils'
import { usePanelNav } from './PanelNav'

// Mobile tab bar colours (app/(tabs)/_layout.tsx COLORS).
// Both dark on the yellow ground, like the app's; the selected tab is told by its highlight and bold label.
const ACTIVE_ICON = '#5A5A5A'
const INACTIVE_ICON = '#5A5A5A'

// Rail width (icon over its label); PanelShell clears it from lg with lg:pl-20.
export const RAIL_WIDTH = 'w-20'

/** Desktop rail: the five tabs with their labels, plus bell, theme and account at the bottom. From lg only. */
export default function PanelRail() {
  return (
    // z-[39]: under the header ground (z-40), so the rail's shadow begins below the top bar: no joint on the flat yellow.
    <Suspense fallback={<nav aria-hidden className={cn('hidden lg:flex fixed top-0 left-0 bottom-0', RAIL_WIDTH, 'bg-[#FBC300] z-[39]')} />}>
      <Rail />
    </Suspense>
  )
}

function Rail() {
  const { role, checking, count, path } = usePanelNav()
  const { account, error } = useAccount()
  const { theme, toggleTheme } = useTheme()
  // /isletmem carries its bell in the panel title (ServisPaneli.tsx:642-652): no second one here while it is drawn.
  const titleBell = useTitleBell()
  const tabs = panelTabs(role)
  const owner = role === 'owner'
  const brand = <Image src="/brand-logo.png" alt="TamirHanem" width={40} height={40} className="h-10 w-10 object-contain" />
  const button = 'flex flex-col items-center justify-center gap-1 w-16 h-14 rounded-2xl transition-colors'
  return (
    <nav aria-label="Uygulama" className={cn('hidden lg:flex fixed top-0 left-0 bottom-0 z-[39] flex-col items-center py-4 bg-[#FBC300] shadow-lg', RAIL_WIDTH)}>
      {checking || error ? (
        // The role is not known: the same logo without a link.
        <span className="flex items-center justify-center w-16 h-12 mb-3">{brand}</span>
      ) : (
        <Link href={roleHome(role)} prefetch={false} className="flex items-center justify-center w-16 h-12 mb-3" aria-label="TamirHanem ana sayfa">{brand}</Link>
      )}
      <ul className="flex flex-col items-center gap-1">
        {tabs.map((tab: PanelTab, i) => {
          const selected = isTabSelected(tabs, i, path)
          return (
            <li key={tab.id}>
              {checking ? (
                <span aria-hidden className={cn(button, 'animate-pulse')}>
                  <span className="w-7 h-7 rounded-full bg-white/60" />
                  <span className="w-10 h-2 rounded bg-white/60" />
                </span>
              ) : (
                <Link
                  href={tab.url}
                  prefetch={false}
                  data-tour={owner ? undefined : tab.tour}
                  aria-current={selected ? 'page' : undefined}
                  aria-label={tabLabel(tab.title, i === 1 ? count : 0)}
                  className={cn(button, 'relative', i === 2 ? 'bg-[#5A5A5A] ring-2 ring-[#FBC300]' : selected ? 'bg-white/35' : 'hover:bg-white/20')}
                >
                  {/* The assistant shows the short label of the phone bar (MobileTabs.tsx); its full name stays in aria-label. */}
                  {i === 2
                    ? <Image src={ASSISTANT_IMAGE} alt="" width={28} height={28} unoptimized />
                    : <tab.Icon size={20} color={selected ? ACTIVE_ICON : INACTIVE_ICON} />}
                  <span className={cn('text-[11px] font-semibold leading-none whitespace-nowrap', i === 2 ? 'text-[#FBC300]' : selected ? 'text-mobile-ink' : 'text-mobile-text')}>{i === 2 ? 'Asistan' : tab.title}</span>
                  {i === 1 && count > 0 && (
                    <TabBadge count={count} className="top-0.5 right-2" />
                  )}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-auto flex flex-col items-center gap-1">
  {account && !titleBell && <span data-tour="notification" className="inline-flex"><NotificationBell account={account} compact /></span>}
        <button type="button" className={cn(button, 'h-11 bg-white/25 hover:bg-white/40')} onClick={toggleTheme} aria-label={theme === 'dark' ? 'Aydınlık mod' : 'Karanlık mod'}>
          {theme === 'dark' ? <Sun size={18} color={ACTIVE_ICON} /> : <Moon size={18} color={ACTIVE_ICON} />}
        </button>
        {account ? (
          <Link href="/profilim" prefetch={false} className={cn(button, 'h-11 hover:bg-white/20')} aria-label="Hesabım">
            <IonPerson size={18} color={ACTIVE_ICON} />
          </Link>
        ) : !checking || error ? (
          <button type="button" data-tour="login" className={cn(button, 'h-11 hover:bg-white/20')} onClick={login} aria-label="Giriş Yap">
            <MciLogin size={18} color={ACTIVE_ICON} />
          </button>
        ) : (
          // Session still being checked: keep the slot so the layout does not jump.
          <span aria-hidden className={cn(button, 'h-11')} />
        )}
      </div>
    </nav>
  )
}
