'use client'

import Link from 'next/link'
import { Moon, Sun } from '@/components/icons'
import { MciArrowLeft, MciLogin } from '@/components/icons/mobil'
import NotificationBell from '@/components/layout/NotificationBell'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useAccount, login } from '@/lib/mobil'
import { isTabRoot, roleHome } from '@/lib/panelTabs'
import { useTitleBell } from '../../app/(panel)/isletmem/titleBell'
import { HomeAvatar, HomeFavoriteButton, HomeIdentity } from '../../app/(panel)/oto-yikama/HomeHeader'
import { cn } from '@/lib/utils'
import { usePanelNav } from './PanelNav'
import { useGoBack } from './useGoBack'

// Where a page draws a titled row (PanelPage / AccountPage, [data-panel-title]) that row is the bar on the phone: it
// sticks in the flow at the top of the page and paints its own ground (PanelPage PHONE_BAR). The bar keeps its
// bell, theme and login in a fixed layer above it (z 45); its own ground stays under the row as the fallback. The row
// leaves the right 44px to ONE button, as the app's header: the bell of a signed-in user (36px, its own size; none
// where the page carries its own), the login of a guest (a 32px circle like the app's; the touch area stays 44px
// through a transparent ::before). The theme button is hidden under a titled row (it stays on the tab roots, which
// have no titled row) and no empty slot is kept, so the row's grid stays symmetric and its title centred on the screen.
// Written out in full: Tailwind only makes the classes it can read in the source.
const TITLED_BAR = 'max-lg:[body:has([data-panel-title])_&]:h-[88px]'
const TITLED_HIDDEN = 'max-lg:[body:has([data-panel-title])_&]:hidden'
// 52px: 8 + 44 (the room PanelPage leaves at the right of its title column).
const TITLED_NARROW = 'max-lg:[body:has([data-panel-title])_&]:w-[52px] max-lg:[body:has([data-panel-title])_&]:gap-0 max-lg:[body:has([data-panel-title])_&]:pr-2'
const TITLED_SMALL = 'max-lg:[body:has([data-panel-title])_&]:w-8 max-lg:[body:has([data-panel-title])_&]:h-8'
const TITLED_BELL = 'max-lg:[body:has([data-panel-title])_&]:size-9'
// 32 + 6 each side: the 44px touch area of the small circles.
const TOUCH_44 = 'relative before:absolute before:-inset-1.5 before:content-[""]'
const LAYER = 'fixed top-0 z-[45] flex items-center pointer-events-none [&>*]:pointer-events-auto'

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
  // The wash home (Pano layout) keeps the brand at the left for a signed-in customer too: the photo moves to the right,
  // and from lg the name tag with its location line stands before the bell. The photo and the name open the profile
  // (/profilim); the location line under the name keeps its own action. The other tab roots keep the app's header.
  // /hizmet-sec is the customer's service picker (WashHome) and gets the same bar as the wash home.
  const washHome = (path === '/oto-yikama' || path === '/hizmet-sec') && !account?.service
  const home = washHome && !!account
  // The public site's wordmark (layout/Sidebar.tsx: Inter 800, tight tracking) and its slogan "Her araç kıymetlidir"
  // (Georgia italic), both #5A5A5A, in the 56px bar from lg. The user's sizing 2027-01-02: the wordmark 36px (60px filled
  // the whole bar) and the slogan at the far right of the room, against the round buttons. Below lg the logo pill stays.
  const brand = (
    <span className="flex items-center gap-2">
      <span className="flex items-center gap-2 lg:hidden">
        <img alt="" src="/brand-logo.png" className="h-8 w-8 shrink-0 rounded-lg" />
        <span className="font-display font-extrabold text-[#5A5A5A] text-sm max-[379px]:hidden">TamirHanem</span>
      </span>
      <span className="hidden whitespace-nowrap text-[36px] font-extrabold leading-none tracking-[-0.9px] text-[#5A5A5A] lg:block" style={{ fontFamily: 'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' }}>tamirhanem</span>
    </span>
  )
  // The slogan stands in the right layer (which spans the bar from lg), pushed to the end of the room before the buttons.
  const slogan = account && !washHome ? null : (
    <span className="ml-auto hidden whitespace-nowrap pr-6 text-[18px] italic leading-none text-[#5A5A5A] lg:block" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>“Her araç kıymetlidir”</span>
  )
  const iconButton = cn('flex items-center justify-center w-10 h-10 rounded-full border border-white/30 bg-white/25 text-[#5A5A5A] hover:bg-white/40 transition-colors', TOUCH_44)
  const slot = 'flex w-10 h-10 shrink-0 items-center justify-center'
  const avatarLink = account && (
    <Link href="/profilim" prefetch={false} className={cn(iconButton, 'shrink-0 overflow-hidden border-2 border-white bg-[#FFF4D1]')} aria-label="Profilim">
      <HomeAvatar accountId={account.id} />
    </Link>
  )
  // The wash home from lg: the photo and the name stand before the wordmark, at the left of the bar (the user's trial 2027-01-02).
  const washIdentity = washHome && account && (
    <div className="mr-4 hidden items-center gap-1.5 lg:flex">{avatarLink}<HomeIdentity key={account.id} accountId={account.id} /></div>
  )
  const identity = account && (
    <>
      {avatarLink}
      <HomeIdentity key={account.id} accountId={account.id} />
    </>
  )
  // /profilim continues the bar with its own yellow header: a shadow would draw a line between the two.
  const shadow = path !== '/profilim' && 'shadow-lg'
  return (
    <header data-panel-header>
      {/* The ground: 56px, 88px under a titled row. The strip under a fixed box of a page (z-30) stays below it. */}
      {/* From lg the ground stands over the rail and its shadow is clipped at its own left edge: the frame's shadow is one
          inner L (under the top bar from the rail, beside the rail under it), nothing is drawn on the yellow itself. */}
      <div aria-hidden className={cn('fixed top-0 inset-x-0 z-40 h-14 lg:left-20', 'bg-[#FBC300]', shadow, TITLED_BAR, 'lg:[clip-path:inset(-40px_0_-40px_0)]')} />
      {/* Left: the brand, or Geri on a sub page. Under a titled row the row draws Geri itself. */}
      <div className={cn(LAYER, 'left-0 h-14 pl-3 lg:left-20', TITLED_HIDDEN)}>
        {!tabRoot ? (
          <button type="button" className={iconButton} aria-label="Geri" onClick={goBack}>
            <MciArrowLeft size={24} />
          </button>
        ) : checking || error ? (
          // The role is not known: the same brand without a link.
          <span className={cn(iconButton, 'px-3 w-auto', 'lg:bg-transparent lg:border-0')}>{brand}</span>
        ) : identity && !washHome ? (
          identity
        ) : (
          <>
            {washIdentity}
            <Link href={roleHome(role)} prefetch={false} className={cn(iconButton, 'px-3 w-auto', 'lg:bg-transparent lg:border-0')} aria-label="TamirHanem ana sayfa">{brand}</Link>
          </>
        )}
        {account && !tabRoot && <div className="ml-1 hidden lg:flex items-center">{identity}</div>}
      </div>
      {/* Right: bell, theme, login. One button under a titled row (the row's 44px); otherwise only what is drawn. */}
      {/* justify-end: without the slogan (a signed-in user on another tab root) the buttons would start at the layer's left, over the photo. */}
      <div className={cn(LAYER, 'right-0 h-14 justify-end gap-1.5 pr-3 max-lg:w-auto lg:left-20', TITLED_BAR, TITLED_NARROW)}>
          {tabRoot && slogan}
          {account && !titleBell && <span data-tour="notification" className={cn(slot, 'rounded-full border border-white/30 bg-white/25', TITLED_BELL)}><NotificationBell account={account} compact /></span>}
          {home && <HomeFavoriteButton className={iconButton} />}
          <button type="button" className={cn(iconButton, TITLED_HIDDEN)} onClick={toggleTheme} aria-label={theme === 'dark' ? 'Aydınlık mod' : 'Karanlık mod'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {!account && (checking && !error ? (
            // Session still being checked: keep the slot so the bar does not jump.
            <span aria-hidden className={iconButton} />
          ) : (
              <button type="button" data-tour="login" className={cn(iconButton, TITLED_SMALL)} aria-label="Giriş Yap" onClick={login}>
              <MciLogin size={22} />
            </button>
          ))}
          {washHome && <span className="lg:hidden">{avatarLink}</span>}
      </div>
    </header>
  )
}
