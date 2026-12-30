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
    <div className="min-h-screen pt-24 pb-16">
      {/* Background glow */}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Hero Section */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-500/10 border border-brand-500/20 mb-6">
              <MciTowTruck aria-hidden className="w-4 h-4 text-th-fg icon-accent" />
              <span className="text-sm font-semibold text-brand-500">Yol Yardım</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-extrabold mb-4">
              Yol <span className="text-gold">Yardım</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto">
              Aracınız yolda kaldığında çekici ve yol yardım hizmeti veren işletmelere Tamirhanem üzerinden ulaşabilmeniz için hazırlanan hizmet.
            </p>
          </div>
        </AnimatedSection>

        {/* Coming soon */}
        <AnimatedSection delay={0.1}>
          <div className="glass-card p-8 md:p-12 text-center">
            <div className="mx-auto mb-4 grid size-16 place-items-center rounded-[20px] bg-[#EF4444]/10 text-[#EF4444]">
              <MciTowTruck aria-hidden size={32} />
            </div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFC507]/10 px-3 py-1 text-xs font-bold tracking-wide text-th-fg mb-4">
              <MciClockOutline aria-hidden size={12} />
              Yakında Aktif
            </p>
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-4">
              Bu hizmet çok yakında <span className="text-gold">aktif olacak</span>
            </h2>
            <p className="text-th-fg-sub text-sm max-w-lg mx-auto mb-8">
              Açıldığında size haber vermemizi ister misiniz? Bekleme listesine katılın, hizmet açıldığında bildirim gönderelim.
            </p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                aria-haspopup="dialog"
                disabled={checking}
                onClick={() => show(true)}
                className="btn-gold px-10 py-4 text-sm inline-flex items-center gap-2 disabled:opacity-60"
              >
                <MciBellRingOutline aria-hidden className="w-4 h-4" />
                Açılınca Bana Haber Ver
              </button>
              <Link
                href="/hizmet-sec"
                className="inline-flex min-h-11 items-center gap-1 px-4 text-sm font-semibold text-th-fg-sub hover:text-th-fg"
              >
                Açık hizmetleri gör
                <MciChevronRight aria-hidden className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </AnimatedSection>
      </section>

      {waiting && <ServiceWaitlist mode="roadside" userId={account?.id} close={() => show(false)} />}
    </div>
  )
}
