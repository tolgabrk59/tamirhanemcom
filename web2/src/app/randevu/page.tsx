'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { getServiceBookingInfo, ornekIsletmeMi, ORNEK_ISLETME_ACIKLAMA } from '@/lib/serviceAvailability'
import {api, login} from '@/lib/mobil'
import {bestWashOffer, listOfferEligible, type ServiceStats, MAX_PENDING_APPOINTMENTS, PENDING_LIMIT_MESSAGE, pendingSummary, eligibleCampaign, type WashStatus, campaignEntry, coversSelection, giftCampaign,discount,grid,isClosureList,type ClosedPeriod,overlapsClosure,happy,happyNotice,type Campaign,type Preference} from '@/lib/wash'
import { providerOffer, sortProviders, type ProviderSort } from '@/lib/providerList'
import { useBookingLocation } from '@/lib/useBookingLocation'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { distanceText, haversineKm, ratingText } from '@/lib/homeRules'
import { validPoint } from '@/lib/roadDistance'
import {vehicleKind,keyOf,SERVICE_LABELS,conflictsWithSelection} from '@/lib/washCatalog'
import { telafiPreview } from '@/lib/telafi'
import {agreement} from '@/lib/washAgreement'
import { paymentId, returnedPending, storePending, rememberSelection, matchingPending } from '@/lib/paymentReturn'
import CardPayment from './CardPayment'
import TelafiReminder, { type ActiveRight } from './TelafiReminder'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Car,
  Wrench,
  Calendar,
  ChevronRight,
  ChevronLeft,
  Check,
  Phone,
  User,
  MapPin,
  Clock,
  Bike,
  Loader2,
  ShieldCheck,
  MessageSquare,
  Star,
  Send,
  CircleCheckBig,
} from 'lucide-react'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'
import { turkeyLocations, cityList } from '@/data/turkey-locations'

// ─── Constants ─────────────────────────────────────────────
const fuelTypes = ['Benzin', 'Dizel', 'LPG', 'Hibrit', 'Elektrik', 'Benzin + LPG']
const vehicleYears = Array.from({ length: 30 }, (_, i) => 2025 - i)
const timeSlots = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00',
]

const CATEGORY_TYPE_KEY = (type: string | null): string => type || 'industrial'

const CATEGORY_TYPES = [
  { key: 'industrial', label: 'Oto Servis' },
  { key: 'car_wash', label: 'Oto Yıkama' },
  { key: 'roadside', label: 'Oto Yol Yardım' },
  { key: 'car_rental', label: 'Oto Kiralama' },
  { key: 'insurance', label: 'Oto Sigorta' },
] as const

// ─── Types ─────────────────────────────────────────────────
interface CategoryItem {
  id: number
  name: string
  slug: string
  category_type: string | null
}
interface BrandItem { brand: string }
interface ModelItem { model: string }

type VehicleBodyType = 'otomobil' | 'suv' | 'minibus' | 'pickup'
function BodyTypePicker({value,change,saved=false}: {
  value:VehicleBodyType; change:(value:VehicleBodyType)=>void; saved?:boolean
}) {
  return <fieldset className="space-y-2">
    <legend className="text-sm font-semibold">{saved ? 'Araç Tipini Doğrulayın' : 'Kasa Tipi'}</legend>
    {saved && <p className="text-xs text-th-fg-sub">Doğru fiyatlandırma için araç sınıfını netleştirin.</p>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {([['otomobil','Otomobil'],['suv','SUV'],['minibus','Minibüs'],['pickup','Pickup']] as const).map(([key,label])=>
        <button key={key} type="button" aria-pressed={key===value} onClick={()=>change(key)}
          className={cn('min-h-11 rounded-xl border text-sm font-medium',key===value
            ? 'border-brand-500 bg-brand-500/10' : 'border-th-border/20 hover:border-brand-500/30')}>{label}</button>)}
    </div>
  </fieldset>
}
interface PricingEntry { price: number; duration: number; active: boolean }
type CarWashPricing = Record<string, Record<string, PricingEntry>>

interface CampaignItem {
  id: number
  title: string
  description: string
  discount_percentage: number | null
  end_date: string | null
  campaign_code: string | null
}

interface ServiceItem {
  latitude?: number | null
  longitude?: number | null
  rating_count?: number | null
  amenities?: string[]
  is_open_24_7?:boolean
  working_hours?:Record<string,{open:string,close:string,closed:boolean}>
  is_insured?:boolean
  yalniz_cuzdan?: boolean
  ornek_isletme?: boolean
  available?: boolean
  id: number
  name: string
  location: string
  rating: number | null
  car_wash_pricing: CarWashPricing | null
  discount: number | null
  has_discount: boolean
  discount_description: string | null
  campaigns: CampaignItem[]
}

// ─── Pricing Helpers ────────────────────────────────────────
function slugToPricingKey(slug: string): string {
  return keyOf(slug)
}

function calculateServicePrice(
  pricing: CarWashPricing | null,
  slugs: string[],
  bodyType: VehicleBodyType
): { total: number; duration: number; breakdown: { slug: string; price: number; duration: number }[] } | null {
  if (!pricing || slugs.length === 0) return null
  const breakdown: { slug: string; price: number; duration: number }[] = []
  let total = 0
  let duration = 0
  for (const slug of slugs) {
    const key = slugToPricingKey(slug)
    const cat = pricing[key]
    if (!cat) continue
    const entry = cat[bodyType]
    if (!entry || !entry.active) continue
    breakdown.push({ slug, price: Number(entry.price), duration: Number(entry.duration) })
    total += Number(entry.price)
    duration += Number(entry.duration)
  }
  return breakdown.length > 0 ? { total, duration, breakdown } : null
}

function applyDiscount(price: number, percent: number | null): { original: number; discounted: number; savings: number } {
  if (!percent || percent <= 0) return { original: price, discounted: price, savings: 0 }
  const savings = Math.round(price * percent / 100)
  return { original: price, discounted: price - savings, savings }
}

/** Kampanya açıklama/başlığından "%XX" formatında indirim yüzdesi çıkarır. */
function parseDiscountFromText(text: string): number {
  if (!text) return 0
  // "%30", "% 20", "yüzde 15" gibi kalıpları yakala
  const pctMatch = text.match(/%\s*(\d{1,2})/) || text.match(/(\d{1,2})\s*%/) || text.match(/yüzde\s*(\d{1,2})/i)
  if (pctMatch) {
    const val = parseInt(pctMatch[1], 10)
    if (val > 0 && val <= 90) return val
  }
  return 0
}

/** Kampanya açıklama/başlığından "XXX TL" formatında sabit fiyat çıkarır. */
function parseFixedPriceFromText(text: string): number {
  if (!text) return 0
  // "500 TL", "500TL", "500 tl" gibi kalıpları yakala
  const match = text.match(/(\d{2,6})\s*(?:TL|tl|₺)/i)
  if (match) {
    const val = parseInt(match[1], 10)
    if (val > 0 && val < 100000) return val
  }
  return 0
}

// Servisin efektif indirim yüzdesini hesapla (servis discount veya kampanya discount — en yüksek)
// Öncelik: discount_percentage (Strapi) > açıklamadan parse (%) > sabit fiyat parse (TL vs base price)
function getEffectiveDiscount(
  srv: ServiceItem,
  basePrice?: number
): { percent: number; source: 'service' | 'campaign'; campaignTitle?: string } {
  let bestPercent = srv.discount && srv.discount > 0 ? srv.discount : 0
  let source: 'service' | 'campaign' = 'service'
  let campaignTitle: string | undefined

  for (const camp of srv.campaigns || []) {
    // 1) Strapi'deki discount_percentage
    let campPercent = camp.discount_percentage && camp.discount_percentage > 0
      ? camp.discount_percentage
      : 0

    // 2) Fallback: açıklama/başlıktan yüzde parse
    if (campPercent === 0) {
      campPercent = parseDiscountFromText(camp.description) || parseDiscountFromText(camp.title)
    }

    // 3) Fallback: sabit fiyat parse — base price ile karşılaştırıp yüzde hesapla
    if (campPercent === 0 && basePrice && basePrice > 0) {
      const fixedPrice = parseFixedPriceFromText(camp.description) || parseFixedPriceFromText(camp.title)
      if (fixedPrice > 0 && fixedPrice < basePrice) {
        campPercent = Math.round(((basePrice - fixedPrice) / basePrice) * 100)
      }
    }

    if (campPercent > bestPercent) {
      bestPercent = campPercent
      source = 'campaign'
      campaignTitle = camp.title
    }
  }

  return { percent: bestPercent, source, campaignTitle }
}

function offerItems(pricing: NonNullable<ReturnType<typeof calculateServicePrice>>) {
  return pricing.breakdown.map(b => ({...b, serviceKey: slugToPricingKey(b.slug), serviceName: b.slug}))
}

function formatPrice(amount: number): string {
  return amount.toLocaleString('tr-TR') + ' ₺'
}

// A long form can leave the viewport on the footer after the next step mounts.
function focusBookingHeading(heading: HTMLHeadingElement | null) {
  if (!heading) return
  heading.focus({preventScroll:true})
  const top=heading.getBoundingClientRect().top
  if (top < 85 || top > window.innerHeight / 2)
    window.scrollTo({top:Math.max(0,window.scrollY+top-(heading.id==='booking-result'?210:110)),behavior:'instant'})
}
type RefundAction = 'refund_card' | 'refund_wallet'

function refundFor(method?: string): RefundAction | null {
  if (method === 'card') return 'refund_card'
  if (method === 'wallet') return 'refund_wallet'
  return null
}

function priceDifference(paid: number, price: number) {
  return Number((paid - Number(price.toFixed(2))).toFixed(2))
}

interface UserVehicle {
  vehicle_type?: string
  id: number
  brand: string
  model: string
  year: number | null
  fuelType: string | null
  plate: string | null
}

type FlowStep = 'phone' | 'otp' | 'membership' | 'form-vehicle' | 'form-service' | 'form-confirm'

// ─── Animation ─────────────────────────────────────────────
const stepVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({
    x: direction < 0 ? 300 : -300,
    opacity: 0,
  }),
}

const stepsConfig = [
  { key: 'phone' as const, number: 1, label: 'Telefon', icon: Phone },
  { key: 'form-vehicle' as const, number: 2, label: 'Araç Bilgileri', icon: Car },
  { key: 'form-service' as const, number: 3, label: 'Hizmet & Konum', icon: Wrench },
  { key: 'form-confirm' as const, number: 4, label: 'Onay', icon: Calendar },
]

// ─── Component ─────────────────────────────────────────────
type BookingIdentity = { id: number; jwt: string; phone?: string; name?: string; username?: string }

function bookingIdentity(): BookingIdentity | null {
  try {
    const user = JSON.parse(localStorage.getItem('th_user') || 'null')
    return user?.id && typeof user.jwt === 'string' && user.jwt.trim() ? user : null
  } catch { return null }
}

export default function RandevuPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState<FlowStep>('phone')
  const [direction, setDirection] = useState(1)

  // Auth (from OTP)
  const [jwt, setJwt] = useState<string | null>(null)
  const [userId, setUserId] = useState<number | null>(null)
  const [readSignal, setReadSignal] = useState<AbortSignal>()
  const [identityError, setIdentityError] = useState('')
  const [refreshing, setRefreshing] = useState(true)
  const [businessBlocked, setBusinessBlocked] = useState(false)
  const [username, setUsername] = useState<string | null>(null)

  // Phone & OTP
  const [plate,setPlate]=useState('')
  const [otpNew,setOtpNew]=useState(false)
  const [phone, setPhone] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [storedOtpCode, setStoredOtpCode] = useState('')
  const [otpCountdown, setOtpCountdown] = useState(0)
  const [kvkkAccepted, setKvkkAccepted] = useState(false)
  const [phoneVerified, setPhoneVerified] = useState(false)

  // Vehicle fields
  const [vehicleType, setVehicleType] = useState<'otomobil' | 'motorsiklet'>('otomobil')
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [year, setYear] = useState('')
  const [fuelType, setFuelType] = useState('')

  // User's existing vehicles
  const [userVehicles, setUserVehicles] = useState<UserVehicle[]>([])
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('')

  // Service & location fields
  const [selectedCategoryType, setSelectedCategoryType] = useState('car_wash')
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [vehicleBodyType, setVehicleBodyType] = useState<VehicleBodyType>('otomobil')
  const [city, setCity] = useState('')
  const [district, setDistrict] = useState('')
  const manualBusiness = useRef<string | null>(null)
  const [selectedService, setSelectedService] = useState('')
  const [appointmentDate, setAppointmentDate] = useState('')
  const [appointmentTime, setAppointmentTime] = useState('')

  // Contact fields
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')

  // API data
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [brands, setBrands] = useState<BrandItem[]>([])
  const [models, setModels] = useState<ModelItem[]>([])
  const [services, setServices] = useState<ServiceItem[]>([])
  const [providerSort, setProviderSort] = useState<ProviderSort>('price')
  const [selectionWarning, warnSelection] = useState('')

  // Loading states
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [brandsLoading, setBrandsLoading] = useState(true)
  const [modelsLoading, setModelsLoading] = useState(false)
  const [searchFailed, setSearchFailed] = useState(false)
  const [searchAttempt, setSearchAttempt] = useState(0)
  const [servicesLoading, setServicesLoading] = useState(false)
  const [loading, setLoading] = useState(false)

  // Guest mode (üye olmadan devam)
  const [isGuestMode, setIsGuestMode] = useState(false)

  // Status
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [submitMessage, setSubmitMessage] = useState('')

  // ─── Computed ──────────────────────────────────────────────
  const districts = useMemo(() => (city ? turkeyLocations[city] || [] : []), [city])
  const filteredCategories = useMemo(() => {
    if (!selectedCategoryType) return []
    return categories.filter((cat) => CATEGORY_TYPE_KEY(cat.category_type) === selectedCategoryType&&(selectedCategoryType!=='car_wash'||!!SERVICE_LABELS[keyOf(cat.slug)]))
  }, [categories, selectedCategoryType])

  const isNewUser = otpNew

  const [pickingServices, setPickingServices] = useState(false)
  const stepNumber = (() => {
    if (currentStep === 'phone' || currentStep === 'otp' || currentStep === 'membership') return 1
    if (currentStep === 'form-vehicle') return 2
    if (currentStep === 'form-service') return pickingServices ? 2.5 : 3
    return 4
  })()

  const activeCategories = selectedCategories.length > 0
    ? selectedCategories.join(', ')
    : (selectedCategoryType ? CATEGORY_TYPES.find((t) => t.key === selectedCategoryType)?.label || '' : '')

  const selectedCategorySlugs = useMemo(() => {
    return selectedCategories
      .map((catName) => filteredCategories.find((c) => c.name === catName)?.slug || '')
      .filter(Boolean)
  }, [selectedCategories, filteredCategories])

  const selectedServiceData = useMemo(() => {
    if (!selectedService) return null
    return services.find((s) => String(s.id) === selectedService) || null
  }, [selectedService, services])

  const selectedServicePricing = useMemo(() => {
    if (!selectedServiceData?.car_wash_pricing) return null
    return calculateServicePrice(selectedServiceData.car_wash_pricing, selectedCategorySlugs, vehicleBodyType)
  }, [selectedServiceData, selectedCategorySlugs, vehicleBodyType])

  const selectedServiceDiscount = useMemo(() => {
    if (!selectedServiceData) return { percent: 0, source: 'service' as const, campaignTitle: undefined }
    return getEffectiveDiscount(selectedServiceData, selectedServicePricing?.total)
  }, [selectedServiceData, selectedServicePricing])

  const selectedServiceHasDiscount = selectedCategoryType!=='car_wash'&&selectedServiceDiscount.percent > 0

  const rebook=Number(searchParams.get('telafi'))||0
  type TelafiQuote={error?:string;free?:boolean;locked?:boolean;credit?:number;diff?:number;payable?:number}
  type TelafiInfo={paymentMethod?:'card'|'wallet';id:number;keys:string[];vehicleId:number|null;deadline:number;credit:number;locked:boolean;scenario:string|null;source:string;all?:boolean;serviceId?:number|null}
  const [loadedRight,setHak]=useState<TelafiInfo|null|undefined>(undefined),[quoteResult,setQuote]=useState<{key:string;value:TelafiQuote}|null>(null)
  const [quoteAttempt,retryQuote]=useState(0)
  const hak = loadedRight && loadedRight.id !== rebook ? undefined : loadedRight
  const locked = !!hak?.locked && !hak.all
  const serviceCancel = hak?.source === 'servis_iptal' && hak.all === true && hak.scenario === 'other'
  // Ordinary paid cancellations can use a campaign. No-show and locked rights cannot.
  const campaignsAllowed = !rebook || serviceCancel
  const lockedVehicle = userVehicles.find(vehicle => vehicle.id === hak?.vehicleId)
  const readyToSkip = serviceCancel && !!lockedVehicle && hak.keys.length > 0 &&
    new Set(hak.keys).size === hak.keys.length &&
    hak.keys.every(key => filteredCategories.some(category => keyOf(category.slug) === key))
  const selectionLocked = locked || readyToSkip
  const [refundApproval, setRefundApproval] = useState<string | null>(null)
  const [originService, setOriginService] = useState<ServiceItem | null>()
  const hediye = !rebook && searchParams.get('hediye') === '1'
  const wash=selectedCategoryType==='car_wash'
  const [serviceFlags, setServiceFlags] = useState<{ id: string; wallet: boolean; example: boolean }>()
  const flags = serviceFlags?.id === selectedService ? serviceFlags : undefined
  const example = wash && (ornekIsletmeMi(selectedServiceData) || !!flags?.example)
  const booking = getServiceBookingInfo(selectedServiceData)
  const walletOnly = wash && !!selectedService && (selectedServiceData?.yalniz_cuzdan === true || !!flags?.wallet)
  const [preferredMethod, pay] = useState('card')
  const method = walletOnly ? 'wallet' : preferredMethod
  const [mode,configure]=useState(''),[ack,acknowledge]=useState(false),[contract,consent]=useState(false)
  const [offers, updateOffers] = useState<Campaign[]>([])
  // null follows the best eligible offer. Zero is the customer's explicit opt-out.
  const [campaign, choose] = useState<number | null>(Number(searchParams.get('campaign')) || null)
  const campaignParam = !rebook && !hediye ? searchParams.get('campaign') : null
  const businessParam = Number(searchParams.get('serviceId') || searchParams.get('servis_id'))
  const [offersLoaded, setOffersLoaded] = useState(false)
  const incoming = useMemo(() => campaignEntry(offers, Number(campaignParam), businessParam), [offers, campaignParam, businessParam])
  const fixedId = locked ? hak.serviceId : incoming?.offer.service?.id
  const [pending, waitFor] = useState<number | null>(null)
  const [resumed, setResumed] = useState<number | null>(null)
  const submitting = useRef(false)
  const [extras,setExtras]=useState<Preference[]>([]),[altDate,setAltDate]=useState(''),[altTime,setAltTime]=useState(''),[altError,setAltError]=useState('')
  const [pendingStats, setPendingStats] = useState<ReturnType<typeof pendingSummary>>()
  const waiting = pendingStats?.count ?? 0
  useEffect(() => {
    if (wash && currentStep === 'form-confirm') configure(value => value === 'error' ? '' : value)
  }, [wash, currentStep])
  useEffect(() => {
    if (mode) return
    const controller = new AbortController()
    async function readPaymentMode() {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (controller.signal.aborted) return
        try {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
          const result = await api('app-config', 'GET', undefined, '', signal)
          const next = result?.features?.paymentMode
          if (controller.signal.aborted) return
          if (next === 'enabled' || next === 'lead_gen') {
            configure(next)
            return
          }
        } catch {
          if (controller.signal.aborted) return
        }
      }
      if (!controller.signal.aborted) configure('error')
    }
    void readPaymentMode()
    return () => controller.abort()
  }, [mode])
  useEffect(()=>{
    api('wash-home-campaigns/grouped').then(r=>updateOffers(r.data.flatMap((g:{campaigns:Campaign[]})=>g.campaigns))).catch(()=>updateOffers([])).finally(()=>setOffersLoaded(true))
  },[])

  useEffect(() => {
    if (!userId || !jwt) return
    waitFor(returnedPending(userId))
    setResumed(userId)
  }, [userId, jwt])
  const [eligible, setEligible] = useState<number[]>()
  const [noRewards,setNoRewards] = useState(false)
  useEffect(() => {
    setPendingStats(undefined)
    if (!jwt || !wash) return
    let live = true
    api('/api/user/appointments', 'GET', undefined, jwt).then(r => {
      if (live && !readSignal?.aborted && Array.isArray(r.data)) setPendingStats(pendingSummary(r.data))
    }).catch(() => {})
    return () => { live = false }
  }, [readSignal, jwt, wash])
  useEffect(() => {
    setEligible(undefined)
    setNoRewards(false)
    if (!jwt || !wash || !campaignsAllowed || campaignParam !== null) return
    let live = true
    api('platform-loyalty/eligible-services','GET',undefined,jwt).then(({data}) => {
      if (!live || readSignal?.aborted) return
      setNoRewards(data?.availableRewards === 0)
      setEligible(data?.availableRewards > 0 && Array.isArray(data?.services)
        ? data.services.map((s: {id: number}) => Number(s.id)) : [])
    }).catch(() => { if (live && !readSignal?.aborted) setEligible([]) })
    return () => { live = false }
  }, [readSignal, jwt, wash, campaignsAllowed, campaignParam, hediye])
  const signedIn = !!jwt
  const giftFilter = hediye ? eligible : undefined
  const [serviceStats, setServiceStats] = useState<Map<number, ServiceStats>>()
  useEffect(() => {
    setServiceStats(undefined)
    if (!jwt || !wash || !campaignsAllowed || hediye || campaignParam !== null) return
    let live = true
    api('service-user-wash-counts/my-all-service-stats', 'GET', undefined, jwt).then(({ data }) => {
      if (live && !readSignal?.aborted && Array.isArray(data?.services))
        setServiceStats(new Map(data.services.map((stat: ServiceStats) => [Number(stat.serviceId), stat])))
    }).catch(() => {})
    return () => { live = false }
  }, [readSignal, jwt, wash, campaignsAllowed, hediye, campaignParam])
  const [rewardRetry, retryReward] = useState(0)
  const rewardKey = hediye ? JSON.stringify([selectedService, vehicleBodyType, selectedCategorySlugs, rewardRetry]) : selectedService
  const [rewardCheck, setRewardCheck] = useState<{ key: string; allowed: boolean }>()
  useEffect(() => {
    setRewardCheck(undefined)
    setServiceFlags(undefined)
    if (!jwt || !wash || !selectedService || !campaignsAllowed || incoming) return
    let live = true
    Promise.all([
      api('platform-loyalty/my-status','GET',undefined,jwt).catch(() => null),
      api('services/' + selectedService,'GET',undefined,jwt),
    ]).then(([status, record]) => {
      const service = record.data?.attributes ?? record.data ?? record
      if (!live || readSignal?.aborted) return
      if (!hediye) setServiceFlags({ id: selectedService, wallet: service.yalniz_cuzdan === true, example: ornekIsletmeMi(service) })
      const allowed = !!service.is_platform_loyalty_eligible &&
        !!(status?.data?.hasAvailableReward || status?.data?.availableRewards > 0)
      setRewardCheck({ key: rewardKey, allowed })
    }).catch(() => {
      if (live && !readSignal?.aborted) setRewardCheck({ key: rewardKey, allowed: false })
    })
    return () => { live = false }
  }, [readSignal, jwt, wash, selectedService, campaignsAllowed, hediye, incoming, rewardKey])
  useEffect(()=>{
    if (rebook) return
    if (campaignParam !== null) {
      setPickingServices(false)
      choose(Math.max(0,Number(campaignParam)||0))
      setSelectedCategoryType('car_wash')
      const single = categories.find(c => keyOf(c.slug) === incoming?.single)
      setSelectedCategories(single ? [single.name] : [])
      return
    }
    // `hizmet` may carry several pricing keys ("Tekrar Al" opens with the past appointment's services, like mobile).
    const wanted=searchParams.get('hediye')==='1'?['dis_yikama']:(searchParams.get('hizmet')||'').split(',').filter(Boolean)
    if (!wanted.length || categoriesLoading) return
    const values = wanted.map(key => categories.find(c => c.category_type === 'car_wash' && keyOf(c.slug) === key))
    if (values.some((c,i) => !c || !Object.hasOwn(SERVICE_LABELS,wanted[i]) || conflictsWithSelection(wanted[i],wanted.slice(0,i)))) {
      setSelectedCategories([])
      warnSelection('Bağlantıdaki hizmetlerin tamamı birlikte seçilemiyor. Lütfen hizmetleri yeniden seçin.')
      return
    }
    warnSelection('')
    setSelectedCategories(values.map(c=>c!.name))
  },[categories,categoriesLoading,searchParams,rebook,campaignParam,incoming])
  // Mobile only offers first-wash and loyalty campaigns the customer can actually use at this business.
  const [personal, setWashStatus] = useState<{service: string; status: WashStatus}>()
  const washStatus = personal?.service === selectedService ? personal.status : undefined
  const firstWashPending = pendingStats?.firstWashServices.has(Number(selectedService))
  useEffect(() => {
    setWashStatus(undefined)
    if (!jwt || !selectedService || !wash) return
    let live = true
    api('service-user-wash-counts/my-status/' + selectedService, 'GET', undefined, jwt).then(r => {
      if (live && !readSignal?.aborted) setWashStatus({ service: selectedService, status: r.data })
    }).catch(() => {})
    return () => { live = false }
  }, [readSignal, jwt, selectedService, wash])
  const atBusiness = offers.filter(c => c.service?.id === Number(selectedService))
  const applicable = atBusiness.map(c => eligibleCampaign(c, washStatus, firstWashPending))
    .filter((c): c is Campaign => !!c)
  const firstWashBlocked=firstWashPending&&atBusiness.some(c=>c.campaign_type==='first_wash')
  const checked = rewardCheck?.key === rewardKey
  const canUseGift = checked && rewardCheck.allowed && (!hediye || eligible?.includes(Number(selectedService)))
  const selectedKeys = selectedCategorySlugs.map(slugToPricingKey)
  const hasExterior = selectedKeys.includes('dis_yikama')
  const gift = wash && selectedService && !incoming && campaignsAllowed && canUseGift && hasExterior
    ? giftCampaign(selectedServiceData?.car_wash_pricing?.dis_yikama?.[vehicleBodyType]) : undefined
  if (gift) applicable.push(gift)
  const automatic = wash && campaignsAllowed && !hediye && !incoming && selectedServicePricing
    ? bestWashOffer(applicable, offerItems(selectedServicePricing), vehicleBodyType).best : undefined
  const chosen = !campaignsAllowed ? undefined : campaign === null ? automatic : applicable.find(c => c.id === campaign)
  const campaignPicker = campaignsAllowed && !incoming && applicable.length > 0 && (
    <label className="block text-sm font-medium">Kampanya
      <select className="input-dark" value={chosen?.id || 0} onChange={e => choose(Number(e.target.value))}>
        <option value="0">Kampanyasız</option>
        {applicable.map(c => <option key={c.id} value={c.id}>{c.title || c.campaign_type}</option>)}
      </select>
    </label>
  )
  // Gift-wash entry (CarWashAppointment fromGiftWash): only eligible businesses are listed and the gift is auto-applied.
  useEffect(() => {
    if (!hediye) choose(current => current === -1 ? 0 : current)
  }, [selectedService, vehicleBodyType, hediye])
  useEffect(()=>{consent(false);acknowledge(false)},[selectedService,appointmentDate,appointmentTime,chosen?.id,selectedVehicleId,method,extras])
  const giftReady = hediye && !!gift
  useEffect(()=>{if(giftReady)choose(-1)},[giftReady,selectedService])
  const finalPricing = useMemo(() => {
    if (!selectedServicePricing) return null
    const { total, duration, breakdown } = selectedServicePricing
    if(wash){
      const items=breakdown.map(b=>({...b,serviceKey:slugToPricingKey(b.slug),serviceName:b.slug}))
      const savings=discount(chosen,items,vehicleBodyType,appointmentDate,appointmentTime)
      return {original:total,discounted:Math.round((total-savings)*100)/100,duration,breakdown,savings,discountPercent:null,campaignTitle:chosen?.title}
    }
    const disc = applyDiscount(total, selectedServiceDiscount.percent)
    return { ...disc, duration, breakdown, discountPercent: selectedServiceDiscount.percent, campaignTitle: selectedServiceDiscount.campaignTitle }
  }, [selectedServicePricing, selectedServiceDiscount,wash,chosen,vehicleBodyType,appointmentDate,appointmentTime])

  const localToday = Date.now() + (wash ? 3 * 3600000 : 0)
  const today = new Date(localToday).toISOString().slice(0, 10)
  const maxDate = new Date(localToday + 30 * 86400000).toISOString().slice(0, 10)

  // ─── Effects ───────────────────────────────────────────────

  // URL parametrelerinden tarih, saat ve servis ID'si al
  useEffect(() => {
    const date = searchParams.get('date')
    const time = searchParams.get('time')
    const serviceId = searchParams.get('serviceId')||searchParams.get('servis_id')
    if (date) setAppointmentDate(date)
    if (time) setAppointmentTime(time)
    if (!rebook && serviceId) setSelectedService(serviceId)
  }, [searchParams, rebook])

  // A link that names the business (detail page, telafi, "Tekrar randevu al") opens with that business ready, like the
  // mobile app: its city is taken from the record so the list loads and the business is selected without asking.
  const wantedService = serviceCancel ? null : rebook && !hak?.all
    ? (hak?.serviceId ? String(hak.serviceId) : null)
    : searchParams.get('serviceId') || searchParams.get('servis_id')
  useEffect(() => {
    if (locked || campaignParam !== null || !wantedService || !/^[1-9]\d*$/.test(wantedService) || city) return
    let active = true
    fetch('/api/services/' + wantedService)
      .then((r) => r.json())
      .then((r) => {
        const place = String(r?.data?.attributes?.location || r?.data?.location || '').toLocaleLowerCase('tr')
        const found = place && cityList.find((c) => place.includes(c.toLocaleLowerCase('tr')))
        if (active && found) setCity((current) => current || found)
      })
      .catch(() => {})
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per linked business; a later manual city change must stay
  }, [wantedService, locked, campaignParam])

  const retryIdentity = useRef<(() => void) | null>(null)
  const vehicleSelection = useRef(selectedVehicleId)
  useEffect(() => { vehicleSelection.current = selectedVehicleId }, [selectedVehicleId])

  useEffect(() => {
    let previous: BookingIdentity | null | undefined
    let controller: AbortController | undefined
    let initialized = false
    let leaving = false

    function sync(event?: Event, retry = false) {
      if (leaving) return
      if (event?.type === 'storage' && (event as StorageEvent).key && (event as StorageEvent).key !== 'th_user') return
      const next = event?.type === 'th-logout' ? null : bookingIdentity()
      if (!retry && previous !== undefined && previous?.id === next?.id && previous?.jwt === next?.jwt) return
      controller?.abort()
      if (previous !== undefined && previous?.id !== next?.id) {
        leaving = true
        setRefreshing(true)
        // A new customer must not inherit URL selections or a previous customer's right.
        if (previous) location.replace('/randevu')
        else location.reload()
        return
      }
      previous = next
      if (!next) { setRefreshing(false); return }
      controller = new AbortController()
      const { signal } = controller
      const current = () => {
        const stored = bookingIdentity()
        return !signal.aborted && stored?.id === next.id && stored.jwt === next.jwt
      }
      setRefreshing(true)
      setIdentityError('')
      setBusinessBlocked(false)
      api('account', 'GET', undefined, next.jwt, signal).then(async me => {
        if (!current()) return
        if (me.id !== next.id) {
          setIdentityError('Müşteri hesabı doğrulanamadı.')
          return
        }
        if (me.service || me.services?.length) {
          setBusinessBlocked(true)
          return
        }
        const result = await api('/api/user/vehicles', 'GET', undefined, next.jwt, signal)
        if (!current()) return
        if (!Array.isArray(result.data)) {
          setIdentityError('Araçlar alınamadı.')
          return
        }
        const vehicles: UserVehicle[] = result.data.filter((v: UserVehicle) => v.brand !== 'BELIRLENECEK')
        const selected = vehicleSelection.current
        if (initialized && selected && selected !== 'new' && !vehicles.some(v => String(v.id) === selected)) {
          setIdentityError('Seçtiğiniz araç artık hesabınızda bulunamadı.')
          return
        }
        setUserVehicles(vehicles)
        setReadSignal(signal)
        setJwt(next.jwt)
        if (initialized) return
        initialized = true
        setPhone(next.phone || '')
        setName(next.name || next.username || '')
        setUserId(me.id)
        setPhoneVerified(true)
        const v = vehicles[0]
        if (v) {
          setSelectedVehicleId(String(v.id))
          setBrand(v.brand)
          setModel(v.model)
          setVehicleBodyType(vehicleKind(v.model || '',v.vehicle_type))
          setYear(String(v.year || ''))
          setFuelType(v.fuelType || '')
        }
        setCurrentStep('form-vehicle')
      }).catch(() => {
        if (current()) setIdentityError('Oturum bilgileri yenilenemedi.')
      }).finally(() => { if (current()) setRefreshing(false) })
    }
    retryIdentity.current = () => sync(undefined, true)
    const events = ['th-auth', 'th-logout', 'storage', 'pageshow']
    events.forEach(name => window.addEventListener(name, sync))
    sync()
    return () => {
      controller?.abort()
      retryIdentity.current = null
      events.forEach(name => window.removeEventListener(name, sync))
    }
  }, [])

  const [balance,setBalance]=useState<number>()
  useEffect(() => {
    setBalance(undefined)
    if (!jwt || mode !== 'enabled') return
    let live = true
    api('/api/user/wallet', 'GET', undefined, jwt).then(r => {
      if (live && !readSignal?.aborted) setBalance(r.data.balance)
    }).catch(() => {})
    return () => { live = false }
  }, [readSignal, mode, jwt])
  const [closures, setClosures] = useState<{ service: string; rows: ClosedPeriod[] } | null>(null)
  const blocks = closures?.service === selectedService ? closures.rows : []
  useEffect(() => {
    setClosures(null)
    if (!selectedService || !jwt || !wash) return
    let active = true
    api('saat-kapatmalari/servis/' + selectedService, 'GET', undefined, jwt)
      .then(result => {
        if (active && !readSignal?.aborted && isClosureList(result?.data)) setClosures({ service: selectedService, rows: result.data })
      })
      .catch(() => { /* Mobile keeps the grid available. Checkout verifies closures again. */ })
    return () => { active = false }
  }, [readSignal, selectedService, jwt, wash])
  const times = (date: string) => grid(selectedServiceData, date, finalPricing?.duration || 0, Date.now(), chosen)
  function unavailable(t: string, date = appointmentDate) {
    if (!date || !wash) return false
    return !times(date).includes(t) || Date.parse(date + 'T' + t + ':00+03:00') <= Date.now() ||
      overlapsClosure(blocks, date, t, finalPricing?.duration || 30)
  }
  function addExtra(){
    if(extras.length>=2)return setAltError('En fazla 3 farklı tarih/saat seçebilirsiniz.')
    if([{date:appointmentDate,time:appointmentTime},...extras].some(p=>p.date===altDate&&p.time===altTime))return setAltError('Bu tarih ve saat zaten seçili.')
    if(unavailable(altTime,altDate))return setAltError('Bu saat kapalı. Başka bir saat seçin.')
    if(chosen&&!happy(chosen,altDate,altTime))return setAltError(happyNotice(chosen))
    setExtras([...extras,{date:altDate,time:altTime}]);setAltTime('');setAltError('')
  }
  // OTP countdown
  useEffect(() => {
    if (otpCountdown > 0) {
      const timer = setTimeout(() => setOtpCountdown(otpCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [otpCountdown])

  // Fetch categories
  useEffect(() => {
    fetch('/api/categories')
      .then((res) => res.json())
      .then((data) => { if (data.success) setCategories(data.data) })
      .catch(() => {})
      .finally(() => setCategoriesLoading(false))
  }, [])

  // Fetch brands
  const prevVehicleTypeRef = useRef(vehicleType)
  useEffect(() => {
    const vehicleTypeChanged = prevVehicleTypeRef.current !== vehicleType
    prevVehicleTypeRef.current = vehicleType
    setBrandsLoading(true)
    // Sadece vehicleType değiştiğinde brand/model sıfırla (kayıtlı araç seçiliyse sıfırlama)
    if (vehicleTypeChanged) {
      setBrand('')
      setModel('')
      setVehicleBodyType('otomobil')
      setModels([])
    }
    fetch(`/api/brands?vehicleType=${vehicleType}`)
      .then((res) => res.json())
      .then((data) => { if (data.success) setBrands(data.data) })
      .catch(() => {})
      .finally(() => setBrandsLoading(false))
  }, [vehicleType])

  // Fetch models
  const prevBrandRef = useRef(brand)
  useEffect(() => {
    const brandChanged = prevBrandRef.current !== brand
    prevBrandRef.current = brand
    if (brand) {
      setModelsLoading(true)
      // Sadece brand kullanıcı tarafından değiştirildiğinde model sıfırla
      if (brandChanged) {
        setModel((prev) => {
          // Kayıtlı araç seçiliyken brand ilk kez set edildiğinde model'i korur
          if (selectedVehicleId && selectedVehicleId !== 'new') return prev
          return ''
        })
      }
      fetch(`/api/models?brand=${encodeURIComponent(brand)}&vehicleType=${vehicleType}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success) setModels(data.data)
          else setModels([])
        })
        .catch(() => setModels([]))
        .finally(() => setModelsLoading(false))
    } else {
      setModels([])
      setModel('')
    }
  }, [brand, vehicleType, selectedVehicleId])

  function resetBookingTimes() {
    setAppointmentDate('')
    setAppointmentTime('')
    setExtras([])
    setAltDate('')
    setAltTime('')
    setAltError('')
  }

  function selectBusiness(next: string) {
    if (!wash) {
      setSelectedService(selectedService === next ? '' : next)
      return
    }
    if (selectedService === next) return true
    if (selectedService && chosen && !confirm('İşletmeyi değiştirirseniz seçili indirim ve tarih tercihleriniz kaldırılacak. Devam etmek istiyor musunuz?')) return
    if (selectedService) resetBookingTimes()
    manualBusiness.current = next
    choose(null)
    setSelectedService(next)
    return true
  }

  function changeServiceSelection(name: string, remove: boolean) {
    const key = keyOf(filteredCategories.find(c => c.name === name)?.slug || '')
    const last = remove && selectedCategories.length === 1
    if (!remove && wash && selectedServiceData && !selectedServiceData.car_wash_pricing?.[key]?.[vehicleBodyType]?.active) {
      if (!confirm('Bu hizmet seçili işletmede sunulmuyor. Başka bir işletme seçmek istiyor musunuz?')) return
      manualBusiness.current = ''
      setSelectedService('')
      choose(null)
      setProviderSort('price')
      resetBookingTimes()
    } else if (wash && chosen && (last || (!remove && selectedCategories.length > 0 && !incoming))) {
      const recheckGift = hediye && campaign === -1 && !last
      const warning = last ? 'Son hizmeti kaldırırsanız seçili indirim ve tarih tercihleriniz silinecek.' :
        recheckGift ? `${name} eklendiğinde hediye indirimi kaldırılacak. Hakkınız doğrulanırsa indirim yeniden uygulanacak. Ek ücret çıkabilir.` :
        'Yeni hizmet eklediğinizde seçili indirim kaldırılacak.'
      if (!confirm(warning + ' Devam etmek istiyor musunuz?')) return
      choose(0)
      if (last) resetBookingTimes()
      if (incoming) {
        setPickingServices(false)
        window.history.replaceState(null, '', '/randevu?serviceId=' + businessParam)
      }
    }
    warnSelection('')
    setSelectedCategories(prev => remove ? prev.filter(c => c !== name) : [...prev, name])
  }

  // Fetch services
  useEffect(() => {
    setSearchFailed(false)
    if (locked || incoming) {
      setServicesLoading(false)
      setServices(originService ? [originService] : [])
      setSelectedService(originService ? String(originService.id) : '')
      return
    }
    if (hediye && !giftFilter) {
      setServicesLoading(signedIn)
      return
    }
    if ((!city && !wash) || (wash && !signedIn)) {
      setServicesLoading(false)
      setServices([])
      setSelectedService('')
      return
    }

    setServicesLoading(true)
    if (!wash) setSelectedService('')
    const params = new URLSearchParams()
    if (city) params.set('city', city)
    if (district) params.set('district', district)

    if(wash){
      params.set('wash','1')
      params.set('vehicleType',vehicleBodyType)
    }else if (selectedCategories.length > 0) {
      params.set('categories', selectedCategories.join(','))
    } else if (selectedCategoryType) {
      const typeCategories = categories
        .filter((c) => CATEGORY_TYPE_KEY(c.category_type) === selectedCategoryType)
        .map((c) => c.name)
        .filter((n) => n !== 'Tüm Kategoriler' && n !== 'Diğer')
      if (typeCategories.length > 0) {
        params.set('categories', typeCategories.join(','))
      }
    }

    let active = true
    const controller = new AbortController()
    fetch(`/api/services/search?${params.toString()}`, {
      headers: wash && jwt ? {Authorization:'Bearer '+jwt} : {},
      signal:controller.signal, cache:'no-store',
    })
      .then((res) => {
        if (!res.ok) throw new Error('Service search failed')
        return res.json()
      })
      .then((data) => {
        if (!active) return
        if (data.success && Array.isArray(data.data)) {
          const available: ServiceItem[] = hediye
            ? data.data.filter((s: ServiceItem) => giftFilter?.includes(Number(s.id)))
            : data.data
          const matches = wash ? available.filter(s =>
            selectedCategorySlugs.every(slug => s.car_wash_pricing?.[keyOf(slug)]?.[vehicleBodyType]?.active === true)) : available
          setServices(matches)
          const wanted = wash ? manualBusiness.current ?? wantedService : wantedService
          setSelectedService(wanted && matches.some(s => String(s.id) === wanted) ? wanted : '')
        }
        else throw new Error('Invalid service list')
      })
      .catch(() => {
        if (!active) return
        setServices([])
        setSearchFailed(true)
      })
      .finally(() => { if (active) setServicesLoading(false) })
    return () => { active = false; controller.abort() }
  }, [selectedCategories, selectedCategoryType, categories, city, district, vehicleBodyType, wantedService, selectedCategorySlugs, wash, locked, originService, incoming, searchAttempt, hediye, giftFilter, signedIn, jwt])

  // ─── Navigation ────────────────────────────────────────────
  const goToStep = (step: FlowStep) => {
    const order: FlowStep[] = ['phone', 'otp', 'membership', 'form-vehicle', 'form-service', 'form-confirm']
    const currentIdx = order.indexOf(currentStep)
    const nextIdx = order.indexOf(step)
    setDirection(nextIdx > currentIdx ? 1 : -1)
    setCurrentStep(step)
  }

  // ─── OTP Handlers ─────────────────────────────────────────
  const handleSendOTP = async () => {
    setLoading(true)
    setSubmitStatus('idle')
    try {
      const cleanPhone = phone.replace(/[\s\-\(\)]/g, '')
      const response = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      })
      const result = await response.json()
      if (result.success) {
        setOtpCountdown(60)
        goToStep('otp')
        setSubmitStatus('idle')
      } else {
        setSubmitStatus('error')
        setSubmitMessage(result.error)
      }
    } catch {
      setSubmitStatus('error')
      setSubmitMessage('SMS gönderilemedi. Lütfen tekrar deneyin.')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOTP = async () => {
    setLoading(true)
    setSubmitStatus('idle')
    try {
      if (otpCode.length !== 6) {
        setSubmitStatus('error')
        setSubmitMessage('6 haneli doğrulama kodunu girin.')
        return
      }

      const cleanPhone = phone.replace(/[\s\-\(\)]/g, '')

      // OTP doğrula + kullanıcı oluştur/bul (Strapi web-guest-booking plugin)
      const verifyRes = await fetch('/api/otp/verify-and-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          code: otpCode,
          name: name || undefined,
          brand,model,plate,year,fuelType,
        }),
      })
      const verifyData = await verifyRes.json()

      if (!verifyData.success) {
        setSubmitStatus('error')
        setSubmitMessage(
          verifyData.error || 'Doğrulama kodu hatalı veya süresi dolmuş.'
        )
        return
      }

      // OTP doğrulandı
      setStoredOtpCode(otpCode)
      setPhoneVerified(true)

      setOtpNew(verifyData.user?.isNewUser===true)
      if (verifyData.jwt) setJwt(verifyData.jwt)
      if (verifyData.user?.id) setUserId(verifyData.user.id)
      if (verifyData.user?.name) setName(verifyData.user.name)
      if (verifyData.user?.username) setUsername(verifyData.user.username)

      // Kullanıcının araçlarını çek
      let hasVehicles = false
      if (verifyData.jwt && verifyData.user?.id) {
        try {
          const vehiclesRes = await fetch(
            `/api/user/vehicles?userId=${verifyData.user.id}`,
            { headers: { Authorization: `Bearer ${verifyData.jwt}` } }
          )
          const vehiclesData = await vehiclesRes.json()
          if (vehiclesData.success && vehiclesData.data?.length > 0) {
            // "BELIRLENECEK" markasındaki placeholder araçları filtrele
            const realVehicles = vehiclesData.data.filter(
              (v: { brand: string }) => v.brand !== 'BELIRLENECEK'
            )
            if (realVehicles.length > 0) {
              hasVehicles = true
              setUserVehicles(realVehicles)
              const firstVehicle = realVehicles.find((v:UserVehicle)=>v.plate?.replace(/\s/g,'').toUpperCase()===plate)||realVehicles[0]
              setSelectedVehicleId(String(firstVehicle.id));setVehicleBodyType(vehicleKind(firstVehicle.model||"",firstVehicle.vehicle_type))
              setBrand(firstVehicle.brand || '')
              setModel(firstVehicle.model || '')
              setYear(firstVehicle.year ? String(firstVehicle.year) : '')
              setFuelType(firstVehicle.fuelType || '')
            }
          }
        } catch {
          // Araç çekilemezse yeni araç olarak devam
        }
      }

      goToStep(hasVehicles&&!verifyData.user?.isNewUser ? 'form-vehicle' : 'membership')
    } catch {
      setSubmitStatus('error')
      setSubmitMessage('Bir hata oluştu. Lütfen tekrar deneyin.')
    } finally {
      setLoading(false)
    }
  }

  // Kullanıcının mevcut aracını seçtiğinde formu doldur
  const handleSelectUserVehicle = (vehicleId: string) => {
    if (vehicleId !== selectedVehicleId) resetBookingTimes()
    setSelectedVehicleId(vehicleId);if(vehicleId==='new')setPlate('')
    if (vehicleId === 'new') {
      setBrand('')
      setModel('')
      setVehicleBodyType('otomobil')
      setYear('')
      setFuelType('')
      return
    }
    const vehicle = userVehicles.find((v) => String(v.id) === vehicleId)
    if (vehicle) {
      setBrand(vehicle.brand || '')
      setModel(vehicle.model || '');setVehicleBodyType(vehicleKind(vehicle.model||'',vehicle.vehicle_type))
      setYear(vehicle.year ? String(vehicle.year) : '')
      setFuelType(vehicle.fuelType || '')
    }
  }

  // Telafi: like the mobile app, open with the right's services and vehicle preselected and quote the selection.
  // A right tied to its business (no transfer) is booked only there, as in the mobile flow.
  const servicesPrefilled=useRef(false),vehiclePrefilled=useRef(false)
  const keepSelection=searchParams.get('secim')==='1'
  const previousRight = useRef<number | null>(null)
  useEffect(()=>{
    const renewing = previousRight.current === rebook && !!jwt
    previousRight.current = jwt ? rebook : null
    setHak(undefined)
    setQuote(null)
    if (rebook && !renewing) {
      setPickingServices(false)
      setSelectedCategoryType('car_wash')
      choose(0)
      setExtras([])
      consent(false)
      acknowledge(false)
    }
    if (!renewing) {
      servicesPrefilled.current = false
      vehiclePrefilled.current = false
    }
    if (!rebook || !jwt) return
    let live = true
    function returnToAppointment() {
      if (!live || readSignal?.aborted) return
      setHak(null)
      if (Number.isSafeInteger(rebook) && rebook > 0) {
        router.replace('/profilim/randevular?appointmentId=' + rebook + '&openAt=' + Date.now())
      }
    }
    api('/api/user/telafi?id=' + rebook, 'GET', undefined, jwt)
      .then(({ data }) => {
        if (!live || readSignal?.aborted) return
        if (!data || data.id !== rebook) return returnToAppointment()
        if (data.source === 'servis_iptal') {
          if (data.all !== true || data.scenario !== 'other') return returnToAppointment()
          if (!renewing) {
            manualBusiness.current = null
            setSelectedService('')
            resetBookingTimes()
            setSelectedCategories([])
            setCurrentStep('form-vehicle')
          }
        }
        setHak(data.source === 'servis_iptal' && !Array.isArray(data.keys) ? { ...data, keys: [] } : data)
        if (data.locked && !data.all) {
          servicesPrefilled.current = false
          vehiclePrefilled.current = false
          if (renewing) return
          setCurrentStep(step => step === 'form-confirm' ? 'form-service' : step)
        }
      })
      .catch(returnToAppointment)
    return () => { live = false }
  }, [readSignal, rebook, jwt, router])
  useEffect(()=>{
    if(!hak||servicesPrefilled.current||!categories.length)return
    servicesPrefilled.current=true
    if (keepSelection && !locked && !serviceCancel && selectedCategories.length) return
    const source = serviceCancel ? filteredCategories : categories
    const names = serviceCancel
      ? [...new Set(hak.keys)].flatMap(key => source.find(c => keyOf(c.slug) === key)?.name ?? [])
      : source.filter(c => hak.keys.includes(keyOf(c.slug))).map(c => c.name)
    if(names.length)setSelectedCategories(names)
  },[hak,categories,filteredCategories,keepSelection,locked,serviceCancel,selectedCategories.length])
  useEffect(()=>{
    if(!hak?.vehicleId||vehiclePrefilled.current||!userVehicles.some(v=>String(v.id)===String(hak.vehicleId)))return
    vehiclePrefilled.current=true
    if (keepSelection && !locked && !serviceCancel && selectedVehicleId) return
    handleSelectUserVehicle(String(hak.vehicleId))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per right; the handler only reads userVehicles
  },[hak,userVehicles,keepSelection,locked,serviceCancel,selectedVehicleId])
  // Load the actual business on a fixed right, independent of URL hints and city search.
  useEffect(() => {
    setOriginService(undefined)
    if (!fixedId || !jwt) return
    let active = true
    api('services/' + fixedId, 'GET', undefined, jwt).then(result => {
      if (!active || readSignal?.aborted) return
      const record = result.data ?? result
      const service = { ...record, ...record.attributes }
      if (Number(record.id) !== fixedId || !getServiceBookingInfo(service).bookable || (rebook && ornekIsletmeMi(service))) {
        setOriginService(null)
        return
      }
      setOriginService(service)
      setCity(String(service.location || '').split('/').pop()?.trim() || '')
      setDistrict('')
    }).catch(() => { if (active && !readSignal?.aborted) setOriginService(null) })
    return () => { active = false }
  }, [readSignal, fixedId, jwt, rebook])

  useEffect(() => {
    if (!selectionLocked) return
    if (currentStep === 'form-vehicle') setCurrentStep('form-service')
  }, [selectionLocked, currentStep])

  // Normal flow: offer the unused right when it is valid at the selected business.
  const [activeRight, setActiveRight] = useState<ActiveRight | null>(null)
  useEffect(() => {
    setActiveRight(null)
    if (rebook || !jwt) return
    let live = true
    api('/api/user/telafi', 'GET', undefined, jwt).then(({ data }) => {
      if (live && !readSignal?.aborted && data && (!data.deadline || data.deadline > Date.now())) setActiveRight(data)
    }).catch(() => {})
    return () => { live = false }
  }, [readSignal, rebook, jwt])
  useEffect(() => {
    if (!activeRight?.deadline) return
    let timer: ReturnType<typeof setTimeout>
    function checkExpiry(deadline: number) {
      const delay = deadline - Date.now()
      if (delay <= 0) setActiveRight(null)
      else timer = setTimeout(() => checkExpiry(deadline), Math.min(2147483647, delay))
    }
    checkExpiry(activeRight.deadline)
    return () => clearTimeout(timer)
  }, [activeRight])
  const availableRight = !rebook && wash && !incoming ? activeRight : null
  const priorityId = availableRight && !availableRight.all ? availableRight.serviceId : null
  const providerListVisible = wash && currentStep === 'form-service' && !locked && !incoming && signedIn
  const locationInfo = useBookingLocation(providerListVisible,userId)
  const providerRows = useMemo(() => rebook && hak && !hak.all && hak.serviceId
    ? services.filter(s => Number(s.id) === hak.serviceId) : services, [rebook,hak,services])
  const roads = useRoadDistances(providerListVisible && !servicesLoading ? locationInfo.point : null, providerRows, 2500)
  function offerAt(id: number, net: number) {
    const right = availableRight
    if (!right || !selectedKeys.length || (!right.all && right.serviceId !== id)) return null
    const preview = telafiPreview({
      ...right, scenario: right.all ? 'noshow_service_free' : 'noshow',
    }, selectedKeys, net)
    return right.source === 'gec_iptal' && !preview?.free ? null : preview
  }
  const rightHere = offerAt(Number(selectedService), finalPricing?.original || 0)
  const quoteKeys=selectedKeys.join(',')
  const quoteNet=finalPricing?.breakdown.length?finalPricing.discounted:null
  const comparePayment = serviceCancel || (locked && hak?.source === 'gec_iptal')
  const onSite = comparePayment && mode === 'lead_gen'
  const quoteKey = JSON.stringify([rebook,selectedService,selectedVehicleId,quoteKeys,quoteNet,mode,quoteAttempt])
  const quote = quoteResult?.key === quoteKey ? quoteResult.value : null
  const originalCredit = hak?.credit ?? 0
  const difference = comparePayment && mode === 'enabled' && quoteNet != null
    ? priceDifference(originalCredit, quoteNet) : null
  const cheaper = difference != null && difference > 0.01
  const dearer = difference != null && difference < -0.01
  const refundAction = cheaper ? refundFor(hak?.paymentMethod) : null
  const refundKey = refundAction && JSON.stringify([rebook, selectedService, selectedVehicleId, quoteKeys, quoteNet, difference, refundAction])
  const confirmedPayable = rebook && !onSite && quote && !quote.error ? quote.payable : undefined
  const priceError = !rebook || onSite ? '' :
    dearer ? 'Fark ödemesi şu anda alınamıyor.' :
    !quote ? 'Telafi tutarı doğrulanıyor…' :
    quote.error || (!Number.isFinite(quote.payable) || Number(quote.payable) < 0 || Number(quote.payable) > 0.01 ||
      (comparePayment && (difference == null || !Number.isFinite(difference) || !(originalCredit > 0) ||
        quote.diff !== difference || quote.credit !== originalCredit))
      ? 'Fiyat farkı doğrulanamadı. Seçiminizi kontrol edin.' :
      cheaper && !refundAction ? 'İlk ödeme yöntemi doğrulanamadı.' : '')
  const refundConfirmed = !priceError && !!refundKey && refundApproval === refundKey
  useEffect(()=>{
    setQuote(null)
    setRefundApproval(null)
    if (onSite || !rebook || !jwt || !hak || !selectedService || quoteNet == null) return
    const savedVehicle = selectedVehicleId && selectedVehicleId !== 'new'
    if (!savedVehicle && !serviceCancel) return
    let live=true
    const receive = (value?:TelafiQuote) => {
      if(live && !readSignal?.aborted)setQuote({key:quoteKey,value:value || {error:'Telafi tutarı doğrulanamadı.'}})
    }
    api('/api/user/telafi?id='+rebook+'&serviceId='+selectedService+(savedVehicle ? '&vehicleId='+selectedVehicleId : '')+'&keys='+encodeURIComponent(quoteKeys)+'&net='+quoteNet,'GET',undefined,jwt)
      .then(r=>receive(r.data?.quote)).catch(()=>receive())
    return()=>{live=false}
  },[readSignal,rebook,jwt,hak,selectedService,selectedVehicleId,quoteKeys,quoteNet,onSite,serviceCancel,quoteKey])
  const lira=(n?:number)=>(n||0).toLocaleString('tr-TR',{minimumFractionDigits:2})+' ₺'

  // The list and its sort keys are computed from exactly the same quote. The
  // customer's selected campaign and finalPricing remain independent of sorting.
  const cards = currentStep !== 'form-service' || incoming || locked ? [] : providerRows.map(srv => {
    const info = getServiceBookingInfo(srv)
    const isSelected = selectedService === String(srv.id) && (!wash || info.bookable)
    const pricing = calculateServicePrice(srv.car_wash_pricing, selectedCategorySlugs, vehicleBodyType)
    const effDiscount = wash ? {percent:0,campaignTitle:undefined} : getEffectiveDiscount(srv, pricing?.total)
    const reward = wash && hasExterior && (isSelected && checked ? canUseGift : eligible?.includes(Number(srv.id)))
      ? giftCampaign(srv.car_wash_pricing?.dis_yikama?.[vehicleBodyType]) : undefined
    const offer = pricing && info.bookable ? offerAt(Number(srv.id), pricing.total) : null
    const replacement = rebook && !serviceCancel && hak && pricing ? telafiPreview(hak, selectedKeys, pricing.total) : offer
    const candidates: Campaign[] = []
    if (wash && !replacement && campaignsAllowed && !hediye && pricing) {
      // Once the business has answered, its personal status supersedes list statistics.
      if (isSelected && washStatus) candidates.push(...applicable.filter(c => c.id !== -1))
      else candidates.push(...offers.filter(c => c.service?.id === Number(srv.id) && (serviceStats || c.campaign_type === 'happy_hours') &&
        listOfferEligible(c, serviceStats?.get(Number(srv.id)), pendingStats?.firstWashServices.has(Number(srv.id)))))
    }
    if (reward) candidates.push(reward)
    const preview = pricing && !replacement && campaignsAllowed && wash
      ? providerOffer(candidates,offerItems(pricing),vehicleBodyType) : undefined
    const disc = pricing ? applyDiscount(pricing.total,effDiscount.percent) : null
    if (disc && replacement) {
      disc.savings = replacement.savings
      disc.discounted = replacement.payable
    } else if (disc && preview) {
      disc.savings = preview.savings
      disc.discounted = Math.round((disc.original-disc.savings)*100)/100
    }
    const displayedPrice = preview?.displayed ?? disc?.discounted
    // The final quote requires a slot. Before then compare both offers on the
    // same basket, without applying the projected discount to the booking.
    const selectedPrice = isSelected && !replacement && preview && pricing
      ? chosen && (!appointmentDate || !appointmentTime)
        ? Math.round((pricing.total - bestWashOffer([chosen],offerItems(pricing),vehicleBodyType).savings)*100)/100
        : finalPricing?.discounted
      : undefined
    const priceGap = serviceCancel && mode === 'enabled' && disc
      ? priceDifference(hak.credit, selectedPrice ?? disc.discounted) : null
    const hasDiscount = !!disc?.savings || effDiscount.percent > 0
    const road = roads.get(srv.id)?.km
    const distance = road ?? (validPoint(srv) ? haversineKm(locationInfo.point,srv.latitude,srv.longitude) : undefined)
    return {srv, info, isSelected, effDiscount, offer, replacement, preview, disc, displayedPrice, selectedPrice,
      originalPrice:pricing?.total, duration:pricing?.duration, priceGap, hasDiscount, distance, byRoad:road != null}
  })
  const listedServices = wash ? sortProviders(cards,providerSort,incoming?.offer.service?.id,priorityId) : cards
  const selectedLocation = city || selectedServiceData?.location || ''
  const savedVehicle = userVehicles.find(v=>String(v.id)===selectedVehicleId)
  const differentClass = !!model && vehicleKind(model,savedVehicle?.vehicle_type) !== vehicleBodyType

  // ─── Submit ────────────────────────────────────────────────
  const lockError = !selectionLocked || !hak ? '' :
    !lockedVehicle ? 'Önceki randevunuzdaki araç bulunamadı.' :
    hak.deadline > 0 && hak.deadline <= Date.now() ? 'Telafi hakkınızın süresi dolmuş.' :
    locked && (!hak.serviceId || originService === null) ? 'İşletme şu anda randevu kabul etmiyor.' :
    !categoriesLoading && (!hak.keys.length || hak.keys.some(key => !categories.some(c => keyOf(c.slug) === key))) ?
      'Önceki hizmetler bulunamadı.' :
    locked && originService && hak.keys.some(key => !originService.car_wash_pricing?.[key]?.[vehicleBodyType]?.active) &&
      selectedVehicleId === String(hak.vehicleId) ? 'Önceki hizmetler bu araç için kullanılamıyor.' : ''
  const originalSelection = !!hak && selectionLocked && !lockError && !!lockedVehicle &&
    selectedVehicleId === String(lockedVehicle.id) && (!serviceCancel || vehicleBodyType === vehicleKind(lockedVehicle.model || '',lockedVehicle.vehicle_type)) &&
    selectedCategorySlugs.length === hak.keys.length && hak.keys.length > 0 &&
    hak.keys.every(key => selectedCategorySlugs.some(slug => keyOf(slug) === key))
  const lockedReady = originalSelection && (serviceCancel || (selectedService === String(hak.serviceId) && !!finalPricing))
  const covered = !incoming || coversSelection(incoming.keys, selectedCategorySlugs.map(keyOf))
  const fixedReady = !!originService && originService.id === fixedId && selectedService === String(fixedId)
  const campaignError = !incoming || campaign === 0 ? '' :
    !fixedReady ? 'Kampanya işletmesi yüklenemedi.' :
    !chosen ? 'Bu kampanyayı şu anda kullanamıyorsunuz.' :
    !covered ? 'Bu indirim şu hizmetler için geçerlidir: ' + incoming.keys.map(k => SERVICE_LABELS[k] || k).join(', ') :
    !finalPricing?.savings ? 'Bu seçim için kampanya uygulanamıyor.' : ''
  function refusal(){
    if (wash && differentClass) return 'Araç tipini ve modelini kontrol edin.'
    if (campaignError) return campaignError
    if (campaignsAllowed && (hediye || campaign === -1) && !gift) return 'Hediye yıkama hakkı doğrulanamadı. Lütfen seçiminizi kontrol edin.'
    if (rebook && (!hak || (hak.deadline > 0 && hak.deadline <= Date.now()))) return 'Kullanılabilir telafi hakkı bulunamadı.'
    if (serviceCancel && (!selectedService || !selectedCategories.length || !finalPricing || finalPricing.breakdown.length !== selectedCategories.length)) return 'İşletme ve hizmet seçiminizi kontrol edin.'
    if (selectionLocked && !lockedReady) return lockError || 'Telafi bilgileri yükleniyor.'
    if (priceError) return priceError
    if (cheaper && !refundConfirmed) return 'İade yöntemini onaylayın.'
    if (rebook && !wash) return 'Telafi hakkı yalnız oto yıkama için geçerlidir.'
    if(!wash)return ''
    if (example) return ORNEK_ISLETME_ACIKLAMA
    if (!booking.bookable) return booking.message
    if (waiting >= MAX_PENDING_APPOINTMENTS) return PENDING_LIMIT_MESSAGE
    const due=finalPricing?.discounted||0
    if(!rebook&&mode==='enabled'&&method==='wallet'){
      if(balance==null)return 'Cüzdan kredi bilginiz alınamadı. Lütfen sayfayı yenileyip tekrar deneyin.'
      if(balance<due)return 'Cüzdan krediniz ('+lira(balance)+') bu randevu için yeterli değil ('+lira(due)+' gerekli). Lütfen bakiye yükleyin.'
    }
    // CarWashAppointment validates the discounted total before non-replacement requests.
    if (!rebook && due <= 0) return 'Seçilen hizmetlerin fiyat bilgisi bulunamadı. Lütfen farklı bir servis seçin.'
    if(extras.some(p=>p.date===appointmentDate&&p.time===appointmentTime))return 'Bu tarih ve saat zaten seçili.'
    if (chosen?.campaign_type === 'happy_hours' && !times(appointmentDate).includes(appointmentTime)) return happyNotice(chosen)
    if (unavailable(appointmentTime)) return 'Bu saat kapalı. Başka bir saat seçin.'
    if(extras.some(p=>unavailable(p.time,p.date)))return 'Bu saat kapalı. Başka bir saat seçin.'
    if(chosen&&extras.some(p=>!happy(chosen,p.date,p.time)))return happyNotice(chosen)
    return ''
  }
  function leaveRebooking() {
    if (window.history.length > 1) router.back()
    else router.replace('/profilim/randevular?appointmentId=' + rebook)
  }

  const handleSubmit = async () => {
    if (submitting.current || pending) return
    const selection = {
      business: selectedService, vehicle: selectedVehicleId,
      keys: selectedCategorySlugs.map(slugToPricingKey),
      slots: [{date:appointmentDate, time:appointmentTime}, ...extras],
    }
    const existing = !serviceCancel && userId && wash && matchingPending(userId, selection)
    if (existing) { waitFor(existing); return }
    const stop=refusal()
    if(stop){setSubmitStatus('error');setSubmitMessage(stop);return}
    submitting.current = true
    setLoading(true)
    setSubmitStatus('idle')
    try {
      // JWT ve userId zaten handleVerifyOTP'de set edildi
      const currentJwt = jwt
      const currentUserId = userId

      // Randevu oluştur
      const response = await fetch('/api/randevu-talebi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone, name: name || undefined, city, district: district || undefined,
          brand, model, plate, year: year || undefined, fuelType: fuelType || undefined,
          category: activeCategories, categories: selectedCategories,
          vehicle_body_type: vehicleBodyType,
          ...(refundConfirmed && refundAction ? { priceDiffAction: refundAction } : {}),
          total_price: finalPricing?.discounted, vehicle_id:selectedVehicleId==='new'?null:selectedVehicleId,
          wash,method,mode,contract,ack,rebook,campaign:chosen?.id,keys:selectedCategorySlugs.map(slugToPricingKey),
          original_price: finalPricing?.original || undefined,
          discount_percent: selectedServiceDiscount.percent || undefined,
          notes: notes || undefined,
          service_id: selectedService || undefined,
          appointment_date: appointmentDate || undefined,
          appointment_time: appointmentTime || undefined,
          alternatives: wash&&extras.length?extras:undefined,
          jwt: currentJwt || undefined,
          userId: currentUserId || undefined,
        }),
      })
      const result = await response.json()

      if (result.pending && currentUserId) {
        const id = paymentId(result.pending)
        if (!id) throw Error('Geçersiz ödeme kaydı')
        storePending(currentUserId, id, 'save')
        rememberSelection(currentUserId, id, selection)
        waitFor(id)
        return
      }
      if (result.success&&result.id) {
        if(wash){setSubmitStatus('success');setSubmitMessage('Randevu numaranız #'+result.id);return}
        const selectedSrv = services.find((s) => String(s.id) === selectedService)
        const serviceName = selectedSrv?.name || activeCategories

        // Telegram bildirimi
        fetch('/api/notifications/whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name, phone, city, district, brand, model, year,
            category: activeCategories, notes,
            service: serviceName,
            isRegistered: !isGuestMode, username: username || undefined,
            appointmentDate, appointmentTime,
          }),
        }).catch(() => {})

        // Yeni üye ise → profil oluştur + kimlik SMS'i gönder
        if (!isGuestMode && isNewUser) {
          try {
            const profileRes = await fetch('/api/auth/create-profile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                phone,
                name: name || undefined,
                city: city || undefined,
                district: district || undefined,
                brand, model,
                year: year || undefined,
                fuelType: fuelType || undefined,
              }),
            })
            const profileData = await profileRes.json()
            if (profileData.success && profileData.username) {
              setUsername(profileData.username)
            }
          } catch {
            // Profil oluşturulamazsa randevuyu etkilemesin
          }
        }

        // Randevu onay SMS'i
        fetch('/api/notifications/sms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone,
            type: 'appointment',
            name: name || username || undefined,
            serviceName: selectedSrv?.name || undefined,
            categoryName: activeCategories || undefined,
            appointmentDate: appointmentDate || undefined,
            appointmentTime: appointmentTime || undefined,
            isGuest: isGuestMode,
          }),
        }).catch(() => {})

        setSubmitStatus('success')
        setSubmitMessage('Randevu talebiniz alındı! En kısa sürede sizinle iletişime geçeceğiz.')
      } else {
        setSubmitStatus('error')
        setSubmitMessage(result.error?.message || result.error || 'Bir hata oluştu.')
      }
    } catch {
      setSubmitStatus('error')
      setSubmitMessage('Bağlantı hatası. Lütfen tekrar deneyin.')
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  if (businessBlocked) return <section className="section-container pt-32 pb-12 text-center" role="alert">
    <h1 className="text-xl font-bold">Randevu Oluşturulamıyor</h1>
    <p className="my-4">Servis hesabı ile başka bir servisten randevu alamazsınız. Lütfen kişisel hesabınız ile giriş yapın.</p>
    <button className="btn-gold rounded-xl px-4 py-2" onClick={login}>Hesap Değiştir</button>
  </section>
  if (identityError && !pending) return <section className="section-container pt-32 pb-12" role="alert">
    {identityError} <button onClick={() => retryIdentity.current?.()}>Tekrar dene</button>
    <button onClick={() => location.reload()}>Sayfayı yenile</button>
  </section>
  if (refreshing && !pending) return <p role="status">Oturum yenileniyor…</p>
  if (jwt && userId && resumed !== userId) return <p role="status">Ödeme durumu kontrol ediliyor…</p>
  if (pending && userId && jwt) {
    return <CardPayment key={userId + '-' + pending} id={pending} userId={userId} jwt={jwt} onBack={() => waitFor(null)} />
  }

  if (submitStatus === 'success' && currentStep === 'form-confirm') {
    return (
      <div className="min-h-screen pt-24 pb-16">
        <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />
        <section className="section-container max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 mt-20">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="glass-card p-8 md:p-12 text-center"
          >
            <div className="w-20 h-20 rounded-full bg-green-500/20 border-2 border-green-500 flex items-center justify-center mx-auto mb-6">
              <Check className="w-10 h-10 text-green-500" />
            </div>
            <h2 id="booking-result" ref={focusBookingHeading} tabIndex={-1} className="text-2xl font-display font-bold text-th-fg mb-3">Randevunuz Alındı!</h2>
            <p className="text-th-fg-sub mb-6">{submitMessage}</p>

            {/* Yeni üye profil bilgisi */}
            {!isGuestMode && isNewUser && username && (
              <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 mb-6 text-left">
                <div className="flex items-center gap-2 mb-2">
                  <ShieldCheck className="w-4 h-4 text-green-400" />
                  <span className="text-sm font-medium text-green-400">Kullanıcı Profiliniz Oluşturuldu</span>
                </div>
                <p className="text-xs text-th-fg-sub">
                  Kullanıcı adınız: <span className="text-th-fg font-medium">{username}</span>
                </p>
                <p className="text-xs text-th-fg-sub mt-1">
                  Giriş bilgileriniz SMS ile telefonunuza gönderildi.
                </p>
              </div>
            )}

            <div className="p-4 rounded-xl bg-th-overlay/[0.03] border border-th-border/[0.08] text-left space-y-2 text-sm mb-8 [&>div]:gap-4 [&>div>span:last-child]:text-right [&>div>span:last-child]:break-words [&>div>span:last-child]:min-w-0">
              <div className="flex justify-between">
                <span className="text-th-fg-sub">Araç</span>
                <span className="text-th-fg font-medium">{brand} {model}{year ? ` (${year})` : ''}</span>
              </div>
              {selectedServiceData?.name && <div className="flex justify-between">
                <span className="text-th-fg-sub">Servis</span>
                <span className="text-th-fg font-medium">{selectedServiceData.name}</span>
              </div>}
              <div className="flex justify-between">
                <span className="text-th-fg-sub">Hizmet</span>
                <span className="text-th-fg font-medium">{activeCategories || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-th-fg-sub">Konum</span>
                <span className="text-th-fg font-medium">{selectedLocation}{district ? ` / ${district}` : ''}</span>
              </div>
              {appointmentDate && (
                <div className="flex justify-between">
                  <span className="text-th-fg-sub">Tarih</span>
                  <span className="text-th-fg font-medium">{appointmentDate}{appointmentTime ? ` ${appointmentTime}` : ''}</span>
                </div>
              )}
              {phone && <div className="flex justify-between">
                <span className="text-th-fg-sub">Telefon</span>
                <span className="text-th-fg font-medium">{phone}</span>
              </div>}
              {finalPricing && (
                <div className="flex justify-between border-t border-th-border/[0.06] pt-2 mt-2">
                  <span className="text-th-fg-sub font-medium shrink-0">Toplam Tutar</span>
                  <span className="text-amber-900 dark:text-brand-500 font-bold">
                    {confirmedPayable != null ? lira(confirmedPayable) : formatPrice(finalPricing.discounted)}
                    {finalPricing.savings > 0 && (
                      <span className="block text-green-800 dark:text-green-300 text-xs">{formatPrice(finalPricing.savings)} tasarruf{finalPricing.campaignTitle ? ` · ${finalPricing.campaignTitle}` : ''}</span>
                    )}
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-col items-center gap-3">
              <button
                onClick={() => serviceCancel ? router.replace('/profilim/randevular') : rebook ? window.location.assign('/randevu') : window.location.reload()}
                className="btn-gold px-8 py-3 text-sm"
              >
                {serviceCancel ? 'Randevularım' : 'Yeni Randevu Al'}
              </button>

              {isGuestMode && (
                <div className="mt-4 p-4 rounded-xl bg-brand-500/[0.05] border border-brand-500/15 text-center">
                  <p className="text-sm text-th-fg-sub mb-2">
                    Araç geçmişinizi takip edin, kampanyalardan yararlanın!
                  </p>
                  <a
                    href="https://tamirhanem.com/kayit"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-500 hover:text-brand-400 transition-colors underline underline-offset-4"
                  >
                    <User className="w-4 h-4" />
                    Hemen Üye Ol
                  </a>
                </div>
              )}
            </div>
          </motion.div>
        </section>
      </div>
    )
  }

  const inBooking = currentStep.startsWith('form-')
  if (rebook && jwt && inBooking && (!hak || (selectionLocked && !lockedReady) || (serviceCancel && (categoriesLoading || (readyToSkip && currentStep === 'form-vehicle'))))) {
    const error = hak === null ? 'Bu randevu için kullanılabilir telafi hakkı bulunamadı.' : lockError
    return <section className="section-container py-12 space-y-4">
      <h1 className="text-xl font-bold">Telafi randevusu</h1>
      <p role={error ? 'alert' : 'status'}>{error || 'Telafi bilgileri yükleniyor…'}</p>
      <Link className="underline" href={'/profilim/randevular?appointmentId='+rebook}>Randevularıma dön</Link>
      {error && <button className="ml-4 underline" onClick={() => window.location.reload()}>Tekrar dene</button>}
    </section>
  }
  if (campaignParam !== null && inBooking && (!offersLoaded || !incoming || !fixedReady || categoriesLoading)) {
    const unavailable = offersLoaded && (!incoming || originService === null)
    return <section className="section-container space-y-4 py-12">
      <h1 className="text-xl font-bold">Kampanyalı randevu</h1>
      <p role={unavailable ? 'alert' : 'status'}>{unavailable ? 'Kampanya veya işletme şu anda kullanılamıyor.' : 'Kampanya yükleniyor…'}</p>
      <Link className="underline" href="/firsatlar">Fırsatlara dön</Link>
      {unavailable && <a className="ml-4 underline" href="/randevu">Kampanyasız devam et</a>}
    </section>
  }
  const visibleSteps = incoming ? [
    {number:2, label:'Araç Seçimi', icon:Car},
    ...(incoming.single ? [] : [{number:2.5, label:'Hizmetler', icon:Wrench}]),
    {number:3, label:'Tarih/Saat', icon:Calendar},
    {number:4, label:'Onay', icon:Check},
  ] : selectionLocked ? [
    {number:3, label:serviceCancel ? 'İşletme ve tarih' : 'Tarih', icon: Calendar},
    {number:4, label:'Özet', icon: Check},
  ] : stepsConfig

  // ─── Render ────────────────────────────────────────────────
  return (
    <div className="min-h-screen pt-24 pb-16">{!rebook&&wash&&!!jwt&&submitStatus!=='success'&&activeRight && <TelafiReminder key={activeRight.id} active={activeRight}/>}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Page Header */}
      <section className="section-container mb-12">
        <AnimatedSection>
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-display font-bold mb-4">
              Randevu <span className="text-gold">Al</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto">
              Aracın için en uygun servise hızlıca randevu oluştur.
            </p>
          </div>
        </AnimatedSection>
      </section>

      {/* Step Indicator */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.1}>
          <div className="flex items-center justify-center">
            {visibleSteps.map((s, index) => (
              <div key={s.number} className="flex items-center">
                <div className="flex flex-col items-center">
                  <div
                    className={cn(
                      'w-12 h-12 rounded-full flex items-center justify-center transition-all duration-500 border-2',
                      stepNumber > s.number
                        ? 'bg-green-500 border-green-500 text-th-fg'
                        : stepNumber === s.number
                          ? 'bg-brand-500 border-brand-500 text-th-fg-invert'
                          : 'border-th-fg-muted text-th-fg-muted bg-transparent'
                    )}
                  >
                    {stepNumber > s.number ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <s.icon className="w-5 h-5" />
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-xs mt-2 font-medium', !selectionLocked && 'hidden sm:block',
                      stepNumber >= s.number ? 'text-th-fg' : 'text-th-fg-muted'
                    )}
                  >
                    {s.label}
                  </span>
                </div>
                {index < visibleSteps.length - 1 && (
                  <div
                    className={cn(
                      'w-12 sm:w-20 h-0.5 mx-2 transition-all duration-500',
                      stepNumber > s.number ? 'bg-green-500' : 'bg-th-bg-alt'
                    )}
                  />
                )}
              </div>
            ))}
          </div>
        </AnimatedSection>
      </section>

      {/* Form Steps */}
      <section className="section-container max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait" custom={direction}>

          {/* ───── Step 1a: Phone Input ───── */}
          {currentStep === 'phone' && (
            <motion.div
              key="step-phone"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass-card p-6 md:p-8">
                <div className="text-center mb-8">
                  <div className="w-16 h-16 rounded-full bg-brand-500/10 border-2 border-brand-500 flex items-center justify-center mx-auto mb-4">
                    <Phone className="w-8 h-8 text-brand-500" />
                  </div>
                  <h2 className="text-xl font-display font-bold text-th-fg mb-2">Telefon Numaranız</h2>
                  <p className="text-th-fg-sub text-sm">
                    Randevu oluşturmak için önce telefonunuzu doğrulayalım.
                    {' '}Daha önce kayıtlıysanız araç bilgileriniz otomatik gelecek.
                  </p>
                </div>

                <div className="max-w-sm mx-auto space-y-5">
                  <div>
                    <label htmlFor="guest-phone" className="block text-sm text-th-fg mb-2 font-medium">
                      Telefon Numarası *
                    </label>
                    <input
                      id="guest-phone"
                      name="phone"
                      autoComplete="tel"
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="5XX XXX XX XX"
                      className="input-dark text-center text-lg tracking-wide"
                      autoFocus
                    />
                  </div>

                  <p className="text-sm">Kayıtlı aracınız varsa <button type="button" className="underline" onClick={()=>window.dispatchEvent(new CustomEvent('open-login-modal'))}>giriş yapın</button>. Telefonla devam ederseniz aşağıdaki araç hesabınıza kaydedilir.</p>
                  <div className="grid grid-cols-2 gap-3">
                  <label htmlFor="guest-brand">Marka<select id="guest-brand" name="brand" className="input-dark" value={brand} onChange={e=>setBrand(e.target.value)}><option value="">Seçin</option>{brands.map(b=><option key={b.brand}>{b.brand}</option>)}</select></label>
                  <label htmlFor="guest-model">Model<select id="guest-model" name="model" className="input-dark" value={model} onChange={e=>setModel(e.target.value)}><option value="">Seçin</option>{models.map(m=><option key={m.model}>{m.model}</option>)}</select></label>
                  <label htmlFor="guest-year">Yıl<select id="guest-year" name="year" className="input-dark" value={year} onChange={e=>setYear(e.target.value)}><option value="">Seçin</option>{vehicleYears.map(y=><option key={y}>{y}</option>)}</select></label>
                  <label htmlFor="guest-fuel">Yakıt<select id="guest-fuel" name="fuelType" className="input-dark" value={fuelType} onChange={e=>setFuelType(e.target.value)}><option value="">Seçin</option>{fuelTypes.map(y=><option key={y}>{y}</option>)}</select></label>
                  <label htmlFor="guest-plate" className="col-span-2">Plaka<input id="guest-plate" name="plate" className="input-dark" value={plate} placeholder="59 ABC 123" maxLength={14} onChange={e=>setPlate(e.target.value.toUpperCase().replace(/\s/g,''))}/></label>
                  </div>
                  {/* KVKK Onayı */}
                  <label className="flex items-start gap-2.5 cursor-pointer group">
                    <input
                      id="guest-kvkk"
                      name="kvkkAccepted"
                      type="checkbox"
                      checked={kvkkAccepted}
                      onChange={(e) => setKvkkAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-th-border/30 bg-th-overlay/[0.05] text-brand-500 focus:ring-brand-500/30 focus:ring-offset-0 cursor-pointer accent-[#FBC91D]"
                    />
                    <span className="text-xs text-th-fg-sub leading-relaxed">
                      <a
                        href="/kvkk"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-500 hover:text-brand-400 underline underline-offset-2"
                      >
                        Kişisel Verilerin Korunması Aydınlatma Metni
                      </a>
                      {`'ni okudum ve kabul ediyorum. Randevu sürecinde tarafıma SMS gönderilmesine onay veriyorum.`}
                    </span>
                  </label>

                  {submitStatus === 'error' && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center">
                      {submitMessage}
                    </div>
                  )}

                  <button
                    onClick={handleSendOTP}
                    disabled={!phone.replace(/[\s\-]/g, '') || !kvkkAccepted || !brand||!model||!year||!fuelType||!plate||loading}
                    className="btn-gold w-full py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        SMS Gönderiliyor...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Doğrulama Kodu Gönder
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ───── Step 1b: OTP Verify ───── */}
          {currentStep === 'otp' && (
            <motion.div
              key="step-otp"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass-card p-6 md:p-8">
                <div className="text-center mb-8">
                  <div className="w-16 h-16 rounded-full bg-brand-500/10 border-2 border-brand-500 flex items-center justify-center mx-auto mb-4">
                    <ShieldCheck className="w-8 h-8 text-brand-500" />
                  </div>
                  <h2 className="text-xl font-display font-bold text-th-fg mb-2">SMS Doğrulama</h2>
                  <p className="text-th-fg-sub text-sm">
                    <span className="text-brand-500 font-medium">{phone}</span> numarasına gönderilen 6 haneli kodu giriniz
                  </p>
                </div>

                <div className="max-w-xs mx-auto space-y-6">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="input-dark text-center text-2xl tracking-[0.3em] font-mono"
                    autoFocus
                  />

                  {otpCountdown > 0 && (
                    <p className="text-th-fg-sub text-center text-xs">
                      Yeni kod göndermek için <span className="text-brand-500 font-medium">{otpCountdown}</span> saniye bekleyin
                    </p>
                  )}

                  {submitStatus === 'error' && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center">
                      {submitMessage}
                    </div>
                  )}

                  <button
                    onClick={handleVerifyOTP}
                    disabled={otpCode.length !== 6 || loading}
                    className="btn-gold w-full py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Doğrulanıyor...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        Doğrula ve Devam Et
                      </>
                    )}
                  </button>

                  <div className="flex gap-3">
                    <button
                      onClick={() => { goToStep('phone'); setSubmitStatus('idle') }}
                      className="btn-ghost flex-1 py-2.5 text-sm"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Geri Dön
                    </button>
                    <button
                      onClick={handleSendOTP}
                      disabled={otpCountdown > 0 || loading}
                      className="btn-ghost flex-1 py-2.5 text-sm disabled:opacity-50"
                    >
                      Tekrar Gönder
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ───── Membership Invitation (yeni kullanıcılar için) ───── */}
          {currentStep === 'membership' && (
            <motion.div
              key="step-membership"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass-card p-6 md:p-10">
                <div className="text-center mb-8">
                  <div className="w-20 h-20 rounded-full bg-brand-500/10 border-2 border-brand-500/30 flex items-center justify-center mx-auto mb-5">
                    <User className="w-10 h-10 text-brand-500" />
                  </div>
                  <h2 className="text-xl font-display font-bold text-th-fg mb-3">
                    Üyelik Bulunamadı
                  </h2>
                  <p className="text-th-fg-sub text-sm leading-relaxed max-w-md mx-auto">
                    Sistemimizde <span className="text-brand-500 font-medium">{phone}</span> numarasına ait bir üyelik bulunamadı.
                  </p>
                </div>

                {/* Benefits */}
                <div className="p-5 rounded-xl bg-brand-500/[0.04] border border-brand-500/10 mb-8">
                  <p className="text-sm text-th-fg mb-4 font-medium">
                    Üyelik oluşturarak aşağıdaki avantajlardan yararlanabilirsiniz:
                  </p>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-brand-500/10 flex items-center justify-center shrink-0 mt-0.5">
                        <Car className="w-3.5 h-3.5 text-brand-500" />
                      </div>
                      <div>
                        <p className="text-sm text-th-fg font-medium">Araç Geçmişi Takibi</p>
                        <p className="text-xs text-th-fg-sub">Tüm bakım ve onarım geçmişinizi tek yerden takip edin</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-brand-500/10 flex items-center justify-center shrink-0 mt-0.5">
                        <Star className="w-3.5 h-3.5 text-brand-500" />
                      </div>
                      <div>
                        <p className="text-sm text-th-fg font-medium">Kampanya & İndirimler</p>
                        <p className="text-xs text-th-fg-sub">Size özel kampanya ve indirimlerden ilk siz haberdar olun</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-brand-500/10 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-3.5 h-3.5 text-brand-500" />
                      </div>
                      <div>
                        <p className="text-sm text-th-fg font-medium">Hızlı İşlem</p>
                        <p className="text-xs text-th-fg-sub">Sonraki randevularınızda bilgileriniz hazır olsun, saniyeler içinde işleminizi tamamlayın</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-4">
                  <button
                    onClick={() => {
                      setIsGuestMode(false)
                      goToStep('form-vehicle')
                    }}
                    className="btn-gold w-full py-3.5 text-sm"
                  >
                    <User className="w-4 h-4" />
                    Üyelik Oluştur ve Devam Et
                  </button>
                  <button
                    onClick={() => {
                      setIsGuestMode(true)
                      goToStep('form-vehicle')
                    }}
                    className="w-full text-center text-sm text-th-fg-muted hover:text-brand-500 transition-colors underline underline-offset-4"
                  >
                    Üye olmadan devam et
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ───── Step 2: Araç Bilgileri ───── */}
          {currentStep === 'form-vehicle' && (
            <motion.div
              key="step-vehicle"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass-card p-6 md:p-8">
                {/* Verified badge */}
                <div className="flex items-center gap-2 mb-6 text-sm text-green-400">
                  <CircleCheckBig className="w-4 h-4" />
                  <span><span className="font-medium">{phone}</span> doğrulandı</span>
                </div>

                <h2 className="text-xl font-display font-bold text-th-fg mb-6 flex items-center gap-3">
                  <Car className="w-5 h-5 text-brand-500" />
                  Araç Bilgileri
                </h2>

                <div className="space-y-5">
                  {/* Mevcut Araçlar (kullanıcının kayıtlı araçları varsa) */}
                  {userVehicles.length > 0 && (
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium">
                        Kayıtlı Araçlarınız
                      </label>
                      <div className="space-y-2">
                        {userVehicles.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => handleSelectUserVehicle(String(v.id))}
                            className={cn(
                              'w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm transition-all duration-200',
                              selectedVehicleId === String(v.id)
                                ? 'border-brand-500 bg-brand-500/10 shadow-glow-sm'
                                : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30'
                            )}
                          >
                            <Car className={cn('w-5 h-5 shrink-0', selectedVehicleId === String(v.id) ? 'text-brand-500' : 'text-th-fg-sub')} />
                            <div className="flex-1 min-w-0">
                              <span className={cn('font-medium', selectedVehicleId === String(v.id) ? 'text-brand-500' : 'text-th-fg')}>
                                {v.brand} {v.model}
                              </span>
                              {(v.year || v.fuelType) && (
                                <span className="text-th-fg-sub ml-2">
                                  {v.year ? `${v.year}` : ''}{v.year && v.fuelType ? ' · ' : ''}{v.fuelType || ''}
                                </span>
                              )}
                            </div>
                            {selectedVehicleId === String(v.id) && (
                              <Check className="w-4 h-4 text-brand-500 shrink-0" />
                            )}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleSelectUserVehicle(selectedVehicleId === 'new' ? '' : 'new')}
                          className={cn(
                            'w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm transition-all duration-200',
                            selectedVehicleId === 'new'
                              ? 'border-brand-500 bg-brand-500/10 shadow-glow-sm'
                              : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30 border-dashed'
                          )}
                        >
                          <span className={cn('text-lg leading-none', selectedVehicleId === 'new' ? 'text-brand-500' : 'text-th-fg-sub')}>+</span>
                          <span className={cn('font-medium', selectedVehicleId === 'new' ? 'text-brand-500' : 'text-th-fg-sub')}>
                            Yeni araç ekle
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {wash && !rebook && selectedVehicleId && selectedVehicleId !== 'new' &&
                    <BodyTypePicker value={vehicleBodyType} saved change={type=>{
                      if (type !== vehicleBodyType) resetBookingTimes()
                      setVehicleBodyType(type)
                    }}/>}
                  {wash && !rebook && differentClass && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
                    Bu sınıfın fiyatlarını karşılaştırabilirsiniz. Randevu için aracınızın modeliyle eşleşen sınıfı seçin.
                  </p>}
                  {/* Yeni araç formu - kayıtlı araç yoksa her zaman göster, varsa sadece "new" seçiliyken */}
                  <AnimatePresence initial={false}>
                    {(userVehicles.length === 0 || selectedVehicleId === 'new') && (
                      <motion.div
                        key="new-vehicle-form"
                        initial={userVehicles.length > 0 ? { height: 0, opacity: 0 } : false}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-5 pt-2">
                          {/* Araç Tipi */}
                          <div>
                            <label className="block text-sm text-th-fg mb-2 font-medium">Araç Tipi</label>
                            <div className="grid grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setVehicleType('otomobil')}
                                className={cn(
                                  'flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-medium transition-all duration-200',
                                  vehicleType === 'otomobil'
                                    ? 'bg-brand-500/10 border-brand-500 text-brand-500 shadow-glow-sm'
                                    : 'border-th-border/[0.08] text-th-fg hover:border-brand-500/30'
                                )}
                              >
                                <Car className="w-4 h-4" />
                                Otomobil
                              </button>
                              <button
                                type="button"
                                onClick={() => setVehicleType('motorsiklet')}
                                className={cn(
                                  'flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-medium transition-all duration-200',
                                  vehicleType === 'motorsiklet'
                                    ? 'bg-brand-500/10 border-brand-500 text-brand-500 shadow-glow-sm'
                                    : 'border-th-border/[0.08] text-th-fg hover:border-brand-500/30'
                                )}
                              >
                                <Bike className="w-4 h-4" />
                                Motorsiklet
                              </button>
                            </div>
                          </div>

                          {vehicleType === 'otomobil' && <BodyTypePicker value={vehicleBodyType} change={setVehicleBodyType}/>}

                          <label>Plaka<input required className="input-dark" value={plate} maxLength={14} onChange={e=>setPlate(e.target.value.toUpperCase().replace(/\s/g,''))}/></label>
                          {/* Marka */}
                          <div>
                            <label className="block text-sm text-th-fg mb-2 font-medium">Marka *</label>
                            <select
                              value={brand}
                              onChange={(e) => setBrand(e.target.value)}
                              className="input-dark appearance-none cursor-pointer"
                            >
                              <option value="" className="bg-th-bg-alt">
                                {brandsLoading ? 'Yükleniyor...' : 'Marka seçin'}
                              </option>
                              {brands.map((b) => (
                                <option key={b.brand} value={b.brand} className="bg-th-bg-alt">{b.brand}</option>
                              ))}
                            </select>
                          </div>

                          {/* Model */}
                          <div>
                            <label className="block text-sm text-th-fg mb-2 font-medium">Model *</label>
                            <select
                              value={model}
                              onChange={(e) => {
                                resetBookingTimes()
                                setModel(e.target.value)
                                setVehicleBodyType(vehicleKind(e.target.value))
                              }}
                              disabled={!brand}
                              className="input-dark appearance-none cursor-pointer disabled:opacity-50"
                            >
                              <option value="" className="bg-th-bg-alt">
                                {!brand ? 'Önce marka seçin' : modelsLoading ? 'Yükleniyor...' : 'Model seçin'}
                              </option>
                              {models.map((m) => (
                                <option key={m.model} value={m.model} className="bg-th-bg-alt">{m.model}</option>
                              ))}
                            </select>
                          </div>

                          {/* Yıl & Yakıt */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm text-th-fg mb-2 font-medium">Model Yılı</label>
                              <select
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                                className="input-dark appearance-none cursor-pointer"
                              >
                                <option value="" className="bg-th-bg-alt">Yıl seçin</option>
                                {vehicleYears.map((y) => (
                                  <option key={y} value={y} className="bg-th-bg-alt">{y}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-sm text-th-fg mb-2 font-medium">Yakıt Tipi</label>
                              <select
                                value={fuelType}
                                onChange={(e) => setFuelType(e.target.value)}
                                className="input-dark appearance-none cursor-pointer"
                              >
                                <option value="" className="bg-th-bg-alt">Yakıt tipi seçin</option>
                                {fuelTypes.map((f) => (
                                  <option key={f} value={f} className="bg-th-bg-alt">{f}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex justify-end mt-8">
                  {serviceCancel && <button type="button" onClick={leaveRebooking} className="btn-ghost mr-auto px-6 py-3 text-sm">Geri</button>}
                  <button
                    onClick={() => {
                      setPickingServices(!!incoming && !incoming.single)
                      goToStep('form-service')
                    }}
                    disabled={!brand || !model||((!selectedVehicleId||selectedVehicleId==='new')&&(!year||!fuelType||!plate))}
                    className="btn-gold px-8 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Devam Et
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ───── Step 3: Hizmet & Konum ───── */}
          {currentStep === 'form-service' && (
            <motion.div
              key="step-service"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass-card p-6 md:p-8">
                <h2 ref={focusBookingHeading} tabIndex={-1} className="text-xl font-display font-bold text-th-fg mb-6 flex items-center gap-3">
                  <Wrench className="w-5 h-5 text-brand-500" />
                  {readyToSkip ? 'İşletme ve tarih seçin' : pickingServices ? 'Hizmetler' : locked || incoming ? 'Tarih ve Saat' : 'Hizmet & Konum'}
                </h2>

                <div className="space-y-5">
                  {selectionWarning && wash && !incoming && !rebook && <p role="alert">{selectionWarning}</p>}
                  {locked ? (
                    <div className="space-y-1 rounded-xl border border-th-border/20 p-3">
                      <strong>{originService?.name}</strong>
                      <p>{brand} {model} · {lockedVehicle?.plate}</p>
                      <p>{activeCategories}</p>
                      <p>Ücretsiz randevu — araç, hizmet ve servis hazır, tarih seçin</p>
                    </div>
                  ) : <>
                  {incoming && <div className="space-y-2 rounded-xl border border-th-border/20 p-3">
                    <strong>{originService?.name}</strong>
                    <p>{incoming.offer.title}</p>
                    {incoming.keys.length > 0 && <p>Geçerli hizmetler · {incoming.keys.map(k => SERVICE_LABELS[k] || k).join(', ')}</p>}
                    {!pickingServices && <p>{activeCategories}</p>}
                    {incoming.offer.campaign_type === 'happy_hours' && <p>{happyNotice(incoming.offer)}</p>}
                    {(!chosen || (selectedCategories.length > 0 && !covered)) && campaignError && <p role="alert">{campaignError}</p>}
                    {!pickingServices && !finalPricing && <p role="alert">Seçilen araç için bu hizmet kullanılamıyor.</p>}
                    <a className="inline-block underline" href={'/randevu?serviceId=' + businessParam}>Kampanyasız devam et</a>
                  </div>}
                  {readyToSkip && <div className="space-y-1 rounded-xl border border-th-border/20 p-3">
                    <strong>Ücretsiz yeniden randevu</strong>
                    <p>{brand} {model} · {lockedVehicle?.plate}</p>
                    <p>{activeCategories}</p>
                    <p>Önceki araç ve hizmetleriniz korunur. Yeni işletmenizi seçin.</p>
                  </div>}
                  {!incoming && !readyToSkip && <>
                  {/* Ana Kategori */}
                  <div>
                    <label className="block text-sm text-th-fg mb-2 font-medium">Hizmet Türü *</label>
                    <select
                      disabled={!!rebook}
                      value={selectedCategoryType}
                      onChange={(e) => {
                        setSelectedCategoryType(e.target.value)
                        setSelectedCategories([])
                      }}
                      className="input-dark appearance-none cursor-pointer"
                    >
                      <option value="" className="bg-th-bg-alt">Hizmet türü seçin</option>
                      {CATEGORY_TYPES.map((t) => (
                        <option key={t.key} value={t.key} className="bg-th-bg-alt">{t.label}</option>
                      ))}
                    </select>
                  </div>

                  </>}
                  {!readyToSkip && (!incoming || pickingServices) && <>
                  {/* Alt Kategoriler - Dropdown Çoklu Seçim */}
                  <div>
                    <label className="block text-sm text-th-fg mb-2 font-medium">
                      Hizmet Seçin *
                    </label>
                    {categoriesLoading ? (
                      <div className="flex items-center gap-2 py-3 text-sm text-th-fg-sub">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Kategoriler yükleniyor...
                      </div>
                    ) : !selectedCategoryType ? (
                      <p className="text-sm text-th-fg-muted">Önce hizmet türü seçin</p>
                    ) : filteredCategories.length === 0 ? (
                      <p className="text-sm text-th-fg-sub">Bu türde kategori bulunamadı.</p>
                    ) : (
                      <div className="relative">
                        <select
                          value=""
                          onChange={(e) => {
                            const val = e.target.value
                            if (val && !selectedCategories.includes(val)) {
                              changeServiceSelection(val, false)
                            }
                          }}
                          className="input-dark appearance-none cursor-pointer"
                        >
                          <option value="" className="bg-th-bg-alt">
                            {selectedCategories.length > 0
                              ? `${selectedCategories.length} hizmet seçildi — ekle...`
                              : 'Hizmet seçin (birden fazla seçilebilir)'}
                          </option>
                          {filteredCategories
                            .filter(cat => !incoming || originService?.car_wash_pricing?.[keyOf(cat.slug)]?.[vehicleBodyType]?.active)
                            .filter((cat) => !selectedCategories.includes(cat.name)&&!conflictsWithSelection(keyOf(cat.slug), selectedCategorySlugs.map(keyOf)))
                            .map((cat) => (
                              <option key={cat.id} value={cat.name} className="bg-th-bg-alt">
                                {cat.name}
                              </option>
                            ))}
                        </select>
                        {/* Seçilen hizmetler — chip'ler */}
                        {selectedCategories.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {selectedCategories.map((catName) => (
                              <span
                                key={catName}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-500/10 border border-brand-500/30 text-brand-500 text-xs font-medium"
                              >
                                {catName}
                                <button
                                  type="button"
                                  aria-label={catName + ' hizmetini kaldır'}
                                  onClick={() => changeServiceSelection(catName, true)}
                                  className="hover:text-red-400 transition-colors ml-0.5"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  </>}
                  {!incoming && <>
                  {/* Şehir & İlçe */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium">
                        <MapPin className="w-3.5 h-3.5 inline mr-1" />
                        {wash ? 'Şehir' : 'Şehir *'}
                      </label>
                      <select
                        value={city}
                        onChange={(e) => { if (wash && selectedService && !selectBusiness('')) return; setCity(e.target.value); setDistrict('') }}
                        className="input-dark appearance-none cursor-pointer"
                      >
                        <option value="" className="bg-th-bg-alt">{wash ? 'Tüm şehirler' : 'Şehir seçin'}</option>
                        {cityList.map((c) => (
                          <option key={c} value={c} className="bg-th-bg-alt">{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium">İlçe</label>
                      <select
                        value={district}
                        onChange={(e) => { if (wash && selectedService && !selectBusiness('')) return; setDistrict(e.target.value) }}
                        disabled={!city}
                        className="input-dark appearance-none cursor-pointer disabled:opacity-50"
                      >
                        <option value="" className="bg-th-bg-alt">
                          {city ? 'İlçe seçin' : 'Önce şehir seçin'}
                        </option>
                        {districts.map((d) => (
                          <option key={d} value={d} className="bg-th-bg-alt">{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Servis Seçimi - Kompakt Fiyatlı Liste */}
                  <div>
                    <div className="block text-sm text-th-fg mb-2 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                      Servis Seçimi
                    </div>
                    {providerListVisible && !servicesLoading && !searchFailed && <>
                      <p className="mb-2 text-sm text-th-fg-sub" role="status">{listedServices.length} servis bulundu</p>
                      {wantedService && !selectedService && manualBusiness.current === null &&
                        <p role="alert" className="mb-2 text-sm">Bağlantıdaki işletme bu araç ve hizmet seçimi için listelenemedi. Seçimlerinizi kontrol edin.</p>}
                      {listedServices.length > 0 && <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Servis sıralaması">
                        {([['distance','En Yakın'],['price','En Uygun'],['rating','En İyi Puan']] as const).map(([key,label]) =>
                          <button type="button" key={key} aria-pressed={providerSort === key}
                            onClick={() => {
                              setProviderSort(key)
                              if (key === 'distance' && !locationInfo.point && locationInfo.state !== 'loading') locationInfo.locate()
                            }} className={cn('min-h-11 rounded-xl px-3 text-xs font-bold border', providerSort === key
                              ? 'bg-[#FFC507] border-[#FFC507] text-slate-900' : 'border-th-border/20 text-th-fg')}>
                            {label}
                          </button>)}
                      </div>}
                      {providerSort === 'distance' && !locationInfo.point && <p role="status" className="mb-3 text-xs text-th-fg-sub">
                        {locationInfo.state === 'loading' ? 'Konum alınıyor…' : 'Mesafe için konum gerekli. Tekrar denemek için En Yakın’a dokunun.'}
                      </p>}
                    </>}
                    {servicesLoading ? (
                      <div className="flex items-center gap-2 py-3 text-sm text-th-fg-sub">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Servisler yükleniyor...
                      </div>
                    ) : !wash && !city ? (
                      <div className="p-3 rounded-xl bg-th-overlay/[0.03] border border-th-border/[0.08] text-sm text-th-fg-muted">
                        Önce şehir seçin
                      </div>
                    ) : searchFailed ? (
                      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
                        Servisler yüklenemedi.
                        <button type="button" className="btn-ghost px-3 py-2" onClick={() => setSearchAttempt(n => n + 1)}>
                          Tekrar dene
                        </button>
                      </div>
                    ) : listedServices.length === 0 ? (
                      <div className="p-3 rounded-xl bg-th-overlay/[0.03] border border-th-border/[0.08] text-sm text-th-fg-sub">
                        {hediye && noRewards ? 'Kullanılabilir hediye yıkama hakkınız bulunmuyor.' : hediye ? (
                          <>
                            <p>Hediye yıkaman şu an yakınında bir işletmede geçerli değil</p>
                            <p>Hakkın kaybolmaz, geçerli işletmeler eklendiğinde buradan kullanabilirsin.</p>
                          </>
                        ) : (
                          <>Bu bölgede uygun servis bulunamadı.{!wash && ' Randevunuz alındığında size en yakın servisle eşleştirme yapılacaktır.'}</>
                        )}
                      </div>
                    ) : (
                      <div role="group" aria-label="Servisler" className="space-y-2 max-h-96 overflow-y-auto pr-1">
                        {listedServices.map(card => {
                          const {srv,info,isSelected,effDiscount,offer,replacement,preview,disc,displayedPrice,priceGap,hasDiscount,distance,byRoad,duration} = card

                          return (
                            <button
                              key={srv.id}
                              disabled={wash && !info.bookable}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                if (!offer || !activeRight) return selectBusiness(String(srv.id))
                                manualBusiness.current = String(srv.id)
                                resetBookingTimes()
                                router.replace('/randevu?serviceId=' + srv.id + '&telafi=' + activeRight.id + '&secim=1')
                              }}
                              className={cn(
                                'w-full flex flex-col gap-1.5 p-3 rounded-xl border text-left text-sm transition-all duration-200',
                                isSelected
                                  ? 'border-brand-500 bg-brand-500/10 shadow-glow-sm'
                                  : hasDiscount
                                    ? 'border-green-500/30 bg-green-500/[0.03] hover:border-green-500/50'
                                    : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30'
                              )}
                            >
                              {/* Kampanya banner */}
                              {hasDiscount && (
                                <div className="flex items-center gap-1.5 -mt-0.5">
                                  <span className="text-xs break-words min-w-0 px-2 py-0.5 rounded-full bg-green-500/15 border border-green-500/25 text-green-900 dark:text-green-300 font-bold">
                                    {replacement ? (replacement.free ? 'Ücretsiz hakkın' : 'Telafi kredin')
                                      : preview?.best?.id === -1 ? 'HEDİYE'
                                      : preview?.best?.title || `%${effDiscount.percent} İNDİRİM`}
                                  </span>
                                  {effDiscount.campaignTitle && (
                                    <span className="text-xs text-green-800 dark:text-green-300 truncate">{effDiscount.campaignTitle}</span>
                                  )}
                                </div>
                              )}
                              <div className="flex items-center gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className={cn('font-semibold truncate', isSelected ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg')}>
                                      {srv.name}
                                    </span>
                                    {(wash || Number(srv.rating)>0) && (
                                      <span className="text-xs text-amber-800 dark:text-brand-500 flex items-center gap-0.5 shrink-0">
                                        <Star className="w-3 h-3 fill-current" />
                                        {wash ? ratingText(Number(srv.rating),srv.rating_count) : Number(srv.rating).toFixed(1).replace('.',',')}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs text-th-fg-sub">{srv.location}</span>
                                  {wash && distance != null && <span className="ml-2 text-xs font-semibold">{distanceText(distance,byRoad)}</span>}
                                  {wash && !!duration && <span className="ml-2 text-xs text-th-fg-sub">{duration} dk</span>}
                                  {wash && !!srv.amenities?.length && <span className="block text-xs text-th-fg-sub">{srv.amenities.join(' · ')}</span>}
                                  {wash && ornekIsletmeMi(srv) && <span className="block text-xs text-amber-800 dark:text-brand-500">Örnek İşletme</span>}
                                  {wash && !info.bookable && <span className="block text-xs text-th-fg-sub">{info.message}</span>}
                                </div>
                                <div className="text-right shrink-0">
                                  {disc && disc.original > 0 ? (
                                    <div>
                                      {hasDiscount && !offer?.free && (
                                        <div className="text-xs text-th-fg-sub line-through">
                                          {formatPrice(disc.original)}
                                        </div>
                                      )}
                                      <span className={cn('font-bold text-sm', hasDiscount ? 'text-green-800 dark:text-green-300' : 'text-th-fg')}>
                                        {wash && disc.discounted === 0 && (!replacement || replacement.free)
                                          ? 'Ücretsiz'
                                          : formatPrice(displayedPrice ?? disc.discounted)}
                                      </span>
                                      {displayedPrice != null && displayedPrice !== disc.discounted && (
                                        <div className="text-xs text-th-fg-sub">Net {formatPrice(disc.discounted)}</div>
                                      )}
                                      {card.selectedPrice != null && card.selectedPrice !== disc.discounted &&
                                        <div className="text-xs font-semibold">Seçiminiz {formatPrice(card.selectedPrice)}</div>}
                                      {wash && <div className="text-[10px] text-th-fg-sub">KDV Dahil</div>}
                                      {priceGap != null && (
                                        <div className="text-xs text-th-fg-sub">
                                          {priceGap < -0.01 ? 'Fark ödemesi alınamıyor' :
                                            priceGap > 0.01 ? 'Fark iadesi var' : 'Fiyatlar eşit'}
                                        </div>
                                      )}
                                      {hasDiscount && disc.savings > 0 && (
                                        <div className="text-xs text-green-800 dark:text-green-300">
                                          {formatPrice(disc.savings)} kazanç
                                        </div>
                                      )}
                                    </div>
                                  ) : selectedCategories.length > 0 ? (
                                    <span className="text-xs text-th-fg-muted">Fiyat bilgisi yok</span>
                                  ) : null}
                                </div>
                                {isSelected && <Check className="w-4 h-4 text-amber-800 dark:text-brand-500 shrink-0" />}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* İndirim Uyarısı - Misafir + İndirimli Servis */}
                  {isGuestMode && selectedServiceHasDiscount && (
                    <div className="p-4 rounded-xl bg-brand-500/[0.06] border border-brand-500/20">
                      <p className="text-sm text-th-fg mb-3">
                        Seçtiğiniz servis veya hizmetlerde <span className="text-brand-500 font-semibold">tamirhanem.com</span> üyelerine özel indirim bulunmaktadır. Lütfen üye olunuz.
                      </p>
                      <button
                        onClick={() => {
                          setIsGuestMode(false)
                          goToStep('membership')
                        }}
                        className="btn-gold w-full py-2.5 text-sm"
                      >
                        <User className="w-4 h-4" />
                        Üyelik Oluştur
                      </button>
                    </div>
                  )}

                  </>}
                  </>}
                  {!pickingServices && <>
                  {wash && differentClass && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">
                    Fiyatlar karşılaştırma içindir. Devam etmek için araç adımında aracınızın sınıfına dönün.
                  </p>}
                  {wash && selectedService && !hediye && campaignPicker}
                  {hediye && selectedService && !giftReady && (
                    <div role="status" className="text-sm text-th-fg-sub">
                      {!hasExterior ? 'Hediye yıkama için Dış Yıkama hizmetini seçin.' : !checked ? 'Hediye hakkınız kontrol ediliyor…' : <>
                        Hediye yıkama bu seçim için doğrulanamadı.
                        <button type="button" className="btn-ghost ml-2" onClick={() => retryReward(n => n + 1)}>Tekrar dene</button>
                      </>}
                    </div>
                  )}
                  {!incoming && chosen?.campaign_type === 'happy_hours' && <p role="status">{happyNotice(chosen)}</p>}
                  {/* Tarih & Saat */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium">
                        <Calendar className="w-3.5 h-3.5 inline mr-1" />
                        Tarih
                      </label>
                      <input
                        type="date"
                        value={appointmentDate}
                        onChange={(e) => { setAppointmentDate(e.target.value); if (wash) setAppointmentTime('') }}
                        min={today}
                        max={maxDate}
                        className="input-dark cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium">
                        <Clock className="w-3.5 h-3.5 inline mr-1" />
                        Saat
                      </label>
                      <select
                        value={appointmentTime}
                        onChange={(e) => setAppointmentTime(e.target.value)}
                        className="input-dark appearance-none cursor-pointer"
                      >
                        <option value="" className="bg-th-bg-alt">Saat seçin</option>
                        {(wash?Array.from(new Set([...(appointmentTime?[appointmentTime]:[]),...times(appointmentDate)])).sort():timeSlots).map((t) => (
                          <option disabled={unavailable(t)} key={t} value={t} className="bg-th-bg-alt">{t}{unavailable(t)?" · Kapalı":""}</option>
                        ))}
                      </select>
                      {wash&&!!appointmentDate&&!times(appointmentDate).length&&<p className="text-sm mt-2">Bu tarihte müsait saat bulunmuyor</p>}
                    </div>
                  </div>
                  </>}
                </div>

                <div className="flex justify-between mt-8">
                  <button onClick={() => {
                      if (incoming && !incoming.single && !pickingServices) return setPickingServices(true)
                      if (serviceCancel) return leaveRebooking()
                      if (!locked) return goToStep('form-vehicle')
                      if (window.history.length > 1) router.back()
                      else router.replace('/profilim/randevular')
                    }} className="btn-ghost px-6 py-3 text-sm">
                    <ChevronLeft className="w-4 h-4" />
                    Geri
                  </button>
                  <button
                    onClick={() => {
                      if (pickingServices) return setPickingServices(false)
                      goToStep('form-confirm')
                    }}
                    disabled={pickingServices
                      ? !covered || !chosen || !finalPricing || finalPricing.breakdown.length !== selectedCategories.length
                      : !!(wash&&(differentClass||(hediye&&!giftReady)||searchFailed||servicesLoading||!selectedService||!booking.bookable||unavailable(appointmentTime)||!appointmentDate||!appointmentTime||!finalPricing||finalPricing.breakdown.length!==selectedCategories.length)) || (!city && !wash) || !selectedCategoryType || selectedCategories.length === 0 || (isGuestMode && selectedServiceHasDiscount)}
                    className="btn-gold px-8 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Devam Et
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ───── Step 4: Onay & Gönder ───── */}
          {currentStep === 'form-confirm' && (
            <motion.div
              key="step-confirm"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="glass-card p-6 md:p-8">
                <h2 ref={focusBookingHeading} tabIndex={-1} className="text-xl font-display font-bold text-th-fg mb-6 flex items-center gap-3">
                  <CircleCheckBig className="w-5 h-5 text-brand-500" />
                  Randevu Onayı
                </h2>

                {wash && waiting >= MAX_PENDING_APPOINTMENTS - 1 && (
                  <p role="status" className="mb-4 rounded-xl bg-brand-500/10 p-3 text-sm text-th-fg">
                    {waiting >= MAX_PENDING_APPOINTMENTS
                      ? `Bekleyen randevu limitine ulaştınız (${MAX_PENDING_APPOINTMENTS}/${MAX_PENDING_APPOINTMENTS}).`
                      : `${waiting}/${MAX_PENDING_APPOINTMENTS} bekleyen randevunuz var. Bu randevu ile limite yaklaşacaksınız.`}
                  </p>
                )}

                {/* Ad Soyad — kayıtlı kullanıcıdan gelmemişse sor */}
                <div className="mb-6">
                  <label className="block text-sm text-th-fg mb-2 font-medium">
                    <User className="w-3.5 h-3.5 inline mr-1" />
                    Ad Soyad
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Adınız ve soyadınız"
                    className="input-dark"
                  />
                </div>

                {/* Ek Notlar */}
                <div className="mb-6">
                  <label className="block text-sm text-th-fg mb-2 font-medium">
                    <MessageSquare className="w-3.5 h-3.5 inline mr-1" />
                    Ek Notlar
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Aracınızdaki sorunu detaylı açıklayabilirsiniz..."
                    rows={3}
                    className="input-dark resize-none"
                  />
                </div>

                {/* Summary Card */}
                <div className="p-5 rounded-xl bg-th-overlay/[0.03] border border-th-border/[0.08]">
                  <h3 className="text-sm font-display font-semibold text-brand-500 mb-4">Randevu Özeti</h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between items-center">
                      <span className="text-th-fg-sub flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" /> Telefon
                      </span>
                      <span className="text-th-fg font-medium flex items-center gap-1.5">
                        {phone}
                        <span className="text-green-400 text-xs flex items-center gap-0.5">
                          <Check className="w-3 h-3" /> Doğrulandı
                        </span>
                      </span>
                    </div>
                    {name && (
                      <div className="flex justify-between">
                        <span className="text-th-fg-sub flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5" /> Ad Soyad
                        </span>
                        <span className="text-th-fg font-medium">{name}</span>
                      </div>
                    )}
                    <div className="border-t border-th-border/[0.06] my-2" />
                    <div className="flex justify-between">
                      <span className="text-th-fg-sub flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5" /> Araç
                      </span>
                      <span className="text-th-fg font-medium">
                        {brand} {model}{year ? ` (${year})` : ''}
                      </span>
                    </div>
                    {fuelType && (
                      <div className="flex justify-between">
                        <span className="text-th-fg-sub">Yakıt</span>
                        <span className="text-th-fg font-medium">{fuelType}</span>
                      </div>
                    )}
                    <div className="border-t border-th-border/[0.06] my-2" />
                    <div className="flex justify-between">
                      <span className="text-th-fg-sub flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5" /> Hizmetler
                      </span>
                      <span className="text-th-fg font-medium text-right max-w-[60%]">
                        {selectedCategories.length > 0 ? selectedCategories.join(', ') : CATEGORY_TYPES.find((t) => t.key === selectedCategoryType)?.label || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-th-fg-sub flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" /> Konum
                      </span>
                      <span className="text-th-fg font-medium">
                        {selectedLocation}{district ? ` / ${district}` : ''}
                      </span>
                    </div>
                    {selectedService && (
                      <div className="flex justify-between">
                        <span className="text-th-fg-sub">Servis</span>
                        <span className="text-th-fg font-medium flex items-center gap-1">
                          {selectedServiceData?.name || '-'}
                              {Number(selectedServiceData?.rating) > 0 && (
                            <span className="text-brand-500 text-xs flex items-center gap-0.5">
                              <Star className="w-3 h-3 fill-current" />
                                  {Number(selectedServiceData?.rating).toFixed(1).replace('.',',')}
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                    {appointmentDate && (
                      <div className="flex justify-between">
                        <span className="text-th-fg-sub flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" /> Tarih
                        </span>
                        <span className="text-th-fg font-medium">
                          {appointmentDate}{appointmentTime ? ` ${appointmentTime}` : ''}
                        </span>
                      </div>
                    )}

                    {/* Fiyat Dökümü */}
                    {finalPricing && (
                      <>
                        <div className="border-t border-th-border/[0.06] my-2" />
                        <div className="space-y-1.5">
                          <span className="text-xs text-th-fg-sub font-medium uppercase tracking-wide">Fiyat Detayı</span>
                          {finalPricing.breakdown.map((item) => {
                            const catName = categories.find((c) => c.slug === item.slug)?.name || item.slug
                            return (
                              <div key={item.slug} className="flex justify-between text-xs">
                                <span className="text-th-fg-sub">{catName}</span>
                                <span className="text-th-fg">{formatPrice(item.price)}</span>
                              </div>
                            )
                          })}
                          {finalPricing.savings > 0 && (
                            <div className="flex justify-between text-xs">
                              <span className="text-green-800 dark:text-green-300">İndirim{!wash && finalPricing.discountPercent ? ` (%${finalPricing.discountPercent})` : ''}{finalPricing.campaignTitle ? ` · ${finalPricing.campaignTitle}` : ''}</span>
                              <span className="text-green-800 dark:text-green-300">-{formatPrice(finalPricing.savings)}</span>
                            </div>
                          )}
                          {confirmedPayable != null && confirmedPayable < finalPricing.discounted && (
                            <div className="flex justify-between text-xs text-green-800 dark:text-green-300">
                              <span>{serviceCancel ? 'Önceki ödeme' : quote?.free ? 'Ücretsiz hakkın' : 'Telafi kredin'}</span>
                              <span>-{formatPrice(finalPricing.discounted - confirmedPayable)}</span>
                            </div>
                          )}
                          <div className="border-t border-th-border/[0.06] pt-1.5 flex justify-between">
                            <span className="text-sm font-semibold text-th-fg">{rebook && confirmedPayable == null ? 'Liste fiyatı' : 'Toplam'}</span>
                            <span className="text-sm font-bold text-amber-900 dark:text-brand-500">{formatPrice(confirmedPayable ?? finalPricing.discounted)}</span>
                          </div>
                          <p className="text-xs text-th-fg-sub">Tahmini süre: {finalPricing.duration} dakika</p>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {wash&&<div className="space-y-4 p-4 border rounded-2xl border-th-border/30">
                  {rightHere&&activeRight&&<div role="status" className="space-y-2 rounded-xl border border-emerald-400/40 p-3">
                    <p><strong>{rightHere.free?'Ücretsiz hakkın':'Telafi kredin'}</strong> bu serviste geçerli{activeRight.credit>0&&!rightHere.free?' · '+lira(activeRight.credit):''}. Kullanırsanız yeni ödeme başlatılmaz; kampanya uygulanmaz.</p>
                    <Link className="btn-gold inline-block p-3" href={'/randevu?serviceId='+selectedService+'&telafi='+activeRight.id+'&secim=1'}>Hakkımı Kullan</Link>
                  </div>}{rebook>0&&<div role="status" className="space-y-1 rounded-xl border border-emerald-400/40 p-3">
                    <p><strong>Telafi randevusu</strong> · Yeni ödeme başlatılmaz.</p>
                    {hak===null&&<p className="text-red-500">Bu randevu için kullanılabilir telafi hakkı bulunamadı.</p>}
                    {locked&&<p>Bu ücretsiz telafi randevusunda hizmetler önceki randevunuzla aynı kalır.</p>}
                    {hak&&!hak.locked&&hak.scenario==='noshow'&&<p>Aynı hizmetler ücretsizdir; farklı hizmette {lira(hak.credit)} kredi kullanılır.</p>}
                    {comparePayment && hak && <div className="space-y-2">
                      <p>Yeni hizmet bedeli {lira(quoteNet ?? undefined)}</p>
                      {onSite ? <p>Uygulamada tahsilat veya iade yapılmaz. Fiyat farkını işletmeyle yerinde netleştirin.</p> : <>
                        <p>Önceki ödeme {lira(hak.credit)}{!priceError && <> · Ödenecek tutar {lira(confirmedPayable)}</>}</p>
                        {priceError ? <p role="alert" className="text-red-500">
                          {dearer && difference != null && <>Fiyat farkı {lira(-difference)}. </>}{priceError}
                        </p> : cheaper && refundAction ? (
                          <label className="flex items-start gap-2">
                            <input type="checkbox" checked={refundConfirmed}
                              onChange={event => setRefundApproval(event.target.checked ? refundKey : null)} />
                            Artan {lira(difference ?? undefined)} tutarın {refundAction === 'refund_card' ? 'ödeme yaptığım karta' : 'cüzdan kredime'} iadesini onaylıyorum.
                          </label>
                        ) : <p>Fiyatlar eşit. Ücretsiz randevu hakkınız kullanılıyor.</p>}
                      </>}
                    </div>}
                    {!comparePayment && priceError && <p role="status">{priceError}</p>}
                    {quote?.error && !dearer && <button type="button" className="underline" onClick={()=>retryQuote(n=>n+1)}>Tekrar dene</button>}
                    {!comparePayment && quote&&!quote.error&&(quote.free
                      ?<p><strong>Ücretsiz hakkın</strong> · Ödenecek tutar {lira(0)}</p>
                      :<><p>Telafi kredin: <strong>{lira(quote.credit)}</strong> · Ödenecek tutar {lira(quote.payable)}</p>{(quote.diff||0)>0.01&&<p>Artan {lira(quote.diff)} cüzdanında kredi olarak kalır.</p>}</>)}
                    {hak&&hak.deadline>0&&<p className="text-sm">Son kullanma: {new Date(hak.deadline).toLocaleString('tr-TR',{day:'numeric',month:'long',weekday:'long',hour:'2-digit',minute:'2-digit'})}</p>}
                  </div>}{!pending&&<div className="space-y-2">
                    <p><strong>Alternatif tarih/saat</strong> · {extras.length+1}/3 tercih seçildi</p>
                    {extras.length<2&&<p className="text-sm">Servisin müsait olmama durumunda alternatif {2-extras.length} tercih daha ekleyebilirsiniz. Bu, randevu bulma şansınızı artırır.</p>}
                    {extras.length>0&&<ul className="space-y-1 text-sm">{extras.map((p,i)=><li key={p.date+p.time}>{p.date} · {p.time}{unavailable(p.time,p.date)?' · Kapalı':''} <button type="button" className="underline" onClick={()=>setExtras(extras.filter((_,n)=>n!==i))}>Kaldır</button></li>)}</ul>}
                    {extras.length<2&&<div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input type="date" aria-label="Alternatif tarih" className="input-dark cursor-pointer" value={altDate} min={today} max={maxDate} onChange={e=>{setAltDate(e.target.value);setAltTime('');setAltError('')}}/>
                      <select aria-label="Alternatif saat" className="input-dark cursor-pointer" value={altTime} onChange={e=>{setAltTime(e.target.value);setAltError('')}}><option value="">Saat seçin</option>{times(altDate).map(t=><option disabled={unavailable(t,altDate)} key={t} value={t}>{t}{unavailable(t,altDate)?' · Kapalı':''}</option>)}</select>
                      <button type="button" className="btn-ghost px-4 py-2 text-sm disabled:opacity-50" disabled={!altDate||!altTime} onClick={addExtra}>Alternatif Ekle ({2-extras.length} kaldı)</button>
                    </div>}
                    {extras.length<2&&!!altDate&&!times(altDate).length&&<p className="text-sm">Bu tarihte müsait saat bulunmuyor</p>}
                    {altError&&<p role="alert" className="text-red-500 text-sm">{altError}</p>}
                  </div>}{!pending&&!rebook&&firstWashBlocked&&<p>Bu serviste bekleyen veya onaylanmış bir ilk yıkama randevunuz var. İlk yıkama indirimi yalnız bir kez kullanılabilir.</p>}{!pending && campaignPicker}
                  {incoming && <div><strong>{incoming.offer.title}</strong> <a className="underline" href={'/randevu?serviceId=' + businessParam}>Kampanyasız devam et</a></div>}
                  {campaignError && <p role="alert">{campaignError}</p>}
                  {!incoming&&chosen&&!finalPricing?.savings&&<p>Bu seçim için kampanya uygulanamıyor.</p>}
                  {chosen?.campaign_type === 'happy_hours' && [{date:appointmentDate,time:appointmentTime},...extras].some(p=>!times(p.date).includes(p.time))&&<p role="alert">{happyNotice(chosen)}</p>}
                  {!pending&&!rebook&&mode==='enabled'&&finalPricing&&<div className="flex gap-4">{(walletOnly ? ['wallet'] : ['card','wallet']).map(m=><button key={m} aria-pressed={m===method} className={method===m?'btn-gold p-3':'p-3'} onClick={()=>pay(m)}>{m==='card'?'Banka / Kredi Kartı':'TamirHanem Cüzdan'+(balance!=null?' · '+balance+' ₺':'')}</button>)}</div>}
                  {example && <p role="status" className="text-sm text-th-fg-sub">{ORNEK_ISLETME_ACIKLAMA}</p>}
                  {!mode && <p role="status">Ödeme ayarları yükleniyor…</p>}
                  {mode==='error' && <div role="alert" className="flex flex-wrap items-center gap-2">
                    <span>Ödeme ayarları alınamadı.</span>
                    <button type="button" className="underline" onClick={() => configure('')}>Ödeme ayarlarını tekrar yükle</button>
                  </div>}
                  <details><summary className="cursor-pointer underline">Mesafeli hizmet sözleşmesi ve ön bilgilendirme</summary><div className="whitespace-pre-wrap max-h-72 overflow-auto text-sm">{agreement}</div></details>
                  {!selectedServiceData?.is_insured&&<label className="block"><input type="checkbox" checked={ack} onChange={e=>acknowledge(e.target.checked)}/> İşletmenin sigorta güvencesinin doğrulanmadığını anladım.</label>}
                  <label className="block"><input type="checkbox" checked={contract} onChange={e=>consent(e.target.checked)}/> Ön bilgilendirmeyi okudum, mesafeli hizmet sözleşmesini kabul ediyorum.</label>
                </div>}
                {submitStatus === 'error' && (
                  <div className="mt-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {submitMessage}
                  </div>
                )}

                <div className="flex justify-between mt-8">
                  <button disabled={!!pending} onClick={() => goToStep('form-service')} className="btn-ghost px-6 py-3 text-sm">
                    <ChevronLeft className="w-4 h-4" />
                    Geri
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={loading||example||!!pending||!!campaignError||!!priceError||(cheaper && !refundConfirmed)||!!(rebook && !onSite && quote?.error)||(wash&&(!contract||(!selectedServiceData?.is_insured&&!ack)||!['enabled','lead_gen'].includes(mode)||!!(chosen&&!finalPricing?.savings)))}
                    className="btn-gold px-8 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Gönderiliyor...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        {example ? 'Örnek İşletme' : 'Randevu Oluştur'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </section>
    </div>
  )
}
