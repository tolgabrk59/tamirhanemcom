'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { getServiceBookingInfo, ornekIsletmeMi, ORNEK_ISLETME_ACIKLAMA } from '@/lib/serviceAvailability'
import {api, login} from '@/lib/mobil'
import { bookingSteps, type FlowStep } from '@/lib/bookingSteps'
import { BookingConfirm, BookingGate, PriceOptions, RightOption } from './BookingControls'
import { useServiceMode } from '@/components/ServiceMode'
import { Loader } from '@/components/shared/Loader'
import {bestWashOffer, listOfferEligible, type ServiceStats, MAX_PENDING_APPOINTMENTS, PENDING_LIMIT_MESSAGE, pendingSummary, eligibleCampaign, type WashStatus, campaignEntry, coversSelection, giftCampaign,discount,grid,isClosureList,type ClosedPeriod,overlapsClosure,happy,happyNotice,happyLabel,happyWindow,inHappyWindow,hasHappyHours,discountedSlot,slotMarkNote,type Campaign,type Preference} from '@/lib/wash'
import {appointmentLabel} from '@/lib/wash'
import { providerOffer, sortProviders, type ProviderSort } from '@/lib/providerList'
import { useBookingLocation } from '@/lib/useBookingLocation'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { distanceText, haversineKm, ratingText } from '@/lib/homeRules'
import { validPoint } from '@/lib/roadDistance'
import {vehicleKind,keyOf,SERVICE_LABELS,SERVICE_INCLUDED_BY,conflictsWithSelection} from '@/lib/washCatalog'
import { telafiPreview } from '@/lib/telafi'
import {agreement} from '@/lib/washAgreement'
import { iframeReturnPaymentId, paymentId, returnedPending, storePaymentSummary, storePending, rememberSelection, matchingPending } from '@/lib/paymentReturn'
import CardPayment, { PaymentFrameReturn } from './CardPayment'
import TelafiReminder, { type ActiveRight } from './TelafiReminder'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import Image from 'next/image'
import { Bike, ChevronLeft, Loader2, MessageSquare, Phone, type LucideIcon } from '@/components/icons'
import {
  IonAdd, IonAlertCircle, IonArrowForward, IonBusinessOutline, IonCalendarClearOutline, IonCalendarOutline, IonCardOutline,
  IonCarOutline, IonCarSport, IonCarSportOutline, IonCheckmark, IonCheckmarkCircle, IonChevronForward, IonClose,
  IonDocumentTextOutline, IonHourglassOutline, IonInformationCircleOutline, IonLayersOutline, IonLocation, IonLocationOutline,
  IonLockClosed, IonPersonOutline, IonPricetag, IonReceiptOutline, IonSparkles, IonSparklesOutline, IonStar, IonTimeOutline,
  IonWalletOutline, MciAutoFix, MciBacteriaOutline, MciBrightnessPercent, MciCarCog, MciCarEstate, MciCarHatchback,
  MciCarLightHigh, MciCarMultiple, MciCarPickup, MciCarSeat, MciCarSide, MciCarWash, MciCoffee, MciCreditCardOutline,
  MciEngineOutline, MciGift, MciParking, MciSale, MciSeatReclineNormal, MciShieldCar, MciShieldCheckOutline, MciShimmer, MciSpray,
  MciTire, MciTrashCanOutline, MciVacuumOutline, MciVanPassenger, MciWifi, MciWindowShutter,
} from '@/components/icons/mobil'
import Takvim, { gunAdi } from './Takvim'
import { cn } from '@/lib/utils'
import { categoryMatchesType, classifyCategoryType } from '@/lib/serviceCategory'
import { bookableModes } from '@/lib/serviceMode'
import { turkeyLocations, cityList } from '@/data/turkey-locations'
import PanelPage from '@/components/panel/PanelPage'
import { modelYears } from '@/lib/vehicleRules'

// ─── Constants ─────────────────────────────────────────────
const fuelTypes = ['Benzin', 'Dizel', 'LPG', 'Hibrit', 'Elektrik', 'Benzin + LPG']
const timeSlots = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00',
]

const CATEGORY_TYPE_KEY = (cat: CategoryItem): string => classifyCategoryType(cat.category_type, cat.name, cat.id)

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
// Mobile VEHICLE_TYPE_LABELS / VEHICLE_TYPE_ICONS (constants/carwashAppointment.ts).
const BODY_TYPES: [VehicleBodyType, string, LucideIcon][] = [
  ['otomobil','Otomobil',MciCarHatchback],['suv','SUV',MciCarEstate],['minibus','Minibüs',MciVanPassenger],['pickup','Pickup',MciCarPickup],
]
// Mobile components/carwash/HizmetKarti.tsx IKONLAR: the icon and its colour per service.
const SERVICE_ICONS: Record<string, [LucideIcon, string]> = {
  dis_yikama: [MciCarWash, '#0EA5E9'], ic_temizlik: [MciVacuumOutline, '#8B5CF6'], ic_dis_yikama: [MciCarMultiple, '#F59E0B'],
  detayli_temizlik: [MciAutoFix, '#EC4899'], motor_yikama: [MciEngineOutline, '#64748B'], koltuk_yikama: [MciSeatReclineNormal, '#14B8A6'],
  tavan_doseme: [MciCarSeat, '#A855F7'], jant_temizligi: [MciTire, '#475569'], far_parlatma: [MciCarLightHigh, '#EAB308'],
  pasta_cila: [MciShimmer, '#F97316'], seramik_kaplama: [MciShieldCar, '#06B6D4'], boya_koruma: [MciShieldCheckOutline, '#10B981'],
  cam_filmi: [MciWindowShutter, '#3B82F6'], koku_giderme: [MciSpray, '#22C55E'], antibakteriyel: [MciBacteriaOutline, '#EF4444'],
}
// Mobile CarWashAppointment.tsx:5404-5418: the amenity strip of a business card.
const AMENITIES: [string, LucideIcon, string][] = [
  ['Otopark', MciParking, '#4CAF50'], ['Wi-Fi', MciWifi, '#2196F3'], ['Çay-kahve', MciCoffee, '#795548'], ['Kredi kartı', MciCreditCardOutline, '#FF9800'],
]
// Mobile CarWashAppointment.tsx:8076-8080: the icon of each step indicator.
const STEP_ICONS: Record<FlowStep, LucideIcon> = {
  'form-vehicle': IonCarSportOutline, 'form-services': IonSparklesOutline, 'form-provider': IonBusinessOutline,
  'form-date': IonCalendarOutline, 'form-confirm': IonDocumentTextOutline,
}
// Below lg a step has no box around it, as on mobile; it fills the screen so its action bar stands at the bottom.
const STEP_BOX = 'glass-card lg:p-8 max-lg:flex max-lg:min-h-[calc(100dvh-270px)] max-lg:flex-col max-lg:!overflow-visible max-lg:!rounded-none max-lg:!border-0 max-lg:!bg-transparent max-lg:!shadow-none max-lg:before:hidden'
const STEP_TITLE = 'text-xl font-display font-bold text-th-fg mb-4 flex items-center gap-3 max-lg:mb-1 max-lg:font-extrabold max-lg:tracking-tight max-lg:[&>svg]:hidden'
const STEP_NOTE = 'mb-4 text-[13px] font-medium text-th-fg-sub lg:hidden'
// Mobile altBar (CarWashAppointment.styles.ts:3553-3735): the rounded white bar at the bottom with the steps, the price and the action.
const BAR = 'mt-8 max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:-mx-4 max-lg:mt-auto max-lg:flex-wrap max-lg:items-center max-lg:gap-x-2 max-lg:rounded-t-3xl max-lg:bg-white max-lg:px-4 max-lg:pb-[calc(12px+env(safe-area-inset-bottom))] max-lg:pt-3 max-lg:shadow-[0_-12px_18px_-8px_rgba(15,23,42,0.12)] md:max-lg:-mx-6 md:max-lg:px-6 dark:max-lg:bg-th-bg-alt'
const BAR_BACK = 'max-lg:order-2 btn-ghost px-6 py-3 text-sm max-lg:size-11 max-lg:shrink-0 max-lg:!rounded-full max-lg:!p-0 max-lg:text-[0px] max-lg:[&>svg]:size-5'
const BAR_NEXT = 'max-lg:order-4 btn-gold px-8 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed max-lg:h-[54px] max-lg:shrink-0 max-lg:gap-2.5 max-lg:!rounded-full max-lg:py-0 max-lg:pl-[18px] max-lg:pr-[7px] max-lg:text-sm max-lg:font-extrabold'
const BAR_DOT = 'grid size-10 place-items-center rounded-full bg-[#5A5A5A] text-white lg:hidden'
// Mobile summarySectionCard / summaryHeaderIconBubble.
const CHIP = 'inline-flex items-center gap-1 rounded-[10px] border border-slate-400/20 bg-[#F7F7F8] px-2 py-1 dark:bg-white/10'
const CARD = 'rounded-2xl border border-slate-400/15 bg-th-bg-alt p-[13px] shadow-[0_4px_12px_rgba(90,90,90,0.05)]'
function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return <h3 className="mb-2.5 flex items-center gap-2 text-[13px] font-bold">
    <span aria-hidden className="grid size-6 place-items-center rounded-full border border-slate-400/20 bg-[#F4F4F5] dark:bg-white/10"><Icon size={13} /></span>{children}
  </h3>
}
/** Mobile vehiclePlateBadge: the blue TR strip and the plate. */
function Plate({ children }: { children: string }) {
  return <span className="inline-flex h-[18px] overflow-hidden rounded-lg border border-slate-400/25 bg-white text-[#5A5A5A]">
    <span aria-hidden className="grid w-3 place-items-center bg-[#1F4E8C] text-[6px] font-extrabold text-white">TR</span>
    <span className="px-[5px] text-[11px] font-semibold leading-4">{children}</span>
  </span>
}
function BodyTypePicker({value,change,saved=false}: {
  value:VehicleBodyType; change:(value:VehicleBodyType)=>void; saved?:boolean
}) {
  return <fieldset className={cn('space-y-2', saved && 'max-lg:rounded-[18px] max-lg:border max-lg:border-[#FBC300]/25 max-lg:bg-th-bg-alt max-lg:p-2.5')}>
    <legend className={cn('text-sm font-semibold', saved && 'max-lg:float-left max-lg:flex max-lg:items-center max-lg:gap-2 max-lg:text-[13px] max-lg:font-bold')}>
      {saved && <MciCarCog size={16} className="lg:hidden" aria-hidden />}{saved ? 'Araç Tipini Doğrulayın' : 'Kasa Tipi'}</legend>
    {saved && <p className="text-xs text-th-fg-sub max-lg:clear-both max-lg:text-[11px]">Doğru fiyatlandırma için araç sınıfını netleştirin.</p>}
    <div className="grid grid-cols-4 gap-1.5 lg:gap-2">
      {BODY_TYPES.map(([key,label,Icon])=>
        <button key={key} type="button" aria-pressed={key===value} onClick={()=>change(key)}
          className={cn('flex min-h-11 items-center justify-center gap-[5px] rounded-xl border text-sm font-medium max-lg:rounded-[10px] max-lg:text-[11px] max-lg:font-semibold',key===value
            ? 'border-brand-500 bg-brand-500/10 max-lg:border-[#FBC300]/60 max-lg:bg-[#FFEFC2] max-lg:font-bold dark:max-lg:bg-brand-500/20' : 'border-th-border/20 hover:border-brand-500/30 max-lg:border-slate-400/20 max-lg:text-th-fg-sub')}>
          <Icon size={13} className="shrink-0 lg:hidden" aria-hidden/>{label}</button>)}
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
  pic?: string | null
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
  const [currentStep, setCurrentStep] = useState<FlowStep>('form-vehicle')
  const [direction, setDirection] = useState(1)

  const [jwt, setJwt] = useState<string | null>(null)
  const [userId, setUserId] = useState<number | null>(null)
  const [readSignal, setReadSignal] = useState<AbortSignal>()
  const [identityError, setIdentityError] = useState('')
  const [refreshing, setRefreshing] = useState(true)
  const [businessBlocked, setBusinessBlocked] = useState(false)
  const [username, setUsername] = useState<string | null>(null)
  const [plate,setPlate]=useState('')
  const [phone, setPhone] = useState('')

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
  // A link may name the main type (tip from /servis-ara); the flags below keep it only while it is
  // enabled, otherwise the first open type applies. The linked business (serviceId) and the wash key
  // (hizmet) are kept independently of the type.
  const tipParam = searchParams.get('tip')
  const [selectedCategoryType, setSelectedCategoryType] = useState(
    tipParam && tipParam !== 'all' ? tipParam : 'car_wash')
  // Wash is always bookable here, also before the flags arrive (D1: its flag gates only /hizmet-sec).
  // Any other type waits for its flag; once the flags say it is closed, the first open type applies.
  const { enabled: typeFlags } = useServiceMode(0)
  const enabledModes = bookableModes(typeFlags)
  const typeAllowed = (enabledModes as string[]).includes(selectedCategoryType)
  useEffect(() => {
    if (!typeFlags || (enabledModes as string[]).includes(selectedCategoryType)) return
    const firstOpen = enabledModes.find((mode) => mode !== 'all') ?? ''
    if (firstOpen !== selectedCategoryType) { setSelectedCategoryType(firstOpen); setSelectedCategories([]) }
  }, [typeFlags]) // eslint-disable-line react-hooks/exhaustive-deps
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
  // Entering the provider step with a business already chosen (a link, or back from the date step): the summary alone,
  // as mobile has no provider step for a fixed service (CarWashAppointment.tsx:8071-8075); "Değiştir" opens the list.
  // The discount is chosen at the provider step; the date step only offers "Kampanyayı Değiştir" (:3316-3325, :6587-6599).
  const [providerListOpen, setProviderListOpen] = useState(true)
  const [campaignOpen, setCampaignOpen] = useState(false)
  useEffect(() => {
    if (currentStep === 'form-provider') setProviderListOpen(!selectedService)
    setCampaignOpen(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per step entry; a pick from the list must not close it
  }, [currentStep])

  // Status
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
// Mobile CarWashAppointment.tsx:8017-8036: the header's "Seçimleri temizle" and "Randevudan çık" actions open a confirmation first.
const [confirmAction, askConfirm] = useState<'clear' | 'exit' | null>(null)
  const [submitMessage, setSubmitMessage] = useState('')

  // ─── Computed ──────────────────────────────────────────────
  // Model years as the mobile Araçlarım / profilim/araclar rule (vehicleRules.modelYears): newest first, the
  // next model year from October on. Read while the signed-in form is drawn, never at module load, so a
  // server/client year difference cannot reach hydration.
  const vehicleYears = useMemo(() => modelYears(), [])
  const districts = useMemo(() => (city ? turkeyLocations[city] || [] : []), [city])
  const filteredCategories = useMemo(() => {
    if (!selectedCategoryType) return []
    return categories.filter((cat) => categoryMatchesType(cat, selectedCategoryType)&&(selectedCategoryType!=='car_wash'||!!SERVICE_LABELS[keyOf(cat.slug)]))
  }, [categories, selectedCategoryType])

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


  const rebook=Number(searchParams.get('telafi'))||0
  type TelafiQuote={error?:string;free?:boolean;locked?:boolean;credit?:number;diff?:number;payable?:number}
  type TelafiInfo={paymentMethod?:'card'|'wallet';id:number;keys:string[];vehicleId:number|null;deadline:number;credit:number;locked:boolean;scenario:string|null;source:string;all?:boolean;serviceId?:number|null}
  const [loadedRight,setHak]=useState<TelafiInfo|null|undefined>(undefined),[quoteResult,setQuote]=useState<{key:string;value:TelafiQuote}|null>(null)
  const [quoteAttempt,retryQuote]=useState(0)
  const hak = loadedRight && loadedRight.id !== rebook ? undefined : loadedRight
  const locked = !!hak?.locked && !hak.all
  const fixedRight = locked || hak?.scenario === 'noshow'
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
  // A gift-wash link is a gift booking (mobile CarWashAppointment fromGiftWash).
  const giftLink = !rebook && searchParams.get('hediye') === '1'
  const hediye = giftLink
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
  const campaignParam = !rebook && !giftLink ? searchParams.get('campaign') : null
  const businessParam = Number(searchParams.get('serviceId') || searchParams.get('servis_id'))
  const [offersLoaded, setOffersLoaded] = useState(false)
  const incoming = useMemo(() => campaignEntry(offers, Number(campaignParam), businessParam), [offers, campaignParam, businessParam])
  const fixedId = fixedRight ? hak.serviceId : incoming?.offer.service?.id
  const [pending, waitFor] = useState<number | null>(null)
  const [resumed, setResumed] = useState<number | null>(null)
  const [frameReturn, setFrameReturn] = useState<number | null>(null)
  useEffect(() => { setFrameReturn(iframeReturnPaymentId()) }, [])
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
  // Wash campaigns are always read (mobile never flag-gates them).
  useEffect(()=>{
    let live=true
    setOffersLoaded(false)
    api('wash-home-campaigns/grouped').then(r=>{if(live)updateOffers(r.data.flatMap((g:{campaigns:Campaign[]})=>g.campaigns))}).catch(()=>{if(live)updateOffers([])}).finally(()=>{if(live)setOffersLoaded(true)})
    return ()=>{live=false}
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
  const [rewardCheck, setRewardCheck] = useState<{ key: string; allowed: boolean; count?: number }>()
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
      setRewardCheck({ key: rewardKey, allowed, count: status?.data?.availableRewards })
    }).catch(() => {
      if (live && !readSignal?.aborted) setRewardCheck({ key: rewardKey, allowed: false })
    })
    return () => { live = false }
  }, [readSignal, jwt, wash, selectedService, campaignsAllowed, hediye, incoming, rewardKey])
  // `hizmet` keys, gift wash and wash campaigns preselect their services once the categories answer.
  // The preselection is applied once per URL so it never overwrites what the customer chose since.
  const preselectedUrl = useRef<string | null>(null)
  useEffect(()=>{
    if (rebook) return
    const url = searchParams.toString()
    if (preselectedUrl.current === url) return
    if (campaignParam !== null) {
      choose(Math.max(0,Number(campaignParam)||0))
      setSelectedCategoryType('car_wash')
      const single = categories.find(c => keyOf(c.slug) === incoming?.single)
      // The grouped answer may land before /api/categories: the URL counts as applied only once the
      // category list is settled, whatever the answer order (a failed read settles empty, once).
      setSelectedCategories(single ? [single.name] : [])
      if (incoming && !categoriesLoading) preselectedUrl.current = url
      return
    }
    // `hizmet` may carry several pricing keys ("Yeniden Al" opens with the past appointment's services, like mobile).
    const wanted=searchParams.get('hediye')==='1'?['dis_yikama']:(searchParams.get('hizmet')||'').split(',').filter(Boolean)
    if (!wanted.length || categoriesLoading) return
    const values = wanted.map(key => categories.find(c => CATEGORY_TYPE_KEY(c) === 'car_wash' && keyOf(c.slug) === key))
    if (values.some((c,i) => !c || !Object.hasOwn(SERVICE_LABELS,wanted[i]) || conflictsWithSelection(wanted[i],wanted.slice(0,i)))) {
      setSelectedCategories([])
      warnSelection('Bağlantıdaki hizmetlerin tamamı birlikte seçilemiyor. Lütfen hizmetleri yeniden seçin.')
      preselectedUrl.current = url
      return
    }
    warnSelection('')
    setSelectedCategories(values.map(c=>c!.name))
    setSelectedCategoryType('car_wash')
    preselectedUrl.current = url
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
  // Mobile :772/:826: with a selection, a campaign is disabled when at least one selected service is outside its
  // scope (an empty scope covers all; a package is in the scope when all its content services are, as on the store
  // app 2.3.0); with nothing selected every card is active. One already chosen that became disabled is dropped.
  const scopeKeys = selectedCategorySlugs.map(slugToPricingKey)
  // The gift and the platform loyalty have their own rule (exterior wash) in priceOffer; the rest follow the scope.
  const inScope = (c: Campaign) => c.campaign_type === 'platform_loyalty' || !scopeKeys.length || coversSelection(c.applicable_car_wash_services || [], scopeKeys)
  const applicable = atBusiness.map(c => eligibleCampaign(c, washStatus, firstWashPending))
    .filter((c): c is Campaign => !!c && inScope(c))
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
  // The chosen campaign became disabled for the selection: back to the automatic one. "İndirimsiz" (0) is a choice of
  // its own, not a campaign of the list: it stays.
  const applicableIds = applicable.map(c => c.id).join()
  useEffect(() => {
    if (campaignsAllowed && !incoming && campaign !== null && campaign !== 0 && !applicableIds.split(',').includes(String(campaign))) choose(null)
  }, [campaign, applicableIds, campaignsAllowed, incoming])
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
  // Store app 2.3.0 discount sheet (Adım 3/5): the business picture with its name, "Seçtiğin hizmet / Normal fiyat",
  // then the cards; the chosen card carries "Ödeyeceğin" from the same finalPricing the price bar shows.
  // Before a day and a time are chosen the card shows what the chosen discount brings for this selection, as the app
  // does (510,00 ₺ / 600,00 ₺ / −90,00 ₺), through the same rule that picks the suggested discount. View only: the
  // price bar, the summary and the request keep finalPricing, which needs the day and the time.
  const expectedSavings = wash && chosen && selectedServicePricing && finalPricing && !finalPricing.savings && (!appointmentDate || !appointmentTime)
    ? bestWashOffer([chosen], offerItems(selectedServicePricing), vehicleBodyType).savings : 0
  const campaignPicker = campaignsAllowed && !incoming && (applicable.length > 0 || atBusiness.length > 0) && (
    <PriceOptions offers={atBusiness} applicable={applicable} status={washStatus} selected={chosen?.id || 0}
      automatic={automatic?.id} choose={choose} pending={!!firstWashPending} rewards={rewardCheck?.count}
      labels={SERVICE_LABELS} included={activeCategories}
      pay={finalPricing ? { original: finalPricing.original, payable: Math.round((finalPricing.discounted - expectedSavings) * 100) / 100,
        note: chosen && !expectedSavings && !finalPricing.savings && (!appointmentDate || !appointmentTime) ? 'Seçili indirim tarih ve saat seçilince uygulanır.' : '' } : undefined}
      head={selectedServiceData && finalPricing ? <>
        <div className="relative h-28 overflow-hidden rounded-[20px] bg-slate-700 lg:h-32">
          {selectedServiceData.pic && <Image src={selectedServiceData.pic} alt="" fill unoptimized className="object-cover" />}
          <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/70 to-black/10" />
          <span className="absolute inset-x-4 bottom-3 text-white">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBC300] px-2.5 py-1 text-xs font-bold text-[#5A5A5A]"><MciSale size={13} aria-hidden />İndirimler</span>
            <strong className="mt-1.5 block truncate text-xl font-extrabold">{selectedServiceData.name}</strong>
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-th-bg-alt px-4 py-3">
          <span className="min-w-0"><span className="block text-xs text-th-fg-sub">Seçtiğin hizmet</span><strong className="block break-words">{activeCategories}</strong></span>
          <span className="shrink-0 text-right"><span className="block text-xs text-th-fg-sub">Normal fiyat</span><strong>{finalPricing.original.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</strong></span>
        </div>
      </> : undefined}
      validFor={c => 'Bu indirim şu hizmetler için geçerlidir: ' + ((c.applicable_car_wash_services?.length ? c.applicable_car_wash_services : Object.keys(SERVICE_LABELS)).map(k => SERVICE_LABELS[k] || k).join(', '))} />
  )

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
    // Mobile parity: read with the visitor's own JWT; a guest sends no header at all.
    const session = bookingIdentity()?.jwt
    fetch('/api/services/' + wantedService, session ? { headers: { Authorization: 'Bearer ' + session } } : undefined)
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
        setUsername(next.username || null)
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
// Every open slot is listed, campaign or not (deliberate web difference, MOBIL-FARKLAR): the slots inside the hour
// campaign's window are marked, the others keep the normal price. `happy` is the one clock rule the price uses.
const times = (date: string) => grid(selectedServiceData, date, finalPricing?.duration || 0, Date.now())
const inWindow = (date: string, time: string) => inHappyWindow(chosen, date, time)
// The slot mark: every slot the chosen campaign is valid for (an hour window: only inside it; whole day: all slots).
const dealSlot = (date: string, time: string) => discountedSlot(chosen, date, time)
// An hour campaign with a full window, chosen, but the selected time is outside it: the price is the normal one and
// the booking is sent without the campaign (the server keeps refusing a discount it cannot confirm). The note shows
// what the same selection would save inside the window: the first slot of the window on that day, through the same rule.
const hourCampaign = hasHappyHours(chosen)
const outsideWindow = !!hourCampaign && !!appointmentDate && !inWindow(appointmentDate, appointmentTime)
const requestCampaign = outsideWindow ? undefined : chosen?.id
const missedSavings = outsideWindow && selectedServicePricing
  ? (firstSlot => firstSlot ? discount(chosen, offerItems(selectedServicePricing), vehicleBodyType, appointmentDate, firstSlot) : 0)(grid(selectedServiceData, appointmentDate, finalPricing?.duration || 0, 0, chosen)[0])
  : 0
  function unavailable(t: string, date = appointmentDate) {
    if (!date || !wash) return false
    return !times(date).includes(t) || Date.parse(date + 'T' + t + ':00+03:00') <= Date.now() ||
      overlapsClosure(blocks, date, t, finalPricing?.duration || 30)
  }
  // The slot a service-page link carries (date, time) is the customer's choice as well: the vehicle and the
  // first service picks, which only move the class, keep it, and the slot rules re-check it below once the
  // business and the basket are known. It stops being the link's once the customer picks another date or
  // time, or the business, the last service or a right clears it (resetBookingTimes, as before).
  const linkedDate = searchParams.get('date') || ''
  const linkedTime = searchParams.get('time') || ''
  const keepingLinked = !!linkedDate && !!linkedTime && appointmentDate === linkedDate && appointmentTime === linkedTime
  // Outside the date input's window (today..+30 days), or closed for that business: not shown as selected.
  const linkedDateOff = keepingLinked && (appointmentDate < today || appointmentDate > maxDate)
  const linkedTimeOff = keepingLinked && !linkedDateOff && !!selectedServiceData &&
    (wash ? unavailable(appointmentTime) : !timeSlots.includes(appointmentTime))
  useEffect(() => {
    if (!keepingLinked) return
    if (linkedDateOff) { setAppointmentDate(''); setAppointmentTime(''); return }
    if (linkedTimeOff) setAppointmentTime('')
  }, [keepingLinked, linkedDateOff, linkedTimeOff])
  function addExtra(){
    if(extras.length>=2)return setAltError('En fazla 3 farklı tarih/saat seçebilirsiniz.')
    if([{date:appointmentDate,time:appointmentTime},...extras].some(p=>p.date===altDate&&p.time===altTime))return setAltError('Bu tarih ve saat zaten seçili.')
    if(unavailable(altTime,altDate))return setAltError('Bu saat kapalı. Başka bir saat seçin.')
// Alternatives keep the campaign: with a real hour window they must lie inside it (the server checks every slot).
if(chosen&&hourCampaign&&!happy(chosen,altDate,altTime))return setAltError(happyNotice(chosen))
    setExtras([...extras,{date:altDate,time:altTime}]);setAltTime('');setAltError('')
  }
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
        window.history.replaceState(null, '', '/randevu?serviceId=' + businessParam)
      }
    }
    warnSelection('')
    setSelectedCategories(prev => remove ? prev.filter(c => c !== name) : [...prev, name])
  }

  // Fetch services
  useEffect(() => {
    setSearchFailed(false)
    if (!typeAllowed) {
      // No type, or a non-wash type that is closed or still waiting for its flag: no provider search at
      // all; it restarts once the flags allow the selected type.
      setServicesLoading(false)
      setServices([])
      setSelectedService('')
      return
    }
    if (fixedRight || incoming) {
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
      // Explicitly chosen categories: the main type AND the chosen names (selected), never the
      // automatic type list, so a provider is found by what the customer actually picked.
      if (selectedCategoryType) params.set('categoryType', selectedCategoryType)
      params.set('selected', selectedCategories.join(','))
    } else if (selectedCategoryType) {
      // The main type always travels: before the categories answer arrives the request is a plain
      // typed search (city only otherwise), afterwards the automatic name list joins it.
      params.set('categoryType', selectedCategoryType)
      const typeCategories = categories
        .filter((c) => categoryMatchesType(c, selectedCategoryType))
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
  }, [selectedCategories, selectedCategoryType, categories, city, district, vehicleBodyType, wantedService, selectedCategorySlugs, wash, fixedRight, originService, incoming, searchAttempt, hediye, giftFilter, signedIn, jwt, typeAllowed])

  // ─── Navigation ────────────────────────────────────────────
  // Kullanıcının mevcut aracını seçtiğinde formu doldur
  const handleSelectUserVehicle = (vehicleId: string) => {
    const vehicle = userVehicles.find((v) => String(v.id) === vehicleId)
    // Another class moves the duration and the price; the same class, or the link's slot, keeps the time.
    const nextKind = vehicle ? vehicleKind(vehicle.model || '', vehicle.vehicle_type) : 'otomobil'
    if (vehicleId !== selectedVehicleId && nextKind !== vehicleBodyType && !keepingLinked) resetBookingTimes()
    setSelectedVehicleId(vehicleId);if(vehicleId==='new')setPlate('')
    if (vehicleId === 'new') {
      setBrand('')
      setModel('')
      setVehicleBodyType('otomobil')
      setYear('')
      setFuelType('')
      return
    }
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
      setCurrentStep('form-vehicle')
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
          }
        }
        setHak(data.source === 'servis_iptal' && !Array.isArray(data.keys) ? { ...data, keys: [] } : data)
        if (data.locked && !data.all) {
          servicesPrefilled.current = false
          vehiclePrefilled.current = false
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

  // Normal flow: offer the unused right when it is valid at the selected business.
  const [activeRight, setActiveRight] = useState<ActiveRight | null>(null)
  useEffect(() => {
    setActiveRight(null)
    // Mobile (CarWashAppointment) reads the unused right on every normal booking, whatever the type.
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
  const providerListVisible = wash && currentStep === 'form-provider' && !locked && !incoming && signedIn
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
  const cards = currentStep !== 'form-provider' || incoming || locked ? [] : providerRows.map(srv => {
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
    if (unavailable(appointmentTime)) return 'Bu saat kapalı. Başka bir saat seçin.'
    if(extras.some(p=>unavailable(p.time,p.date)))return 'Bu saat kapalı. Başka bir saat seçin.'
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
      const currentJwt = jwt
      const currentUserId = userId

      // Randevu oluştur
      const response = await fetch('/api/randevu-talebi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone, name: name || undefined, city, district: district || undefined,
          brand, model, plate, year: year || undefined, fuelType: fuelType || undefined,
          category: activeCategories, categories: selectedCategories, categoryType: selectedCategoryType || undefined,
          vehicle_body_type: vehicleBodyType,
          ...(refundConfirmed && refundAction ? { priceDiffAction: refundAction } : {}),
          total_price: finalPricing?.discounted, vehicle_id:selectedVehicleId==='new'?null:selectedVehicleId,
wash,method,mode,contract,ack,rebook,campaign:requestCampaign,keys:selectedCategorySlugs.map(slugToPricingKey),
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
        storePaymentSummary(currentUserId, id, {
          business: selectedServiceData?.name,
          businessImage: (selectedServiceData as { pic?: string | null } | null)?.pic || undefined,
          businessNote: selectedServiceData?.location,
          businessRating: selectedServiceData?.rating,
          date: appointmentDate,
          time: appointmentTime,
          vehicle: [brand, model].filter(Boolean).join(' '),
          services: finalPricing?.breakdown.map(item => ({
            label: categories.find(category => category.slug === item.slug)?.name || item.slug,
            amount: item.price,
          })),
          discountLabel: finalPricing?.savings ? finalPricing.campaignTitle || 'İndirim' : undefined,
          discountAmount: finalPricing?.savings || undefined,
        })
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
            isRegistered: true, username: username || undefined,
            appointmentDate, appointmentTime,
          }),
        }).catch(() => {})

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
            isGuest: false,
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

  if (frameReturn) return <PaymentFrameReturn id={frameReturn} />
  if (businessBlocked) return <section className="py-12 text-center" role="alert">
    <h1 className="text-xl font-bold">Randevu Oluşturulamıyor</h1>
    <p className="my-4">Servis hesabı ile başka bir servisten randevu alamazsınız. Lütfen kişisel hesabınız ile giriş yapın.</p>
    <button className="btn-gold rounded-xl px-4 py-2" onClick={login}>Hesap Değiştir</button>
  </section>
  if (identityError && !pending) return <section className="py-12" role="alert">
    {identityError} <button onClick={() => retryIdentity.current?.()}>Tekrar dene</button>
    <button onClick={() => location.reload()}>Sayfayı yenile</button>
  </section>
  if (refreshing && !pending) return <Loader label="Oturum yenileniyor…" className="flex justify-center" />
  if (jwt && userId && resumed !== userId) return <Loader label="Ödeme durumu kontrol ediliyor…" className="flex justify-center" />
  if (pending && userId && jwt) {
    return <CardPayment key={userId + '-' + pending} id={pending} userId={userId} jwt={jwt} onBack={() => waitFor(null)}
      onMissing={() => waitFor(returnedPending(userId))} />
  }
  if (!jwt) return <BookingGate login={login} payment={!!searchParams.get('odeme')} cancel={() => window.history.length > 1 ? router.back() : router.replace('/')} />
  if (submitStatus === 'success' && currentStep === 'form-confirm') {
    return (
      <PanelPage variant="split">
        <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />
        <PanelPage variant="split" className="pt-0">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="glass-card p-8 md:p-12 text-center max-lg:mt-4 max-lg:!rounded-[26px] max-lg:p-4 md:max-lg:p-6"
          >
            <div className="w-20 h-20 flex items-center justify-center mx-auto mb-6 max-lg:mb-1">
              <IonCheckmarkCircle className="w-16 h-16 text-green-600" />
            </div>
            {/* Mobile CarWashAppointment.tsx:5946-5947: title and subtitle of the success window. */}
            <h2 id="booking-result" ref={focusBookingHeading} tabIndex={-1} className="text-2xl font-display font-bold text-th-fg mb-3 outline-none max-lg:mb-0.5 max-lg:text-[19px]">{wash ? 'Randevunuz Oluşturuldu' : 'Randevunuz Alındı!'}</h2>
            <p className="text-th-fg-sub mb-6 max-lg:mb-3 max-lg:text-xs">{wash ? <>Talebiniz başarıyla servise iletildi<br/>{submitMessage}</> : submitMessage}</p>

            <div className="p-4 rounded-xl bg-th-overlay/[0.03] border border-th-border/[0.08] text-left space-y-2 text-sm mb-8 max-lg:mb-4 max-lg:rounded-2xl max-lg:border-slate-400/20 max-lg:bg-th-bg-alt max-lg:p-3 max-lg:text-[12.5px] [&>div]:gap-4 [&>div>span:last-child]:text-right [&>div>span:last-child]:break-words [&>div>span:last-child]:min-w-0">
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
                  <span className="text-th-fg font-medium">{appointmentLabel(appointmentDate, appointmentTime)}</span>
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
                className="btn-gold px-8 py-3 text-sm max-lg:w-full max-lg:gap-1.5 max-lg:!rounded-[14px] max-lg:text-[15px] max-lg:font-bold"
              >
                <IonCalendarOutline size={17} className="lg:hidden" aria-hidden />
                {serviceCancel ? 'Randevularım' : 'Yeni Randevu Al'}
              </button>

            </div>
          </motion.div>
        </PanelPage>
      </PanelPage>
    )
  }

  const inBooking = currentStep.startsWith('form-')
  if (rebook && jwt && inBooking && (!hak || (selectionLocked && !lockedReady) || (serviceCancel && categoriesLoading))) {
    const error = hak === null ? 'Bu randevu için kullanılabilir telafi hakkı bulunamadı.' : lockError
    return <section className="section-container py-12 space-y-4">
      <h1 className="text-xl font-bold">Telafi randevusu</h1>
      <p role={error ? 'alert' : 'status'}>{error || <Loader size="small" label="Telafi bilgileri yükleniyor…" status={false} />}</p>
      <Link className="underline" href={'/profilim/randevular?appointmentId='+rebook}>Randevularıma dön</Link>
      {error && <button className="ml-4 underline" onClick={() => window.location.reload()}>Tekrar dene</button>}
    </section>
  }
  if (campaignParam !== null && inBooking && (!offersLoaded || !incoming || !fixedReady || categoriesLoading)) {
    const unavailable = offersLoaded && (!incoming || originService === null)
    return <section className="section-container space-y-4 py-12">
      <h1 className="text-xl font-bold">Kampanyalı randevu</h1>
      <p role={unavailable ? 'alert' : 'status'}>{unavailable ? 'Kampanya veya işletme şu anda kullanılamıyor.' : <Loader size="small" label="Kampanya yükleniyor…" status={false} />}</p>
      <Link className="underline" href="/firsatlar/indirimler">Fırsatlara dön</Link>
      {unavailable && <a className="ml-4 underline" href="/randevu">Kampanyasız devam et</a>}
    </section>
  }
  const detailLink = wash && !rebook && !incoming && businessParam > 0 && !!searchParams.get('hizmet') &&
    (searchParams.get('fromServiceDetail') === 'true' || !!searchParams.get('servis') || tipParam === 'car_wash')
  const detail = detailLink && !selectionWarning && (categoriesLoading || servicesLoading ||
    (!!selectedCategories.length && selectedService === String(businessParam) && !!finalPricing && booking.bookable))
  const entry = {
    locked,
    noShow: hak?.scenario === 'noshow',
    detail: detail && currentStep !== 'form-services' && currentStep !== 'form-provider',
    campaign: incoming ? incoming.single ? 'single' : 'multiple' : undefined,
  } as const
  const priced = !!finalPricing && finalPricing.breakdown.length === selectedCategories.length
  const providerReady = wash ? !differentClass && (!hediye || giftReady) && !searchFailed && !servicesLoading &&
    !!selectedService && booking.bookable && priced : !!city && !servicesLoading
  const visibleSteps = bookingSteps(entry, {
    'form-vehicle': !!brand && !!model && (!!selectedVehicleId && selectedVehicleId !== 'new' || !!year && !!fuelType && !!plate),
    'form-services': typeAllowed && !!selectedCategoryType && selectedCategories.length > 0 &&
      (!incoming || (!!chosen && covered)),
    'form-provider': providerReady,
    'form-date': providerReady && (!wash || (!!appointmentTime && !!appointmentDate && !unavailable(appointmentTime))),
  })
  const index = visibleSteps.findIndex(step => step.key === currentStep)
  const next = visibleSteps[index + 1]
  const pickingServices = currentStep === 'form-services'
  const providerCollapsed = wash && currentStep === 'form-provider' && !!selectedService && !providerListOpen
  const goToStep = (target: number) => {
  // Mobile handleBack (:3338-3360): before the first step there is nothing to go back to inside the wizard, so the page is left.
  if (target < 0) { if (window.history.length > 1) router.back(); else router.replace('/'); return }
    const step = visibleSteps[target]
    if (!step || loading || (target > index && !step.reachable)) return
    setDirection(target > index ? 1 : -1)
    setCurrentStep(step.key)
    window.scrollTo({top:0, behavior:'instant'})
  }
  const rightOption = availableRight && selectedService && finalPricing && (rightHere ||
    (availableRight.source === 'gec_iptal' && availableRight.serviceId === Number(selectedService))) ?
    <RightOption right={availableRight} free={!!rightHere?.free} amount={finalPricing.original} business={selectedService}/> : null
  // On the phone the price stands in the action bar of every step and the breakdown inside the last one, as on mobile.
  const payable = finalPricing ? confirmedPayable ?? finalPricing.discounted : 0
  // The discount step (Adım 3/5) before a day is chosen: the bar shows what the chosen card shows (expectedSavings), as
  // on the app; every other step keeps the real amount, which needs the day and the time.
  const barExpected = currentStep === 'form-provider' ? expectedSavings : 0
  const barPayable = Math.round((payable - barExpected) * 100) / 100
  // Store app 2.3.0 discount sheet: with a discount applied the step's action names it. The long name takes the row
  // on the phone, so the price stands on its own line above it, as on the app.
  const discountAction = wash && currentStep === 'form-provider' && !!chosen && (!!finalPricing?.savings || expectedSavings > 0)
// The explanation of the marked slots: under the price on the phone (after the "kazanç" chip) and under the discount
// line of the price card on the desktop; only with a chosen campaign and a slot it marks.
const markNote = wash && chosen && !!appointmentDate && times(appointmentDate).some(t=>dealSlot(appointmentDate,t)) ? slotMarkNote(chosen) : ''
const barInfo = <>
    {!discountAction && <span aria-hidden className="order-1 mb-2 flex basis-full gap-[5px] lg:hidden">
      {visibleSteps.map((step, position) => <i key={step.key} className={cn('h-1 flex-1 rounded-sm', position <= index ? 'bg-[#FBC300]' : 'bg-[#EEF0F3] dark:bg-white/10')} />)}
    </span>}
    <span className={cn('min-w-0 lg:hidden', discountAction ? 'order-2 mb-2.5 basis-full' : 'order-3 flex-1')}>
      {!discountAction && <span className="block text-[11px] font-bold uppercase tracking-[0.6px] text-th-fg-sub">Adım {index + 1}/{visibleSteps.length}</span>}
      {priced && finalPricing ? <>
        {/* Store app 2.3.0, the bar of the discount sheet: the campaign type as the label, the amount and the struck
            list price on one line with the saving at its right, the action under it. The app writes the kuruş here. */}
        {discountAction ? <>
          <span className="block truncate text-[11.5px] font-medium text-th-fg-sub">{chosen?.campaign_type === 'happy_hours' ? 'Fırsat Saati' : chosen?.campaign_type === 'first_wash' ? 'İlk Yıkama' : chosen?.campaign_type === 'loyalty' || chosen?.campaign_type === 'platform_loyalty' ? 'Müdavim İndirimi' : finalPricing.campaignTitle || chosen?.title}</span>
          <span className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-baseline gap-x-1.5 whitespace-nowrap">
              <strong className="text-[19px] font-extrabold leading-6 tracking-tight">{lira(barPayable)}</strong>
              {barPayable < finalPricing.original && <s className="text-xs text-th-fg-sub">{lira(finalPricing.original)}</s>}
            </span>
            {barPayable < finalPricing.original && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857] dark:bg-emerald-500/10 dark:text-emerald-300"><IonSparkles size={11} aria-hidden/>{lira(finalPricing.original - barPayable)} kazanç</span>}
          </span>
        </> : <>
        {wash && barPayable < finalPricing.original && !!finalPricing.campaignTitle && <span className="block truncate text-[11.5px] font-semibold text-th-fg-sub">{finalPricing.campaignTitle}</span>}
        <span className="flex flex-wrap items-center gap-x-1.5">
          <strong className={cn('font-extrabold', currentStep === 'form-confirm' ? 'text-[22px] leading-7 tracking-tight' : 'text-sm', barPayable < finalPricing.original && 'text-[#047857] dark:text-emerald-400')}>{formatPrice(barPayable)}</strong>
          {barPayable < finalPricing.original && <s className="text-xs text-th-fg-sub">{formatPrice(finalPricing.original)}</s>}
        </span>
        {barPayable < finalPricing.original
          ? <span className="inline-flex items-center gap-[3px] whitespace-nowrap rounded-full bg-[#ECFDF5] px-[7px] py-0.5 text-[10px] font-bold text-[#047857] dark:bg-emerald-500/10 dark:text-emerald-300"><IonSparkles size={10} aria-hidden/>{formatPrice(finalPricing.original - barPayable)} kazanç</span>
          : <span className="block truncate text-[11.5px] font-medium text-th-fg-sub">{selectedCategories.length} hizmet • {finalPricing.duration} dk</span>}
        </>}
        {/* An expected discount (step 3) has no line here: the chosen card says which hours it needs, as on the app. */}
        {wash && chosen && !finalPricing.savings && !barExpected && (!appointmentDate || !appointmentTime) && <span className="block text-[11px] text-th-fg-sub">Seçili indirim tarih ve saat seçilince uygulanır.</span>}
{markNote && <span className="flex items-start gap-1 text-[11px] text-th-fg-sub"><IonTimeOutline size={11} className="mt-0.5 shrink-0" aria-hidden />{markNote}</span>}
      </> : <span className="block text-[11.5px] font-medium text-th-fg-sub">{selectedCategories.length ? 'Toplam, servis seçiminde görünecek' : 'Toplam, hizmet seçiminde görünecek'}</span>}
    </span>
  </>
  const priceCard = (place: string) => priced && finalPricing && selectedCategories.length > 0 ? (
    <section aria-label="Fiyat özeti" className={cn('glass-card space-y-3 p-5', place)}>
      <h2 className="font-bold max-lg:flex max-lg:items-center max-lg:gap-2 max-lg:text-[13px]"><IonReceiptOutline size={14} className="lg:hidden" aria-hidden/>{selectedServiceData?.name}</h2>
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
{markNote && <p className="flex items-start gap-1 text-xs text-th-fg-sub"><IonTimeOutline size={12} className="mt-0.5 shrink-0" aria-hidden />{markNote}</p>}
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
        {wash && chosen && !finalPricing.savings && (!appointmentDate || !appointmentTime) && <p className="text-xs text-th-fg-sub">Seçili indirim tarih ve saat seçilince uygulanır.</p>}
      </div>
    </section>
  ) : null
  const priceSummary = priceCard('max-lg:hidden')
  // ─── Render ────────────────────────────────────────────────
  return (
    // Mobile CarWashAppointment.tsx:8013-8015: GlobalHeader "Oto Yıkama Randevusu" / "Adım N/M". The mobile app has no
    // active appointment screen for the other types (its general screen was retired), so they keep the former title.
    <PanelPage variant="split" aside={priceSummary} className={'overflow-x-clip pb-28' + (priceSummary ? ' max-lg:-mx-4 max-lg:px-4 md:max-lg:-mx-6 md:max-lg:px-6' : '')} title={wash ? 'Oto Yıkama Randevusu' : 'Randevu Al'} subtitle={index < 0 ? '' : `Adım ${index + 1}/${visibleSteps.length}`}>{!rebook&&wash&&!!jwt&&submitStatus!=='success'&&activeRight && <TelafiReminder key={activeRight.id} active={activeRight}/>}
      {/* Mobile CarWashAppointment.tsx:8017-8036: the header actions; the web title bar is shared, so they sit above the step bar. */}
      <div className="mb-3 flex justify-end gap-2 max-lg:-mt-2 max-lg:mb-1">
        <button type="button" aria-label="Seçimleri temizle" title="Seçimleri temizle" onClick={() => askConfirm('clear')} className="grid size-11 place-items-center rounded-xl text-red-500 hover:bg-th-fg/5"><MciTrashCanOutline size={22} aria-hidden/></button>
        <button type="button" aria-label="Randevudan çık" title="Randevudan çık" onClick={() => askConfirm('exit')} className="grid size-11 place-items-center rounded-xl text-th-fg hover:bg-th-fg/5"><IonClose size={24} aria-hidden/></button>
      </div>
      {confirmAction === 'clear' && <BookingConfirm title="Randevuyu Temizle" text="Tüm seçimleriniz silinecek ve başa döneceksiniz. Bu işlem geri alınamaz." cancelLabel="Vazgeç" confirmLabel="Temizle"
        onCancel={() => askConfirm(null)} onConfirm={() => window.location.assign('/randevu')}/>}
      {confirmAction === 'exit' && <BookingConfirm title="Randevudan Çık" text="Randevu oluşturmadan çıkmak istediğinize emin misiniz? Yaptığınız seçimler kaybolacaktır." cancelLabel="Devam Et" confirmLabel="Çık"
        onCancel={() => askConfirm(null)} onConfirm={() => { if (window.history.length > 1) router.back(); else router.replace('/') }}/>}
      {/* Mobile CarWashAppointment.tsx:8050-8063: a 3 px bar filled up to the current step, the indicators under it. */}
      <nav aria-label="Randevu adımları" className="mb-4">
        <div aria-hidden="true" className="h-[3px] overflow-hidden rounded-full bg-brand-500/15"><div className="h-full rounded-full bg-gradient-to-r from-[#FFF4D1] via-[#FFD968] to-[#FBC300]" style={{ width: `${index < 0 ? 0 : Math.round(((index + 1) / visibleSteps.length) * 100)}%` }} /></div>
        <div className="mt-3 flex items-start max-lg:[&>button]:relative">
        {visibleSteps.map((step, position) => {
          const StepIcon = position < index ? IonCheckmark : STEP_ICONS[step.key]
          return (
          <button key={step.key} type="button" aria-current={position === index ? 'step' : undefined}
            disabled={loading || (position > index && !step.reachable)} onClick={() => goToStep(position)}
            className="flex min-w-0 flex-1 flex-col items-center gap-2 text-[11px] font-semibold disabled:cursor-default md:text-sm">
            {position < visibleSteps.length - 1 && <i aria-hidden className={cn('absolute left-[calc(50%+18px)] right-[calc(-50%+18px)] top-[11px] h-1.5 rounded-full lg:hidden', position < index ? 'bg-gradient-to-r from-[#FFE08A] to-[#FBC300]' : position === index ? 'bg-gradient-to-r from-[#FFF2C9] to-[#FFD446]' : 'bg-[#FBC300]/15')} />}
            <span className={cn('grid size-7 place-items-center rounded-full',position <= index ? 'bg-mobile-brand-light text-mobile-ink' : 'bg-th-overlay/10 text-th-fg', 'max-lg:border max-lg:text-[#5A5A5A]',
              position < index ? 'max-lg:border-[#E0A800]/70 max-lg:bg-[#FFD867]' : position === index ? 'max-lg:border-[#FBC300]/70 max-lg:bg-[#FFF1CC]' : 'max-lg:border-[#FBC300]/25 max-lg:bg-[#FFFAEC] max-lg:text-[#5A5A5A]/55')}>
              <span className="max-lg:hidden">{step.number}</span><StepIcon size={position < index ? 15 : 14} className="lg:hidden" aria-hidden />
            </span>
            <span className={cn('max-lg:text-[10px]', position > index && 'max-lg:text-th-fg-sub', position === index && 'max-lg:font-bold')}>{step.label}</span>
          </button>
          )
        })}
        </div>
      </nav>
        <AnimatePresence mode="wait" custom={direction}>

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
              <div className={STEP_BOX}>
                <h2 className={STEP_TITLE}>
                  <IonCarSportOutline className="w-5 h-5 text-th-fg" />
                  Araç Seçimi
                </h2>
                {/* Mobile vehicleStepLeadCard (CarWashAppointment.tsx:4186-4193). */}
                <p className="mb-3 mt-2 flex items-center gap-2.5 rounded-[14px] border border-[#FBC300]/30 bg-[#FFFBEE] px-3 py-2.5 text-xs font-medium dark:bg-brand-500/10 lg:hidden">
                  <IonCarSport size={16} className="shrink-0" aria-hidden />
                  Uygun aracınızı seçin, hizmet fiyatları araç tipine göre otomatik güncellensin.
                </p>

                <div className="space-y-5 max-lg:mb-6">
                  {/* Mevcut Araçlar (kullanıcının kayıtlı araçları varsa) */}
                  {userVehicles.length > 0 && (
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium max-lg:sr-only">
                        Kayıtlı Araçlarınız
                      </label>
                      <div className="space-y-2 max-lg:space-y-3">
                        {userVehicles.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            disabled={selectionLocked && v.id !== hak?.vehicleId}
                            onClick={() => handleSelectUserVehicle(String(v.id))}
                            className={cn(
                              'w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm transition-all duration-200',
                              selectedVehicleId === String(v.id)
                                ? 'border-brand-500 bg-brand-500/10 shadow-glow-sm max-lg:border-[#FBC300]/70 max-lg:bg-[#FFF8E3] dark:max-lg:bg-brand-500/10'
                                : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30 max-lg:border-slate-400/15 max-lg:bg-th-bg-alt max-lg:shadow-[0_4px_12px_rgba(90,90,90,0.05)]',
                              'max-lg:rounded-[18px] max-lg:border-[1.5px] max-lg:p-4'
                            )}
                          >
                            {/* Mobile vehicleCard (4217-4274): the picture place, the name over the plate and the class, the round mark. */}
                            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-[14px] bg-[#EEF0F2] dark:bg-white/10 lg:hidden">
                              <MciCarSide size={28} className={selectedVehicleId === String(v.id) ? 'text-[#FBC300]' : 'text-[#9CA3AF]'} />
                            </span>
                            <IonCarSport className={cn('w-5 h-5 shrink-0 max-lg:hidden', selectedVehicleId === String(v.id) ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg-sub')} />
                            <div className="flex-1 min-w-0">
                              <span className={cn('font-medium max-lg:font-bold', selectedVehicleId === String(v.id) ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg')}>
                                {v.brand} {v.model}
                              </span>
                              {(v.year || v.fuelType) && (
                                <span className="text-th-fg-sub ml-2 max-lg:hidden">
                                  {v.year ? `${v.year}` : ''}{v.year && v.fuelType ? ' · ' : ''}{v.fuelType || ''}
                                </span>
                              )}
                              <span className="mt-2 flex flex-wrap items-center gap-1.5 lg:hidden">
                                {v.plate && <Plate>{v.plate}</Plate>}
                                {[['otomobil','Otomobil'],['suv','SUV'],['minibus','Minibüs'],['pickup','Pickup']].filter(([key]) => key === (v.vehicle_type || 'otomobil')).map(([key, label]) =>
                                  <span key={key} className="inline-flex h-[18px] items-center rounded-[7px] border border-[#FBC300]/30 bg-[#FBC300]/15 px-2 text-[11px] font-semibold">{label}</span>)}
                                <span className="text-[11px] text-th-fg-sub">{[v.year, v.fuelType].filter(Boolean).join(' · ')}</span>
                              </span>
                            </div>
                            <span aria-hidden className={cn('grid size-[30px] shrink-0 place-items-center rounded-full border lg:hidden', selectedVehicleId === String(v.id) ? 'border-[#E0A800]/70 bg-[#FFD867] text-[#5A5A5A]' : 'border-slate-400/20 bg-[#F8FAFC] text-slate-400 dark:bg-white/5')}>
                              {selectedVehicleId === String(v.id) ? <IonCheckmark size={16} /> : <IonChevronForward size={16} />}
                            </span>
                            {selectedVehicleId === String(v.id) && (
                              <IonCheckmark className="w-4 h-4 text-amber-900 dark:text-brand-500 shrink-0 max-lg:hidden" />
                            )}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={selectionLocked}
                          onClick={() => handleSelectUserVehicle(selectedVehicleId === 'new' ? '' : 'new')}
                          className={cn(
                            'w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm transition-all duration-200',
                            selectedVehicleId === 'new'
                              ? 'border-brand-500 bg-brand-500/10 shadow-glow-sm'
                              : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30 border-dashed',
                            'max-lg:rounded-[18px] max-lg:border-solid max-lg:border-[#FBC300]/40 max-lg:bg-th-bg-alt max-lg:px-3.5 max-lg:shadow-[0_4px_12px_rgba(90,90,90,0.05)]'
                          )}
                        >
                          {/* Mobile addVehicleCard (4278-4301), its yellow square drawn flat. */}
                          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-[14px] border border-[#FBC300]/25 bg-[#FBC300]/10 lg:hidden"><IonAdd size={20} /></span>
                          <span aria-hidden className={cn('text-lg leading-none max-lg:hidden', selectedVehicleId === 'new' ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg-sub')}>+</span>
                          <span className={cn('font-medium max-lg:text-[14.5px] max-lg:font-bold max-lg:!text-th-fg', selectedVehicleId === 'new' ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg-sub')}>
                            Yeni araç ekle
                            <span className="mt-0.5 block text-[11px] font-medium text-th-fg-sub lg:hidden">Garajını genişlet, diğer aracınla da hızlı randevu oluştur.</span>
                          </span>
                          <span aria-hidden className="ml-auto inline-flex items-center gap-0.5 rounded-xl border border-[#FBC300]/30 bg-[#FBC300]/20 px-2.5 py-1.5 text-[11px] font-bold lg:hidden">Aç<IonChevronForward size={14} /></span>
                        </button>
                      </div>
                    </div>
                  )}

                  {wash && !rebook && selectedVehicleId && selectedVehicleId !== 'new' &&
                    <BodyTypePicker value={vehicleBodyType} saved change={type=>{
                      if (type !== vehicleBodyType && !keepingLinked) resetBookingTimes()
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
                                    ? 'bg-brand-500/10 border-brand-500 text-amber-900 dark:text-brand-500 shadow-glow-sm'
                                    : 'border-th-border/[0.08] text-th-fg hover:border-brand-500/30'
                                )}
                              >
                                <IonCarSport className="w-4 h-4" />
                                Otomobil
                              </button>
                              <button
                                type="button"
                                onClick={() => setVehicleType('motorsiklet')}
                                className={cn(
                                  'flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-medium transition-all duration-200',
                                  vehicleType === 'motorsiklet'
                                    ? 'bg-brand-500/10 border-brand-500 text-amber-900 dark:text-brand-500 shadow-glow-sm'
                                    : 'border-th-border/[0.08] text-th-fg hover:border-brand-500/30'
                                )}
                              >
                                <Bike className="w-4 h-4" />
                                Motorsiklet
                              </button>
                            </div>
                          </div>

                          {vehicleType === 'otomobil' && <BodyTypePicker value={vehicleBodyType} change={setVehicleBodyType}/>}

                          <label className="block text-sm text-th-fg mb-2 font-medium">Plaka *<input required className="input-dark mt-2 font-normal" value={plate} maxLength={14} onChange={e=>setPlate(e.target.value.toUpperCase().replace(/\s/g,''))}/></label>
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
                                const next = vehicleKind(e.target.value)
                                // Another class moves the duration and the price; the link's slot is re-checked by the slot rules.
                                if (next !== vehicleBodyType && !keepingLinked) resetBookingTimes()
                                setModel(e.target.value)
                                setVehicleBodyType(next)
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

                {incoming?.single && !chosen && <p role="alert" className="mt-4">{campaignError} <a className="underline" href={'/randevu?serviceId=' + businessParam}>Kampanyasız devam et</a></p>}
                <div className={cn('flex justify-end', BAR)}>
                  {barInfo}
                  {serviceCancel && <button type="button" onClick={leaveRebooking} className="btn-ghost mr-auto px-6 py-3 text-sm max-lg:order-2 max-lg:mr-0 max-lg:px-4">Geri</button>}
                  <button
                    onClick={() => goToStep(index + 1)}
                    disabled={!next?.reachable}
                    className={BAR_NEXT}
                  >
                    Devam Et
                    <IonChevronForward className="w-4 h-4 max-lg:hidden" />
                    <span aria-hidden className={BAR_DOT}><IonArrowForward size={16} /></span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {(pickingServices || currentStep === 'form-provider' || currentStep === 'form-date') && (
            <motion.div
              key={currentStep}
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className={STEP_BOX}>
                <h2 ref={focusBookingHeading} tabIndex={-1} className={STEP_TITLE + ' outline-none'}>
                  {pickingServices ? <IonSparklesOutline className="w-5 h-5 text-th-fg" /> : currentStep === 'form-provider' ? <IonBusinessOutline className="w-5 h-5 text-th-fg" /> : <IonCalendarOutline className="w-5 h-5 text-th-fg" />}
                  {pickingServices ? 'Hizmetler' : currentStep === 'form-provider' ? 'Servis Seçimi' : 'Tarih ve Saat'}
                </h2>
                <p className={STEP_NOTE}>{pickingServices ? (wash ? 'Birden fazla hizmet seçebilirsiniz' : 'Hizmet ve şehir seçin') : currentStep === 'form-provider' ? 'Aracınız ve hizmetlerinize uygun işletmeler' : 'Size uygun gün ve saati seçin'}</p>

                <div className="space-y-5 max-lg:mb-6">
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
                  {pickingServices && !incoming && !readyToSkip && <>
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
                      {CATEGORY_TYPES.filter((t) => enabledModes.includes(t.key)).map((t) => (
                        <option key={t.key} value={t.key} className="bg-th-bg-alt">{t.label}</option>
                      ))}
                    </select>
                  </div>

                  </>}
                  {pickingServices && !readyToSkip && <>
                  {/* Alt Kategoriler - Dropdown Çoklu Seçim */}
                  <div>
                    <label className="block text-sm text-th-fg mb-2 font-medium">
                      Hizmet Seçin *
                    </label>
                    {categoriesLoading ? (
                      <div className="flex items-center gap-2 py-3 text-sm text-th-fg-sub">
                        <Loader size="small" label="Kategoriler yükleniyor..." />
                      </div>
                    ) : !selectedCategoryType ? (
                      <p className="text-sm text-th-fg-muted">Önce hizmet türü seçin</p>
                    ) : filteredCategories.length === 0 ? (
                      <p className="text-sm text-th-fg-sub">Bu türde kategori bulunamadı.</p>
                    ) : wash ? (
                      // Mobile CarWashAppointment.tsx:4654-4700 (HizmetKarti): one card per service; a tap adds or removes it.
                      <div role="group" aria-label="Hizmetler" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {filteredCategories
                          .filter(cat => (!incoming && !fixedRight) || originService?.car_wash_pricing?.[keyOf(cat.slug)]?.[vehicleBodyType]?.active)
                          .map(cat => {
                          const key = keyOf(cat.slug)
                          const on = selectedCategories.includes(cat.name)
                          const includedBy = !on && SERVICE_INCLUDED_BY[key] && selectedCategorySlugs.map(keyOf).includes(SERVICE_INCLUDED_BY[key]) ? SERVICE_INCLUDED_BY[key] : ''
                          const locked = !on && conflictsWithSelection(key, selectedCategorySlugs.map(keyOf))
                          const entry = selectedServiceData?.car_wash_pricing?.[key]?.[vehicleBodyType]
                          const priced = !!entry?.active && Number(entry.price) > 0
                          const [ServiceIcon, tint] = SERVICE_ICONS[key] || SERVICE_ICONS.dis_yikama
                          return <button key={cat.id} type="button" aria-pressed={on} disabled={locked}
                            onClick={() => changeServiceSelection(cat.name, on)}
                            className={cn('flex items-start gap-3 rounded-xl border p-3 text-left text-sm transition-all duration-200', on
                              ? 'border-brand-500 bg-brand-500/10 shadow-glow-sm'
                              : locked ? 'border-th-border/[0.08] bg-th-overlay/[0.03] opacity-60'
                              : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30',
                              'max-lg:items-center max-lg:rounded-[18px] max-lg:border-[1.5px]', on ? 'max-lg:bg-[#FFFDF5] dark:max-lg:bg-brand-500/10' : 'max-lg:border-[#EEF1F5] max-lg:bg-th-bg-alt max-lg:shadow-[0_4px_10px_rgba(90,90,90,0.05)] dark:max-lg:border-white/10')}>
                            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[13px] lg:hidden" style={{ backgroundColor: tint + '14' }}><ServiceIcon size={20} color={tint} /></span>
                            <span className="min-w-0 flex-1 space-y-1">
                              <span className={cn('block font-semibold max-lg:text-[14.5px]', on ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg')}>{cat.name}</span>
                              <span className="block text-xs text-th-fg-sub">{includedBy ? `${SERVICE_LABELS[includedBy]}'e dahil` : locked ? 'Birlikte seçilemez' : `~${entry?.duration || 30} dk`}</span>
                            </span>
                            <span className="shrink-0 text-right">
                              {priced ? <>
                                <span className="block font-bold text-th-fg max-lg:text-[15.5px]">{formatPrice(Number(entry.price))}</span>
                                <span className="block text-[10px] text-th-fg-sub">KDV Dahil</span>
                              </> : <span className="block text-xs text-th-fg-sub">Fiyat servise göre</span>}
                            </span>
                            <span aria-hidden className={cn('shrink-0 max-lg:grid max-lg:size-[34px] max-lg:place-items-center max-lg:rounded-full max-lg:border-[1.5px]', on ? 'max-lg:border-[#0E9F6E] max-lg:bg-[#0E9F6E]' : locked ? 'max-lg:border-slate-200 max-lg:bg-slate-100 dark:max-lg:border-white/10 dark:max-lg:bg-white/5' : 'max-lg:border-[#FFD54A] max-lg:bg-[#FFF8E1] dark:max-lg:bg-brand-500/10')}>
                              {on ? <IonCheckmark className="w-4 h-4 text-amber-900 dark:text-brand-500 max-lg:!text-white" />
                                : locked ? <IonLockClosed className="w-4 h-4 text-th-fg-sub" />
                                : <IonAdd className="w-[18px] h-[18px] text-amber-900 dark:text-brand-500 max-lg:text-[#E0A800]" />}
                            </span>
                          </button>
                        })}
                      </div>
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
                            .filter(cat => (!incoming && !fixedRight) || originService?.car_wash_pricing?.[keyOf(cat.slug)]?.[vehicleBodyType]?.active)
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
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-500/10 border border-brand-500/30 text-amber-900 dark:text-brand-500 text-xs font-medium"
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
                  {pickingServices && fixedRight && originService === null && <p role="alert">İşletme şu anda randevu kabul etmiyor. <button className="underline" onClick={() => location.reload()}>Tekrar dene</button></p>}
                  {pickingServices && selectedServiceData && !incoming && <p className="rounded-xl bg-th-bg-alt p-3 text-sm">
                    Seçili işletme · <strong>{selectedServiceData.name}</strong>
                  </p>}
                  {((currentStep === 'form-provider' && !providerCollapsed) || (pickingServices && !wash)) && <>
                  {/* Şehir & İlçe */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-th-fg mb-2 font-medium">
                        <IonLocation className="w-3.5 h-3.5 inline mr-1" />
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

                  {pickingServices && !city && <div>Önce şehir seçin</div>}
                  </>}
                  {providerCollapsed && <div className="space-y-1 rounded-xl border border-th-border/20 p-3">
                    <strong>{selectedServiceData?.name}</strong>
                    <p>{activeCategories} · <button type="button" className="underline" onClick={() => setProviderListOpen(true)}>Değiştir</button></p>
                  </div>}
                  {currentStep === 'form-provider' && !providerCollapsed && <>
                  <div>
                    <div className="block text-sm text-th-fg mb-2 font-medium max-lg:sr-only">
                      <IonBusinessOutline className="w-3.5 h-3.5 inline mr-1" />
                      Servis Seçimi
                    </div>
                    {providerListVisible && !servicesLoading && !searchFailed && <>
                      <p className="mb-2 text-sm text-th-fg-sub" role="status">{listedServices.length} servis bulundu</p>
                      {wantedService && !selectedService && manualBusiness.current === null &&
                        <p role="alert" className="mb-2 text-sm">Bağlantıdaki işletme bu araç ve hizmet seçimi için listelenemedi. Seçimlerinizi kontrol edin.</p>}
                      {listedServices.length > 0 && <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Servis sıralaması">
                        {([['distance','En Yakın',IonLocation],['price','En Uygun',IonPricetag],['rating','En İyi Puan',IonStar]] as const).map(([key,label,Icon]) =>
                          <button type="button" key={key} aria-pressed={providerSort === key}
                            onClick={() => {
                              setProviderSort(key)
                              if (key === 'distance' && !locationInfo.point && locationInfo.state !== 'loading') locationInfo.locate()
                            }} className={cn('inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-xs font-bold border max-lg:rounded-2xl', providerSort === key
                              ? 'bg-[#FBC300] border-[#FBC300] text-mobile-text' : 'border-th-border/20 text-th-fg max-lg:border-slate-400/25 max-lg:bg-th-bg-alt max-lg:font-semibold max-lg:text-th-fg-sub')}>
                            <Icon size={16} className="lg:hidden" aria-hidden/>{label}
                          </button>)}
                      </div>}
                      {providerSort === 'distance' && !locationInfo.point && <p role="status" className="mb-3 text-xs text-th-fg-sub">
                        {locationInfo.state === 'loading' ? 'Konum alınıyor…' : 'Mesafe için konum gerekli. Tekrar denemek için En Yakın’a dokunun.'}
                      </p>}
                    </>}
                    {servicesLoading ? (
                      <div className="flex items-center gap-2 py-3 text-sm text-th-fg-sub">
                        <Loader size="small" label="Servisler yükleniyor..." />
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
                      <div role="group" aria-label="Servisler" className={cn('space-y-2 max-h-96 overflow-y-auto pr-1 max-lg:max-h-none max-lg:overflow-visible max-lg:pr-0', wash && 'max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-2 max-lg:gap-y-[18px] max-lg:space-y-0 max-lg:pt-2.5 md:max-lg:grid-cols-3')}>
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
                                    : 'border-th-border/[0.08] bg-th-overlay/[0.03] hover:border-brand-500/30',
                                wash && 'max-lg:relative max-lg:gap-0 max-lg:rounded-2xl max-lg:bg-th-bg-alt max-lg:p-0 max-lg:shadow-[0_4px_14px_rgba(90,90,90,0.08)]',
                                wash && (isSelected ? 'max-lg:border-[1.5px]' : 'max-lg:border-slate-400/15')
                              )}
                            >
                              {/* Mobile serviceProviderCard (5183-5422): two cards in a row, the photo on top with the rating on it. */}
                              {wash && <span aria-hidden className="relative grid h-[66px] w-full place-items-center overflow-hidden rounded-t-[14px] bg-[#FFF9C4] lg:hidden">
                                {srv.pic ? <Image src={srv.pic} alt="" fill unoptimized className="object-cover" /> : <MciCarWash size={24} className="text-[#E0A800]" />}
                                <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-[3px] rounded-lg bg-white/95 px-1.5 py-[3px] text-[10px] font-bold leading-none text-[#5A5A5A]">
                                  <IonStar size={9} className="text-[#FBC300]" />{ratingText(Number(srv.rating),srv.rating_count)}
                                </span>
                              </span>}
                              {/* Kampanya banner */}
                              {hasDiscount && (
                                <div className={cn('flex items-center gap-1.5 -mt-0.5', wash && 'max-lg:absolute max-lg:-top-2.5 max-lg:right-2 max-lg:z-10 max-lg:mt-0 max-lg:max-w-[calc(100%-16px)]')}>
                                  <span className={cn('text-xs break-words min-w-0 px-2 py-0.5 rounded-full bg-green-500/15 border border-green-500/25 text-green-900 dark:text-green-300 font-bold', wash && 'max-lg:inline-flex max-lg:items-center max-lg:gap-1 max-lg:border-white/80 max-lg:bg-[#047857] max-lg:text-[10px] max-lg:font-semibold max-lg:!text-white')}>
                                    {wash && (preview?.best?.id === -1 || replacement ? <MciGift size={10} className="shrink-0 lg:hidden" aria-hidden /> : <MciBrightnessPercent size={10} className="shrink-0 lg:hidden" aria-hidden />)}
                                    {replacement ? (replacement.free ? 'Ücretsiz hakkın' : 'Telafi kredin')
                                      : preview?.best?.id === -1 ? 'HEDİYE'
                                      : preview?.best?.title || `%${effDiscount.percent} İNDİRİM`}
                                  </span>
                                  {effDiscount.campaignTitle && (
                                    <span className={cn('text-xs text-green-800 dark:text-green-300 truncate', wash && 'max-lg:hidden')}>{effDiscount.campaignTitle}</span>
                                  )}
                                </div>
                              )}
                              <div className={cn('flex items-center gap-3', wash && 'max-lg:flex-1 max-lg:flex-col max-lg:items-stretch max-lg:gap-1.5 max-lg:px-2.5 max-lg:py-2')}>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className={cn('font-semibold truncate', wash && 'max-lg:text-[12.5px]', isSelected ? 'text-amber-900 dark:text-brand-500' : 'text-th-fg')}>
                                      {srv.name}
                                    </span>
                                    {(wash || Number(srv.rating)>0) && (
                                      <span className={cn('text-xs text-amber-800 dark:text-brand-500 flex items-center gap-0.5 shrink-0', wash && 'max-lg:hidden')}>
                                        <IonStar className="w-3 h-3" />
                                        {wash ? ratingText(Number(srv.rating),srv.rating_count) : Number(srv.rating).toFixed(1).replace('.',',')}
                                      </span>
                                    )}
                                  </div>
                                  <span className={cn('text-xs text-th-fg-sub', wash && 'max-lg:block max-lg:truncate max-lg:text-[10.5px]')}>{srv.location}</span>
                                  {wash && distance != null && <span className="ml-2 text-xs font-semibold max-lg:ml-0 max-lg:mr-1.5 max-lg:inline-flex max-lg:items-center max-lg:gap-[3px] max-lg:text-[10.5px]"><IonLocation size={10} className="lg:hidden" aria-hidden />{distanceText(distance,byRoad)}</span>}
                                  {wash && !!duration && <span className="ml-2 text-xs text-th-fg-sub max-lg:ml-0 max-lg:inline-flex max-lg:items-center max-lg:gap-[3px] max-lg:text-[10.5px]"><IonTimeOutline size={10} className="lg:hidden" aria-hidden />{duration} dk</span>}
                                  {wash && !!srv.amenities?.length && <span className="block text-xs text-th-fg-sub max-lg:sr-only">{srv.amenities.join(' · ')}</span>}
                                  {wash && ornekIsletmeMi(srv) && <span className="block text-xs text-amber-800 dark:text-brand-500">Örnek İşletme</span>}
                                  {wash && !info.bookable && <span className="block text-xs text-th-fg-sub">{info.message}</span>}
                                </div>
                                <div className={cn('text-right shrink-0', wash && 'max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-2 max-lg:text-left')}>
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
                                  {wash && <span aria-hidden className={cn('inline-flex h-[26px] min-w-[52px] shrink-0 items-center justify-center gap-[3px] rounded-full border px-2 text-[10px] font-bold lg:hidden', !info.bookable ? 'border-slate-400/45 bg-slate-200 text-slate-600' : isSelected ? 'border-[#047857] bg-[#047857] text-white' : 'border-th-fg/25')}>
                                    {!info.bookable ? <IonLockClosed size={12} /> : isSelected ? <IonCheckmark size={12} /> : <IonAdd size={12} />}{!info.bookable ? 'Kapalı' : isSelected ? 'Seçili' : 'Seç'}
                                  </span>}
                                </div>
                                {wash && <span aria-hidden className="mt-0.5 flex justify-between rounded-[9px] border border-slate-400/15 bg-[#F8FAFC] px-2 py-1 dark:bg-white/5 lg:hidden">
                                  {AMENITIES.map(([label, Icon, tint]) => <Icon key={label} size={12} color={srv.amenities?.includes(label) ? tint : '#CCCCCC'} />)}
                                </span>}
                                {isSelected && <IonCheckmark className={cn('w-4 h-4 text-amber-800 dark:text-brand-500 shrink-0', wash && 'max-lg:hidden')} />}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  </>}
                  </>}
                  {(currentStep === 'form-date' || currentStep === 'form-provider') && <>
                  {wash && differentClass && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">
                    Fiyatlar karşılaştırma içindir. Devam etmek için araç adımında aracınızın sınıfına dönün.
                  </p>}
                  {currentStep === 'form-date' && !incoming && <p className="text-sm">{selectedServiceData?.name} · {activeCategories}</p>}
                  {/* Mobile dateStepStickyInfo (5470-5478). */}
                  {currentStep === 'form-date' && !!finalPricing?.duration && <p className="flex items-center gap-1.5 rounded-xl border border-[#0EA5E9]/20 bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold dark:bg-white/5 lg:hidden">
                    <IonHourglassOutline size={14} className="text-[#0EA5E9]" aria-hidden />Toplam Süre: {finalPricing.duration} dk
                  </p>}
                  {rightOption}
                  {wash && selectedService && !hediye && currentStep === 'form-provider' && campaignPicker}
                  {wash && selectedService && !hediye && currentStep === 'form-date' && (applicable.length > 0 || atBusiness.length > 0) && <div className="space-y-2">
                    <p role="status" className="text-sm">Seçili indirim · {chosen ? chosen.title : 'Yok'} <button type="button" className="underline" onClick={() => setCampaignOpen(open => !open)}>{campaignOpen ? 'Kapat' : 'Kampanyayı Değiştir'}</button></p>
                    {campaignOpen && campaignPicker}
                  </div>}
                  {hediye && selectedService && !giftReady && (
                    <div role="status" className="text-sm text-th-fg-sub">
                      {!hasExterior ? 'Hediye yıkama için Dış Yıkama hizmetini seçin.' : !checked ? 'Hediye hakkınız kontrol ediliyor…' : <>
                        Hediye yıkama bu seçim için doğrulanamadı.
                        <button type="button" className="btn-ghost ml-2" onClick={() => retryReward(n => n + 1)}>Tekrar dene</button>
                      </>}
                    </div>
                  )}
{!incoming && chosen && hourCampaign && <p role="status">{happyNotice(chosen)}</p>}
                  {currentStep === 'form-date' && <>
                  <Takvim value={appointmentDate} min={today} max={maxDate} closed={day => wash && !times(day).length}
                    onPick={day => { setAppointmentDate(day); if (wash) setAppointmentTime('') }} />
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-lg:relative">
                    {/* The phone shows the calendar above; this field covers the hours only while the keyboard is on it (no layout shift). */}
                    <div className="max-lg:sr-only max-lg:focus-within:!absolute max-lg:focus-within:inset-x-0 max-lg:focus-within:top-0 max-lg:focus-within:z-10 max-lg:focus-within:!h-auto max-lg:focus-within:!w-auto max-lg:focus-within:rounded-2xl max-lg:focus-within:bg-th-bg-alt max-lg:focus-within:!p-3 max-lg:focus-within:shadow-lg max-lg:focus-within:![clip:auto]">
                      <label className="block text-sm text-th-fg mb-2 font-medium">
                        <IonCalendarOutline className="w-3.5 h-3.5 inline mr-1" />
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
                    <div className="max-lg:rounded-2xl max-lg:border max-lg:border-slate-400/15 max-lg:bg-th-bg-alt max-lg:p-4 max-lg:shadow-[0_4px_12px_rgba(90,90,90,0.05)]">
                      <label className="block text-sm text-th-fg mb-2 font-medium max-lg:font-bold">
                        <IonTimeOutline className="w-3.5 h-3.5 inline mr-1" />
                        {appointmentDate && <span className="lg:hidden">{gunAdi(appointmentDate)} • </span>}Saat
                      </label>
                      {/* Mobile CarWashAppointment.tsx:5610-5703: the free hours as a grid of chips, closed ones dimmed. */}
                      {wash && !appointmentDate && !appointmentTime ? <p className="text-sm text-th-fg-sub">Önce tarih seçin</p> : <>
                        <div role="group" aria-label="Saat" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {(wash?Array.from(new Set([...(appointmentTime?[appointmentTime]:[]),...times(appointmentDate)])).sort():timeSlots).map((t) => {
                            const off = wash ? unavailable(t) : false
                            const on = appointmentTime === t
                            const deal = wash && !off && dealSlot(appointmentDate, t)
                            // The campaign look of the app: amber ground with the clock icon of "Fırsat Saati" and the
                            // campaign's short rate; a chosen slot keeps its green check on top of it.
                            const shortRate = chosen?.discount_type === 'fixed_amount' ? `${Number(chosen.discount_value).toLocaleString('tr-TR')} ₺` : `%${Math.min(100, Number(chosen?.discount_value))}`
                            return <button key={t} type="button" aria-pressed={on} aria-label={off ? `${t}, kapalı` : deal ? `${t}, indirimli saat` : t} disabled={off}
                              onClick={() => setAppointmentTime(t)}
                              className={cn('relative min-h-11 rounded-xl border px-2 py-2 text-sm font-bold transition-all duration-200', on
                                ? cn('border-green-600 text-green-800 dark:text-green-300', deal ? 'bg-[#FFF3C4] dark:bg-brand-500/15' : 'bg-green-500/15')
                                : off ? 'border-th-border/20 text-th-fg-muted opacity-40'
                                : deal ? 'border-[#FBC300] bg-[#FFF3C4] text-[#5A4500] pb-1 pt-[19px] leading-4 hover:border-brand-500 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-amber-200'
: 'border-slate-400/30 bg-th-bg text-th-fg hover:border-brand-500/50 max-lg:bg-th-bg-alt', 'max-lg:text-xs')}>{t}{deal && !on && <span aria-hidden className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded-full bg-[#FBC300] px-1 text-[9px] font-extrabold leading-3.5 text-[#5A5A5A]"><IonTimeOutline size={9} />{shortRate}</span>}{on && <IonCheckmarkCircle size={12} className="ml-1 inline lg:hidden" aria-hidden />}</button>
                          })}
                        </div>
                        {wash&&!!appointmentDate&&!times(appointmentDate).length&&<p className="text-sm mt-2">Bu tarihte müsait saat bulunmuyor</p>}
                      </>}
                    </div>
                  </div>
                  </>}
                  </>}
                </div>

                <div className={cn('flex justify-between', BAR)}>
                  {barInfo}
                  <button onClick={() => goToStep(index - 1)} className={BAR_BACK}>
                    <ChevronLeft className="w-4 h-4" />
                    Geri
                  </button>
                  <button
                    onClick={() => goToStep(index + 1)}
                    disabled={!next?.reachable}
                    className={cn(BAR_NEXT, discountAction && 'max-lg:flex-1 max-lg:justify-between')}
                  >
                    {discountAction ? 'Bu indirimle devam et' : 'Devam Et'}
                    <IonChevronForward className="w-4 h-4 max-lg:hidden" />
                    <span aria-hidden className={BAR_DOT}><IonArrowForward size={16} /></span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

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
              <div className={STEP_BOX}>
                <h2 ref={focusBookingHeading} tabIndex={-1} className={STEP_TITLE + ' outline-none'}>
                  <IonDocumentTextOutline className="w-5 h-5 text-th-fg" />
                  Randevu Onayı
                </h2>
                <p className={STEP_NOTE}>Bilgileri kontrol edip randevunuzu oluşturun</p>

                {wash && waiting >= MAX_PENDING_APPOINTMENTS - 1 && (
                  <p role="status" className="mb-4 rounded-xl bg-brand-500/10 p-3 text-sm text-th-fg max-lg:mb-2.5 max-lg:flex max-lg:gap-2 max-lg:rounded-[14px] max-lg:border max-lg:border-[#FDE7BE] max-lg:bg-[#FFF7E8] max-lg:text-xs max-lg:font-semibold max-lg:text-[#8A5A00] dark:max-lg:border-amber-500/30 dark:max-lg:bg-amber-500/10 dark:max-lg:text-amber-200">
                    <IonAlertCircle size={14} className="mt-0.5 shrink-0 lg:hidden" aria-hidden />
                    {waiting >= MAX_PENDING_APPOINTMENTS
                      ? `Bekleyen randevu limitine ulaştınız (${MAX_PENDING_APPOINTMENTS}/${MAX_PENDING_APPOINTMENTS}).`
                      : `${waiting}/${MAX_PENDING_APPOINTMENTS} bekleyen randevunuz var. Bu randevu ile limite yaklaşacaksınız.`}
                  </p>
                )}

                {/* Mobile renderSummary (CarWashAppointment.tsx:7145-7193, 7344-7370): the business card and the chosen times. */}
                <div className="mb-2.5 space-y-2.5 lg:hidden">
                  <div className={CARD + ' bg-gradient-to-br from-[#FFFBEA] to-white dark:from-white/5 dark:to-transparent'}>
                    <div className="mb-2.5 flex items-center gap-[11px]">
                      <span aria-hidden className="relative grid size-[58px] shrink-0 place-items-center overflow-hidden rounded-[14px] bg-[#FFF9C4] text-[#5A5A5A]">
                        {selectedServiceData?.pic ? <Image src={selectedServiceData.pic} alt="" fill unoptimized className="object-cover" /> : <MciCarWash size={24} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm font-bold">{selectedServiceData?.name || activeCategories}</strong>
                        <span className="mt-[3px] flex items-center gap-1 text-[11px] text-th-fg-sub"><IonLocationOutline size={12} className="shrink-0" aria-hidden /><span className="truncate">{selectedServiceData?.location || selectedLocation + (district ? ' / ' + district : '')}</span></span>
                      </span>
                      {selectedServiceData && <span className="inline-flex shrink-0 items-center gap-[3px] rounded-[10px] border border-[#FDE7BE] bg-[#FFF7E8] px-[7px] py-[5px] text-[11px] font-bold text-[#5A5A5A]"><IonStar size={11} className="text-[#F59E0B]" aria-hidden />{ratingText(Number(selectedServiceData.rating), selectedServiceData.rating_count)}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 [&>span]:text-[11px] [&>span]:font-semibold">
                      <span className={CHIP}><IonCarOutline size={12} aria-hidden />{brand} {model}</span>
                      {(plate || userVehicles.find(v => String(v.id) === selectedVehicleId)?.plate) && <Plate>{plate || userVehicles.find(v => String(v.id) === selectedVehicleId)?.plate || ''}</Plate>}
                      <span className={CHIP}><IonLayersOutline size={12} aria-hidden />{selectedCategories.length || 1} hizmet</span>
                      {phone && <span className={CHIP}><Phone size={12} aria-hidden />{phone}</span>}
                    </div>
                  </div>
                  {appointmentDate && <div className={CARD}>
                    <SectionTitle icon={IonCalendarClearOutline}>Randevu Tercihleri{!!finalPricing?.duration && <span className={CHIP + ' ml-auto text-[10px] font-medium'}><IonTimeOutline size={11} aria-hidden />{finalPricing.duration} dk</span>}</SectionTitle>
                    <ol className="space-y-1.5">
                      {[{ date: appointmentDate, time: appointmentTime }, ...extras].map((slot, i) => <li key={slot.date + slot.time} className={cn('flex items-center gap-2.5 rounded-xl border px-[11px] py-[9px] text-xs font-semibold', i ? 'border-slate-400/15 bg-[#F8F8F8] dark:bg-white/5' : 'border-[#FBC300] bg-[#FFF7E8] dark:bg-brand-500/10')}>
                        <span aria-hidden className={cn('grid size-6 place-items-center rounded-full text-[11px] font-bold', i ? 'bg-th-fg/10 text-th-fg-sub' : 'bg-[#FBC300] text-[#5A5A5A]')}>{i + 1}</span>
                        {gunAdi(slot.date)}<strong className="ml-auto text-[13px]">{slot.time}</strong>
                      </li>)}
                    </ol>
                  </div>}
                  {priceCard('max-lg:!rounded-2xl max-lg:!shadow-none max-lg:!p-[13px]')}
                </div>

                {/* Ad Soyad — kayıtlı kullanıcıdan gelmemişse sor */}
                <div className="mb-6 max-lg:mb-3">
                  <label className="block text-sm text-th-fg mb-2 font-medium">
                    <IonPersonOutline className="w-3.5 h-3.5 inline mr-1" />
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
                <div className="mb-6 max-lg:mb-3">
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
                <div className="p-5 rounded-xl bg-th-overlay/[0.03] border border-th-border/[0.08] max-lg:hidden">
                  <h3 className="text-sm font-display font-semibold text-amber-900 dark:text-brand-500 mb-4">Randevu Özeti</h3>
                  <div className="space-y-3 text-sm">
                    {phone && (
                      <div className="flex justify-between items-center">
                        <span className="text-th-fg-sub flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5" /> Telefon
                        </span>
                        <span className="text-th-fg font-medium">{phone}</span>
                      </div>
                    )}
                    {name && (
                      <div className="flex justify-between">
                        <span className="text-th-fg-sub flex items-center gap-1.5">
                          <IonPersonOutline className="w-3.5 h-3.5" /> Ad Soyad
                        </span>
                        <span className="text-th-fg font-medium">{name}</span>
                      </div>
                    )}
                    <div className="border-t border-th-border/[0.06] my-2" />
                    <div className="flex justify-between">
                      <span className="text-th-fg-sub flex items-center gap-1.5">
                        <IonCarOutline className="w-3.5 h-3.5" /> Araç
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
                        <MciCarWash className="w-3.5 h-3.5" /> Hizmetler
                      </span>
                      <span className="text-th-fg font-medium text-right max-w-[60%]">
                        {selectedCategories.length > 0 ? selectedCategories.join(', ') : CATEGORY_TYPES.find((t) => t.key === selectedCategoryType)?.label || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-th-fg-sub flex items-center gap-1.5">
                        <IonLocationOutline className="w-3.5 h-3.5" /> Konum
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
                            <span className="text-amber-900 dark:text-brand-500 text-xs flex items-center gap-0.5">
                              <IonStar className="w-3 h-3" />
                                  {Number(selectedServiceData?.rating).toFixed(1).replace('.',',')}
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                    {appointmentDate && (
                      <div className="flex justify-between">
                        <span className="text-th-fg-sub flex items-center gap-1.5">
                          <IonCalendarOutline className="w-3.5 h-3.5" /> Tarih
                        </span>
                        <span className="text-th-fg font-medium">
                          {appointmentLabel(appointmentDate, appointmentTime)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {wash&&<div className="space-y-4 p-4 border rounded-2xl border-th-border/30 max-lg:border-0 max-lg:p-0 max-lg:text-[13px]">
                  {rightOption}
                  {rebook>0&&<div role="status" className="space-y-1 rounded-xl border border-emerald-400/40 p-3">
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
                    {/* Mobile :5720-5799 adds alternatives from a secondary action; :7344-7370 only lists them. */}
                    {extras.length>0&&<ul className="space-y-1 text-sm">{extras.map((p,i)=><li key={p.date+p.time}>{appointmentLabel(p.date,p.time)}{unavailable(p.time,p.date)?' · Kapalı':''} <button type="button" className="underline" onClick={()=>setExtras(extras.filter((_,n)=>n!==i))}>Kaldır</button></li>)}</ul>}
                    {extras.length<2&&<details className="rounded-xl border border-th-border/20 px-3 py-2">
                      <summary className="cursor-pointer text-sm font-semibold">Alternatif tarih/saat · {extras.length+1}/3 tercih seçildi</summary>
                      <div className="mt-2 space-y-2">
                        <p className="text-sm">Servisin müsait olmama durumunda alternatif {2-extras.length} tercih daha ekleyebilirsiniz. Bu, randevu bulma şansınızı artırır.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input type="date" aria-label="Alternatif tarih" className="input-dark cursor-pointer" value={altDate} min={today} max={maxDate} onChange={e=>{setAltDate(e.target.value);setAltTime('');setAltError('')}}/>
                          <select aria-label="Alternatif saat" className="input-dark appearance-none cursor-pointer" value={altTime} onChange={e=>{setAltTime(e.target.value);setAltError('')}}><option value="">Saat seçin</option>{times(altDate).map(t=><option disabled={unavailable(t,altDate)} key={t} value={t}>{t}{unavailable(t,altDate)?' · Kapalı':''}</option>)}</select>
                          <button type="button" className="btn-ghost px-4 py-2 text-sm disabled:opacity-50" disabled={!altDate||!altTime} onClick={addExtra}>Alternatif Ekle ({2-extras.length} kaldı)</button>
                        </div>
                        {!!altDate&&!times(altDate).length&&<p className="text-sm">Bu tarihte müsait saat bulunmuyor</p>}
                        {altError&&<p role="alert" className="text-red-500 text-sm">{altError}</p>}
                      </div>
                    </details>}
                  </div>}{!pending&&!rebook&&firstWashBlocked&&<p>Bu serviste bekleyen veya onaylanmış bir ilk yıkama randevunuz var. İlk yıkama indirimi yalnız bir kez kullanılabilir.</p>}
                  {incoming && <div><strong>{incoming.offer.title}</strong> <a className="underline" href={'/randevu?serviceId=' + businessParam}>Kampanyasız devam et</a></div>}
                  {campaignError && <p role="alert">{campaignError}</p>}
{!incoming&&chosen&&!finalPricing?.savings&&!outsideWindow&&<p>Bu seçim için kampanya uygulanamıyor.</p>}
{chosen&&outsideWindow&&<p role="status" className="text-sm text-th-fg-sub">{happyLabel(chosen)}. {missedSavings>0?`${happyWindow(chosen).hours.replace(':','.')} arası bir saat seçersen ${formatPrice(missedSavings)} indirim uygulanır.`:''}</p>}
                  {!pending&&!rebook&&mode==='enabled'&&finalPricing&&<div className="flex gap-4 max-lg:block max-lg:space-y-[7px] max-lg:rounded-2xl max-lg:border max-lg:border-slate-400/15 max-lg:bg-th-bg-alt max-lg:p-[13px]">
                    {/* Mobile summaryPaymentSection (7498-7614). */}
                    <div className="lg:hidden"><SectionTitle icon={IonCardOutline}>Ödeme Yöntemi</SectionTitle></div>
                    {(walletOnly ? ['wallet'] : ['card','wallet']).map(m=>{ const PayIcon = m==='card' ? IonCardOutline : IonWalletOutline; return <button key={m} aria-pressed={m===method} className={cn(method===m?'btn-gold p-3':'p-3', 'max-lg:flex max-lg:min-h-[52px] max-lg:w-full max-lg:items-center max-lg:justify-start max-lg:gap-2.5 max-lg:!rounded-xl max-lg:border max-lg:p-[11px] max-lg:text-left max-lg:text-xs max-lg:font-semibold max-lg:!shadow-none', method===m ? 'max-lg:border-[#FBC300] max-lg:!bg-none max-lg:!bg-[#FFF9C4] max-lg:!text-[#5A5A5A] dark:max-lg:!bg-brand-500/15 dark:max-lg:!text-th-fg' : 'max-lg:border-slate-400/15')} onClick={()=>pay(m)}>
                      <span aria-hidden className="grid size-[30px] shrink-0 place-items-center rounded-full border border-slate-400/20 bg-[#F4F4F5] text-[#64748B] dark:bg-white/10 dark:text-slate-300 lg:hidden"><PayIcon size={16} /></span>
                      <span className="max-lg:flex-1">{m==='card'?'Banka / Kredi Kartı':'TamirHanem Cüzdan'+(balance!=null?' · '+balance+' ₺':'')}</span>
                      <span aria-hidden className={cn('grid size-5 shrink-0 place-items-center rounded-full border lg:hidden', method===m ? 'border-[#FBC300] bg-[#FBC300] text-[#5A5A5A]' : 'border-slate-400/40')}>{method===m && <IonCheckmark size={12} />}</span>
                    </button>})}</div>}
                  {example && <p role="status" className="text-sm text-th-fg-sub">{ORNEK_ISLETME_ACIKLAMA}</p>}
                  {!mode && <Loader label="Ödeme ayarları yükleniyor…" className="flex justify-center" />}
                  {mode==='error' && <div role="alert" className="flex flex-wrap items-center gap-2">
                    <span>Ödeme ayarları alınamadı.</span>
                    <button type="button" className="underline" onClick={() => configure('')}>Ödeme ayarlarını tekrar yükle</button>
                  </div>}
                  <details><summary className="cursor-pointer underline"><IonDocumentTextOutline size={13} className="mr-1.5 inline lg:hidden" aria-hidden />Mesafeli hizmet sözleşmesi ve ön bilgilendirme</summary><div className="whitespace-pre-wrap max-h-72 overflow-auto text-sm">{agreement}</div></details>
                  {!selectedServiceData?.is_insured&&<label className="block"><input type="checkbox" checked={ack} onChange={e=>acknowledge(e.target.checked)}/> İşletmenin sigorta güvencesinin doğrulanmadığını anladım.</label>}
                  <label className="block"><input type="checkbox" checked={contract} onChange={e=>consent(e.target.checked)}/> Ön bilgilendirmeyi okudum, mesafeli hizmet sözleşmesini kabul ediyorum.</label>
                </div>}
                {submitStatus === 'error' && (
                  <div className="mt-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {submitMessage}
                  </div>
                )}

                <div className="max-lg:h-6" />
                <div className={cn('flex justify-between', BAR)}>
                  {barInfo}
                  <button disabled={!!pending} onClick={() => goToStep(index - 1)} className={BAR_BACK}>
                    <ChevronLeft className="w-4 h-4" />
                    Geri
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={loading||example||!!pending||!!campaignError||!!priceError||(cheaper && !refundConfirmed)||!!(rebook && !onSite && quote?.error)||(wash&&(!contract||(!selectedServiceData?.is_insured&&!ack)||!['enabled','lead_gen'].includes(mode)||!!(chosen&&!finalPricing?.savings)))}
                    className={BAR_NEXT}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Gönderiliyor...
                      </>
                    ) : (
                      <>
                        <IonCheckmark className="w-4 h-4 max-lg:hidden" />
                        {example ? 'Örnek İşletme' : 'Randevu Oluştur'}
                        <span aria-hidden className={BAR_DOT}>{example ? <IonInformationCircleOutline size={16} /> : <IonCheckmark size={16} />}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
    </PanelPage>
  )
}
