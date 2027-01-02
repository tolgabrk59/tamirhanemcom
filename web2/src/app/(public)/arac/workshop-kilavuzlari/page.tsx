import Link from 'next/link'
import { BookOpen, Home } from '@/components/icons'
import AnimatedSection from '@/components/shared/AnimatedSection'

export default function WorkshopGuidesPage() {
  return (
    <div className="min-h-[calc(100svh-8rem)] pt-10 pb-16 flex items-center">

      <section className="section-container w-full">
        <AnimatedSection>
          <div className="glass-card max-w-xl mx-auto p-8 md:p-12 text-center">
            <div className="grid shrink-0 place-items-center size-16 rounded-2xl bg-brand-500 text-mobile-text mx-auto mb-6">
              <BookOpen className="size-8" />
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-extrabold text-th-fg mb-4">
              Workshop Kılavuzları
            </h1>
            <p className="text-th-fg-sub text-lg mb-8">
              Bu özellik şu anda hazırlanıyor, yakında aktif olacak
            </p>
            <Link href="/" className="btn-gold px-6 py-3 text-sm inline-flex items-center gap-2">
              <Home className="w-4 h-4" />
              Ana Sayfaya Dön
            </Link>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
