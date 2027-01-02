import { Suspense } from 'react'
import Footer from '@/components/layout/Footer'
import { Sidebar, Header } from '@/components/layout/ClientChrome'
import MobileTabs from '@/components/layout/MobileTabs'

/**
  Public site chrome shared by the (public) and (panel) route groups and by not-found:
  Sidebar, Header, MobileTabs and the padded column holding <main> and the Footer.
  The root layout keeps only html/body, ThemeProvider and the session-level hosts.
*/
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Sidebar />
      <Header />
      <MobileTabs />
      <div className="lg:pl-16 lg:pb-16 pb-[calc(65px+env(safe-area-inset-bottom))] pt-14 lg:pt-16 min-h-screen flex flex-col">
        {/* Same reason as PanelShell: a suspending page inside a bare <main> is redrawn while hydrating (React #418). */}
        <main className="flex-1"><Suspense>{children}</Suspense></main>
        <Footer initialYear={new Date().getFullYear()} />
      </div>
    </>
  )
}
