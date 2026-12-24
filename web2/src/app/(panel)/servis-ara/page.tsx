'use client'

import { BookingLink } from '@/components/service-search/BookingAccess'
import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  Search,
  MapPin,
  Star,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
  Shield,
  Truck,
  X,
  Wrench,
  ChevronDown as ChevronDownIcon,
  LayoutGrid,
  List,
  LocateFixed,
  Map as MapIcon,
  Heart,
  Navigation,
} from 'lucide-react'
import Image from 'next/image'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'
import { isServiceOpen } from '@/lib/service-utils'
import { bookingBadge, haversineKm, sortServices, ratingLabel, offersWashKey, listView, SORT_PARAMS, startingPrice, trSade, type SortKey, type LatLng } from '@/lib/discovery'
import { distanceText as formatDistance, formatMoney } from '@/lib/homeRules'
import { driveTime, drivingLink, validPoint } from '@/lib/roadDistance'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { useServiceFavorites } from '@/lib/useServiceFavorites'
import { token, useAccount } from '@/lib/mobil'
import { useServiceMode } from '@/components/ServiceMode'
import { bookableModes, type ServiceMode } from '@/lib/serviceMode'
import ServiceMap from '@/components/service-search/ServiceMap'
import WashCard from '@/components/service-search/WashCard'
import TopRated from '@/components/service-search/TopRated'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import { categoryMatchesType as categoryMatchesTypeShared, classifyCategoryType, keepFreeResult, bookingTipFor } from '@/lib/serviceCategory'
import ServiceDetailPanel from '@/components/service-search/ServiceDetailPanel'
import { cityList, getDistrictsByCity } from '@/data/turkey-locations'
import PanelPage from '@/components/panel/PanelPage'

interface ServiceResult {
  id: number
  name: string
  location: string
  district?: string
  neighborhood?: string
  city?: string
  // Main types the search API reports for the service (used to hide closed modes and to link the booking).
  serviceTypes?: string[]
  rating: number | null
  rating_count: number | null
  latitude: number | null
  longitude: number | null
  pic: string | null
  is_official_service: boolean
  provides_roadside_assistance: boolean
  categories: string[]
  description: string
  address: string
  working_hours: any
  is_open_24_7?: boolean | null
  available?: boolean
  ornek_isletme?: boolean
  car_wash_pricing?: unknown
  distance?: number
  byRoad?: boolean
  driveDuration?: string
  discountPercent?: number
  availableServiceKeys?: string[]
  amenities?: string[]
  categoryIds?: number[]
  is_insured?: boolean
  supports_all_vehicles?: boolean
  supported_vehicles?: string[]
}

interface CategoryItem {
  id: number
  name: string
  slug: string
  category_type: string | null
}

// A missing category_type (null in Strapi) is read from the category itself by the SAME classifier
// as /api/services/search (src/lib/serviceCategory): explicit type wins, then the known id, then the
// name; a name that is clearly no other type is an Oto Servis category. A category typed 'all' is
// offered under every main type (mobile parity).
const CATEGORY_TYPE_KEY = (type: string | null, name = '', id?: number): string => classifyCategoryType(type, name, id)
const categoryMatchesType = (cat: CategoryItem, type: string): boolean => categoryMatchesTypeShared(cat, type)
const CATEGORY_TYPES = [
  { key: 'industrial', label: 'Oto Servis' },
  { key: 'car_wash', label: 'Oto Yıkama' },
  { key: 'roadside', label: 'Oto Yol Yardım' },
  { key: 'car_rental', label: 'Oto Kiralama' },
  { key: 'insurance', label: 'Oto Sigorta' },
] as const

const CATEGORY_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  CATEGORY_TYPES.map((t) => [t.key, t.label])
)

interface BrandItem {
  brand: string
}

const ITEMS_PER_PAGE = 10
const MAX_VISIBLE_CATEGORIES = 3

type ViewMode = 'grid' | 'list'

function ServiceCard({
  service,
  openStatus,
  viewMode = 'grid',
  onDetailClick,
  washKey, favorite, showWash, bookingTip,
}: {
  service: ServiceResult
  openStatus: { isOpen: boolean; nextTime: string | null; closingTime: string | null }
  viewMode?: ViewMode
  onDetailClick: (service: ServiceResult) => void
  washKey: string
  // tip the booking link carries: the selected main type, else the service's first enabled type.
  bookingTip: string
  favorite: ReturnType<typeof useServiceFavorites>
  showWash: boolean
}) {
  const [showAllCats, setShowAllCats] = useState(false)
  const visibleCats = showAllCats ? service.categories : service.categories.slice(0, MAX_VISIBLE_CATEGORIES)
  const hiddenCount = service.categories.length - MAX_VISIBLE_CATEGORIES
  const booking = bookingBadge(service)
  const distanceText = formatDistance(service.distance,service.byRoad)
  const route = drivingLink(service)
  // The detail page keeps the visitor's main type (tip) next to the wash key, so a multi-type
  // provider reopens on the type the list was searched under, not on its first enabled type.
  const detail = '/servis-ara/'+service.id+(bookingTip ? '?tip='+encodeURIComponent(bookingTip) : '')+(washKey ? (bookingTip ? '&' : '?')+'hizmet='+encodeURIComponent(washKey) : '')
  const price = startingPrice(service.car_wash_pricing as Parameters<typeof startingPrice>[0])
  const saved = favorite.favorites.has(service.id)
  const actions = <div className="mt-auto space-y-2 border-t border-th-border/10 pt-2">
    {showWash && <div className="flex flex-wrap items-center gap-2 text-xs text-th-fg-sub">
      <strong className="text-emerald-700 dark:text-emerald-400">{price != null ? 'Başlangıç '+formatMoney(Number(price)) : 'Fiyat serviste belirlenir'}</strong>
      {!!service.discountPercent && <span className="rounded-md bg-red-600 px-2 py-1 text-white">%{service.discountPercent} İndirim</span>}
      {!service.ornek_isletme && <span>{service.is_insured ? 'Sigortalı' : 'Sigortasız'}</span>}
      {service.amenities?.map(label=><span className="rounded-md bg-th-overlay/5 px-1.5 py-1" key={label}>{label}</span>)}
    </div>}
    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
      {route && <a href={route} target="_blank" rel="noreferrer" className="flex min-h-10 items-center gap-1"><Navigation size={14}/>Yol tarifi</a>}
      <button onClick={()=>onDetailClick(service)} className="hidden min-h-10 items-center px-1 underline lg:inline-flex">Detay</button>
      {favorite.loaded && <button type="button" aria-label={service.name+' favori'} aria-pressed={saved} disabled={favorite.busy.has(service.id)}
        className="ml-auto grid size-10 place-items-center rounded-full bg-rose-50 text-rose-600 disabled:opacity-50" onClick={()=>void favorite.toggle(service.id)}>
        <Heart size={18} fill={saved?'currentColor':'none'}/></button>}
    </div>
    <div className="flex flex-wrap gap-2 text-xs font-semibold">
      <Link href={detail} className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-th-border/20 px-2">Detayları Gör</Link>
      {booking.bookable && !service.ornek_isletme ?
        <BookingLink href={'/randevu?serviceId='+service.id+(bookingTip?'&tip='+encodeURIComponent(bookingTip):'')+(washKey?'&hizmet='+encodeURIComponent(washKey):'')} className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#FFC507] px-2 text-slate-900">Randevu Al</BookingLink> :
        <button disabled className="min-h-11 flex-1 rounded-xl bg-th-overlay/5 px-2 text-th-fg-sub">{service.ornek_isletme?'Örnek İşletme':booking.badge || 'Uygun değil'}</button>}
    </div>
  </div>

  // ── LIST VIEW ──
  if (viewMode === 'list') {
    return (
      <motion.div
        className="glass-card overflow-hidden h-full flex flex-row"
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2 }}
      >
        {/* Image - side */}
        <div className="relative w-48 shrink-0 bg-th-bg-alt overflow-hidden hidden sm:block">
          {service.pic ? (
            <Image
              src={service.pic}
              alt={service.name}
              fill
              className="object-cover"
              sizes="192px"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-th-bg-alt to-th-bg-alt flex items-center justify-center">
              <Wrench className="w-8 h-8 text-th-fg-muted" />
            </div>
          )}
          {service.is_official_service && (
            <div className="absolute top-2 left-2">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-brand-500/20 text-brand-400 border border-brand-500/30 backdrop-blur-md">
                <Shield className="w-2.5 h-2.5" />
                Yetkili
              </span>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-5 flex flex-col flex-1 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-base font-display font-bold text-th-fg truncate">
                <Link href={detail}>{service.name}</Link>
              </h3>
              {service.provides_roadside_assistance && (
                <Truck className="w-3.5 h-3.5 text-green-400 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {booking.badge && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
                  {booking.badge}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-th-overlay/[0.04] text-th-fg-sub border border-th-border/10">
                <span className={cn('w-1.5 h-1.5 rounded-full', openStatus.isOpen ? 'bg-green-500' : 'bg-th-fg-muted')} />
                {openStatus.isOpen ? 'Şu an açık' : 'Mesai dışı'}
              </span>
            </div>
          </div>
          {service.ornek_isletme && (
            <span className="inline-flex w-fit items-center px-2 py-0.5 mb-2 rounded-full text-[10px] font-semibold bg-th-overlay/[0.05] text-th-fg-sub border border-th-border/20">
              Örnek İşletme
            </span>
          )}

          <div className="flex flex-wrap items-center gap-4 text-sm mb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-th-fg-sub">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{service.location || service.address}</span>
              {distanceText && <span className="shrink-0 text-th-fg">· {distanceText} · {service.driveDuration}</span>}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Star className="w-3.5 h-3.5 text-brand-500 fill-brand-500" />
              <span className="text-sm font-semibold text-th-fg">{ratingLabel(service.rating, service.rating_count)}</span>
              {!!service.rating_count && ratingLabel(service.rating, service.rating_count) !== 'Yeni' && (
                <span className="text-xs text-th-fg-muted">({service.rating_count})</span>
              )}
            </div>
          </div>

          {/* Categories */}
          {service.categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              {visibleCats.map((cat) => (
                <span key={cat} className="badge-gold text-[10px] px-2 py-0.5">
                  {cat}
                </span>
              ))}
              {hiddenCount > 0 && !showAllCats && (
                <button
                  type="button"
                  onClick={() => setShowAllCats(true)}
                  className="inline-flex items-center gap-1 text-[11px] text-brand-400 hover:text-brand-300 transition-colors"
                >
                  +{hiddenCount} daha
                  <ChevronDownIcon className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {actions}
        </div>
      </motion.div>
    )
  }

  // ── GRID VIEW ──
  return (
    <motion.div
      className="glass-card overflow-hidden h-full flex flex-col"
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      {/* Service Image */}
      <div className="relative w-full h-36 bg-th-bg-alt overflow-hidden">
        {service.pic ? (
          <Image
            src={service.pic}
            alt={service.name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-th-bg-alt to-th-bg-alt flex items-center justify-center">
            <Wrench className="w-8 h-8 text-th-fg-muted" />
          </div>
        )}
        {/* Status badge */}
        <div className="absolute top-2 right-2 flex flex-col items-end gap-1">
          {booking.badge && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/20 text-red-400 border border-red-500/30 backdrop-blur-md">
              {booking.badge}
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-th-bg/60 text-th-fg-sub border border-th-border/20 backdrop-blur-md">
            <span className={cn('w-1.5 h-1.5 rounded-full', openStatus.isOpen ? 'bg-green-500' : 'bg-th-fg-muted')} />
            {openStatus.isOpen ? 'Şu an açık' : 'Mesai dışı'}
          </span>
        </div>
        {/* Official badge */}
        {service.is_official_service && (
          <div className="absolute top-2 left-2">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-brand-500/20 text-brand-400 border border-brand-500/30 backdrop-blur-md">
              <Shield className="w-2.5 h-2.5" />
              Yetkili
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 mb-1.5">
          <h3 className="text-sm font-display font-bold text-th-fg truncate">
            <Link href={detail}>{service.name}</Link>
          </h3>
          {service.provides_roadside_assistance && (
            <Truck className="w-3.5 h-3.5 text-green-400 shrink-0" />
          )}
        </div>
        {service.ornek_isletme && (
          <span className="inline-flex w-fit items-center px-1.5 py-0.5 mb-1.5 rounded-full text-[9px] font-semibold bg-th-overlay/[0.05] text-th-fg-sub border border-th-border/20">
            Örnek İşletme
          </span>
        )}

        <div className="flex items-center gap-1.5 text-th-fg-sub text-xs mb-2">
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="truncate">{service.location || service.address}</span>
          {distanceText && <span className="shrink-0 text-th-fg">· {distanceText} · {service.driveDuration}</span>}
        </div>

        {/* Rating */}
        <div className="flex items-center gap-1.5 mb-3">
            <Star className="w-3.5 h-3.5 text-brand-500 fill-brand-500" />
            <span className="text-xs font-semibold text-th-fg">{ratingLabel(service.rating,service.rating_count)}</span>
            {!!service.rating_count && ratingLabel(service.rating,service.rating_count) !== 'Yeni' && (
              <span className="text-[10px] text-th-fg-muted">({service.rating_count})</span>
            )}
        </div>

        {/* Categories */}
        {service.categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            {visibleCats.map((cat) => (
              <span key={cat} className="badge-gold text-[9px] px-1.5 py-0.5">
                {cat}
              </span>
            ))}
            {hiddenCount > 0 && !showAllCats && (
              <button
                type="button"
                onClick={() => setShowAllCats(true)}
                className="inline-flex items-center gap-0.5 text-[10px] text-brand-400 hover:text-brand-300 transition-colors"
              >
                +{hiddenCount} daha
                <ChevronDownIcon className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        )}

        {/* Footer */}
        {actions}
      </div>
    </motion.div>
  )
}

function ServisAraContent() {
  const searchParams = useSearchParams()
  const view = listView(searchParams)

  // Filter states - initialized from URL params (defaults: Tekirdağ / Çorlu)
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '')
  // tip=all opens the unfiltered list ("Ana Kategori"); a category-only link (kategori without tip,
  // e.g. from the home categories) and a free-text link (q without tip or hizmet, e.g. a Hero
  // suggestion) and a location-only link (konum) keep the main type blank so no type is invented for
  // them; an explicit tip+kategori pair stays; a wash service link (hizmet) is wash; the bare page
  // keeps the wash default.
  const initialCategoryType = (() => {
    const tip = searchParams.get('tip')
    if (tip === 'all') return ''
    if (tip) return tip
    if (searchParams.get('hizmet')) return 'car_wash'
    return searchParams.get('kategori') || searchParams.get('q') || searchParams.get('konum') ? '' : 'car_wash'
  })()
  const [selectedCategoryType, setSelectedCategoryType] = useState(initialCategoryType)
  // Shared service flags: a typed search waits for the flags, never runs for a disabled type, and the
  // selector only offers enabled modes. `tip=all` ('') needs the 'all' mode itself.
  const { enabled: flags } = useServiceMode(useAccount().account?.id || 0)
  // Mobile wash screens never read the wash flag (D1: it gates only /hizmet-sec), so they always list and book.
  const enabledModes = useMemo<ServiceMode[] | undefined>(() => view === 'search' ? flags : bookableModes(flags), [view, flags])
  // Several modes open while "all" is off (e.g. wash + industrial): a free-text search ("Ana Kategori")
  // covers every open mode and the closed ones are filtered from the results by serviceTypes.
  const multiType = !!enabledModes && !enabledModes.includes('all') && enabledModes.length > 1
  const typeAllowed = !!enabledModes && (selectedCategoryType
    ? (enabledModes as string[]).includes(selectedCategoryType)
    : enabledModes.includes('all') || !!multiType)
  const waitingForFlags = useRef(false)
  // The available default when the unfiltered entry ("all") is off: every open mode when several are
  // open, else that single mode (wash first when it is open, else the first open mode).
  const defaultType = enabledModes
    ? enabledModes.includes('all') || multiType ? '' : enabledModes.includes('car_wash') ? 'car_wash' : (enabledModes.find((mode) => mode !== 'all') ?? '')
    : ''
  // A query parked without an explicit tip (q / konum / kategori link) is replayed once on the default.
  const replayOnDefault = useRef(false)
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('kategori') || '')
  const nearby = searchParams.get('sirala') === 'yakinlik'
  const washLink = searchParams.get('tip') === 'car_wash' || !!searchParams.get('hizmet')
  // No link inherits a place: the list is nationwide unless the visitor chose a location (konum) or
  // a nearby/wash link asks for geolocation.
  const initialPlace = useMemo(() => {
    const place = searchParams.get('konum')
    if (!place) return {city:'', district:''}
    // "Kadıköy, İstanbul": the district counts only when it belongs to the named city (district names
    // repeat across cities); a named city that does not own the district is still honoured alone. A
    // single name stays a city first, then a district of the first city that has it.
    const findCity = (name: string) => cityList.find(c => trSade(c) === trSade(name))
    const parts = place.split(',').map(s => s.trim()).filter(Boolean)
    if (parts.length >= 2) {
      const city = findCity(parts[1])
      if (!city) return {city:'', district:''}
      const districtKey = trSade(parts[0])
      const district = getDistrictsByCity(city).find(d => trSade(d) === districtKey)
      return {city, district: district || ''}
    }
    const key = trSade(parts[0] || '')
    const city = findCity(parts[0] || '')
    if (city) return {city, district:''}
    for (const c of cityList) {
      const district = getDistrictsByCity(c).find(d => trSade(d) === key)
      if (district) return {city:c,district}
    }
    return {city:'',district:''}
  }, [searchParams])
  const [selectedCity, setSelectedCity] = useState(initialPlace.city)
  const [selectedDistrict, setSelectedDistrict] = useState(initialPlace.district)
  const favorite = useServiceFavorites()
  const request = useRef<AbortController | null>(null)
  const locationRequest = useRef<symbol | null>(null)
  const [source, setSource] = useState('')
  const [selectedBrand, setSelectedBrand] = useState('')
  const [showOpenOnly, setShowOpenOnly] = useState(false)
  const [showOfficialOnly, setShowOfficialOnly] = useState(false)
  const [sortBy, setSortBy] = useState<SortKey>(SORT_PARAMS[searchParams.get('sirala') || ''] || 'rating')
  // Mobile CarWashServiceList: list narrowed to one wash service, discount sort and "only discounted".
  const [washKey, setWashKey] = useState(() => { const k = searchParams.get('hizmet') || ''; return SERVICE_LABELS[k] ? k : '' })
  const [onlyDiscount, setOnlyDiscount] = useState(false)
  const [discounts, setDiscounts] = useState<Record<number, number>>({})
  const [userLocation, setUserLocation] = useState<LatLng | null>(null)
  const [geoState, setGeoState] = useState<'idle' | 'asking' | 'denied'>('idle')
  const [locationDetecting, setLocationDetecting] = useState(false)
  const [locationDetected, setLocationDetected] = useState(false)

  // Data states
  const [services, setServices] = useState<ServiceResult[]>([])
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [brands, setBrands] = useState<BrandItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [hasSearched, setHasSearched] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedService, setSelectedService] = useState<ServiceResult | null>(null)
  const [mapOpen, setMapOpen] = useState(false)

  // Match geolocation city name to our static city list
  const matchCity = useCallback((geoCity: string): string => {
    if (!geoCity) return ''
    // Exact match first
    if (cityList.includes(geoCity)) return geoCity
    // Normalize and try case-insensitive match
    const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g')
    const normalizedGeo = normalize(geoCity)
    return cityList.find((c) => normalize(c) === normalizedGeo) || ''
  }, [])

  // Match district name to city's district list
  const matchDistrict = useCallback((city: string, geoDistrict: string): string => {
    if (!city || !geoDistrict) return ''
    const districts = getDistrictsByCity(city)
    if (districts.includes(geoDistrict)) return geoDistrict
    const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g')
    const normalizedGeo = normalize(geoDistrict)
    return districts.find((d) => normalize(d) === normalizedGeo) || ''
  }, [])

  // Auto-detect location via IP
  const detectLocation = useCallback(async () => {
    setLocationDetecting(true)
    try {
      const res = await fetch('/api/geolocation')
      const data = await res.json()
      if (data.success && data.city) {
        const matchedCity = matchCity(data.city)
        if (matchedCity) {
          setSelectedCity(matchedCity)
          const matchedDistrict = matchDistrict(matchedCity, data.district || '')
          setSelectedDistrict(matchedDistrict)
          setLocationDetected(true)
        }
      }
    } catch {
      // Silent fail
    } finally {
      setLocationDetecting(false)
    }
  }, [matchCity, matchDistrict])

  // Precise location opt-in (nearbyservices.tsx konumuAc); IP-city detection above stays as the fallback
  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setGeoState('denied')
    const version = Symbol()
    locationRequest.current = version
    setGeoState('asking')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (locationRequest.current !== version) return
        if (!validPoint(pos.coords)) return setGeoState('denied')
        setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude })
        setGeoState('idle')
      },
      () => { if (locationRequest.current === version) setGeoState('denied') },
      { enableHighAccuracy: false, timeout: 10000 },
    )
  }, [])

  // Fetch categories, brands and auto-detect location on mount
  useEffect(() => {
    async function fetchFilters() {
      try {
        const [catRes, brandRes] = await Promise.all([
          fetch('/api/categories'),
          fetch('/api/brands?vehicleType=otomobil'),
        ])
        const catData = await catRes.json()
        const brandData = await brandRes.json()

        if (catData.success) setCategories(catData.data || [])
        if (brandData.success) setBrands(brandData.data || [])
      } catch {
        // Filters failed silently
      }
    }
    fetchFilters()
    fetch('/api/mobil?path=' + encodeURIComponent('service-discounts/active'))
      .then((r) => r.json())
      .then((r) => {
        const map: Record<number, number> = {}
        for (const row of Array.isArray(r?.data) ? r.data : []) {
          const d = row.attributes || row, id = Number(d.service?.data?.id ?? d.service?.id), pct = Number(d.discount_value || d.computed_discount_percentage || 0)
          if (id && pct > (map[id] || 0)) map[id] = pct
        }
        setDiscounts(map)
      })
      .catch(() => {})
    let active = true
    if (nearby) requestLocation()
    else if (washLink) navigator.permissions?.query({name:'geolocation'}).then(access=>{
      if (active && access.state === 'granted' && !locationRequest.current) requestLocation()
    }).catch(()=>{})
    return () => {
      active=false
      locationRequest.current=null
      request.current?.abort()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Search function
  const handleSearch = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    if (!typeAllowed) {
      // Before the flags resolve the search is parked, not run; it restarts once they arrive.
      if (enabledModes) setError(selectedCategoryType ? 'Bu hizmet şu anda açık değil.' : 'Şu anda açık hizmet yok.')
      else waitingForFlags.current = true
      setLoading(false)
      return
    }
    setLoading(true)
    setSelectedService(null)
    setError(null)
    setCurrentPage(1)
    setHasSearched(true)

    try {
      const params = new URLSearchParams()
      const jwt = token()
      const catalog = selectedCategoryType !== 'car_wash' || selectedCategory || selectedBrand ? ''
        : nearby || view === 'top' ? 'nearby' : view === 'wash' || (washLink && jwt && searchParams.get('sirala') !== 'puan') ? 'wash' : ''
      if (catalog) params.set('catalog', catalog)
      if (searchQuery.trim()) params.set('q', searchQuery.trim())
      if (selectedCity.trim()) params.set('city', selectedCity.trim())
      if (selectedDistrict.trim()) params.set('district', selectedDistrict.trim())
      if (selectedBrand) params.set('brand', selectedBrand)

      // Kategori filtreleme: alt kategori seçiliyse onu, yoksa tüm category_type kategorilerini gönder
      if (selectedCategory) {
        params.set('category', selectedCategory)
        // The main type travels with the subcategory so the API intersects the two (a wash business
        // named "Motor Bakım" is not an industrial subcategory match).
        if (selectedCategoryType) params.set('categoryType', selectedCategoryType)
      } else if (selectedCategoryType) {
        const typeCategories = categories
          .filter((c) => categoryMatchesType(c, selectedCategoryType))
          .map((c) => c.name)
          .filter((n) => n !== 'Tüm Kategoriler' && n !== 'Diğer')
        if (!catalog && typeCategories.length > 0) {
          params.set('categories', typeCategories.join(','))
        }
        // Kategori adları bulunamadıysa (category_type boş veya categories henüz yüklenmemiş)
        // categoryType parametresi ile API tarafında anahtar kelime tabanlı filtreleme yap
        params.set('categoryType', selectedCategoryType)
      }

      const res = await fetch(`/api/services/search?${params.toString()}`,{
        headers: catalog && jwt ? {Authorization:'Bearer '+jwt} : {},
        signal:controller.signal,cache:'no-store',
      })
      const data = await res.json()
      if (controller.signal.aborted) return
      if (!res.ok || !data.success || !Array.isArray(data.data)) {
        throw new Error(data.error || 'Servisler yüklenemedi')
      }

      // The near and top lists keep businesses without coordinates (listed last, without a distance).
      setSource(view === 'near' || view === 'top' ? view : catalog)
      // A multi-mode free-text search: the API returned every type; keep the open ones only.
      // A free-text search (no main type) drops services whose concrete types are all closed — with
      // several open modes and also with "all" + wash. Every mode open, or "all" only, keeps the list.
      const modes = enabledModes as string[] | undefined
      const list = !selectedCategoryType && modes
        ? data.data.filter((s: ServiceResult) => keepFreeResult(s.serviceTypes || [], modes))
        : data.data
      setServices(list)
    } catch (err) {
      if (controller.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Bir hata oluştu')
      setServices([])
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [searchQuery, selectedCity, selectedDistrict, selectedCategory, selectedCategoryType, selectedBrand, categories, view, nearby, washLink, searchParams, enabledModes, typeAllowed])

  useEffect(() => {
    if (!enabledModes) return
    // One rule everywhere (handleSearch guard included): the selected type, or the free-text entry
    // when "all" is on or several modes are open. An explicit tip=all with "all" off is NOT allowed.
    if (typeAllowed) {
      // A parked link search restarts as soon as the flags allow its type; a query that arrived without
      // an explicit tip runs once on the available default instead of the off "all" entry.
      if (waitingForFlags.current || replayOnDefault.current) {
        waitingForFlags.current = false
        replayOnDefault.current = false
        handleSearch()
      }
      return
    }
    // Not allowed on the resolved flags: cancel the parked request and forget it first.
    request.current?.abort()
    waitingForFlags.current = false
    setLoading(false)
    // "all" enabled makes the default '' (the unfiltered entry); only an empty flag list is all off.
    const allOff = enabledModes.length === 0
    const explicitTip = searchParams.get('tip') !== null || !!searchParams.get('hizmet')
    if (allOff) {
      setHasSearched(false)
      setError('Şu anda açık hizmet yok.')
      if (selectedCategoryType) setSelectedCategoryType('')
      return
    }
    if (!selectedCategoryType && !explicitTip) {
      // No explicit tip (q / konum / kategori link) while "all" is off: switch to the default and
      // replay the parked query once, keeping q, location and category.
      setWashKey('')
      setSelectedBrand('')
      replayOnDefault.current = true
      setError('')
      setSelectedCategoryType(defaultType)
      return
    }
    // Explicit mode closed (tip=<mode>, hizmet, or an explicit tip=all while "all" is off): no
    // automatic search and no replay. The default is displayed so the visitor can search it manually.
    setHasSearched(false)
    setError('Bu hizmet şu anda açık değil.')
    setWashKey('')
    setSelectedBrand('')
    setSelectedCategoryType(defaultType)
  }, [enabledModes, typeAllowed, handleSearch]) // eslint-disable-line react-hooks/exhaustive-deps

  // Signing in or out changes what the wash lists may show (session catalog), so they are read again.
  const reload = useRef(handleSearch)
  useEffect(() => { reload.current = handleSearch }, [handleSearch])
  useEffect(() => {
    if (view === 'search') return
    const again = () => void reload.current()
    window.addEventListener('th-auth', again)
    return () => window.removeEventListener('th-auth', again)
  }, [view])

  // Auto-search if URL has params
  useEffect(() => {
    // Like the mobile lists, a link that names the service type, a wash service or a sort opens with results.
    if (['q', 'kategori', 'konum', 'tip', 'hizmet', 'sirala'].some((k) => searchParams.get(k))) {
      handleSearch()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Categories load after the first search. Once they are in, a search by service type without a
  // subcategory is repeated so the category names travel with it; the request aborts the stale one.
  const namesRefreshed = useRef(false)
  const washCatalog = selectedCategoryType === 'car_wash' && !selectedCategory && !selectedBrand
  useEffect(() => {
    if (namesRefreshed.current || !categories.length || !hasSearched || !selectedCategoryType || selectedCategory || washCatalog) return
    namesRefreshed.current = true
    handleSearch()
  }, [categories]) // eslint-disable-line react-hooks/exhaustive-deps

  // A route arriving after a filter change must never restore an old order.
  const targets = useMemo(() => services.filter(s => {
    if (source === 'nearby' && !validPoint(s)) return false
    if (!washKey) return true
    if (source === 'wash' && s.availableServiceKeys?.length) return s.availableServiceKeys.includes(washKey)
    return offersWashKey(s.car_wash_pricing, washKey)
  }),[services,source,washKey])
  const roads = useRoadDistances(userLocation, targets)
  const processedServices = useMemo(() => {
    const list = targets.map(s => {
      const route = roads.get(s.id)
      const air = validPoint(s) ? haversineKm(userLocation,s.latitude,s.longitude) : undefined
      return { ...s, distance:route?.km ?? air, byRoad:route?.km != null,
        driveDuration:driveTime(air,route?.minutes), discountPercent:discounts[s.id] || 0 }
    }).filter(s => {
      if (onlyDiscount && !s.discountPercent) return false
      if (showOpenOnly && !s.is_open_24_7 && !isServiceOpen(s.working_hours).isOpen) return false
      if (showOfficialOnly && !s.is_official_service) return false
      return true
    })
    if (sortBy === 'rating' && (source === 'nearby' || source === 'near' || source === 'wash'))
      return list.sort((a,b) => Number(b.rating || 0) - Number(a.rating || 0))
    return sortServices(list,sortBy)
  },[targets,roads,userLocation,discounts,onlyDiscount,showOpenOnly,showOfficialOnly,sortBy,source])
  useEffect(()=>{ setCurrentPage(1) },[onlyDiscount,showOpenOnly,showOfficialOnly,sortBy,washKey])

  // Pagination
  const totalPages = Math.ceil(processedServices.length / ITEMS_PER_PAGE)
  const paginatedServices = processedServices.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    handleSearch()
  }

  // Filter categories by selected category type
  const filteredCategories = useMemo(() => {
    if (!selectedCategoryType) return []
    return categories.filter((cat) => {
    return categoryMatchesType(cat, selectedCategoryType)
    })
  }, [categories, selectedCategoryType])

  const clearFilters = () => {
    setSearchQuery('')
    // Cleared filters land on the same default a no-tip link uses ("all" when it is on).
    setSelectedCategoryType(enabledModes ? defaultType : '')
    setSelectedCategory('')
    setSelectedCity('')
    setSelectedDistrict('')
    setSelectedBrand('')
    setShowOpenOnly(false)
    setShowOfficialOnly(false)
    setOnlyDiscount(false)
    setWashKey('')
    setCurrentPage(1)
    setSortBy('rating')
    locationRequest.current=null
    setGeoState('idle')
    setUserLocation(null)
    request.current?.abort()
    setLoading(false)
    setHasSearched(false)
    setError(null)
    setServices([])
    setLocationDetected(false)
  }

  const hasActiveFilters =
    searchQuery || selectedCategoryType || selectedCategory || selectedCity || selectedDistrict || selectedBrand || showOpenOnly || showOfficialOnly || onlyDiscount || washKey || userLocation

  if (view !== 'search') {
    const label = washKey ? SERVICE_LABELS[washKey] : ''
    const title = view === 'near' ? 'Yakındaki Oto Yıkamalar' : view === 'top' ? 'En Beğenilenler' : label || 'Oto Yıkama Servisleri'
    const count = processedServices.length
    // The list request starts on mount; until it has run once the page is loading, not empty.
    const pending = loading || (!hasSearched && !error)
    const subtitle = view === 'top' ? 'Müşteri puanlarına göre' : pending ? 'Yükleniyor...' : error ? undefined
      : view === 'near' ? count + ' oto yıkama bulundu' : label ? title + ' hizmeti veren ' + count + ' servis' : 'Toplam ' + count + ' servis bulundu'
    const tipOf = (id: number) => bookingTipFor(services.find(s => s.id === id)?.serviceTypes, enabledModes, selectedCategoryType || null, washKey)
    const pickSort = (key: SortKey) => {
      setSortBy(key)
      if (key === 'distance' && !userLocation && geoState !== 'asking') requestLocation()
    }
    const chip = (active: boolean) => cn('min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold',
      active ? 'border-[#FFC507] bg-[#FFC507] text-slate-900' : 'border-th-border/20 bg-th-bg text-th-fg-sub')
    const chips = (options: [SortKey, string][]) => options.map(([key, text]) =>
      <button key={key} type="button" aria-pressed={sortBy === key} onClick={() => pickSort(key)} className={chip(sortBy === key)}>{text}</button>)
    const discounted = targets.filter(s => discounts[s.id]).length
    const byDistance = view === 'near' ? sortServices(processedServices, 'distance') : []
    const nearest = byDistance[0]?.distance
    const mappable = byDistance.some(validPoint)
    const notice = (heading: string, text?: string, action?: React.ReactNode) => (
      <div className="rounded-2xl border border-th-border/20 bg-th-bg p-8 text-center">
        <h2 className="text-lg font-bold text-th-fg">{heading}</h2>
        {text && <p className="mt-2 text-th-fg-sub">{text}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    )
    const retry = (text: string) => <button type="button" onClick={() => void handleSearch()} className="btn-gold px-6 py-2 text-sm">{text}</button>
    const spinner = (text: string) => (
      <div role="status" className="flex flex-col items-center gap-3 py-16 text-th-fg-sub"><Loader2 className="h-10 w-10 animate-spin text-brand-500" />{text}</div>
    )

    return (
      <PanelPage variant="grid" back title={title} wrapTitle={view === 'near'} subtitle={subtitle} actions={view === 'near' && mappable && !pending && (
        <button type="button" onClick={() => setMapOpen(true)} aria-label="Haritada görüntüle" className="flex min-h-11 items-center gap-2 rounded-xl border border-th-border/20 px-3 text-sm font-semibold text-th-fg">
          <MapIcon size={18} aria-hidden /><span className="hidden sm:inline">Haritada görüntüle</span>
        </button>
      )}>
        {favorite.message && <p role="status" className="mb-3 text-sm">{favorite.message}</p>}

        {view === 'wash' && <>
          <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label="Sıralama">
            <span className="shrink-0 text-sm font-semibold text-th-fg-sub">Sırala:</span>
            {chips([['rating', 'Puan'], ['distance', 'Yakınlık'], ['discount', 'İndirim']])}
            {(discounted > 0 || onlyDiscount) && (
              <button type="button" aria-pressed={onlyDiscount} onClick={() => setOnlyDiscount(!onlyDiscount)} className={chip(onlyDiscount)}>Sadece İndirimli ({discounted})</button>
            )}
          </div>
          {sortBy === 'distance' && geoState === 'denied' && !userLocation && <p role="status" className="mb-4 text-sm text-th-fg-sub">Konum alınamadı. Yakınlığa göre sıralamak için konum izni verin.</p>}
          {pending ? spinner('Servisler yükleniyor...')
            : error ? notice('Bir Hata Oluştu', error, retry('Tekrar Dene'))
            : !targets.length ? notice((label || 'Oto Yıkama') + ' Bulunamadı', label
                ? label + ' hizmeti sunan oto yıkama servisi henüz bulunmamaktadır.' : 'Yakınınızda oto yıkama servisi henüz bulunmamaktadır.')
            : !count ? notice('İndirimli Servis Bulunamadı', (label || 'Oto Yıkama') + ' kategorisinde şu an indirimli servis bulunmamaktadır.',
                <button type="button" onClick={() => setOnlyDiscount(false)} className="btn-gold px-6 py-2 text-sm">Tüm Servisleri Göster</button>)
            : <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
                {processedServices.map(service => <WashCard key={service.id} variant="wash" service={service} bookingTip={tipOf(service.id)} washKey={washKey} favorite={favorite} />)}
              </div>}
        </>}

        {view === 'near' && <div className={cn(mappable && !pending && 'lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6')}>
          {mappable && !pending && <div className="lg:sticky lg:top-6 lg:order-2">
            <ServiceMap services={byDistance} origin={userLocation} tipOf={tipOf} washKey={washKey} className="lg:h-[420px]"
              expanded={mapOpen} onExpand={setMapOpen}
              summary={count + ' oto yıkama' + (nearest != null ? ' · en yakını ' + formatDistance(nearest, byDistance[0].byRoad) : '')} />
          </div>}
          <div className="min-w-0">
            {!userLocation && (
              <button type="button" onClick={requestLocation} disabled={geoState === 'asking'} aria-live="polite" className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-left text-th-fg">
                {geoState === 'asking' ? <Loader2 className="h-6 w-6 shrink-0 animate-spin" aria-hidden /> : <LocateFixed className="h-6 w-6 shrink-0" aria-hidden />}
                <span><strong className="block text-sm">{geoState === 'asking' ? 'Konumunuz bulunuyor…' : geoState === 'denied' ? 'Konum alınamadı' : 'Mesafeleri görmek için dokunun'}</strong>
                  <span className="text-xs text-th-fg-sub">{geoState === 'asking' ? 'Size en yakın yıkamacıları sıralayalım' : geoState === 'denied' ? 'Tarayıcınızın konum iznini kontrol edip tekrar dokunun' : 'Konumunuzu açın, en yakınları sıralayalım'}</span></span>
              </button>
            )}
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Sıralama">
              {chips([['distance', 'En yakın'], ['rating', 'En yüksek puan'], ['price', 'En uygun fiyat']])}
            </div>
            {pending ? <div role="status" aria-label="Servisler yükleniyor" className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[1, 2, 3, 4].map(i => <div key={i} className="h-80 animate-pulse rounded-3xl bg-th-overlay/5" />)}
              </div>
              : error ? notice('Bir Hata Oluştu', error, retry('Tekrar Dene'))
              : !count ? notice('Oto Yıkama Bulunamadı', 'Yakınınızda aktif oto yıkama bulunmuyor')
              : <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {processedServices.map((service, index) => <WashCard key={service.id} variant="near" service={service} index={index} sortBy={sortBy}
                    bookingTip={tipOf(service.id)} washKey={washKey} favorite={favorite} />)}
                </div>}
          </div>
        </div>}

        {view === 'top' && <>
          {pending && spinner('Servisler yükleniyor...')}
          {!pending && error && notice('Servisler yüklenemedi. İnternet bağlantınızı kontrol edin.', undefined, retry('Tekrar dene'))}
          {/* Mounted while the list loads so the reviews are requested next to it. */}
          <div hidden={pending || !!error}><TopRated services={processedServices} hasLocation={!!userLocation} geoState={geoState} onRequestLocation={requestLocation} tipOf={tipOf} washKey={washKey} /></div>
        </>}
      </PanelPage>
    )
  }

  return (
    <PanelPage variant="grid">
      {/* Background glow */}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Page Header */}
      <section className="mb-12">
        <AnimatedSection>
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-display font-bold mb-4">
              Servis <span className="text-gold">Ara</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto">
              Aracın için en uygun ve güvenilir servisi bul, hızlıca randevu al.
            </p>
          </div>
        </AnimatedSection>
      </section>

      {/* Search & Filter Section */}
      <section className="mb-12">
        <AnimatedSection delay={0.1}>
          <form onSubmit={handleSubmit} className="glass-card p-6 md:p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
              {/* Search Input */}
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-sub" />
                <input
                  type="text"
                  placeholder="Servis adı veya hizmet ara..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-dark pl-9"
                />
              </div>

              {/* Category Type Select */}
              <div className="relative">
                <Wrench className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-sub pointer-events-none z-10" />
                <select
                  value={selectedCategoryType}
                  onChange={(e) => {
                    setSelectedCategoryType(e.target.value)
                    setSelectedCategory('')
                    setWashKey('')
                  }}
                  className="input-dark pl-8 pr-7 appearance-none cursor-pointer text-xs"
                >
                  {!(enabledModes && !enabledModes.includes('all') && !multiType) && <option value="">Ana Kategori</option>}
                  {CATEGORY_TYPES.filter((type) => !!enabledModes?.includes(type.key)).map((type) => (
                    <option key={type.key} value={type.key}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
              </div>

              {/* Sub-Category Select — a retained category (also from a category-only link) stays visible and clearable */}
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  disabled={!selectedCategoryType && !selectedCategory}
                  className={cn(
                    'input-dark pr-7 appearance-none cursor-pointer text-xs',
                    !selectedCategoryType && !selectedCategory && 'opacity-50 cursor-not-allowed',
                    selectedCategory && !selectedCategoryType && 'border-brand-500/30'
                  )}
                  aria-label="Alt kategori"
                >
                  <option value="">
                    {selectedCategoryType ? 'Alt Kategori' : selectedCategory ? 'Alt Kategori (ana kategori seçili değil)' : 'Önce ana kategori seçin'}
                  </option>
                  {selectedCategory && !filteredCategories.some((cat) => cat.name === selectedCategory) && (
                    <option value={selectedCategory}>{selectedCategory}</option>
                  )}
                  {filteredCategories
                    .filter((cat) => cat.name !== 'Tüm Kategoriler' && cat.name !== 'Diğer')
                    .map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                </select>
                <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
              </div>

              {/* City Select */}
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-sub pointer-events-none z-10" />
                <select
                  value={selectedCity}
                  onChange={(e) => {
                    setSelectedCity(e.target.value)
                    setSelectedDistrict('')
                    setLocationDetected(false)
                  }}
                  className={cn('input-dark pl-8 pr-7 appearance-none cursor-pointer text-xs', locationDetected && 'border-brand-500/30')}
                >
                  <option value="">İl</option>
                  {cityList.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
                {locationDetected ? (
                  <span className="absolute right-2 top-1/2 -translate-y-1/2">
                    <LocateFixed className="w-3 h-3 text-brand-500" />
                  </span>
                ) : (
                  <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
                )}
              </div>

              {/* District Select */}
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none z-10" />
                <select
                  value={selectedDistrict}
                  onChange={(e) => {
                    setSelectedDistrict(e.target.value)
                    setLocationDetected(false)
                  }}
                  disabled={!selectedCity}
                  className={cn(
                    'input-dark pl-8 pr-7 appearance-none cursor-pointer text-xs',
                    locationDetected && 'border-brand-500/30',
                    !selectedCity && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <option value="">
                    {selectedCity ? 'İlçe' : 'Önce il seçin'}
                  </option>
                  {selectedCity && getDistrictsByCity(selectedCity).map((district) => (
                    <option key={district} value={district}>
                      {district}
                    </option>
                  ))}
                </select>
                {locationDetected && selectedDistrict ? (
                  <span className="absolute right-2 top-1/2 -translate-y-1/2">
                    <LocateFixed className="w-3 h-3 text-brand-500" />
                  </span>
                ) : (
                  <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
                )}
              </div>

              {/* Brand Select */}
              <div className="relative">
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="input-dark appearance-none cursor-pointer pr-7 text-xs"
                >
                  <option value="">Marka</option>
                  {brands.map((b) => (
                    <option key={b.brand} value={b.brand}>
                      {b.brand}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
              </div>
            </div>

            {/* Location Detection Info */}
            {locationDetected && (
              <div className="mt-3 flex items-center gap-2 text-xs text-brand-400">
                <LocateFixed className="w-3 h-3" />
                <span>Konumunuz otomatik tespit edildi</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCity('')
                    setSelectedDistrict('')
                    setLocationDetected(false)
                  }}
                  className="text-th-fg-muted hover:text-th-fg transition-colors ml-1"
                >
                  (Temizle)
                </button>
              </div>
            )}
            {!locationDetected && !selectedCity && !locationDetecting && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={detectLocation}
                  className="inline-flex items-center gap-1.5 text-xs text-th-fg-sub hover:text-brand-400 transition-colors"
                >
                  <LocateFixed className="w-3 h-3" />
                  Konumumu otomatik tespit et
                </button>
              </div>
            )}
            {locationDetecting && (
              <div className="mt-3 flex items-center gap-2 text-xs text-th-fg-muted">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Konum tespit ediliyor...</span>
              </div>
            )}

            {/* Extra Filters & Search Button */}
            <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Open Only Toggle */}
                <button
                  type="button"
                  onClick={() => setShowOpenOnly(!showOpenOnly)}
                  className={cn(
                    'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
                    showOpenOnly
                      ? 'bg-green-500/10 border-green-500/30 text-green-400'
                      : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10'
                  )}
                >
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      showOpenOnly ? 'bg-green-500' : 'bg-th-fg-muted'
                    )}
                  />
                  Sadece Açık
                </button>

                {washKey && (
                  <button type="button" onClick={() => setWashKey('')} aria-label={SERVICE_LABELS[washKey] + ' filtresini kaldır'}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border bg-brand-500/10 border-brand-500/30 text-brand-400">
                    {SERVICE_LABELS[washKey]} ×
                  </button>
                )}
                <button type="button" onClick={() => setOnlyDiscount(!onlyDiscount)} aria-pressed={onlyDiscount}
                  className={cn('inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
                    onlyDiscount ? 'bg-brand-500/10 border-brand-500/30 text-brand-400' : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10')}>
                  Sadece indirimli
                </button>

                {/* Official Only Toggle */}
                <button
                  type="button"
                  onClick={() => setShowOfficialOnly(!showOfficialOnly)}
                  className={cn(
                    'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
                    showOfficialOnly
                      ? 'bg-brand-500/10 border-brand-500/30 text-brand-400'
                      : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10'
                  )}
                >
                  <Shield className="w-3 h-3" />
                  Yetkili Servis
                </button>

                {/* Sort */}
                <div className="flex items-center gap-1 text-xs text-th-fg-muted">
                  <SlidersHorizontal className="w-3 h-3" />
                  <select
                    aria-label="Sıralama"
                    value={sortBy}
                    onChange={(e) => {
                      const next = e.target.value as SortKey
                      setSortBy(next)
                      if (next === 'distance' && !userLocation) requestLocation()
                    }}
                    className="bg-transparent border-none text-th-fg-sub text-xs cursor-pointer outline-none"
                  >
                    <option value="rating">Puana Göre</option>
                    <option value="reviews">Yoruma Göre</option>
                    <option value="distance">Yakınlık</option>
                    <option value="price">Fiyat</option>
                    <option value="discount">İndirim</option>
                  </select>
                </div>

                {/* Precise location opt-in for distance */}
                <button
                  type="button"
                  onClick={()=>{setSortBy('distance');requestLocation()}}
                  disabled={geoState === 'asking'}
                  className={cn(
                    'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
                    userLocation
                      ? 'bg-brand-500/10 border-brand-500/30 text-brand-400'
                      : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10'
                  )}
                >
                  {geoState === 'asking' ? <Loader2 className="w-3 h-3 animate-spin" /> : <LocateFixed className="w-3 h-3" />}
                  {userLocation ? 'Konum kullanılıyor' : geoState === 'denied' ? 'Konum izni yok' : 'Konumumu kullan'}
                </button>

                {/* Clear Filters */}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-red-400 hover:text-red-300 transition-colors"
                  >
                    <X className="w-3 h-3" />
                    Temizle
                  </button>
                )}
              </div>

              <button type="submit" className="btn-gold px-10 py-3 text-sm shrink-0" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Aranıyor...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Ara
                  </>
                )}
              </button>
            </div>
          </form>
        </AnimatedSection>
      </section>

      {/* Results Section */}
      <section>
        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-4" />
            <p className="text-th-fg-sub">Servisler aranıyor...</p>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <AnimatedSection>
            <div className="glass-card p-12 text-center">
              <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
              <h3 className="text-xl font-display font-bold text-th-fg mb-2">Bir hata oluştu</h3>
              <p className="text-th-fg-sub mb-6">{error}</p>
              <button onClick={handleSearch} className="btn-gold px-6 py-2 text-sm">
                Tekrar Dene
              </button>
            </div>
          </AnimatedSection>
        )}

        {/* Results */}
        {!loading && !error && hasSearched && (
          <>
            {favorite.message && <p role="status" className="mb-3 text-sm">{favorite.message}</p>}
            {(source === 'nearby' || sortBy === 'distance') && <ServiceMap services={processedServices} origin={userLocation}
              tipOf={id => bookingTipFor(processedServices.find(s => s.id === id)?.serviceTypes, enabledModes, selectedCategoryType || null, washKey)}
              washKey={washKey}/>}
            <AnimatedSection delay={0.2}>
              <div className="flex items-center justify-between mb-6">
                <p className="text-th-fg-sub">
                  <span className="text-th-fg font-semibold">{processedServices.length}</span> servis
                  bulundu
                </p>
                <div className="flex items-center gap-1 bg-th-overlay/[0.03] border border-th-border/[0.06] rounded-lg p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={cn(
                      'p-1.5 rounded-md transition-all',
                      viewMode === 'grid'
                        ? 'bg-brand-500/15 text-brand-400'
                        : 'text-th-fg-muted hover:text-th-fg'
                    )}
                    title="Grid görünüm"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={cn(
                      'p-1.5 rounded-md transition-all',
                      viewMode === 'list'
                        ? 'bg-brand-500/15 text-brand-400'
                        : 'text-th-fg-muted hover:text-th-fg'
                    )}
                    title="Liste görünüm"
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </AnimatedSection>

            {/* No exit animation: a quick page/filter change used to wait on the leaving page and could leave the list empty. */}
            <motion.div
              key={currentPage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className={cn(
                'gap-5',
                viewMode === 'grid'
                  ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  : 'flex flex-col'
              )}
            >
              {paginatedServices.map((service, index) => {
                const openStatus = service.is_open_24_7 ? {isOpen:true,closingTime:null,nextTime:null} : isServiceOpen(service.working_hours)

                return (
                  <AnimatedSection key={service.id} delay={0.05 + index * 0.03}>
                    <ServiceCard service={service} openStatus={openStatus} viewMode={viewMode} onDetailClick={setSelectedService}
                      washKey={washKey} favorite={favorite} showWash={selectedCategoryType==='car_wash'}
                      bookingTip={bookingTipFor(service.serviceTypes, enabledModes, selectedCategoryType || null, washKey)}/>
                  </AnimatedSection>
                )
              })}
            </motion.div>

            {/* Empty State */}
            {processedServices.length === 0 && (
              <AnimatedSection>
                <div className="glass-card p-12 text-center">
                  <Search className="w-12 h-12 text-th-fg-muted mx-auto mb-4" />
                  <h3 className="text-xl font-display font-bold text-th-fg mb-2">
                    Sonuç bulunamadı
                  </h3>
                  <p className="text-th-fg-sub">
                    Farklı filtreler deneyerek tekrar arayabilirsiniz.
                  </p>
                </div>
              </AnimatedSection>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <AnimatedSection delay={0.3}>
                <div className="flex items-center justify-center gap-2 mt-12">
                  <button
                    type="button"
                    aria-label="Önceki sayfa"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="w-10 h-10 rounded-xl flex items-center justify-center border border-th-border/10 text-th-fg-sub hover:border-brand-500/30 hover:text-brand-500 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                    let page: number
                    if (totalPages <= 5) {
                      page = i + 1
                    } else if (currentPage <= 3) {
                      page = i + 1
                    } else if (currentPage >= totalPages - 2) {
                      page = totalPages - 4 + i
                    } else {
                      page = currentPage - 2 + i
                    }

                    return (
                      <button
                        key={page}
                        type="button"
                        aria-label={'Sayfa ' + page}
                        aria-current={currentPage === page ? 'page' : undefined}
                        onClick={() => setCurrentPage(page)}
                        className={cn(
                          'w-10 h-10 rounded-xl flex items-center justify-center text-sm font-semibold transition-all',
                          currentPage === page
                            ? 'bg-brand-500 text-th-fg-invert'
                            : 'border border-th-border/10 text-th-fg-sub hover:border-brand-500/30 hover:text-brand-500'
                        )}
                      >
                        {page}
                      </button>
                    )
                  })}

                  {totalPages > 5 && currentPage < totalPages - 2 && (
                    <span className="text-th-fg-muted px-1">...</span>
                  )}

                  <button
                    type="button"
                    aria-label="Sonraki sayfa"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="w-10 h-10 rounded-xl flex items-center justify-center border border-th-border/10 text-th-fg-sub hover:border-brand-500/30 hover:text-brand-500 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-center text-xs text-th-fg-muted mt-3">
                  Sayfa {currentPage} / {totalPages}
                </p>
              </AnimatedSection>
            )}
          </>
        )}

        {/* Initial State - Before Search */}
        {!loading && !error && !hasSearched && (
          <AnimatedSection>
            <div className="glass-card p-12 text-center">
              <Search className="w-12 h-12 text-th-fg-muted mx-auto mb-4" />
              <h3 className="text-xl font-display font-bold text-th-fg mb-2">Servis Aramaya Başla</h3>
              <p className="text-th-fg-sub">
                Filtreleri kullanarak veya doğrudan arayarak servis bulabilirsiniz.
              </p>
            </div>
          </AnimatedSection>
        )}
      </section>

      {/* Service Detail Panel */}
      <ServiceDetailPanel
        service={selectedService}
        washKey={washKey}
        selectedTip={selectedCategoryType || null}
        enabledModes={enabledModes}
        isOpen={!!selectedService}
        onClose={() => setSelectedService(null)}
      />
    </PanelPage>
  )
}

// The page state is seeded from the link, so moving between wash links (or to the search) starts a fresh page.
function ServisAra() {
  const searchParams = useSearchParams()
  return <ServisAraContent key={listView(searchParams) === 'search' ? 'search' : searchParams.toString()} />
}

export default function ServisAraPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="w-10 h-10 text-brand-500 animate-spin" />
        </div>
      }
    >
      <ServisAra />
    </Suspense>
  )
}
