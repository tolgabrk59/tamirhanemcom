'use client'

import { BookingLink } from '@/components/service-search/BookingAccess'
import { Loader } from '@/components/shared/Loader'
import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { List, Loader2 } from '@/components/icons'
import {
  IonAlertCircleOutline, IonCheckbox, IonHeart, IonHeartOutline, IonLocation, IonPricetag, IonRefresh, IonSquareOutline, IonStar,
  MciCarWash, MciCarWrench, MciChevronDown as ChevronDownIcon, MciChevronLeft, MciChevronRight, MciClose, MciCrosshairsGps, MciCrosshairsQuestion, MciFilterVariant,
  MciMagnify, MciMapMarker, MciMapMarkerRadius, MciMapOutline, MciNavigationVariant, MciShieldCheck, MciStar, MciTag, MciTowTruck, MciWifiOff,
  MciViewGrid, type LucideIcon,
} from '@/components/icons/mobil'
import Image from 'next/image'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'
import { isServiceOpen } from '@/lib/service-utils'
import { bookingBadge, haversineKm, sortServices, ratingLabel, offersWashKey, listView, SORT_PARAMS, startingPrice, trSade, type SortKey, type LatLng, type ListView } from '@/lib/discovery'
import { distanceText as formatDistance, formatMoney } from '@/lib/homeRules'
import { driveTime, drivingLink, validPoint } from '@/lib/roadDistance'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { useServiceFavorites } from '@/lib/useServiceFavorites'
import { token, useAccount } from '@/lib/mobil'
import { useServiceMode } from '@/components/ServiceMode'
import { bookableModes, type ServiceMode } from '@/lib/serviceMode'
import ServiceMap from '@/components/service-search/ServiceMap'
import WashCard, { phoneCard, phoneChip, phoneChipOff, phoneChipOn } from '@/components/service-search/WashCard'
import TopRated from '@/components/service-search/TopRated'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import { categoryMatchesType as categoryMatchesTypeShared, classifyCategoryType, keepFreeResult, bookingTipFor } from '@/lib/serviceCategory'
import ServiceDetailPanel from '@/components/service-search/ServiceDetailPanel'
import { cityList, getDistrictsByCity } from '@/data/turkey-locations'
import PanelPage from '@/components/panel/PanelPage'
import BottomSheet from '@/components/panel/BottomSheet'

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
  const Heart = saved ? IonHeart : IonHeartOutline
  const actions = <div className="mt-auto space-y-2 border-t border-th-border/10 pt-2 max-lg:border-[#EFEFF2] dark:max-lg:border-th-border/10">
    {showWash && <div className="flex flex-wrap items-center gap-2 text-xs lg:text-sm text-th-fg-sub">
      <strong className="text-emerald-700 dark:text-emerald-400">{price != null ? 'Başlangıç '+formatMoney(Number(price)) : 'Fiyat serviste belirlenir'}</strong>
      {!!service.discountPercent && <span className="rounded-md bg-red-600 px-2 py-1 text-white">%{service.discountPercent} İndirim</span>}
      {!service.ornek_isletme && <span>{service.is_insured ? 'Sigortalı' : 'Sigortasız'}</span>}
      {service.amenities?.map(label=><span className="rounded-md bg-th-overlay/5 px-1.5 py-1" key={label}>{label}</span>)}
    </div>}
    <div className="flex flex-wrap items-center gap-2 text-xs lg:text-sm font-semibold">
      {route && <a href={route} target="_blank" rel="noreferrer" className="flex min-h-10 items-center gap-1"><MciNavigationVariant size={14} aria-hidden/>Yol tarifi</a>}
      <button onClick={()=>onDetailClick(service)} className="hidden min-h-10 items-center px-1 underline lg:inline-flex">Detay</button>
      {favorite.loaded && <button type="button" aria-label={service.name+' favori'} aria-pressed={saved} disabled={favorite.busy.has(service.id)}
        className="ml-auto grid size-10 max-lg:size-11 place-items-center rounded-full text-rose-600 disabled:opacity-50" onClick={()=>void favorite.toggle(service.id)}>
        <Heart size={20} className="lg:size-[18px]" aria-hidden/></button>}
    </div>
    <div className="flex flex-wrap gap-2 text-sm max-lg:font-extrabold font-semibold">
      <Link href={detail} className="flex min-h-12 flex-1 items-center justify-center rounded-2xl lg:rounded-xl border border-th-border/20 max-lg:border-[1.5px] max-lg:border-mobile-brand px-2">Detayları Gör</Link>
      {booking.bookable && !service.ornek_isletme ?
        <BookingLink href={'/randevu?serviceId='+service.id+(bookingTip?'&tip='+encodeURIComponent(bookingTip):'')+(washKey?'&hizmet='+encodeURIComponent(washKey):'')} className="flex min-h-12 flex-1 items-center justify-center rounded-2xl lg:rounded-xl bg-[#FBC300] max-lg:bg-gradient-to-br max-lg:from-[#FFD32E] max-lg:to-[#FBC300] px-2 text-mobile-text max-lg:text-[#5A5A5A]">Randevu Al</BookingLink> :
        <button disabled className="min-h-12 flex-1 rounded-2xl lg:rounded-xl bg-th-overlay/5 px-2 text-th-fg-sub">{service.ornek_isletme?'Örnek İşletme':booking.badge || 'Uygun değil'}</button>}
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
              <MciCarWrench className="w-8 h-8 text-th-fg-muted max-lg:size-[52px]" aria-hidden />
            </div>
          )}
          {service.is_official_service && (
            <div className="absolute top-2 left-2">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-brand-500/20 text-brand-400 border border-brand-500/30 backdrop-blur-md">
                <MciShieldCheck className="w-2.5 h-2.5" aria-hidden />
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
                <MciTowTruck className="w-3.5 h-3.5 shrink-0 text-th-fg" role="img" aria-label="Yol yardımı" />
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

          <div className="flex flex-wrap items-center gap-4 text-sm lg:text-base mb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-th-fg-sub">
              <MciMapMarker className="w-3.5 h-3.5 shrink-0" aria-hidden />
              <span className="truncate">{service.location || service.address}</span>
              {distanceText && <span className="shrink-0 text-th-fg">· {distanceText} · {service.driveDuration}</span>}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <MciStar className="w-3.5 h-3.5 text-brand-500" aria-hidden />
              <span className="text-sm lg:text-base font-semibold text-th-fg">{ratingLabel(service.rating, service.rating_count)}</span>
              {!!service.rating_count && ratingLabel(service.rating, service.rating_count) !== 'Yeni' && (
                <span className="text-xs lg:text-sm text-th-fg-muted">({service.rating_count})</span>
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
                  className="inline-flex items-center gap-1 text-[11px] text-brand-400 max-lg:min-h-8 max-lg:font-semibold max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand hover:text-brand-300 transition-colors"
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
      className={'glass-card overflow-hidden h-full flex flex-col max-lg:!rounded-3xl ' + phoneCard}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      {/* Service Image */}
      <div className="relative w-full h-44 lg:h-36 bg-th-bg-alt overflow-hidden">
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
            <MciCarWrench className="w-8 h-8 text-th-fg-muted max-lg:size-[52px]" aria-hidden />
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
              <MciShieldCheck className="w-2.5 h-2.5" aria-hidden />
              Yetkili
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 mb-1.5">
          <h3 className="text-[19px] leading-6 tracking-tight lg:text-base lg:tracking-normal font-display font-extrabold lg:font-bold text-th-fg truncate">
            <Link href={detail}>{service.name}</Link>
          </h3>
          {service.provides_roadside_assistance && (
            <MciTowTruck className="w-3.5 h-3.5 shrink-0 text-th-fg" role="img" aria-label="Yol yardımı" />
          )}
        </div>
        {service.ornek_isletme && (
          <span className="inline-flex w-fit items-center px-1.5 py-0.5 mb-1.5 rounded-full text-[9px] font-semibold bg-th-overlay/[0.05] text-th-fg-sub border border-th-border/20">
            Örnek İşletme
          </span>
        )}

        <div className="flex items-center gap-1.5 text-th-fg-sub text-xs lg:text-sm mb-2">
          <MciMapMarker className="w-3 h-3 shrink-0" aria-hidden />
          <span className="truncate">{service.location || service.address}</span>
          {distanceText && <span className="shrink-0 text-th-fg">· {distanceText} · {service.driveDuration}</span>}
        </div>

        {/* Rating */}
        <div className="flex items-center gap-1.5 mb-3">
            <MciStar className="w-3.5 h-3.5 text-brand-500" aria-hidden />
            <span className="text-xs lg:text-sm font-semibold text-th-fg">{ratingLabel(service.rating,service.rating_count)}</span>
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
                className="inline-flex items-center gap-0.5 text-[10px] text-brand-400 max-lg:min-h-8 max-lg:font-semibold max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand hover:text-brand-300 transition-colors"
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
  const linkView = listView(searchParams)
  // "Ara" in the nearby landing's filter window shows the filter search page with the same state (no reload).
  const [filtered, setFiltered] = useState(false)
  const view: ListView = filtered ? 'search' : linkView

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
  // The nearby landing (bare page or a wash link with sirala=yakinlik) asks for the location and reads the
  // nearby catalog, like nearbyservices.tsx:296-364; a filtered search from it does neither.
  const nearby = view === 'near' || (!filtered && searchParams.get('sirala') === 'yakinlik')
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
  // The nearby landing opens on "En yakın" like mobile nearbyservices.tsx (siralama starts as 'yakin'), the bare page too.
  const filteredStart = !!['q','kategori','konum','tip','hizmet'].some(k => searchParams.get(k))
  const sortPicked = useRef(filteredStart)
  const [sortBy, setSortBy] = useState<SortKey>(SORT_PARAMS[searchParams.get('sirala') || ''] || (view === 'near' && !filteredStart ? 'distance' : 'rating'))
  // A search opened through the landing's filters still starts on "Puan"; a sort the visitor chose there is kept.
  // Mobile CarWashServiceList: list narrowed to one wash service, discount sort and "only discounted".
  const [washKey, setWashKey] = useState(() => { const k = searchParams.get('hizmet') || ''; return SERVICE_LABELS[k] ? k : '' })
  const [onlyDiscount, setOnlyDiscount] = useState(false)
  const [discounts, setDiscounts] = useState<Record<number, number>>({})
  const [userLocation, setUserLocation] = useState<LatLng | null>(null)
  const [geoState, setGeoState] = useState<'idle' | 'asking' | 'denied'>('idle')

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
  const [filtersOpen, setFiltersOpen] = useState(false)

  // The one location action of the page (nearbyservices.tsx konumuAc): the precise position; a refusal keeps
  // the list and the visitor can try again or pick the il / ilçe by hand.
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
    // Like the mobile lists, a link that names the service type, a wash service or a sort opens with results,
    // and the bare page opens on its nearby list (nearbyservices.tsx:296-364 loads it on mount).
    if (view === 'near' || ['q', 'kategori', 'konum', 'tip', 'hizmet', 'sirala'].some((k) => searchParams.get(k))) {
      handleSearch()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // "Ara" in the landing's filter window: the page has switched to the search view, so the search runs there.
  useEffect(() => {
    if (filtered) handleSearch()
  }, [filtered]) // eslint-disable-line react-hooks/exhaustive-deps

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
    setFiltersOpen(false)
    // From the nearby landing the filters apply on the search page; the effect above runs that search.
    if (view === 'search') handleSearch()
    else {
      if (view === 'near' && !sortPicked.current) setSortBy('rating')
      setFiltered(true)
    }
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
  }

  const hasActiveFilters =
    searchQuery || selectedCategoryType || selectedCategory || selectedCity || selectedDistrict || selectedBrand || showOpenOnly || showOfficialOnly || onlyDiscount || washKey || userLocation

  // The filter form of the search page; on the nearby landing the same form opens in a window.
  const filterForm = (sheet = false) => (
    <form onSubmit={handleSubmit} className={sheet ? '' : 'glass-card max-lg:!rounded-3xl p-4 lg:p-8'}>
      <div className={sheet ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3'}>
        {/* Search Input */}
        <div className={cn('relative', !sheet && 'md:col-span-2')}>
          <MciMagnify className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-sub" />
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
          <MciCarWrench className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-sub pointer-events-none z-10" />
          <select
            value={selectedCategoryType}
            onChange={(e) => {
              setSelectedCategoryType(e.target.value)
              setSelectedCategory('')
              setWashKey('')
            }}
            className="input-dark pl-8 pr-7 appearance-none cursor-pointer text-xs lg:text-sm"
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
              'input-dark pr-7 appearance-none cursor-pointer text-xs lg:text-sm',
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
          <MciMapMarker className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-sub pointer-events-none z-10" />
          <select value={selectedCity} onChange={(e) => { setSelectedCity(e.target.value); setSelectedDistrict('') }}
            className="input-dark pl-8 pr-7 appearance-none cursor-pointer text-xs lg:text-sm">
            <option value="">İl</option>
            {cityList.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
        </div>

        {/* District Select */}
        <div className="relative">
          <MciMapMarker className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none z-10" />
          <select value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)} disabled={!selectedCity}
            className={cn('input-dark pl-8 pr-7 appearance-none cursor-pointer text-xs lg:text-sm', !selectedCity && 'opacity-50 cursor-not-allowed')}>
            <option value="">
              {selectedCity ? 'İlçe' : 'Önce il seçin'}
            </option>
            {selectedCity && getDistrictsByCity(selectedCity).map((district) => (
              <option key={district} value={district}>
                {district}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-th-fg-muted pointer-events-none" />
        </div>

        {/* Brand Select */}
        <div className="relative">
          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="input-dark appearance-none cursor-pointer pr-7 text-xs lg:text-sm"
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

      {/* Extra Filters & Search Button */}
      <div className="mt-6 max-lg:mt-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 max-lg:gap-x-2">
          {/* Open Only Toggle */}
          <button
            type="button"
            onClick={() => setShowOpenOnly(!showOpenOnly)}
            className={cn(
              phoneChip, 'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg max-lg:rounded-full text-xs lg:text-sm font-medium transition-all border',
              showOpenOnly
                ? 'bg-green-500/10 border-green-500/30 text-green-400 max-lg:text-emerald-700 dark:max-lg:text-emerald-400'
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
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium border bg-brand-500/10 border-brand-500/30 text-brand-400 max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand max-lg:rounded-full">
              {SERVICE_LABELS[washKey]} ×
            </button>
          )}
          <button type="button" onClick={() => setOnlyDiscount(!onlyDiscount)} aria-pressed={onlyDiscount}
            className={cn(phoneChip, 'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg max-lg:rounded-full text-xs lg:text-sm font-medium transition-all border',
              onlyDiscount ? 'bg-brand-500/10 border-brand-500/30 text-brand-400 max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand' : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10')}>
            Sadece indirimli
          </button>

          {/* Official Only Toggle */}
          <button
            type="button"
            onClick={() => setShowOfficialOnly(!showOfficialOnly)}
            className={cn(
              phoneChip, 'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg max-lg:rounded-full text-xs lg:text-sm font-medium transition-all border',
              showOfficialOnly
                ? 'bg-brand-500/10 border-brand-500/30 text-brand-400 max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand'
                : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10'
            )}
          >
            <MciShieldCheck className="w-3 h-3 max-lg:size-3.5" aria-hidden />
            Yetkili Servis
          </button>

          {/* Sort */}
          <div className="flex items-center gap-1 text-xs lg:text-sm text-th-fg-muted">
            <MciFilterVariant className="w-3 h-3 max-lg:size-3.5" aria-hidden />
            <select
              aria-label="Sıralama"
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as SortKey
                setSortBy(next)
                if (next === 'distance' && !userLocation) requestLocation()
              }}
              className="bg-transparent border-none text-th-fg-sub text-xs lg:text-sm cursor-pointer outline-none"
            >
              <option value="rating">Puana Göre</option>
              <option value="reviews">Yoruma Göre</option>
              <option value="distance">Yakınlık</option>
              <option value="price">Fiyat</option>
              <option value="discount">İndirim</option>
            </select>
          </div>

          {/* The one location action (nearbyservices.tsx konumuAc): the precise position sorts by distance */}
          <button
            type="button"
            onClick={()=>{setSortBy('distance');requestLocation()}}
            disabled={geoState === 'asking'}
            aria-pressed={!!userLocation}
            className={cn(
              phoneChip, 'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg max-lg:rounded-full text-xs lg:text-sm font-medium transition-all border',
              userLocation
                ? 'bg-brand-500/10 border-brand-500/30 text-brand-400 max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand'
                : 'bg-th-overlay/[0.03] border-th-border/[0.06] text-th-fg-sub hover:border-th-border/10'
            )}
          >
            {geoState === 'asking' ? <Loader2 className="w-3 h-3 animate-spin" /> : <MciCrosshairsGps className="w-3 h-3 max-lg:size-3.5" aria-hidden />}
            {userLocation ? 'Konum kullanılıyor' : geoState === 'denied' ? 'Konum izni yok' : 'Konumumu kullan'}
          </button>

          {/* Clear Filters */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs lg:text-sm text-red-400 max-lg:min-h-11 max-lg:text-red-700 dark:max-lg:text-red-400 hover:text-red-300 transition-colors"
            >
              <MciClose className="w-3 h-3 max-lg:size-3.5" aria-hidden />
              Temizle
            </button>
          )}
        </div>

        <button type="submit" className="btn-gold px-10 py-3 text-sm lg:text-base shrink-0 max-lg:min-h-12 max-lg:w-full max-lg:!rounded-2xl max-lg:text-[15px] max-lg:!font-extrabold" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Aranıyor...
            </>
          ) : (
            <>
              <MciMagnify className="w-4 h-4" />
              Ara
            </>
          )}
        </button>
      </div>
    </form>
  )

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
      sortPicked.current = true
      setSortBy(key)
      if (key === 'distance' && !userLocation && geoState !== 'asking') requestLocation()
    }
    const chip = (active: boolean) => cn(phoneChip, 'min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm lg:text-base font-semibold',
      active ? 'border-[#FBC300] bg-[#FBC300] text-mobile-text ' + phoneChipOn : 'border-th-border/20 bg-th-bg text-th-fg-sub ' + phoneChipOff)
    // CarWashServiceList.tsx sortButton: a grey pill without a border, yellow when chosen.
    const washChip = (active: boolean) => cn(chip(active), active ? 'max-lg:border-[#FBC300]/30 max-lg:bg-[#FFD32E]' : 'max-lg:border-transparent max-lg:bg-[#F5F7FB] max-lg:text-[#4B5563] dark:max-lg:border-transparent dark:max-lg:bg-th-overlay/5 dark:max-lg:text-th-fg-sub')
    const chips = (options: [SortKey, string, LucideIcon][], look = chip) => options.map(([key, text, Icon]) =>
      <button key={key} type="button" aria-pressed={sortBy === key} onClick={() => pickSort(key)} className={look(sortBy === key)}><Icon size={14} className="shrink-0 lg:hidden" aria-hidden />{text}</button>)
    const discounted = targets.filter(s => discounts[s.id]).length
    const byDistance = view === 'near' ? sortServices(processedServices, 'distance') : []
    const nearest = byDistance[0]?.distance
    const mappable = byDistance.some(validPoint)
    const notice = (Icon: LucideIcon, heading: string, text?: string, action?: React.ReactNode) => (
      <div className="rounded-2xl border border-th-border/20 bg-th-bg p-8 text-center max-lg:border-0 max-lg:bg-transparent max-lg:py-10">
        <Icon size={48} className="mx-auto mb-4 text-th-fg-muted lg:hidden" aria-hidden />
        <h2 className="text-lg font-bold text-th-fg">{heading}</h2>
        {text && <p className="mt-2 text-th-fg-sub max-lg:text-sm">{text}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    )
    const retry = (text: string) => <button type="button" onClick={() => void handleSearch()} className="btn-gold px-6 py-2 text-sm lg:text-base max-lg:min-h-11 max-lg:gap-2.5 max-lg:!rounded-[14px] max-lg:px-7"><IonRefresh size={16} className="lg:hidden" aria-hidden />{text}</button>
    const spinner = (text: string) => (
      <div role="status" className="flex flex-col items-center gap-3 py-16 text-th-fg-sub"><Loader label={text} status={false} /></div>
    )

    return (
      <PanelPage variant="grid" back title={title} wrapTitle={view === 'near'} subtitle={subtitle} actions={view === 'near' && (<>
        {/* The list comes first like mobile (nearbyservices.tsx:774-846); the filters open in a window */}
        <button type="button" onClick={() => setFiltersOpen(true)} aria-label="Filtreler" aria-haspopup="dialog" className="flex min-h-11 lg:min-h-12 items-center gap-2 rounded-xl border border-th-border/20 px-3 text-sm lg:text-base font-semibold text-th-fg max-lg:rounded-full max-lg:border-white/30 max-lg:bg-white/25 max-lg:px-[11px] max-lg:text-[#5A5A5A]">
          <MciFilterVariant size={22} className="lg:size-[18px]" aria-hidden /><span className="hidden lg:inline">Filtreler</span>
        </button>
        {mappable && !pending && (
          <button type="button" onClick={() => setMapOpen(true)} aria-label="Haritada görüntüle" className="flex min-h-11 lg:min-h-12 items-center gap-2 rounded-xl border border-th-border/20 px-3 text-sm lg:text-base font-semibold text-th-fg max-lg:rounded-full max-lg:border-white/30 max-lg:bg-white/25 max-lg:px-[11px] max-lg:text-[#5A5A5A]">
            <MciMapOutline size={22} className="lg:size-[18px]" aria-hidden /><span className="hidden lg:inline">Haritada görüntüle</span>
          </button>
        )}
      </>)}>
        {favorite.message && <p role="status" className="mb-3 text-sm lg:text-base">{favorite.message}</p>}

        {view === 'wash' && <>
          {/* CarWashServiceList.tsx filterSection: a white strip under the title bar */}
          <div className={cn('mb-4 flex items-center gap-2 overflow-x-auto pb-1 max-lg:-mx-4 max-lg:border-b max-lg:border-slate-400/20 max-lg:bg-white max-lg:px-4 max-lg:py-3.5 max-lg:[scrollbar-width:none] md:max-lg:-mx-6 md:max-lg:px-6 dark:max-lg:bg-th-bg', !favorite.message && 'max-lg:-mt-4')} role="group" aria-label="Sıralama">
            <span className="shrink-0 text-sm lg:text-base font-semibold text-th-fg-sub max-lg:mr-1 max-lg:text-[13px]">Sırala:</span>
            {chips([['rating', 'Puan', IonStar], ['distance', 'Yakınlık', IonLocation], ['discount', 'İndirim', IonPricetag]], washChip)}
            {(discounted > 0 || onlyDiscount) && (
              <button type="button" aria-pressed={onlyDiscount} onClick={() => setOnlyDiscount(!onlyDiscount)} className={cn(washChip(onlyDiscount), onlyDiscount && 'max-lg:border-red-500/20 max-lg:bg-red-500/10 max-lg:text-red-700 dark:max-lg:text-red-400')}>{onlyDiscount ? <IonCheckbox size={18} className="shrink-0 lg:hidden" aria-hidden /> : <IonSquareOutline size={18} className="shrink-0 lg:hidden" aria-hidden />}Sadece İndirimli ({discounted})</button>
            )}
          </div>
          {sortBy === 'distance' && geoState === 'denied' && !userLocation && <p role="status" className="mb-4 text-sm lg:text-base text-th-fg-sub">Konum alınamadı. Yakınlığa göre sıralamak için konum izni verin.</p>}
          {pending ? spinner('Servisler yükleniyor...')
            : error ? notice(IonAlertCircleOutline, 'Bir Hata Oluştu', error, retry('Tekrar Dene'))
            : !targets.length ? notice(MciCarWash, (label || 'Oto Yıkama') + ' Bulunamadı', label
                ? label + ' hizmeti sunan oto yıkama servisi henüz bulunmamaktadır.' : 'Yakınınızda oto yıkama servisi henüz bulunmamaktadır.')
            : !count ? notice(MciCarWash, 'İndirimli Servis Bulunamadı', (label || 'Oto Yıkama') + ' kategorisinde şu an indirimli servis bulunmamaktadır.',
                <button type="button" onClick={() => setOnlyDiscount(false)} className="btn-gold px-6 py-2 text-sm lg:text-base">Tüm Servisleri Göster</button>)
            : <div className="grid grid-cols-2 gap-3 lg:gap-4 lg:grid-cols-3">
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
              <button type="button" onClick={requestLocation} disabled={geoState === 'asking'} aria-live="polite" className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-left text-th-fg max-lg:mb-0 max-lg:gap-2.5 max-lg:border-[#FBC300]/45 max-lg:bg-[#FFF6D6] max-lg:p-3 dark:max-lg:bg-brand-500/10 lg:p-5">
                {/* konumIkon: a yellow disc; from lg the icon stands alone */}
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FBC300] text-[#5A5A5A] lg:contents" aria-hidden>{geoState === 'asking' ? <MciCrosshairsQuestion className="size-[18px] lg:size-6 lg:shrink-0 lg:text-th-fg" /> : <MciCrosshairsGps className="size-[18px] lg:size-6 lg:shrink-0 lg:text-th-fg" />}</span>
                <span className="max-lg:flex-1"><strong className="block text-[13px] max-lg:font-extrabold lg:text-base">{geoState === 'asking' ? 'Konumunuz bulunuyor…' : geoState === 'denied' ? 'Konum alınamadı' : 'Mesafeleri görmek için dokunun'}</strong>
                  <span className="text-[11px] lg:text-sm text-th-fg-sub max-lg:text-th-fg">{geoState === 'asking' ? 'Size en yakın yıkamacıları sıralayalım' : geoState === 'denied' ? 'Tarayıcınızın konum iznini kontrol edip tekrar dokunun' : 'Konumunuzu açın, en yakınları sıralayalım'}</span></span>
                {geoState === 'denied' && <MciChevronRight size={20} className="shrink-0 lg:hidden" aria-hidden />}
              </button>
            )}
            <div className={cn('mb-4 flex gap-2 overflow-x-auto pb-1 max-lg:-mx-4 max-lg:mb-0 max-lg:px-4 max-lg:py-3.5 max-lg:[scrollbar-width:none]', userLocation && mappable && !pending && 'max-lg:-mt-3')} role="group" aria-label="Sıralama">
              {chips([['distance', 'En yakın', MciMapMarkerRadius], ['rating', 'En yüksek puan', MciStar], ['price', 'En uygun fiyat', MciTag]])}
            </div>
            {pending ? <div role="status" aria-label="Servisler yükleniyor" className="grid grid-cols-1 gap-3 lg:gap-4 md:grid-cols-2">
                {[1, 2, 3, 4].map(i => <div key={i} className="h-44 lg:h-80 animate-pulse rounded-[18px] lg:rounded-3xl bg-th-overlay/5" />)}
              </div>
              : error ? notice(IonAlertCircleOutline, 'Bir Hata Oluştu', error, retry('Tekrar Dene'))
              : !count ? notice(MciCarWash, 'Oto Yıkama Bulunamadı', 'Yakınınızda aktif oto yıkama bulunmuyor')
              : <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-1 lg:gap-4 xl:grid-cols-2">
                  {processedServices.map((service, index) => <WashCard key={service.id} variant="near" service={service} index={index} sortBy={sortBy}
                    bookingTip={tipOf(service.id)} washKey={washKey} favorite={favorite} />)}
                </div>}
          </div>
        </div>}

        {view === 'top' && <>
          {pending && spinner('Servisler yükleniyor...')}
          {!pending && error && notice(MciWifiOff, 'Servisler yüklenemedi. İnternet bağlantınızı kontrol edin.', undefined, retry('Tekrar dene'))}
          {/* Mounted while the list loads so the reviews are requested next to it. */}
          <div hidden={pending || !!error}><TopRated services={processedServices} hasLocation={!!userLocation} geoState={geoState} onRequestLocation={requestLocation} tipOf={tipOf} washKey={washKey} /></div>
        </>}
        {view === 'near' && filtersOpen && <BottomSheet title="Filtreler" onClose={() => setFiltersOpen(false)}>{filterForm(true)}</BottomSheet>}
      </PanelPage>
    )
  }

  return (
    <PanelPage variant="grid">
      {/* Background glow */}
      <div className="glow-dot w-72 h-72 lg:w-96 lg:h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Page Header */}
      <section className="mb-5 lg:mb-12">
        <AnimatedSection>
          <div className="text-center">
            <h1 className="text-2xl lg:text-5xl font-display font-bold mb-1 lg:mb-4">
              Servis <span className="text-gold">Ara</span>
            </h1>
            <p className="text-th-fg-sub text-sm lg:text-lg max-w-2xl mx-auto">
              Aracın için en uygun ve güvenilir servisi bul, hızlıca randevu al.
            </p>
          </div>
        </AnimatedSection>
      </section>

      {/* Search & Filter Section */}
      <section className="mb-6 lg:mb-12">
        <AnimatedSection delay={0.1}>
          {filterForm(false)}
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
              <IonAlertCircleOutline className="w-12 h-12 text-red-400 mx-auto mb-4 max-lg:text-th-fg-muted" aria-hidden />
              <h3 className="text-xl font-display font-bold text-th-fg mb-2">Bir hata oluştu</h3>
              <p className="text-th-fg-sub mb-6">{error}</p>
              <button onClick={handleSearch} className="btn-gold px-6 py-2 text-sm lg:text-base">
                Tekrar Dene
              </button>
            </div>
          </AnimatedSection>
        )}

        {/* Results */}
        {!loading && !error && hasSearched && (
          <>
            {favorite.message && <p role="status" className="mb-3 text-sm lg:text-base">{favorite.message}</p>}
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
                    <MciViewGrid className="w-4 h-4" />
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
                  <MciMagnify className="w-12 h-12 text-th-fg-muted mx-auto mb-4" />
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
                    <MciChevronLeft className="w-4 h-4" />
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
                          'w-10 h-10 rounded-xl flex items-center justify-center text-sm lg:text-base font-semibold transition-all',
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
                    <MciChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-center text-xs lg:text-sm text-th-fg-muted mt-3">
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
              <MciMagnify className="w-12 h-12 text-th-fg-muted mx-auto mb-4" />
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
