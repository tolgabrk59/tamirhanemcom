'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, MapPin, Droplets, Factory, ShieldCheck, CarFront, Recycle, Clock, Wrench, Tag, Loader2 } from '@/components/icons'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { token, useAccount } from '@/lib/mobil'
import { trSade } from '@/lib/discovery'
import { categoryLinkType, categoryMatchesEnabled } from '@/lib/serviceCategory'
import { serviceDestination, serviceModes, type ServiceMode } from '@/lib/serviceMode'
import { outageModes, useServiceMode } from '@/components/ServiceMode'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { cityList, getDistrictsByCity } from '@/data/turkey-locations'

// The four service cards follow the remote service flags; the parts card has no service mode yet.
const quickCategories = [
  {
    label: 'Oto Yıkama', icon: Droplets, mode: 'car_wash' as ServiceMode,
    gradient: 'radial-gradient(ellipse 150% 150% at 50% 50%, rgba(59,130,246,0.15) 0%, rgba(59,130,246,0.08) 40%, rgba(59,130,246,0.03) 70%, transparent 100%)',
  },
  {
    label: 'Oto Sanayi', icon: Factory, mode: 'industrial' as ServiceMode,
    gradient: 'radial-gradient(ellipse 150% 150% at 50% 50%, rgba(234,179,8,0.15) 0%, rgba(234,179,8,0.08) 40%, rgba(234,179,8,0.03) 70%, transparent 100%)',
  },
  {
    label: 'Oto Sigorta', icon: ShieldCheck, mode: 'insurance' as ServiceMode,
    gradient: 'radial-gradient(ellipse 150% 150% at 50% 50%, rgba(239,68,68,0.15) 0%, rgba(239,68,68,0.08) 40%, rgba(239,68,68,0.03) 70%, transparent 100%)',
  },
  {
    label: 'Oto Kiralama', icon: CarFront, mode: 'car_rental' as ServiceMode,
    gradient: 'radial-gradient(ellipse 150% 150% at 50% 50%, rgba(34,197,94,0.15) 0%, rgba(34,197,94,0.08) 40%, rgba(34,197,94,0.03) 70%, transparent 100%)',
  },
  {
    label: '2. El Parça', icon: Recycle, mode: null,
    gradient: 'radial-gradient(ellipse 150% 150% at 50% 50%, rgba(168,85,247,0.15) 0%, rgba(168,85,247,0.08) 40%, rgba(168,85,247,0.03) 70%, transparent 100%)',
  },
]

const staggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.3,
    },
  },
}

const fadeUpItem = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const },
  },
}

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
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null)
  const [currentPhraseIndex, setCurrentPhraseIndex] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [locationQuery, setLocationQuery] = useState('')
  const [locationSuggestions, setLocationSuggestions] = useState<{ label: string; type: 'city' | 'district'; city?: string }[]>([])
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false)
  const [activeLocationIndex, setActiveLocationIndex] = useState(-1)
  const [suggestions, setSuggestions] = useState<Suggestions>({ services: [], categories: [] })
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [allCategories, setAllCategories] = useState<SuggestionCategory[]>([])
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
  const navigation = useRef<AbortController | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const searchWrapperRef = useRef<HTMLDivElement>(null)
  const locationWrapperRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)


  const rotatingPhrases = [
    'Dijital Servisi',
    'Ekonomik Çözümü',
    'Güvenilir Ortağı',
    'Akıllı Rehberi',
    'Uzman Servisi',
    'Pratik Çözümü',
    'Tek Adresi',
  ]

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentPhraseIndex((prev) => (prev + 1) % rotatingPhrases.length)
    }, 7000)
    return () => clearInterval(interval)
  }, [rotatingPhrases.length])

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

  return (
    <section
      ref={containerRef}
      className="relative min-h-[100dvh] flex items-center justify-center overflow-hidden"
    >
      {/* Background layers - theme-aware */}
      <div className="absolute inset-0 hero-bg" aria-hidden="true" />
      <div className="absolute inset-0 hero-glow-overlay" aria-hidden="true" />
      <div className="absolute inset-0 hero-mesh-overlay" aria-hidden="true" />

      {/* Category hover ambient atmosphere overlay */}
      <AnimatePresence>
        {hoveredCategory && (
          <motion.div
            key={hoveredCategory}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="absolute inset-0 z-[1] pointer-events-none"
            style={{
              background: quickCategories.find((c) => c.label === hoveredCategory)?.gradient,
            }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Decorative glow dots — desktop only for performance */}
      <div className="hidden lg:block glow-dot w-[500px] h-[500px] -top-40 -left-40 opacity-40" aria-hidden="true" />
      <div className="hidden lg:block glow-dot w-[400px] h-[400px] top-1/3 -right-32 opacity-25" aria-hidden="true" />
      <div className="hidden lg:block glow-dot w-[300px] h-[300px] bottom-20 left-1/4 opacity-20" aria-hidden="true" />

      {/* Floating decorative shapes — desktop only */}
      <motion.div
        className="hidden lg:block absolute top-[15%] right-[12%] w-20 h-20 rounded-full border border-brand-500/10"
        animate={{ y: [-10, 15, -10], rotate: [0, 90, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden="true"
      />
      <motion.div
        className="hidden lg:block absolute bottom-[25%] left-[8%] w-14 h-14 rounded-lg border border-brand-500/10 rotate-45"
        animate={{ y: [10, -15, 10], rotate: [45, 135, 45] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden="true"
      />

      {/* Content — no scroll parallax for better mobile perf */}
      <div
        className="relative z-10 section-container w-full pt-8 pb-28 lg:pb-36"
      >
        <motion.div
          className="flex flex-col items-center text-center"
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
        >
          {/* Badge */}
          <motion.div variants={fadeUpItem}>
            <Badge variant="gold" className="mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" />
              Türkiye&apos;nin Yeni Nesil Servis Platformu
            </Badge>
          </motion.div>

          {/* Headline */}
          <motion.h1
            variants={fadeUpItem}
            className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold leading-[1.1] tracking-tight mb-6"
          >
            <span>Aracınızın</span>
            <br />
            <span className="text-gold inline-flex items-baseline font-accent">
              <AnimatePresence mode="wait">
                <motion.span
                  key={currentPhraseIndex}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  variants={{
                    hidden: {},
                    visible: {
                      transition: { staggerChildren: 0.045, delayChildren: 0.1 },
                    },
                    exit: {
                      opacity: 0,
                      transition: { duration: 0.25 },
                    },
                  }}
                  className="inline-flex"
                >
                  {rotatingPhrases[currentPhraseIndex].split('').map((char, i) => (
                    <motion.span
                      key={`${currentPhraseIndex}-${i}`}
                      variants={{
                        hidden: { opacity: 0, y: 8, scaleY: 0.6 },
                        visible: {
                          opacity: 1,
                          y: 0,
                          scaleY: 1,
                          transition: { duration: 0.15, ease: 'easeOut' },
                        },
                      }}
                      className={char === ' ' ? 'inline-block w-[0.25em]' : 'inline-block'}
                    >
                      {char === ' ' ? '\u00A0' : char}
                    </motion.span>
                  ))}
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 1, 0] }}
                    transition={{
                      delay: rotatingPhrases[currentPhraseIndex].length * 0.045 + 0.2,
                      duration: 0.8,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="inline-block w-[3px] h-[0.75em] bg-brand-500 ml-1 self-center rounded-full"
                  />
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            variants={fadeUpItem}
            className="text-th-fg text-lg md:text-xl max-w-2xl mb-10 text-balance"
          >
            Servis bul, fiyat karşılaştır, arıza tespit et, bakım takibi yap.
            Tüm araç ihtiyaçlarınız için <strong className="font-bold text-brand-500">TamirHanem.</strong>
          </motion.p>

          {/* Search Bar */}
          <motion.form
            variants={fadeUpItem}
            onSubmit={handleSearch}
            className="w-full max-w-2xl mb-8"
          >
            <div ref={searchWrapperRef} className="relative">
              <div className="glass-card flex flex-col sm:flex-row items-stretch sm:items-center p-2 gap-2">
                <div className="flex-1 flex items-center gap-3 px-4">
                  {suggestionsLoading ? (
                    <Loader2 className="w-5 h-5 text-brand-500 shrink-0 animate-spin" />
                  ) : (
                    <Search className="w-5 h-5 text-th-fg-sub shrink-0" />
                  )}
                  <input
                    id="home-service-search" name="serviceSearch"
                    ref={searchInputRef}
                    type="text"
                    placeholder="Servis ara... (örn: motor bakım, fren, klima)"
                    value={searchQuery}
                    onChange={(e) => handleInputChange(e.target.value)}
                    onFocus={() => {
                      if (totalSuggestions > 0) setShowSuggestions(true)
                    }}
                    onKeyDown={handleKeyDown}
                    autoComplete="off"
                    className="w-full bg-transparent border-none outline-none text-th-fg placeholder:text-th-fg-muted py-3 text-base"
                  />
                </div>
                <div ref={locationWrapperRef} className="flex items-center gap-3 px-4 sm:border-l sm:border-th-border/[0.06]">
                  <MapPin className="w-5 h-5 text-th-fg-sub shrink-0" />
                  <input
                    id="home-location-search" name="locationSearch"
                    type="text"
                    placeholder="Şehir veya ilçe"
                    value={locationQuery}
                    onChange={(e) => handleLocationChange(e.target.value)}
                    onFocus={() => {
                      if (locationSuggestions.length > 0) setShowLocationSuggestions(true)
                    }}
                    onKeyDown={handleLocationKeyDown}
                    autoComplete="off"
                    className="w-full bg-transparent border-none outline-none text-th-fg placeholder:text-th-fg-muted py-3 text-base sm:max-w-[160px]"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  icon={<Search className="w-4 h-4" />}
                  className="shrink-0 sm:w-auto w-full"
                >
                  <span className="hidden sm:inline">Servis Ara</span>
                  <span className="sm:hidden">Ara</span>
                </Button>
              </div>

              {/* Autocomplete Dropdown */}
              <AnimatePresence>
                {showSuggestions && totalSuggestions > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="absolute left-0 right-0 top-full mt-2 z-50 glass-card overflow-hidden border border-th-border/[0.1] shadow-xl"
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
                                ? 'bg-brand-500/[0.1] text-brand-400'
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
                                  ? 'bg-brand-500/[0.1] text-brand-400'
                                  : 'text-th-fg hover:bg-th-overlay/[0.06]'
                              )}
                            >
                              <Tag className="w-4 h-4 text-brand-500/60 shrink-0" />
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
                    className="absolute right-0 top-full mt-2 z-50 w-[280px] bg-th-bg/95 backdrop-blur-xl rounded-xl overflow-hidden border border-th-border/[0.1] shadow-xl"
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
                            ? 'bg-brand-500/[0.1] text-brand-400'
                            : 'text-th-fg hover:bg-th-overlay/[0.06]'
                        )}
                      >
                        <MapPin className={cn('w-4 h-4 shrink-0', item.type === 'city' ? 'text-brand-500' : 'text-th-fg-sub')} />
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
          </motion.form>

          {/* Quick Category Pills */}
          <motion.div
            variants={fadeUpItem}
            className="flex flex-wrap justify-center gap-2 mb-16"
          >
            {quickCategories.map((cat) => {
              const Icon = cat.icon
              const active = !!cat.mode && !!enabled?.includes(cat.mode)
              const loading = !!cat.mode && !enabled
              return (
                <button
                  key={cat.label}
                  type="button"
                  aria-disabled={!active}
                  disabled={!active || opening}
                  onClick={() => cat.mode && handleCategoryClick(cat.mode)}
                  onMouseEnter={() => active && setHoveredCategory(cat.label)}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className={cn(
                    'inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm transition-all duration-300',
                    active
                      ? [
                          'bg-brand-500/[0.1] border border-brand-500/30 text-brand-400',
                          'hover:border-brand-500/50 hover:bg-brand-500/[0.15] hover:text-brand-300',
                          'shadow-[0_0_12px_rgba(251,201,29,0.1)] cursor-pointer',
                          opening && 'opacity-70',
                        ]
                      : [
                          'bg-th-overlay/[0.04] border border-th-border/[0.08] text-th-fg',
                          loading ? 'cursor-progress' : 'cursor-not-allowed',
                        ]
                  )}
                  aria-busy={loading || (active && opening)}
                  aria-label={cat.label + (loading ? ' · Kontrol ediliyor' : active ? ' · Aktif' : ' · Yakında')}
                >
                  <Icon className={cn('w-3.5 h-3.5', active ? 'text-brand-500' : 'text-th-fg-sub')} />
                  {cat.label}
                  {loading ? (
                    <Loader2 className="w-3 h-3 text-th-fg-sub animate-spin" aria-hidden="true" />
                  ) : active ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-950 bg-brand-500 px-1.5 py-0.5 rounded-full ml-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-950/40 animate-pulse" />
                      Aktif
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400/80 bg-amber-500/[0.1] border border-amber-500/20 px-1.5 py-0.5 rounded-full ml-0.5">
                      <Clock className="w-2.5 h-2.5" />
                      Yakında
                    </span>
                  )}
                </button>
              )
            })}
            {notice && (
              <p role="alert" className="basis-full text-center text-sm text-amber-400">{notice}</p>
            )}
            <p role="status" className="sr-only">
              {!enabled ? 'Hizmetler yükleniyor…' : opening ? 'Hizmet açılıyor…' : ''}
            </p>
          </motion.div>

          {/* App Store Badges */}
          <motion.div
            variants={fadeUpItem}
            className="flex flex-col items-center gap-3"
          >
            <p className="text-brand-500 text-xs font-semibold tracking-wider">YAKINDA</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {/* App Store */}
              <div className="store-badge">
                <svg className="w-6 h-6 text-th-fg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                </svg>
                <div className="text-left">
                  <p className="text-[10px] text-th-fg-sub leading-none">Download on the</p>
                  <p className="text-sm font-semibold text-th-fg leading-tight">App Store</p>
                </div>
              </div>

              {/* Google Play */}
              <div className="store-badge">
                <svg className="w-6 h-6 text-th-fg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3,20.5V3.5C3,2.91 3.34,2.39 3.84,2.15L13.69,12L3.84,21.85C3.34,21.6 3,21.09 3,20.5M16.81,15.12L6.05,21.34L14.54,12.85L16.81,15.12M20.16,10.81C20.5,11.08 20.75,11.5 20.75,12C20.75,12.5 20.53,12.9 20.18,13.18L17.89,14.5L15.39,12L17.89,9.5L20.16,10.81M6.05,2.66L16.81,8.88L14.54,11.15L6.05,2.66Z"/>
                </svg>
                <div className="text-left">
                  <p className="text-[10px] text-th-fg-sub leading-none">GET IT ON</p>
                  <p className="text-sm font-semibold text-th-fg leading-tight">Google Play</p>
                </div>
              </div>

              {/* AppGallery */}
              <div className="store-badge">
                <svg className="w-6 h-6 text-th-fg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
                </svg>
                <div className="text-left">
                  <p className="text-[10px] text-th-fg-sub leading-none">EXPLORE IT ON</p>
                  <p className="text-sm font-semibold text-th-fg leading-tight">AppGallery</p>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>

      {/* Bottom gradient fade */}
      <div
        className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-[var(--surface)] to-transparent"
        aria-hidden="true"
      />
    </section>
  )
}
