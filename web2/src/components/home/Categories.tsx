'use client'

import { useState, useEffect } from 'react'
import {
  ArrowRight, Armchair, CarFront, SprayCan, Loader2, ChevronDown,
  Wrench, Cog, Zap, Paintbrush, Circle, Thermometer, CircleDot, Wind,
  Droplets, ShieldCheck, Car, Battery, Gauge, Fuel, Radio, Eye,
  Hammer, Settings, Disc, Lightbulb, Snowflake, Flame, Lock,
  ScanLine, Layers, Package, SquareStack,
} from '@/components/icons'
import type { LucideIcon } from '@/components/icons'
import HomeSection from './HomeSection'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import { useServiceMode } from '@/components/ServiceMode'
import { categoryLinkType, categoryMatchesEnabled } from '@/lib/serviceCategory'

// ─── Kategori → İkon eşleştirmesi ─────────────────
const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  // Bakım & Onarım
  'periyodik bakım': Wrench,
  'bakım': Wrench,
  'motor': Cog,
  'motor tamir': Cog,
  'mekanik': Settings,
  'mekanik onarım': Settings,
  // Elektrik & Elektronik
  'elektrik': Zap,
  'elektronik': Zap,
  'akü': Battery,
  'aydınlatma': Lightbulb,
  // Dış Görünüm
  'boya': Paintbrush,
  'kaporta': Paintbrush,
  'boya / kaporta': Paintbrush,
  'boya/kaporta': Paintbrush,
  'cam': Eye,
  'cam filmi': Eye,
  'detaylı temizlik': Droplets,
  // Lastik & Fren
  'lastik': Circle,
  'fren': CircleDot,
  'rot balans': Disc,
  'balans': Disc,
  // İklimlendirme
  'klima': Snowflake,
  'kalorifer': Flame,
  'ısıtma': Flame,
  // Egzoz & Yakıt
  'egzoz': Wind,
  'yakıt': Fuel,
  'lpg': Fuel,
  // Yıkama
  'oto yıkama': Droplets,
  'yıkama': Droplets,
  'dış yıkama': CarFront,
  'iç temizlik': SprayCan,
  'iç + dış yıkama': Car,
  'detaylı temizlik ve bakım': SprayCan,
  'koltuk yıkama': Armchair,
  'tavan/döşeme temizliği': Layers,
  'iç yıkama': Droplets,
  // Güvenlik & Sigorta
  'sigorta': ShieldCheck,
  'oto sigorta': ShieldCheck,
  'kilit': Lock,
  'alarm': Lock,
  'immobilizer': Lock,
  // Araç Hizmetleri
  'kiralama': Car,
  'oto kiralama': Car,
  'oto sanayi': Hammer,
  'muayene': ScanLine,
  'ekspertiz': ScanLine,
  // Ses & Multimedya
  'ses sistemi': Radio,
  'multimedya': Radio,
  // Diğer
  'suspensiyon': Gauge,
  'şanzıman': Layers,
  'yedek parça': Package,
  '2.el parça': Package,
  'aksesuar': SquareStack,
}

function getCategoryIcon(name: string): LucideIcon {
  const normalized = name.toLocaleLowerCase('tr-TR').trim()
  // Tam eşleşme
  if (CATEGORY_ICON_MAP[normalized]) return CATEGORY_ICON_MAP[normalized]
  // Kısmi eşleşme
  for (const [key, icon] of Object.entries(CATEGORY_ICON_MAP)) {
    if (normalized.includes(key) || key.includes(normalized)) return icon
  }
  return Wrench // varsayılan
}

interface CategoryData {
  id: number
  name: string
  slug: string
  description: string
  category_type: string | null
  service_count: number
}

export default function Categories() {
  const [categories, setCategories] = useState<CategoryData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  // Shared service flags: cards of closed modes are hidden (nothing while the flags are pending);
  // under the flags a card links to a matching open type instead of a possibly closed "all" entry.
  const { enabled } = useServiceMode(0)

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.data) {
          const sorted = [...data.data]
            .sort((a: CategoryData, b: CategoryData) => b.service_count - a.service_count)
          setCategories(sorted)
        } else {
          setError('Kategoriler yüklenemedi')
        }
      })
      .catch(() => setError('Kategoriler yüklenemedi'))
      .finally(() => setLoading(false))
  }, [])

  const buildHref = (cat: CategoryData) => {
    const params = new URLSearchParams()
    params.set('kategori', cat.name)
    const tip = enabled ? categoryLinkType(cat, enabled) : (cat.category_type || '')
    if (tip) params.set('tip', tip)
    return `/servis-ara?${params.toString()}`
  }
  const openCategories = enabled ? categories.filter((cat) => categoryMatchesEnabled(cat, enabled)) : []

  const initialCount = 8
  const visibleCategories = showAll ? openCategories : openCategories.slice(0, initialCount)
  const hasMore = openCategories.length > 4

  return (
    <HomeSection
      title="Hangi hizmeti arıyorsunuz?"
      action={
        <Link href="/servis-ara" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-th-fg underline decoration-brand-500 decoration-2 underline-offset-4">
          Tüm servisler <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {(loading || !enabled) && !error && (
        <div role="status" className="flex min-h-28 items-center justify-center gap-3 text-sm">
          <Loader2 className="size-5 animate-spin" aria-hidden /> Kategoriler yükleniyor…
        </div>
      )}
      {error && !loading && <p role="alert" className="py-6 text-th-fg-sub">{error}</p>}
      {!loading && !error && openCategories.length > 0 && (
        <>
          <div id="service-categories" className={cn('grid gap-x-8 md:grid-cols-2 xl:gap-x-16', !showAll && 'max-md:[&>a:nth-child(n+5)]:hidden')}>
            {visibleCategories.map(category => {
              const Icon = getCategoryIcon(category.name)
              return (
                <Link key={category.id} href={buildHref(category)}
                  className="group flex min-w-0 items-center gap-3 border-t border-th-border/10 py-4 focus-visible:outline-offset-2 lg:gap-5 lg:py-5">
                  <Icon className="size-6 shrink-0 text-th-fg icon-accent sm:size-7" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-pretty font-display text-sm font-bold text-th-fg decoration-brand-500 decoration-2 underline-offset-4 group-hover:underline sm:text-base">{category.name}</h3>
                    {category.description && <p className="mt-1 text-pretty text-xs text-th-fg-sub sm:text-sm">{category.description}</p>}
                  </div>
                  <span className="text-xs tabular-nums text-th-fg-sub sm:text-sm">{category.service_count} servis</span>
                  <ArrowRight className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden />
                </Link>
              )
            })}
          </div>
          {hasMore && (
            <div className={cn('mt-6 text-center', openCategories.length <= initialCount && 'md:hidden')}>
              <button type="button" aria-expanded={showAll} aria-controls="service-categories" onClick={() => setShowAll(prev => !prev)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-th-border/15 px-5 text-sm font-semibold text-th-fg hover:border-brand-500">
                {showAll ? 'Daha az göster' : `Tüm kategoriler (${openCategories.length})`}
                <ChevronDown className={cn('size-4 transition-transform', showAll && 'rotate-180')} aria-hidden />
              </button>
            </div>
          )}
        </>
      )}
      {!loading && !error && openCategories.length === 0 && enabled && (
        <p className="py-6 text-th-fg-sub">Henüz kategori bulunmuyor.</p>
      )}
    </HomeSection>
  )
}
