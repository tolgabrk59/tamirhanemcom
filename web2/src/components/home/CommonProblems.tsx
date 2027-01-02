'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown } from '@/components/icons'
import { getUniqueBrands, getProblemsByBrand } from '@/data/common-problems'
import HomeSection from './HomeSection'
import { cn } from '@/lib/utils'

export default function CommonProblems() {
  const brands = getUniqueBrands()
  const [activeBrand, setActiveBrand] = useState(brands[0])
  const problems = getProblemsByBrand(activeBrand)

  return (
    <HomeSection id="yaygin-problemler" title="Markalara göre sık görülen arızalar"
      action={<Link href="/ariza-bul" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold hover:underline">
        Arıza rehberi <ArrowRight className="size-4" aria-hidden />
      </Link>}>
      <div role="group" aria-label="Araç markası" className="grid grid-cols-3 border-b border-th-border/15 sm:flex sm:gap-x-7">
        {brands.map(brand => (
          <button key={brand} type="button" aria-pressed={activeBrand === brand}
            onClick={() => setActiveBrand(brand)}
            className={cn('min-h-12 border-b-[3px] text-sm transition-colors sm:text-base',
              activeBrand === brand ? 'border-brand-500 font-bold' : 'border-transparent hover:border-brand-500/50'
            )}>
            {brand}
          </button>
        ))}
      </div>
      <div key={activeBrand} className="divide-y divide-th-border/10 border-b border-th-border/10">
        {problems.map((problem, i) => (
          <details key={problem.id} open={i === 0} className="group">
            <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-5 sm:grid-cols-[minmax(7rem,0.6fr)_2fr_auto_auto] [&::-webkit-details-marker]:hidden">
              <span className="text-sm text-th-fg-sub">{problem.model || problem.brand}</span>
              <span className="font-display font-bold max-sm:col-start-1 lg:text-lg">{problem.title}</span>
              <span className="text-sm font-semibold tabular-nums max-sm:col-start-1"><span className="font-normal">Tahmini </span>{problem.estimatedCost}</span>
              <ChevronDown className="size-5 transition-transform group-open:rotate-180 max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-3" aria-hidden />
            </summary>
            <div className="mb-5 grid gap-4 border-l-[3px] border-brand-500 pl-4 text-sm leading-relaxed sm:grid-cols-2 sm:gap-8 sm:pl-6">
              <div>
                <p className="text-pretty">{problem.description}</p>
                <p className="mt-2 text-th-fg-sub">{problem.frequency}</p>
              </div>
              <div>
                <h3 className="mb-1 font-semibold">Belirtiler</h3>
                <ul className="list-disc pl-4">{problem.symptoms.map(symptom => <li key={symptom}>{symptom}</li>)}</ul>
                <Link href={`/ariza-bul?brand=${encodeURIComponent(problem.brand)}&problem=${encodeURIComponent(problem.title)}`} className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold hover:underline">
                  Arıza teşhisine geç <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          </details>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-th-fg-sub">Fiyatlar tahminidir. Parça ve işçilik bedellerini randevu öncesinde servisten teyit edin.</p>
    </HomeSection>
  )
}
