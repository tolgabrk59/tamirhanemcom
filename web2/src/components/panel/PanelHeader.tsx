'use client'

import Link from 'next/link'
import { ArrowLeft, LogIn, Moon, Sun } from '@/components/icons'
import NotificationBell from '@/components/layout/NotificationBell'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useAccount, login } from '@/lib/mobil'
import { isTabRoot, roleHome } from '@/lib/panelTabs'
import { useTitleBell } from '../../app/(panel)/isletmem/titleBell'
import { cn } from '@/lib/utils'
import { usePanelNav } from './PanelNav'
import { useGoBack } from './useGoBack'

// Phone header of the panel (mobile ProfileTab header): yellow gradient bar, round icon buttons on
// rgba(255,255,255,.25). The title is not a heading: the page keeps its own h1. Hidden from lg (the rail).
export default function PanelHeader() {
  const goBack = useGoBack()
  const { theme, toggleTheme } = useTheme()
  const { account, error, checking } = useAccount()
  const { role, path } = usePanelNav()
  // /isletmem carries its bell in the panel title (ServisPaneli.tsx:642-652): no second one here while it is drawn.
  const titleBell = useTitleBell()
  // Sub pages (no tab root of their own) get a back button; tab roots show the brand. Independent of the
  // role, so the SSR and the session check show the same control.
  const tabRoot = isTabRoot(path)
  const brand = <span className="font-display font-extrabold text-[#5A5A5A] text-sm">TamirHanem</span>
  const iconButton = 'flex items-center justify-center w-10 h-10 rounded-full bg-white/25 text-[#5A5A5A] hover:bg-white/40 transition-colors'
  // /profilim continues the bar with its own yellow header: a shadow would draw a line between the two.
  const shadow = path !== '/profilim' && 'shadow-lg'
  return (
    <header className={cn('lg:hidden fixed top-0 inset-x-0 z-40 h-14 bg-gradient-to-b from-[#FFD32E] to-[#FFC507]', shadow)}>
      <div className="h-full flex items-center justify-between gap-2 px-3">
        {!tabRoot ? (
          <button type="button" className={iconButton} aria-label="Geri" onClick={goBack}>
            <ArrowLeft size={20} />
          </button>
        ) : checking || error ? (
          // The role is not known: the same brand without a link.
          <span className={cn(iconButton, 'px-3 w-auto')}>{brand}</span>
        ) : (
          <Link href={roleHome(role)} prefetch={false} className={cn(iconButton, 'px-3 w-auto')} aria-label="TamirHanem ana sayfa">{brand}</Link>
        )}
        <div className="flex items-center gap-1.5">
  {account && !titleBell && <span data-tour="notification" className="inline-flex"><NotificationBell account={account} compact /></span>}
          <button type="button" className={iconButton} onClick={toggleTheme} aria-label={theme === 'dark' ? 'Aydınlık mod' : 'Karanlık mod'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {!account && (checking && !error ? (
            // Session still being checked: keep the slot so the bar does not jump.
            <span aria-hidden className={iconButton} />
          ) : (
            <button type="button" data-tour="login" className={iconButton} aria-label="Giriş Yap" onClick={login}>
              <LogIn size={18} />
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}
