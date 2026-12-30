'use client'
// The landing page of the service the app lists as "Yol Yardım" and answers with its "Yakında Aktif" window. The
// service is not open: the page says what it is in general words only (no number, price, partner or time is promised)
// and offers the same waiting list as the shortcut (ServiceWaitlist, the app's "Açılınca Bana Haber Ver").
import { useState } from 'react'
import Link from 'next/link'
import { MciBellRingOutline, MciChevronRight, MciClockOutline, MciTowTruck } from '@/components/icons/mobil'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { ServiceWaitlist } from '@/components/ServiceWaitlist'
import { useAccount } from '@/lib/mobil'

export default function YolYardimPage() {
  // The window asks a guest to sign in: it is not opened before the stored session is read.
  const { account, checking } = useAccount()
  const [waiting, show] = useState(false)

  return (
    // The bottom padding clears the tab bar of the site and what floats above it on the phone.
    <div className="min-h-screen pt-20 pb-32 lg:pt-28 lg:pb-16">
      {/* Background glow */}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* The app's "Yakında Aktif" window as the page: the tile, the name, the pill, its sentence and the action, in
          that order, so the action is on the first screen of a phone. */}
      <section className="section-container">
        <AnimatedSection>
          <div className="glass-card mx-auto max-w-md px-6 py-7 text-center md:p-10">
            <div className="mx-auto mb-4 grid size-16 place-items-center rounded-[20px] bg-[#EF4444]/10 text-[#EF4444]">
              <MciTowTruck aria-hidden size={32} />
            </div>
            <h1 className="mb-3 text-2xl font-display font-extrabold text-th-fg md:text-3xl">Yol Yardım</h1>
            <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[#FFC507]/10 px-3 py-1 text-xs font-bold tracking-wide text-th-fg">
              <MciClockOutline aria-hidden size={12} />
              Yakında Aktif
            </p>
            <p className="mx-auto mb-6 max-w-xs text-sm text-th-fg-sub">
              Bu hizmet çok yakında aktif olacak. Açıldığında size haber vermemizi ister misiniz?
            </p>
            <button
              type="button"
              aria-haspopup="dialog"
              disabled={checking}
              onClick={() => show(true)}
              className="btn-gold inline-flex w-full items-center justify-center gap-2 px-6 py-4 text-sm disabled:opacity-60"
            >
              <MciBellRingOutline aria-hidden className="w-4 h-4" />
              Açılınca Bana Haber Ver
            </button>
            <Link
              href="/hizmet-sec"
              className="mt-2 inline-flex min-h-11 items-center gap-1 px-4 text-sm font-semibold text-th-fg-sub hover:text-th-fg"
            >
              Açık hizmetleri gör
              <MciChevronRight aria-hidden className="w-4 h-4" />
            </Link>
          </div>
        </AnimatedSection>

        {/* What the service is, in general words; under the action. */}
        <AnimatedSection delay={0.1}>
          <p className="mx-auto mt-6 max-w-md text-center text-sm text-th-fg-sub">
            Aracınız yolda kaldığında çekici ve yol yardım hizmeti veren işletmelere Tamirhanem üzerinden ulaşabilmeniz için hazırlanan hizmet.
          </p>
        </AnimatedSection>
      </section>

      {waiting && <ServiceWaitlist mode="roadside" userId={account?.id} close={() => show(false)} />}
    </div>
  )
}
