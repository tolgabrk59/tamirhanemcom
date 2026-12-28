import Link from 'next/link'
import { Suspense } from 'react'
import CopyrightYear from '@/components/layout/CopyrightYear'
import { COMPANY, LEGAL_LINKS, SUPPORT } from '@/components/layout/legal'
import PanelHeader from './PanelHeader'
import PanelNav, { PanelTabBar, PublicSiteLink } from './PanelNav'
import PanelRail from './PanelRail'

// Rail width (PanelRail.RAIL_WIDTH, w-20): the content clears it with lg:pl-20 below.

/**
  Panel shell (server component): <lg a phone header plus the mobile tab bar on the tab roots only
  (panelTabs.ts isTabBarPath); ≥lg a left rail with the same five tabs and no bar. The page keeps the bar's
  65px of room only while the bar is drawn: body:has([data-panel-bar]) below lg (the shell is a server component
  and knows no path; the rule is CSS, so a role change or hydration moves nothing).
  Only the navigation leaves are client components; the page (children), the
  main landmark and the legal footer stand beside PanelNav, not inside it: they render on the server, and a role
  change in its context while the page still hydrates would replace the server text with the loading screen.
  A page marked data-full-screen (/asistan) fills the phone screen like the app does: below md its legal footer is hidden.
*/
export default function PanelShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PanelNav>
        <PanelHeader />
        <PanelRail />
        <PanelTabBar />
      </PanelNav>
      <div className="group/shell min-h-screen max-md:has-[[data-full-screen]]:min-h-dvh flex flex-col pt-14 lg:pl-20 lg:pt-6 pb-8 max-lg:[body:has([data-panel-bar])_&]:pb-[calc(65px+env(safe-area-inset-bottom))]">
        {/* A page that suspends while hydrating inside a bare <main> is redrawn (React #418); a Suspense
            boundary under main lets the server HTML stay in place until the page is ready. */}
        <main className="flex-1"><Suspense>{children}</Suspense></main>
        <PanelFooter />
      </div>
    </>
  )
}

function PanelFooter() {
  return (
    <footer className="max-md:group-has-[[data-full-screen]]/shell:hidden mx-auto w-full max-w-6xl px-4 md:px-6 xl:px-8 py-6 text-center space-y-2 text-[11px] text-th-fg-muted">
      <nav aria-label="Yasal">
        <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
          {LEGAL_LINKS.map(link => (
            <li key={link.href}>
              <Link href={link.href} prefetch={false} className="hover:text-th-fg-sub transition-colors">{link.label}</Link>
            </li>
          ))}
          <PublicSiteLink />
        </ul>
      </nav>
      <nav aria-label="Destek" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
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
