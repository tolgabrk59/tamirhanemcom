import Link from 'next/link'
import { Suspense } from 'react'
import { CircleParking, MessageCircle, TriangleAlert } from '@/components/icons'
import CopyrightYear from '@/components/layout/CopyrightYear'
import { COMPANY, LEGAL_LINKS, SUPPORT } from '@/components/layout/legal'
import PanelHeader from './PanelHeader'
import PanelNav, { PanelTabBar, PublicSiteLink } from './PanelNav'
import PanelRail from './PanelRail'
import { cn } from '@/lib/utils'

// Rail width (PanelRail.RAIL_WIDTH, w-20): the content clears it with lg:pl-20 below.

/**
  Panel shell (server component): <lg a phone header plus the mobile tab bar on the tab roots only
  (panelTabs.ts isTabBarPath); ≥lg a left rail with the same five tabs and no bar. The page keeps the bar's
  65px of room only while the bar is drawn: body:has([data-panel-bar]) below lg (the shell is a server component
  and knows no path; the rule is CSS, so a role change or hydration moves nothing).
  The same way a page with a titled row ([data-panel-title], PanelPage.tsx PHONE_BAR) gets no room below lg (pt-0
  instead of pt-14): its row stands in the flow at the very top and is the bar there.
  Only the navigation leaves are client components; the page (children), the
  main landmark and the legal footer stand beside PanelNav, not inside it: they render on the server, and a role
  change in its context while the page still hydrates would replace the server text with the loading screen.
  A page marked data-full-screen (/asistan) fills the phone screen like the app does: below md its legal footer is hidden.
  From lg main is a column for that page, so the page can fill the window down to the footer.
*/
export default function PanelShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PanelNav>
        <PanelHeader />
        <PanelRail />
        <PanelTabBar />
      </PanelNav>
      <div className="group/shell min-h-screen max-md:has-[[data-full-screen]]:min-h-dvh lg:has-[[data-full-screen]]:[&>main]:flex lg:has-[[data-full-screen]]:[&>main]:flex-col flex flex-col pt-14 lg:pl-20 lg:pt-14 pb-8 max-lg:[body:has([data-panel-bar])_&]:pb-[calc(65px+env(safe-area-inset-bottom))] max-lg:[body:has([data-panel-title])_&]:pt-0">
        {/* A page that suspends while hydrating inside a bare <main> is redrawn (React #418); a Suspense
            boundary under main lets the server HTML stay in place until the page is ready. */}
        <main className="flex-1"><Suspense>{children}</Suspense></main>
        <PanelFooter />
      </div>
    </>
  )
}

const pill = 'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current'
const legalLink = 'hover:text-th-fg-sub lg:hover:text-th-fg transition-colors'

function PanelFooter() {
  return (
    <footer className="max-md:group-has-[[data-full-screen]]/shell:hidden mx-auto w-full max-w-6xl px-4 md:px-6 xl:px-8 py-6 text-center space-y-2 text-[11px] text-th-fg-muted lg:text-th-fg-sub">
      {/* The support links stand twice, one of them display:none at every width: on top as pills from lg, under the
          legal links as text below it. CSS order would leave the Tab order behind the eye on one of the two. */}
      <nav aria-label="Destek" className="hidden lg:flex flex-wrap items-center justify-center gap-2.5 pb-2">
        <a href={SUPPORT.whatsapp} target="_blank" rel="noopener noreferrer" className={cn(pill, 'border-green-300 bg-green-100 text-green-800 hover:bg-green-200 dark:border-green-500/40 dark:bg-green-500/15 dark:text-green-300 dark:hover:bg-green-500/25')}>
          <MessageCircle aria-hidden className="size-4 shrink-0" />WhatsApp Destek
        </a>
        <Link href={SUPPORT.wrongPark} prefetch={false} className={cn(pill, 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25')}>
          <CircleParking aria-hidden className="size-4 shrink-0" />Hatalı Park Bildirimi
        </Link>
        <Link href={SUPPORT.report} prefetch={false} className={cn(pill, 'border-red-300 bg-red-100 text-red-800 hover:bg-red-200 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25')}>
          <TriangleAlert aria-hidden className="size-4 shrink-0" />Hata Bildir
        </Link>
      </nav>
      {/* max-lg: the hidden row above is still a sibling, so space-y would push this first visible one down. */}
      <nav aria-label="Yasal" className="max-lg:!mt-0">
        <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
          {LEGAL_LINKS.map(link => (
            <li key={link.href}>
              <Link href={link.href} prefetch={false} className={legalLink}>{link.label}</Link>
            </li>
          ))}
          <PublicSiteLink />
        </ul>
      </nav>
      <nav aria-label="Destek" className="lg:hidden flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        <a href={SUPPORT.whatsapp} target="_blank" rel="noopener noreferrer" className="hover:text-th-fg-sub transition-colors">WhatsApp Destek</a>
        <Link href={SUPPORT.wrongPark} prefetch={false} className="hover:text-th-fg-sub transition-colors">Hatalı Park Bildirimi</Link>
        <Link href={SUPPORT.report} prefetch={false} className="hover:text-th-fg-sub transition-colors">Hata Bildir</Link>
      </nav>
      {/* Below xl three lines, as before. From xl one: name · registry · copyright; the dots are drawn, not text. Not from lg: the line needs about 1048 px and wrapped behind a dot. */}
      <div className="space-y-2 xl:flex xl:flex-wrap xl:items-baseline xl:justify-center xl:gap-x-2 xl:gap-y-1 xl:space-y-0">
        <p>{COMPANY.name}</p>
        <p className="text-[10px] xl:before:mr-2 xl:before:content-['·']">{COMPANY.registry}</p>
        <p className="xl:before:mr-2 xl:before:content-['·']">&copy; <CopyrightYear initialYear={new Date().getFullYear()} /> Next AI Teknoloji · TamirHanem. Tüm hakları saklıdır.</p>
      </div>
    </footer>
  )
}
