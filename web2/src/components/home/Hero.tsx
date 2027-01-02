'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { IonLogoApple, MciCarWash, MciEngineOutline, MciEvStation } from '@/components/icons/mobil'
import { ArrowUpRight, BookOpen, LocateFixed, Search, MapPin, Droplets, Factory, ShieldCheck, CarFront, Recycle, Clock, Wrench, Tag, Loader2 } from '@/components/icons'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { token, useAccount } from '@/lib/mobil'
import { trSade } from '@/lib/discovery'
import { ServiceNotifyDialog } from '@/components/home/ServiceNotifyDialog'
import { categoryLinkType, categoryMatchesEnabled } from '@/lib/serviceCategory'
import { serviceDestination, serviceModes, type ServiceMode } from '@/lib/serviceMode'
import { outageModes, useServiceMode } from '@/components/ServiceMode'
import { cityList, getDistrictsByCity } from '@/data/turkey-locations'

// The four service cards follow the remote service flags; the parts card has no service mode yet.
const quickCategories = [
  { label: 'Oto Yıkama', icon: Droplets, mode: 'car_wash' as ServiceMode },
  { label: 'Oto Sanayi', icon: Factory, mode: 'industrial' as ServiceMode },
  { label: 'Oto Sigorta', icon: ShieldCheck, mode: 'insurance' as ServiceMode },
  { label: 'Oto Kiralama', icon: CarFront, mode: 'car_rental' as ServiceMode },
  { label: 'Yedek Parça', icon: Recycle, mode: null },
]

const guides = [
  { href: '/arac', label: 'Araç Ansiklopedisi', hint: 'Marka ve modelleri incele', icon: BookOpen },
  { href: '/ariza-bul', label: 'Arıza Teşhis', hint: 'Belirtilerden arızayı bul', icon: MciEngineOutline },
  { href: '/sarj-istasyonlari', label: 'Şarj İstasyonları', hint: 'Yakındaki istasyonları gör', icon: MciEvStation },
]

const stores = [
  {
    name: 'Google Play',
    href: 'https://play.google.com/store/apps/details?id=com.tamirhanemnet.app&pcampaignid=web_share',
    icon: (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0 sm:size-6" aria-hidden>
        <path fill="#4285F4" d="M3 2 13 12 3 22Z" />
        <path fill="#34A853" d="M3 2Q4 1 6 2L17 8 13 12Z" />
        <path fill="#FBBC04" d="m13 12 4-4 5 3q1 1 0 2l-5 3Z" />
        <path fill="#EA4335" d="m3 22 10-10 4 4-11 6q-2 1-3 0" />
      </svg>
    ),
  },
  {
    name: 'App Store',
    href: 'https://apps.apple.com/tr/app/tamirhanem-oto-y%C4%B1kama/id6845566247?l=tr',
    icon: <IonLogoApple className="size-5 shrink-0 sm:size-6" aria-hidden />,
  },
  {
    name: 'AppGallery',
    href: 'https://appgallery.huawei.com/search/TamirHanem',
    icon: (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0 sm:size-6" aria-hidden>
        <rect x="1" y="1" width="22" height="22" rx="5" fill="#D82835" />
        <path d="M7 5a5 5 0 0 0 10 0" stroke="white" strokeWidth="1.5" fill="none" />
        <text x="12" y="17" fontSize="4.3" fontWeight="bold" fill="white" textAnchor="middle">HUAWEI</text>
      </svg>
    ),
  },
]

interface SuggestionService {
  id: number
  name: string
  location: string
  // Main types the search API reports for the service; absent on an older response.
  serviceTypes?: string[]
}

interface SuggestionCategory {
  name: string
  slug: string
  category_type: string | null
}

interface Suggestions {
  services: SuggestionService[]
  categories: SuggestionCategory[]
}

export type LocationSuggestion = { label: string; type: 'city' | 'district'; city?: string }

// Rank: exact (normalised) match first, then prefix, then substring; only then the top 8 are taken,
// so typing "Çan" offers "Çan, Çanakkale" before "Çanakkale" and its other partial matches. Cities and
// districts keep their listing order inside a rank; a district is always shown with its city.
export function rankLocationSuggestions(
  value: string,
  cities: readonly string[],
  districtsOf: (city: string) => readonly string[],
): LocationSuggestion[] {
  // Shared Turkish normalisation: "istanbul" finds "İstanbul" (no combining dot), "I" → "i", "Çan" → "can".
  const normalize = (s: string) => trSade(s).trim()
  const q = normalize(value.trim())
  if (!q) return []
  const rank = (name: string) => {
    const n = normalize(name)
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : -1
  }
  const found: (LocationSuggestion & { rank: number; order: number })[] = []
  let order = 0
  for (const city of cities) {
    const r = rank(city)
    if (r >= 0) found.push({ label: city, type: 'city', rank: r, order: order++ })
  }
  for (const city of cities) {
    for (const district of districtsOf(city)) {
      const r = rank(district)
      if (r >= 0) found.push({ label: `${district}, ${city}`, type: 'district', city, rank: r, order: order++ })
    }
  }
  return found
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, 8)
    .map(({ label, type, city }) => ({ label, type, city }))
}

function normalizeTurkish(str: string): string {
  if (!str) return ''
  return str
    .replace(/İ/gi, 'i').replace(/I/gi, 'i')
    .replace(/Ş/gi, 's').replace(/ş/gi, 's')
    .replace(/Ğ/gi, 'g').replace(/ğ/gi, 'g')
    .replace(/Ü/gi, 'u').replace(/ü/gi, 'u')
    .replace(/Ö/gi, 'o').replace(/ö/gi, 'o')
    .replace(/Ç/gi, 'c').replace(/ç/gi, 'c')
    .replace(/ı/gi, 'i')
    .toLowerCase()
}

export default function Hero() {
  const [searchQuery, setSearchQuery] = useState('')
  const [locationQuery, setLocationQuery] = useState('')
  const [locationSuggestions, setLocationSuggestions] = useState<{ label: string; type: 'city' | 'district'; city?: string }[]>([])
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false)
  const [activeLocationIndex, setActiveLocationIndex] = useState(-1)
  const [suggestions, setSuggestions] = useState<Suggestions>({ services: [], categories: [] })
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [, setAllCategories] = useState<SuggestionCategory[]>([])
  // Read at request time (not at debounce time) so late-arriving categories are never stale here.
  const allCategoriesRef = useRef<SuggestionCategory[]>([])
  const queryRef = useRef('')
  // Every suggestion request takes a number; an answer whose number is no longer current, or that
  // arrives after the query changed / a selection navigated, is dropped.
  const suggestionSeq = useRef(0)
  const suppressSuggestions = useRef(false)

  const router = useRouter()
  const { account } = useAccount()
  const { enabled, choose, refresh } = useServiceMode(account?.id || 0)
  // Read at render/suggestion time so a flag change re-filters without stale closures.
  const enabledRef = useRef<ServiceMode[] | undefined>(enabled)
  enabledRef.current = enabled
  const restricted = !!enabled && enabled.length < serviceModes.length
  const [opening, setOpening] = useState(false)
  const [notice, setNotice] = useState('')
  const [notifyFor, setNotifyFor] = useState<(typeof quickCategories)[number] | null>(null)
  const notifyOpener = useRef<HTMLButtonElement | null>(null)
  const navigation = useRef<AbortController | null>(null)
  const searchWrapperRef = useRef<HTMLDivElement>(null)
  const locationWrapperRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  const washOnly = enabled?.length === 1 && enabled[0] === 'car_wash'

  // Hizmet kartları: açık olanlar ve durumu kontrol edilenler önce, "yakında" olanlar sonra.
  const categoryStates = quickCategories.map((cat) => ({
    cat,
    active: !!cat.mode && !!enabled?.includes(cat.mode),
    loading: !!cat.mode && !enabled,
  }))
  const openCategories = categoryStates.filter((item) => item.active || item.loading)
  const comingCategories = categoryStates.filter((item) => !item.active && !item.loading)

  useEffect(() => () => navigation.current?.abort(), [])
  useEffect(() => () => {
    suggestionSeq.current++
    if (debounceRef.current) clearTimeout(debounceRef.current)
  }, [])

  // Dışarı tıklama ile dropdown'ları kapat
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setShowSuggestions(false)
        setActiveIndex(-1)
      }
      if (locationWrapperRef.current && !locationWrapperRef.current.contains(e.target as Node)) {
        setShowLocationSuggestions(false)
        setActiveLocationIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const totalSuggestions = suggestions.services.length + suggestions.categories.length

  const handleLocationChange = (value: string) => {
    setLocationQuery(value)
    setActiveLocationIndex(-1)
    if (value.trim().length < 1) {
      setLocationSuggestions([])
      setShowLocationSuggestions(false)
      return
    }
    const results = rankLocationSuggestions(value, cityList, getDistrictsByCity)
    setLocationSuggestions(results)
    setShowLocationSuggestions(results.length > 0)
  }

  const handleSelectLocation = (item: { label: string; type: 'city' | 'district'; city?: string }) => {
    setLocationQuery(item.label)
    setShowLocationSuggestions(false)
    setActiveLocationIndex(-1)
  }

  const handleLocationKeyDown = (e: React.KeyboardEvent) => {
    if (!showLocationSuggestions || locationSuggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveLocationIndex((prev) => (prev < locationSuggestions.length - 1 ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveLocationIndex((prev) => (prev > 0 ? prev - 1 : locationSuggestions.length - 1))
    } else if (e.key === 'Enter' && activeLocationIndex >= 0) {
      e.preventDefault()
      handleSelectLocation(locationSuggestions[activeLocationIndex])
    } else if (e.key === 'Escape') {
      setShowLocationSuggestions(false)
      setActiveLocationIndex(-1)
    }
  }

  const matchCategories = useCallback((query: string): SuggestionCategory[] => {
    const normalizedQuery = normalizeTurkish(query)
    const modes = enabledRef.current
    // Nothing is offered while the flags are unresolved; under the flags only open types.
    if (!modes) return []
    return allCategoriesRef.current
      .filter((c) => (!restrictedRef.current || categoryMatchesEnabled(c, modes)) && normalizeTurkish(c.name).includes(normalizedQuery))
      .slice(0, 3)
  }, [])
  const restrictedRef = useRef(restricted)
  restrictedRef.current = restricted
  // A service suggestion must match an open main type (API-derived serviceTypes); while the flags are
  // pending nothing is offered, so nothing can be picked either.
  const matchServices = useCallback((services: SuggestionService[]): SuggestionService[] => {
    const modes = enabledRef.current
    if (!modes) return []
    if (!restrictedRef.current) return services
    return services.filter((s) => !!s.serviceTypes && s.serviceTypes.some((type) => (modes as string[]).includes(type)))
  }, [])
  // The full raw answer for the current query is kept so that a late flag resolution re-filters it
  // (enabled first, then the first 5) without retyping. It is dropped with the query it belongs to.
  const rawServicesRef = useRef<{ query: string; services: SuggestionService[] }>({ query: '', services: [] })
  // Set when an answer landed while the flags were still pending: its dropdown opens once they resolve.
  const awaitingFlags = useRef(false)
  const buildSuggestions = useCallback((query: string, services: SuggestionService[]) => {
    const categories = matchCategories(query)
    const list = matchServices(services).slice(0, 5)
    return { services: list, categories }
  }, [matchCategories, matchServices])
  // Flags resolved (or changed) after an answer: re-filter the kept raw answer for the query that is
  // still active. A suppressed (selected/navigated) or changed query is never revived.
  useEffect(() => {
    if (!enabled) return
    const active = queryRef.current.trim()
    const raw = rawServicesRef.current
    if (suppressSuggestions.current || active.length < 2 || raw.query !== active) { awaitingFlags.current = false; return }
    const next = buildSuggestions(active, raw.services)
    setSuggestions((prev) => (next.services.length === prev.services.length && next.categories.length === prev.categories.length && next.services.every((s, i) => s === prev.services[i]) && next.categories.every((c, i) => c === prev.categories[i])) ? prev : next)
    if (awaitingFlags.current) {
      awaitingFlags.current = false
      setShowSuggestions(next.services.length > 0 || next.categories.length > 0)
      setActiveIndex(-1)
    }
  }, [enabled, buildSuggestions])

  // Kategorileri bir kere yükle
  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.data) {
          const list = data.data.map((c: { name: string; slug: string; category_type: string | null }) => ({
            name: c.name,
            slug: c.slug,
            category_type: c.category_type,
          }))
          allCategoriesRef.current = list
          setAllCategories(list)
          // A query typed before this answer gets its category matches now, without a new request.
          const active = queryRef.current.trim()
          if (!suppressSuggestions.current && active.length >= 2) {
            const categories = matchCategories(active)
            setSuggestions((prev) => ({ ...prev, categories }))
            if (categories.length > 0) setShowSuggestions(true)
          }
        }
      })
      .catch(() => {})
  }, [matchCategories])

  // Drops anything in flight: called when the query is cleared, a selection navigates or the form submits.
  const stopSuggestions = useCallback(() => {
    suggestionSeq.current++
    suppressSuggestions.current = true
    awaitingFlags.current = false
    rawServicesRef.current = { query: '', services: [] }
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setSuggestionsLoading(false)
  }, [])

  const fetchSuggestions = useCallback(async (query: string) => {
    if (query.length < 2) {
      setSuggestions({ services: [], categories: [] })
      setShowSuggestions(false)
      return
    }

    const seq = ++suggestionSeq.current
    setSuggestionsLoading(true)
    try {
      const res = await fetch(`/api/services/search?q=${encodeURIComponent(query)}`)
      const data = await res.json()
      // Superseded by a newer query, cleared, or a selection navigated meanwhile: no stale results.
      if (seq !== suggestionSeq.current || suppressSuggestions.current || queryRef.current.trim() !== query) return

      const raw = (data.data || []).map((s: { id: number; name: string; location: string; serviceTypes?: string[] }) => ({
        id: s.id,
        name: s.name,
        location: s.location,
        serviceTypes: Array.isArray(s.serviceTypes) ? s.serviceTypes : undefined,
      }))
      rawServicesRef.current = { query, services: raw }
      awaitingFlags.current = !enabledRef.current
      const { services, categories } = buildSuggestions(query, raw)

      setSuggestions({ services, categories })
      setShowSuggestions(services.length > 0 || categories.length > 0)
      setActiveIndex(-1)
    } catch {
      if (seq !== suggestionSeq.current) return
      setSuggestions({ services: [], categories: [] })
      setShowSuggestions(false)
    } finally {
      if (seq === suggestionSeq.current) setSuggestionsLoading(false)
    }
  }, [buildSuggestions])

  const handleInputChange = (value: string) => {
    setSearchQuery(value)
    queryRef.current = value
    suppressSuggestions.current = false
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (value.trim().length < 2) {
      suggestionSeq.current++
      awaitingFlags.current = false
      rawServicesRef.current = { query: '', services: [] }
      setSuggestionsLoading(false)
      setSuggestions({ services: [], categories: [] })
      setShowSuggestions(false)
      return
    }

    debounceRef.current = setTimeout(() => {
      fetchSuggestions(value.trim())
    }, 300)
  }

  // Receives the whole suggestion (click and keyboard alike): under the flags the link names the
  // first enabled type the API reported for the service, so the page never searches a closed mode.
  const handleSelectService = (service: SuggestionService) => {
    stopSuggestions()
    setShowSuggestions(false)
    setActiveIndex(-1)
    // Flags read now, not when the list was built: a suggestion whose modes are all closed (or that
    // carries no API types under the flags) is stale and is refused instead of navigated.
    const modes = enabledRef.current
    const restrictedNow = !!modes && restrictedRef.current
    const tip = modes && restrictedNow ? service.serviceTypes?.find((type) => (modes as string[]).includes(type)) : ''
    if (restrictedNow && !tip) return
    const name = service.name
    setSearchQuery(name)
    // Unrestricted: the q-only link. Restricted: q + the matching open tip. The chosen location travels
    // with the suggestion (mouse or keyboard) exactly as with a submit.
    const location = locationQuery.trim()
    router.push(`/servis-ara?q=${encodeURIComponent(name)}${tip ? `&tip=${encodeURIComponent(tip)}` : ''}${location ? `&konum=${encodeURIComponent(location)}` : ''}`)
  }

  const handleSelectCategory = (cat: SuggestionCategory) => {
    stopSuggestions()
    setShowSuggestions(false)
    setActiveIndex(-1)
    const params = new URLSearchParams()
    params.set('kategori', cat.name)
    // Same as Categories.tsx buildHref: only an explicit category_type names the main type; a null one
    // leaves the type blank instead of inventing "industrial".
    // All modes open: the legacy link (explicit type only). Restricted: a matching open type, so the
    // link never lands on a closed "all" entry; the chosen location still travels with it.
    const modes = enabledRef.current
    const tip = modes ? categoryLinkType(cat, modes) : (cat.category_type || '')
    if (tip) params.set('tip', tip)
    const location = locationQuery.trim()
    if (location) params.set('konum', location)
    router.push(`/servis-ara?${params.toString()}`)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || totalSuggestions === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev < totalSuggestions - 1 ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : totalSuggestions - 1))
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault()
      const serviceCount = suggestions.services.length
      if (activeIndex < serviceCount) {
        handleSelectService(suggestions.services[activeIndex])
      } else {
        const catIndex = activeIndex - serviceCount
        handleSelectCategory(suggestions.categories[catIndex])
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false)
      setActiveIndex(-1)
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    stopSuggestions()
    setShowSuggestions(false)
    const params = new URLSearchParams()
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim())
    }
    if (locationQuery.trim()) {
      params.set('konum', locationQuery.trim())
    }
    router.push(`/servis-ara${params.toString() ? `?${params.toString()}` : ''}`)
  }

  // Same gate as /hizmet-sec: the flags are re-read on click, a failed read keeps only the wash entry
  // (Expo's cold-start default), and a mode the flags do not enable never navigates.
  async function handleCategoryClick(mode: ServiceMode) {
    if (!enabled || navigation.current) return
    const controller = new AbortController()
    navigation.current = controller
    const session = token()
    setNotice('')
    setOpening(true)
    let modes: ServiceMode[]
    try {
      modes = await refresh(controller.signal)
    } catch {
      if (controller.signal.aborted) return
      const fallback = outageModes(mode, enabled)
      if (!fallback) {
        setNotice('Hizmet durumu doğrulanamadı. Lütfen tekrar deneyin.')
        return
      }
      modes = fallback
    } finally {
      navigation.current = null
      setOpening(false)
    }
    if (controller.signal.aborted || session !== token()) return
    const href = serviceDestination(mode, modes)
    if (!href) {
      setNotice('Bu hizmet şu anda açık değil.')
      return
    }
    const failed = choose(mode, modes)
    if (failed) {
      setNotice(failed)
      return
    }
    router.push(href)
  }

  function searchNearby() {
    stopSuggestions()
    const params = new URLSearchParams({ sirala: 'yakinlik' })
    if (searchQuery.trim()) params.set('q', searchQuery.trim())
    router.push(`/servis-ara?${params}`)
  }

  return (
    <section className="bg-white dark:bg-th-bg">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-8 lg:px-[4vw]">
        <div className="flex min-h-[calc(100svh-7.5rem-env(safe-area-inset-bottom))] flex-col justify-center gap-2 pb-6 pt-4 sm:gap-4 sm:py-6 lg:min-h-[calc(100svh-8rem)] lg:gap-5 lg:py-4">
          <div className="grid grid-cols-1 items-center gap-y-2 sm:gap-y-5 lg:grid-cols-2 lg:grid-rows-[auto_auto] lg:gap-x-4 lg:gap-y-5">
            <div className="text-center lg:self-end lg:text-left">
              <h1 className="font-display text-[clamp(2rem,10.5vw,3rem)] font-extrabold tracking-[-0.025em] text-th-fg [word-spacing:0.05em] sm:text-6xl lg:text-[clamp(3rem,5.85vw,6rem)]">
                Aracınız için<br />
                <span className="relative inline-block">
                  doğru
                  <svg viewBox="0 0 220 18" aria-hidden="true" className="absolute -bottom-[0.15em] left-0 w-full fill-brand-500">
                    <path d="M2 14Q75 -5 178 3Q211 6 219 12Q160 7 83 13L15 18L23 13Z" />
                  </svg>
                </span> servis.
              </h1>
              <p className="mx-auto mt-5 max-w-[34ch] text-balance text-sm font-medium text-th-fg sm:text-lg lg:mx-0 lg:mt-5 lg:max-w-none lg:text-[clamp(1rem,1.28vw,1.3rem)]">
                {washOnly ? 'Yakınınızdaki oto yıkamaları bulun, fiyatları karşılaştırın.' : 'Yakınınızdaki servisleri bulun, fiyatları karşılaştırın.'}
              </p>
            </div>

            <Image
              src="/hero-oto-yikama.webp?v=59next59-2"
              alt="TamirHanem logosu önünde 59 NEXT 59 plakalı araç"
              width={1448}
              height={1086}
              priority
              unoptimized
              className="mx-auto w-full max-w-[clamp(10rem,calc(100svh-40rem),76vw)] select-none sm:max-w-[min(60vw,40svh)] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-[min(100%,76svh)] lg:self-center"
            />

            <div className="min-w-0 lg:self-start">
              <form onSubmit={handleSearch} role="search" aria-label="Servis ara">
                <div ref={searchWrapperRef} className="relative z-20">
                  <div className="flex flex-col rounded-3xl border border-th-border/15 bg-white p-2 shadow-[0_6px_25px_rgba(30,40,60,0.09)] dark:bg-th-bg-alt sm:flex-row sm:items-center sm:rounded-full">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-brand-500 sm:rounded-full">
                      {suggestionsLoading ? (
                        <Loader2 className="w-5 h-5 text-brand-500 shrink-0 animate-spin" />
                      ) : (
                        washOnly ? <MciCarWash size={22} className="shrink-0 text-th-fg" aria-hidden /> : <Search className="size-5 shrink-0 text-th-fg-sub" aria-hidden />
                      )}
                      <input
                        id="home-service-search" name="serviceSearch"
                        type="text"
                        aria-label="Servis veya hizmet"
                        placeholder={washOnly ? 'Oto Yıkama' : 'Servis veya hizmet'}
                        value={searchQuery}
                        onChange={(e) => handleInputChange(e.target.value)}
                        onFocus={() => {
                          setShowLocationSuggestions(false)
                          if (totalSuggestions > 0) setShowSuggestions(true)
                        }}
                        onKeyDown={handleKeyDown}
                        autoComplete="off"
                        className="w-full min-w-0 bg-transparent py-3 text-base font-medium text-th-fg outline-none placeholder:text-th-fg-sub sm:text-sm xl:text-base"
                      />
                    </div>
                    <div ref={locationWrapperRef} className="flex min-w-0 flex-1 items-center gap-2 border-t border-th-border/15 px-3 focus-within:rounded-xl focus-within:ring-2 focus-within:ring-brand-500 sm:border-l sm:border-t-0 sm:focus-within:rounded-full">
                      <MapPin className="w-5 h-5 text-th-fg-sub shrink-0" />
                      <input
                        id="home-location-search" name="locationSearch"
                        type="text"
                        aria-label="Şehir veya ilçe"
                        placeholder="Şehir veya ilçe"
                        value={locationQuery}
                        onChange={(e) => handleLocationChange(e.target.value)}
                        onFocus={() => {
                          setShowSuggestions(false)
                          if (locationSuggestions.length > 0) setShowLocationSuggestions(true)
                        }}
                        onKeyDown={handleLocationKeyDown}
                        autoComplete="off"
                        className="w-full min-w-0 bg-transparent py-3 text-base font-medium text-th-fg outline-none placeholder:text-th-fg-sub sm:text-sm xl:text-base"
                      />
                      <button type="button" onClick={searchNearby} aria-label="Konumumu kullan" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-th-fg hover:bg-brand-500/15 sm:hidden">
                        <LocateFixed className="size-5" aria-hidden />
                      </button>
                    </div>
                    <button type="submit" className="mt-1 flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand-500 px-5 font-bold text-mobile-text transition-colors hover:bg-brand-400 focus-visible:outline-offset-4 sm:mt-0 sm:text-sm xl:px-8 xl:text-base">
                      <Search className="size-4 sm:hidden" aria-hidden />
                      Servis Ara
                    </button>
                  </div>

                  {/* Autocomplete Dropdown */}
                  <AnimatePresence>
                    {showSuggestions && totalSuggestions > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="absolute left-0 right-0 top-full mt-2 z-50 max-h-[40svh] overflow-y-auto rounded-2xl bg-white dark:bg-th-bg-alt border border-th-border/[0.1] shadow-xl"
                      >
                        {/* Servisler */}
                        {suggestions.services.length > 0 && (
                          <div>
                            <div className="px-4 pt-3 pb-1.5">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-th-fg-muted">
                                Servisler
                              </span>
                            </div>
                            {suggestions.services.map((srv, idx) => (
                              <button
                                key={srv.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleSelectService(srv)}
                                onMouseEnter={() => setActiveIndex(idx)}
                                className={cn(
                                  'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors duration-100',
                                  activeIndex === idx
                                    ? 'bg-brand-500/15 text-th-fg'
                                    : 'text-th-fg hover:bg-th-overlay/[0.06]'
                                )}
                              >
                                <Wrench className="w-4 h-4 text-th-fg-sub shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium truncate">{srv.name}</p>
                                  <p className="text-[11px] text-th-fg-muted truncate">{srv.location}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Ayırıcı */}
                        {suggestions.services.length > 0 && suggestions.categories.length > 0 && (
                          <div className="mx-4 border-t border-th-border/[0.06]" />
                        )}

                        {/* Kategoriler */}
                        {suggestions.categories.length > 0 && (
                          <div>
                            <div className="px-4 pt-3 pb-1.5">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-th-fg-muted">
                                Kategoriler
                              </span>
                            </div>
                            {suggestions.categories.map((cat, idx) => {
                              const globalIdx = suggestions.services.length + idx
                              return (
                                <button
                                  key={cat.slug}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleSelectCategory(cat)}
                                  onMouseEnter={() => setActiveIndex(globalIdx)}
                                  className={cn(
                                    'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors duration-100',
                                    activeIndex === globalIdx
                                      ? 'bg-brand-500/15 text-th-fg'
                                      : 'text-th-fg hover:bg-th-overlay/[0.06]'
                                  )}
                                >
                                  <Tag className="w-4 h-4 text-th-fg icon-accent shrink-0" />
                                  <p className="text-sm font-medium truncate">{cat.name}</p>
                                </button>
                              )
                            })}
                          </div>
                        )}

                        {/* Alt bilgi */}
                        <div className="px-4 py-2 border-t border-th-border/[0.06]">
                          <p className="text-[10px] text-th-fg-muted">
                            <kbd className="px-1 py-0.5 rounded bg-th-overlay/[0.08] text-[9px] font-mono">↑↓</kbd>
                            {' '}gezin{' '}
                            <kbd className="px-1 py-0.5 rounded bg-th-overlay/[0.08] text-[9px] font-mono">Enter</kbd>
                            {' '}seç{' '}
                            <kbd className="px-1 py-0.5 rounded bg-th-overlay/[0.08] text-[9px] font-mono">Esc</kbd>
                            {' '}kapat
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Konum Autocomplete Dropdown */}
                  <AnimatePresence>
                    {showLocationSuggestions && locationSuggestions.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="absolute right-0 top-full mt-2 z-50 w-full max-h-[40svh] overflow-y-auto bg-white dark:bg-th-bg-alt rounded-xl sm:w-[280px] border border-th-border/[0.1] shadow-xl"
                      >
                        {locationSuggestions.map((item, idx) => (
                          <button
                            key={`${item.label}-${idx}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSelectLocation(item)}
                            onMouseEnter={() => setActiveLocationIndex(idx)}
                            className={cn(
                              'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors duration-100',
                              activeLocationIndex === idx
                                ? 'bg-brand-500/15 text-th-fg'
                                : 'text-th-fg hover:bg-th-overlay/[0.06]'
                            )}
                          >
                            <MapPin className={cn('w-4 h-4 shrink-0', item.type === 'city' ? 'text-th-fg icon-accent' : 'text-th-fg-sub')} />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium truncate">{item.label}</p>
                              <p className="text-[10px] text-th-fg-muted">{item.type === 'city' ? 'İl' : 'İlçe'}</p>
                            </div>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </form>
              <button type="button" onClick={searchNearby} className="mx-auto mt-1 hidden min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-th-fg hover:underline focus-visible:outline-offset-2 sm:flex lg:mx-0 lg:mt-2 lg:text-base">
                <LocateFixed className="size-5" aria-hidden />
                Konumumu kullan
              </button>
              <div role="group" aria-label="TamirHanem mobil uygulaması" className="mx-auto mt-3 flex max-w-[35rem] items-center gap-2.5 sm:mt-2 sm:gap-4 lg:mx-0">
                <a href="https://indir.tamirhanem.com/" aria-label="TamirHanem uygulamasını indir" className="shrink-0 rounded-xl border border-th-border/10 bg-white shadow-sm transition-colors hover:border-brand-500 focus-visible:outline-offset-4">
                  <Image src="/indir-tamirhanem.svg" width={111} height={111} alt="TamirHanem indirme karekodu" unoptimized className="size-[74px] rounded-xl sm:size-[96px] 2xl:size-[111px]" />
                </a>
                <div className="min-w-0 flex-1">
                  <p className="mb-1.5 text-xs font-bold text-th-fg sm:mb-2.5 sm:text-sm xl:text-base">
                    Uygulamayı indir<span className="hidden font-normal text-th-fg-sub sm:inline"> · Karekodu okut veya mağaza seç</span>
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {stores.map(store => (
                      <a key={store.name} href={store.href} target="_blank" rel="noopener noreferrer"
                        aria-label={`${store.name} mağazasında TamirHanem’i ${store.name === 'AppGallery' ? 'ara' : 'aç'} (yeni sekme)`}
                        className="flex min-h-12 flex-col items-center whitespace-nowrap justify-center gap-1 rounded-xl border border-th-border/10 bg-white px-1 py-1 text-[10px] font-semibold text-th-fg shadow-sm transition-colors hover:border-brand-500 focus-visible:outline-offset-4 dark:bg-th-bg-alt min-[370px]:text-[11px] sm:flex-row sm:gap-1.5 sm:text-xs lg:max-xl:flex-col xl:gap-2 xl:text-sm">
                        {store.icon}
                        <span>{store.name}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <nav aria-label="Araç rehberi" className="grid grid-cols-3 gap-2 sm:gap-3 lg:gap-5">
            {guides.map(({ href, label, hint, icon: Icon }) => (
              <Link key={href} href={href} aria-label={label}
                className="group flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-th-border/10 bg-gradient-to-br from-brand-500/[0.08] to-transparent px-1 py-2 text-center text-th-fg shadow-[0_4px_16px_rgba(90,90,90,0.05)] transition-colors hover:border-brand-500 focus-visible:outline-offset-4 sm:rounded-3xl sm:px-3 sm:py-4 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-left xl:gap-4 xl:px-5 xl:py-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500 text-mobile-text sm:size-12 sm:rounded-2xl xl:size-14">
                  <Icon className="size-6 sm:size-7 xl:size-8" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-balance font-display text-xs font-bold max-sm:whitespace-pre-line sm:text-base xl:text-lg">{label.replace(' ', '\n')}</span>
                  <span className="mt-0.5 hidden text-balance text-xs text-th-fg-sub sm:block xl:text-sm">{hint}</span>
                </span>
                <ArrowUpRight className="ml-auto hidden size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5 lg:block" aria-hidden />
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-2 py-5 sm:flex-row sm:flex-wrap sm:justify-center sm:py-6" aria-label="Hizmetler">
          {/* Telefonda tek satır kayan kart şeridi: dolu sarı aktif kart, beyaz "yakında" kartları; sm ve üstünde hepsi hap. */}
          <div className="-mx-4 -mb-2 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:contents">
            {[...openCategories, ...comingCategories].map(({ cat, active, loading }) => {
              const Icon = cat.icon
              return (
                <button
                  key={cat.label}
                  type="button"
                  aria-disabled={loading}
                  disabled={loading || (active && opening)}
                  aria-haspopup={active || loading ? undefined : 'dialog'}
                  onClick={(event) => {
                    if (active && cat.mode) handleCategoryClick(cat.mode)
                    else if (!loading) {
                      notifyOpener.current = event.currentTarget
                      setNotifyFor(cat)
                    }
                  }}
                  className={cn(
                    'flex min-w-[9.75rem] shrink-0 snap-start items-center gap-2.5 rounded-2xl border px-3 py-3 text-sm transition-all duration-300',
                    'sm:w-auto sm:min-w-0 sm:shrink sm:justify-center sm:gap-2 sm:rounded-full sm:px-4 sm:py-2',
                    active
                      ? [
                          'border-brand-500 bg-brand-500 text-mobile-text cursor-pointer',
                          'sm:border-brand-500/30 sm:bg-brand-500/[0.1] sm:text-th-fg',
                          'sm:hover:border-brand-500/50 sm:hover:bg-brand-500/[0.15] sm:shadow-[0_0_12px_rgba(251,195,0,0.1)]',
                          opening && 'opacity-70',
                        ]
                      : [
                          'border-th-border/10 bg-white text-th-fg shadow-[0_3px_10px_rgba(90,90,90,0.08)] dark:bg-th-bg-alt',
                          loading ? 'cursor-progress' : 'cursor-pointer hover:border-brand-500/40 sm:hover:border-brand-500/50',
                          'sm:border-th-border/[0.08] sm:bg-th-overlay/[0.04] sm:shadow-none',
                        ]
                  )}
                  aria-busy={loading || (active && opening)}
                  aria-label={cat.label + (loading ? ' · Kontrol ediliyor' : active ? ' · Aktif' : ' · Yakında · Açılınca haber ver')}
                >
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl sm:size-auto sm:rounded-none sm:bg-transparent', active ? 'bg-white text-mobile-text sm:text-th-fg' : 'bg-th-overlay/[0.06] text-th-fg-sub')}>
                    <Icon className={cn('size-5 sm:w-3.5 sm:h-3.5', active && 'sm:icon-accent')} />
                  </span>
                  <span className="flex min-w-0 flex-col items-start sm:flex-row sm:items-center sm:gap-2">
                    <span className="truncate max-sm:font-display max-sm:font-bold">{cat.label}</span>
                    {loading ? (
                      <Loader2 className="mt-0.5 w-3 h-3 text-th-fg-sub animate-spin sm:mt-0" aria-hidden="true" />
                    ) : active ? (
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-mobile-text px-1.5 py-0.5 text-[11px] font-semibold text-white sm:ml-0.5 sm:mt-0 sm:bg-brand-500 sm:text-[10px] sm:text-mobile-text">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse sm:bg-brand-950/40" />
                        Aktif
                      </span>
                    ) : (
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-th-border/[0.12] bg-th-overlay/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-th-fg-sub sm:ml-0.5 sm:mt-0 sm:text-[10px]">
                        <Clock className="w-3 h-3 sm:w-2.5 sm:h-2.5" aria-hidden="true" />
                        Yakında
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          {notice && (
            <p role="alert" className="basis-full text-center text-sm text-red-600 dark:text-red-400">{notice}</p>
          )}
          <p role="status" className="sr-only">
            {!enabled ? 'Hizmetler yükleniyor…' : opening ? 'Hizmet açılıyor…' : ''}
          </p>
        </div>
        {notifyFor && (
          <ServiceNotifyDialog key={notifyFor.label} label={notifyFor.label} code={notifyFor.mode ?? 'parca'} icon={notifyFor.icon} returnFocusTo={notifyOpener.current} close={() => setNotifyFor(null)} />
        )}
      </div>
    </section>
  )
}
