'use client'
import { BookingLink, useBookingAccess } from '@/components/service-search/BookingAccess'
import { useServiceMode } from '@/components/ServiceMode'
import { bookingTipFor, serviceMainTypes } from '@/lib/serviceCategory'
import { awaitsFlags, bookableModes } from '@/lib/serviceMode'
import ReportReview from '@/components/ReportReview'
import { grid } from '@/lib/wash'
import { api, panel, token } from '@/lib/mobil'
import { useCampaignGate } from '@/lib/useCampaignGate'
import { formatMoney, ratingText } from '@/lib/homeRules'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import { Loader } from '@/components/shared/Loader'
import {
  buildUserCampaignContext, campaignsForService, detailPrices, detailTotal, galleryUrls, getServiceBookingInfo, initialDetailTab,
  isUserEligibleForCampaign, openStatus, ornekIsletmeMi, ORNEK_ISLETME_ACIKLAMA, popularServices, ratingBars, serviceMetrics, weekHours,
  type DetailTab, type CampaignPayload, type UserCampaignContext,
} from '@/lib/serviceAvailability'
import Link from 'next/link'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import ServiceMap from '@/components/service-search/ServiceMap'
import ServiceChoices from '@/components/service-search/ServiceChoices'
import ServiceCampaigns, { quickAction, quickGold, quickIcon, ServiceDiscounts, Sheet } from '@/components/service-search/ServiceCampaigns'
import ServiceDiscountList from '@/components/service-search/ServiceDiscountList'
import { drivingLink } from '@/lib/roadDistance'
import { offersWashKey } from '@/lib/discovery'
import Image from 'next/image'
import { Loader2 } from '@/components/icons'
import {
  IonArrowForward, IonCarOutline, IonCarSport, IonChatbubblesOutline, IonCheckmarkCircle, IonImagesOutline, IonPerson, IonSend, IonStar, IonTimeOutline,
  MciAccountGroup, MciArrowLeft, MciAutoFix, MciCalendarCheck, MciCalendarRemoveOutline, MciCarKey, MciCarSeat, MciCarSide, MciCarWash, MciCellphoneCheck,
  MciChatQuestionOutline, MciCheckDecagram, MciChevronLeft, MciChevronRight, MciClockAlertOutline, MciCoffee, MciCreditCardOutline, MciEngine,
  MciFormatQuoteOpen, MciHeart, MciHeartOutline, MciHours24, MciHumanMaleFemale, MciInformationOutline, MciLightningBolt, MciMapMarker, MciMedal,
  MciNavigationVariant, MciParking, MciSeatReclineExtra, MciShareVariant, MciShieldCheck, MciSnowflake, MciSofa, MciSprayBottle, MciStar,
  MciStarHalfFull, MciStarOutline, MciTelevisionClassic, MciTowTruck, MciWalk, MciWifi, type LucideIcon,
} from '@/components/icons/mobil'
import { cn } from '@/lib/utils'
import PanelPage from '@/components/panel/PanelPage'
import { useGoBack } from '@/components/panel/useGoBack'

const TABS: [DetailTab, string][] = [['overview', 'Genel Bakış'], ['services', 'Hizmetler'], ['reviews', 'Yorumlar'], ['photos', 'Fotoğraflar']]
// "Olanaklar" of mobile service-detail, in its order; only what the business really has is listed.
const AMENITIES: [string, string, LucideIcon][] = [
  ['has_wifi', 'Wi-Fi', MciWifi], ['has_parking', 'Otopark', MciParking], ['has_tea_coffee', 'Çay / Kahve', MciCoffee],
  ['has_waiting_room', 'Bekleme salonu', MciSofa], ['has_tv', 'TV', MciTelevisionClassic], ['has_ac', 'Klima', MciSnowflake], ['has_toilet', 'WC', MciHumanMaleFemale],
  ['has_valet_service', 'Vale', MciCarKey], ['accepts_credit_card', 'Kredi kartı', MciCreditCardOutline],
  ['accepts_online_payment', 'Online ödeme', MciCellphoneCheck], ['accepts_walk_in', 'Randevusuz', MciWalk], ['is_open_24_7', '7/24 açık', MciHours24],
]
// "Popüler hizmetler" of mobile service-detail (HIZMET_ADI); any other wash service is the car wash.
const SERVICE_ICONS: Record<string, LucideIcon> = {
  dis_yikama: MciCarWash, ic_temizlik: MciCarSeat, ic_dis_yikama: MciCarSide, detayli_temizlik: MciSprayBottle, motor_yikama: MciEngine,
  koltuk_yikama: MciSeatReclineExtra, pasta_cila: MciAutoFix, seramik_kaplama: MciShieldCheck,
}
const heading = 'text-base font-bold text-th-fg'
const more = 'min-h-11 lg:min-h-12 shrink-0 text-[13px] lg:text-sm font-bold text-[#8A6A00] dark:text-mobile-brand'
const tile = 'grid size-10 shrink-0 place-items-center'
// Below lg the sections are the app's: the title stands on the page and the content is its own borderless white card (premiumKart).
const bare = 'max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none dark:max-lg:bg-transparent'
const phoneCard = 'max-lg:rounded-[22px] max-lg:bg-white max-lg:shadow-[0_6px_16px_rgba(90,90,90,0.08)] dark:max-lg:border dark:max-lg:border-th-border/20 dark:max-lg:bg-th-bg'
// hizmetIkon, olanakIkon, konumIkon: a gold icon on a pale yellow tile (flat, no gradient).
const phoneTile = 'max-lg:bg-[#FFF6D6] max-lg:text-[#B78900] dark:max-lg:bg-brand-500/15 dark:max-lg:text-mobile-brand'
const tileIcon = 'text-th-fg max-lg:size-5 max-lg:text-inherit'
// Mobile service-detail.tsx overview: the icon over each figure (MaterialCommunityIcons).
const METRIC_ICONS: Record<string, LucideIcon> = { Tamamlanma: MciCheckDecagram, 'Yanıt süresi': MciLightningBolt, Müşteri: MciAccountGroup, Deneyim: MciMedal }
const heroBadge = 'inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1'
// Mobile service-detail.tsx glassBadge: the score and "Onaylı" stand on white at the cover's top right.
const glassBadge = 'inline-flex h-8 items-center gap-1 rounded-2xl bg-white/95 px-2.5 text-xs font-bold text-[#5A5A5A] shadow-md'

function Stars({ value, size = 13 }: { value: number; size?: number }) {
  return <span role="img" aria-label={value ? value.toFixed(1).replace('.', ',') + ' / 5' : 'Puan yok'} className="inline-flex gap-px">
    {[1, 2, 3, 4, 5].map(star => {
      const Icon = value >= star ? MciStar : value >= star - 0.5 ? MciStarHalfFull : MciStarOutline
      return <Icon key={star} size={size} className="text-[#FBC300]" aria-hidden />
    })}
  </span>
}

export default function ServiceDetailPage() {
  const bookingAccess = useBookingAccess()
  const params = useParams()
  const wanted = useSearchParams().get('hizmet')
  // Shared service flags: every booking path (CTA, calendar slot, campaign) carries the service's
  // matching open type as tip, next to the serviceId and any wash key / date / time.
  const { enabled: flags } = useServiceMode(0)
  // Mobile service-detail never reads the wash flag: wash pricing, campaigns and booking are always
  // available here too, also before the flags arrive. Only the non-wash types follow their flag.
  const enabled = bookableModes(flags)
  // The type the visitor came with: the explicit tip, else wash for a wash-key link. Nothing else
  // is invented here; bookingTipFor keeps it only while it is enabled.
  const wantedTip = useSearchParams().get('tip') || (wanted ? 'car_wash' : null)
  const [draftServices, setDraftServices] = useState<{source:string; keys:string[]}>()
  const router = useRouter()
  const goBack = useGoBack()
  // One answer per business and try: an answer of another key is never drawn, so the previous business cannot show.
  const [loaded, setLoaded] = useState<{ key: string; status: 'ok' | 'missing' | 'failed'; service?: any }>()
  const [reload, setReload] = useState(0)
  const loadKey = params.id + '/' + reload
  const result = loaded?.key === loadKey ? loaded : undefined
  const service = result?.service
  const [activeTab, setActiveTab] = useState<DetailTab>(initialDetailTab(wanted))
  const [discountKey, setDiscountKey] = useState<string>()
  const campaignGate = useCampaignGate()
  useEffect(() => {
    setActiveTab(initialDetailTab(wanted))
    setDiscountKey(undefined)
    setShareNote('')
  }, [params.id, wanted])
  const [reviews, setReviews] = useState<any[]>([])
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [scheduleState, setScheduleState] = useState<'loading'|'ready'|'error'>('loading')
  const [busySlots, setBusySlots] = useState<Record<string, string[]>>({})
  const [calendarDate, setCalendarDate] = useState(new Date())
  const [selectedCalDay, setSelectedCalDay] = useState<string | null>(null)
  const [shareNote, setShareNote] = useState('')
  // Mobile opens the system share sheet; browsers without Web Share get the link copied instead.
  async function shareService() {
    const data = { title: (attrs?.name as string) || 'TamirHanem', url: location.href }
    try {
      if (!navigator.share) throw new Error('unsupported')
      await navigator.share(data)
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(data.url)
        setShareNote('Bağlantı kopyalandı.')
      } catch {
        setShareNote(data.url)
      }
    }
  }
  const [favoriteId, setFavoriteId] = useState<number | null>(null)
  const isFavorited = favoriteId !== null
  const [favoriteLoading, setFavoriteLoading] = useState(false)
  const [currentUser, setCurrentUser] = useState<{ id: number; username: string; jwt: string } | null>(null)
  // Giriş penceresi AuthHost'ta; giriş sonrası (`th-auth` → currentUser) bekleyen eylem buradan sürer.
  const loginIntent = useRef<'favorite' | 'question' | 'slot' | 'discounts' | null>(null)
  // What a guest had chosen before the login window: the slot link, or the discount row whose sheet was open.
  const pendingSlot = useRef('')
  const pendingDiscount = useRef<string | undefined>(undefined)
  // Pencere iptal edilirse niyet düşer. Başarılı girişte th_user çoktan yazılmıştır: niyet korunur.
  useEffect(() => {
    const onClosed = () => { if (!token()) loginIntent.current = null }
    window.addEventListener('login-modal-closed', onClosed)
    return () => window.removeEventListener('login-modal-closed', onClosed)
  }, [])
  const openLogin = (intent: 'favorite' | 'question' | 'slot' | 'discounts') => {
    loginIntent.current = intent
    window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'login' } }))
  }

  const [washCampaigns, setWashCampaigns] = useState<CampaignPayload[]>([])
  const [userCampaignContext, setUserCampaignContext] = useState<UserCampaignContext | null>(null)
  const [showQuestionModal, setShowQuestionModal] = useState(false)
  const [questionText, setQuestionText] = useState('')
  const [questionBusy, setQuestionBusy] = useState(false)
  const [questionError, setQuestionError] = useState<string | null>(null)
  const [questionSent, setQuestionSent] = useState(false)

  const [reviewError, setReviewError] = useState(false)
  useEffect(() => {
    let active = true
    const jwt = currentUser?.jwt || token()
    setReviews([])
    setReviewsLoading(true)
    setReviewError(false)
    const controller = new AbortController()
    async function loadReviews() {
      let before = Number.MAX_SAFE_INTEGER
      while (active) {
        const suffix = before === Number.MAX_SAFE_INTEGER ? '' : '?before=' + before
        const res = await fetch(`/api/services/${params.id}/reviews` + suffix, {
          cache: 'no-store', signal: controller.signal, headers: jwt ? {Authorization: 'Bearer ' + jwt} : {},
        })
        const data = await res.json()
        if (!active) return
        if (!res.ok || !data.success || !Array.isArray(data.data)) throw Error()
        setReviews(rows => rows.concat(data.data))
        if (data.next == null) return
        if (!Number.isSafeInteger(data.next) || data.next < 1 || data.next >= before) throw Error()
        before = data.next
      }
    }
    loadReviews().catch(() => { if (active) setReviewError(true) })
      .finally(() => { if (active) setReviewsLoading(false) })
    return () => { active = false; controller.abort() }
  }, [params.id, currentUser?.jwt, reload])

  useEffect(() => {
    let active = true
    setScheduleState('loading')
    setBusySlots({})
    setSelectedCalDay(null)
    const fetchService = async () => {
      try {
        // Mobile service-detail.tsx: read with the visitor's own JWT; a guest sends no header at all.
        const jwt = token()
        const response = await fetch(`/api/services/${params.id}`, jwt ? { headers: { Authorization: 'Bearer ' + jwt } } : undefined)
        if (response.status === 404) {
          if (active) setLoaded({ key: loadKey, status: 'missing' })
          return
        }
        const data = await response.json()
        if (!active) return
        if (!response.ok || !data.success || !data.data) throw Error('HTTP ' + response.status)
        setLoaded({ key: loadKey, status: 'ok', service: data.data })
        fetchAppointments()
      } catch (error) {
        if (!active) return
        console.error('Servis yüklenemedi:', error)
        setLoaded({ key: loadKey, status: 'failed' })
      }
    }

    const fetchAppointments = async () => {
      try {
        const res = await fetch(`/api/services/${params.id}/appointments`)
        const data = await res.json()
        if (!active) return
        if (!res.ok || !data.success) throw Error()
        setBusySlots(data.data)
        setScheduleState('ready')
      } catch {
        if (active) setScheduleState('error')
      }
    }

    if (params.id) fetchService()
    return () => { active = false }
  }, [params.id, loadKey])

  // Mobile service-detail.tsx: /wash-home-campaigns/grouped filtered to this business (client side).
  useEffect(() => {
    if (!params.id) { setWashCampaigns([]); return }
    let active = true
    setWashCampaigns([])
    api('wash-home-campaigns/grouped')
      .then(res => { if (active) setWashCampaigns(campaignsForService(res?.data ?? res, Number(params.id))) })
      .catch(() => {})
    return () => { active = false }
  }, [params.id, reload])

  // Mobile CarWashHome.fetchUserCampaignContext: guest → null, else my-all-service-stats.
  useEffect(() => {
    if (!currentUser?.jwt) { setUserCampaignContext(null); return }
    let active = true
    api('service-user-wash-counts/my-all-service-stats', 'GET', undefined, currentUser.jwt)
      .then(res => { if (active) setUserCampaignContext(buildUserCampaignContext(res)) })
      .catch(() => { if (active) setUserCampaignContext(null) })
    return () => { active = false }
  }, [currentUser?.jwt, reload])

  const favoriteVersion = useRef<symbol | null>(null)
  const writing = useRef(false)
  const [favoriteMessage, favoriteNotice] = useState('')
  const [favoriteUnknown, setFavoriteUnknown] = useState(false)
  const [retry, retryFavorite] = useState(0)
  useEffect(() => {
    let controller: AbortController | undefined
    let session: string | undefined
    function sync(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== 'th_user') return
      const jwt = token()
      if (jwt === session) return
      session = jwt
      const version = Symbol()
      favoriteVersion.current = version
      controller?.abort()
      writing.current = false
      setFavoriteLoading(false)
      setFavoriteId(null)
      setFavoriteUnknown(false)
      favoriteNotice('')
      setQuestionText('')
      setQuestionSent(false)
      setQuestionBusy(false)
      setQuestionError(null)
      setShowQuestionModal(false)
      setCurrentUser(jwt ? JSON.parse(localStorage.getItem('th_user') || 'null') : null)
      if (!jwt || !params.id) return
      controller = new AbortController()
      const current = () => version === favoriteVersion.current && jwt === token()
      setFavoriteLoading(true)
      api('/api/favorites?serviceId=' + params.id, 'GET', undefined, jwt, controller.signal)
        .then(data => { if (current()) setFavoriteId(data.favoriteId) })
        .catch(() => {
          if (current()) {
            setFavoriteUnknown(true)
            favoriteNotice('Favori durumu alınamadı.')
          }
        })
        .finally(() => { if (current()) setFavoriteLoading(false) })
    }
    sync()
    window.addEventListener('th-auth',sync)
    window.addEventListener('storage',sync)
    return () => {
      favoriteVersion.current = null
      controller?.abort()
      window.removeEventListener('th-auth',sync)
      window.removeEventListener('storage',sync)
    }
  }, [params.id, retry])

  const favoriteName = String((service?.attributes ?? service)?.name ?? '').trim()
  const writeFavorite = useCallback(async (jwt: string, removeId: number | null) => {
    if (jwt !== token() || writing.current) return
    writing.current = true
    const version = Symbol()
    favoriteVersion.current = version
    const current = () => version === favoriteVersion.current && jwt === token()
    setFavoriteLoading(true)
    favoriteNotice('')
    try {
      const data = removeId
        ? await api('/api/favorites?id=' + removeId + '&serviceId=' + params.id,'DELETE',undefined,jwt)
        : await api('/api/favorites','POST',{serviceId:Number(params.id)},jwt)
      if (!current()) return
      setFavoriteId(removeId ? null : data.favoriteId)
      favoriteNotice(!favoriteName || data.alreadyExists ? data.message
        : removeId ? favoriteName + ' favorilerden kaldırıldı' : favoriteName + ' favorilerinize eklendi 🎉')
      window.dispatchEvent(new Event('th-favorites'))
    } catch (err) {
      if (current()) {
        setFavoriteUnknown(true)
        favoriteNotice(err instanceof Error ? err.message : 'Favori işlemi başarısız oldu')
      }
    } finally {
      if (current()) {
        writing.current = false
        setFavoriteLoading(false)
      }
    }
  }, [params.id, favoriteName])

  useEffect(() => {
    const intent = loginIntent.current
    if (!currentUser || !intent) return
    if (intent === 'slot') {
      // Right after the login the account is still being checked: keep the choice until that is over, then book.
      if (bookingAccess.checking) return
      loginIntent.current = null
      const url = pendingSlot.current
      pendingSlot.current = ''
      if (url && bookingAccess.allow()) router.push(url)
      return
    }
    loginIntent.current = null
    if (intent === 'discounts') {
      const key = pendingDiscount.current
      pendingDiscount.current = undefined
      if (key) setDiscountKey(key)
      return
    }
    if (intent === 'question') {
      setQuestionError(null)
      setQuestionSent(false)
      setShowQuestionModal(true)
      return
    }
    void writeFavorite(currentUser.jwt, null)
  }, [currentUser, writeFavorite, bookingAccess, router])
  function handleFavoriteClick() {
    if (!currentUser) {
      openLogin('favorite')
      return
    }
    if (favoriteUnknown) return retryFavorite(n=>n+1)
    if (!favoriteLoading) void writeFavorite(currentUser.jwt, favoriteId)
  }

  function openQuestionModal() {
    if (!currentUser) {
      openLogin('question')
      return
    }
    setQuestionError(null)
    setQuestionSent(false)
    setShowQuestionModal(true)
  }

  // Mobile service-detail.tsx handleAskQuestion: POST /questions/ask { serviceId, question }; only non-empty is validated.
  async function handleAskQuestion(e: React.FormEvent) {
    e.preventDefault()
    if (!currentUser || currentUser.jwt !== token() || questionBusy) return
    const question = questionText.trim()
    if (!question) { setQuestionError('Lütfen sorunuzu yazın'); return }
    setQuestionBusy(true)
    setQuestionError(null)
    try {
      await api('questions/ask', 'POST', { serviceId: Number(params.id), question }, currentUser.jwt)
      if (currentUser.jwt !== token()) return
      setQuestionSent(true)
      setQuestionText('')
    } catch (err) {
      if (token() && currentUser.jwt !== token()) return
      if (!token()) {
        setShowQuestionModal(false)
        openLogin('question')
        return
      }
      const e = err as Error & { code?: string }
      setQuestionError(e.code === 'UYGUNSUZ_IFADE' ? e.message : e.message || 'Soru gönderilemedi')
    } finally {
      if (currentUser.jwt === token()) setQuestionBusy(false)
    }
  }

  async function openCampaign(campaign: CampaignPayload) {
    // A wash campaign books wash only: a closed-only provider never reaches /randevu from here.
    // The sheet is a top-layer dialog: when the access check opens its window, the sheet closes first, or it stays behind.
    if (!bookingAccess.allow() || !typeOpen) { setDiscountKey(undefined); return }
    const go = async () => {
      // The sheet closes before the click is counted and the page changes.
      setDiscountKey(undefined)
      await api(`wash-home-campaigns/${campaign.id}/click`, 'POST', {}, currentUser?.jwt || '').catch(() => {})
      router.push(`/randevu?serviceId=${params.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+`&campaign=${campaign.id}`)
    }
    // The server's decision for a signed-in customer, asked once per click (src/lib/useCampaignGate.ts); a guest goes on as before.
    void campaignGate.ask(campaign.id, currentUser?.jwt || '', go)
  }

  // Slot, dolu aralıklardan herhangi biriyle çakışıyor mu?
  function isSlotBusy(slotTime: string, busyRanges: string[]): boolean {
    const [sh, sm] = slotTime.split(':').map(Number)
    const slotMin = sh * 60 + sm
    return busyRanges.some(range => {
      const parts = range.split('-')
      if (parts.length < 2) return false
      const [startH, startM] = parts[0].split(':').map(Number)
      const [endH, endM] = parts[1].split(':').map(Number)
      return slotMin + 30 > startH * 60 + startM && slotMin < endH * 60 + endM
    })
  }

  const getImageUrl = (field: any) => {
    if (!field) return null
    if (typeof field === 'string') return field
    if (field.url) return field.url
    if (field.data?.url) return field.data.url
    if (field.data?.attributes?.url) return field.data.attributes.url
    if (field.attributes?.url) return field.attributes.url
    return null
  }

  if (!result) return <PanelPage variant="split"><div role="status" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm lg:text-base text-th-fg-sub"><Loader label="Yükleniyor..." status={false} /></div></PanelPage>
  if (result.status !== 'ok') return (
    <PanelPage variant="split">
      <div className={cn(panel, 'p-10 text-center')}>
        <h1 className="font-display text-2xl font-bold text-th-fg">{result.status === 'missing' ? 'Servis Bulunamadı' : 'Servis bilgileri yüklenemedi'}</h1>
        <div className="flex flex-wrap justify-center gap-3">
          {result.status === 'failed' && <button type="button" onClick={() => setReload(n => n + 1)} className="btn-gold px-6 py-3">Tekrar dene</button>}
          <button onClick={goBack} className="btn-gold px-6 py-3"><MciArrowLeft className="w-4 h-4 mr-2" aria-hidden />Geri Dön</button>
        </div>
      </div>
    </PanelPage>
  )

  const attrs = service.attributes || service
  const serviceSource = service.id + '/' + (wanted || '')
  // The main types the detail API reports (attributes.serviceTypes), else the attributes fallback.
  const serviceTypes: string[] = attrs.serviceTypes || serviceMainTypes(attrs)
  const choices = draftServices?.source === serviceSource ? draftServices.keys :
    wanted && offersWashKey(attrs.car_wash_pricing,wanted) ? [wanted] : []
  const washQuery = choices.length ? '&hizmet='+encodeURIComponent(choices.join(',')) : ''
  // A chosen wash service books as wash: the link's wash key names the type, whatever tip the visitor
  // came with; without a choice the incoming tip is kept exactly as before.
  const bookingTip = bookingTipFor(serviceTypes, enabled, wantedTip, choices.join(','))
  // A provider whose every main type is closed offers no booking action; a non-wash visitor waits for the flags.
  const waiting = awaitsFlags(flags, wantedTip, serviceTypes, choices.join(','))
  const typeOpen = !waiting && serviceTypes.some((t) => (enabled as readonly string[]).includes(t))
  const place = {id:service.id,name:String(attrs.name || 'Servis'),latitude:Number(attrs.latitude),longitude:Number(attrs.longitude)}
  const route = drivingLink(place)
  const imageUrl = getImageUrl(attrs.ProfilePicture) || getImageUrl(attrs.pic) || getImageUrl(attrs.image)
  const IMAGE_BASE = 'https://api.tamirhanem.com'
  const fullImageUrl = imageUrl && (imageUrl.startsWith('http') ? imageUrl : IMAGE_BASE + imageUrl)
  // Mobile utils/serviceAvailability.ts: only available === false or missing hours block booking.
  const bookingInfo = getServiceBookingInfo(attrs)
  const ornekIsletme = ornekIsletmeMi(attrs)
  const canBook = bookingInfo.bookable && typeOpen
  // The disabled CTA always names its reason.
  const ctaLabel = ornekIsletme ? 'Örnek İşletme' : waiting ? 'Yükleniyor…' : !typeOpen ? 'Şu anda açık değil' : bookingInfo.shortLabel || 'Uygun değil'
  const galleryPhotos = galleryUrls(attrs.gallery || attrs.Gallery, IMAGE_BASE)

  // ---- Mobile service-detail.tsx: hero, three quick actions, four tabs, bottom bar ----
  const rows = detailPrices(attrs.car_wash_pricing || {}, washCampaigns)
  const total = detailTotal(rows, choices)
  const selection = total.count > 0 && canBook && !ornekIsletme
  const blocked = !canBook && !!bookingInfo.message
  const status = openStatus(attrs)
  const hours = weekHours(attrs)
  const metrics = serviceMetrics(attrs)
  const popular = popularServices(rows)
  const amenities = AMENITIES.filter(([key]) => attrs[key] === true)
  const brands: string[] = Array.isArray(attrs.supported_vehicles) ? attrs.supported_vehicles : []
  // Mobile service-detail.tsx: location, address, then "mahalle, ilçe, il" from whichever parts exist.
  const locationText: string = attrs.location || attrs.address || [attrs.neighborhood, attrs.district, attrs.city].filter(Boolean).join(', ')
  const directions = route || (locationText ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(`${attrs.name} ${attrs.address || locationText}`) + '&travelmode=driving' : null)
  const reviewCount = Number(attrs.reviewCount) || reviews.length
  const rating = ratingBars(reviews)
  const average = Number(attrs.rating) > 0 ? Number(attrs.rating) : rating.average
  const lastReview = reviews.find(review => review.comment)
  const partial = reviewsLoading || reviewError
  const vehicleChips = attrs.supports_all_vehicles ? ['Tüm Markalar'] : brands.length > 5 ? [...brands.slice(0, 5), '+' + (brands.length - 5)] : brands
  // Konum and hours belong to the overview; from lg they stay in the right column on every tab.
  const overviewOnly = activeTab !== 'overview' && 'hidden lg:block'

  function moveTab(e: React.KeyboardEvent) {
    const at = TABS.findIndex(([key]) => key === activeTab)
    const next = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at + TABS.length - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    const key = TABS[next % TABS.length][0]
    setActiveTab(key)
    document.getElementById('service-tab-' + key)?.focus()
  }
  function showVehicles(e: React.MouseEvent) {
    e.preventDefault()
    setActiveTab('services')
    requestAnimationFrame(() => document.getElementById('araclar')?.scrollIntoView({ behavior: 'smooth' }))
  }

  return (
    <>
    {/* The bar is fixed below lg: the whole document (page and legal footer) gets its height as room.
        It reaches the screen edge behind the tab bar, so the page does not show through the bar's notch;
        the padding (tab bar + 1.5rem) keeps the buttons clear of the raised assistant button. */}
    <style>{`@media (max-width:1023.98px){body{padding-bottom:${blocked ? '11.75rem' : '6.75rem'}}}`}</style>
    {/* Mobile service-detail.tsx:934: GlobalHeader "Servis Detayı" / "Hizmet bilgileri ve randevu"; the business name
        stays on the cover as its heading (h2), so the page has one h1 like every panel page. */}
    <PanelPage variant="split" title="Servis Detayı" subtitle="Hizmet bilgileri ve randevu" className="pt-0 md:pt-6 bar-flush">
      <nav aria-label="Sayfa yolu" className="hidden lg:block mb-4 text-sm lg:text-base text-th-fg-sub">
        <Link href="/oto-yikama" className="hover:text-th-fg">Anasayfa</Link> / <Link href="/servis-ara" className="hover:text-th-fg">Servisler</Link> / <span className="font-medium text-th-fg">{attrs.name}</span>
      </nav>

      {/* Below lg both columns dissolve into one grid (display: contents), so tablets place the hours beside the metrics. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6 lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {/* Mobile service-detail.tsx: below lg the cover reaches both screen edges (the page's side padding is taken
              back) and the content sheet (radius 28, 18px over the cover) starts under it. */}
          <div className={cn(panel, 'md:col-span-2 overflow-hidden !p-0 -mx-4 md:-mx-6 lg:mx-0 max-lg:-mb-4 max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none')}>
            <div className="relative flex h-[242px] flex-col justify-end bg-slate-800 text-white md:h-auto md:min-h-64 md:min-h-80">
              {fullImageUrl ? <Image src={fullImageUrl} alt={attrs.name} fill sizes="(max-width: 1023px) 100vw, 760px" className="object-cover" priority /> : <MciCarWash className="absolute left-1/2 top-1/3 size-20 -translate-x-1/2 -translate-y-1/2 text-white/30" aria-hidden />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
              {/* heroClosedScrim: below lg a closed business gets a grey cover with the reason over it, above the vehicle chips. */}
              {!canBook && bookingInfo.coverBadge && <div className="absolute inset-0 flex items-start justify-center bg-[rgba(31,41,55,0.62)] pt-[56px] lg:hidden"><span className="inline-flex items-center gap-[5px] rounded-full border border-white/20 bg-[rgba(17,24,39,0.92)] px-3 py-1.5 text-[10px] font-extrabold tracking-wide">{bookingInfo.state === 'not_accepting' ? <MciCalendarRemoveOutline size={13} aria-hidden /> : <MciClockAlertOutline size={13} aria-hidden />}{bookingInfo.coverBadge}</span></div>}
              {/* The app has no share button on the cover: below lg it keeps its place at the top left, clear of the white badges. */}
              <button type="button" aria-label="Paylaş" onClick={() => void shareService()} className="absolute left-3 top-3 grid size-11 place-items-center rounded-full bg-black/45 lg:left-auto lg:right-3"><MciShareVariant className="size-5" aria-hidden /></button>
              <div className="absolute right-3 top-3 flex gap-1.5 lg:hidden">
                <span className={glassBadge}><IonStar className="size-3.5 text-[#FBC300]" aria-hidden />{average ? average.toFixed(1).replace('.', ',') : '—'}</span>
                <span className={glassBadge}><IonCheckmarkCircle className="size-3.5 text-[#10B981]" aria-hidden />Onaylı</span>
              </div>
              <div className="absolute left-3 top-3 flex max-w-[70%] flex-wrap gap-2 text-xs lg:text-sm font-bold max-lg:top-[68px]">
                {ornekIsletme && <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E1] px-2.5 py-1 text-[#8A6A00] max-lg:hidden"><MciInformationOutline className="size-3" aria-hidden />Örnek İşletme</span>}
                {!canBook && bookingInfo.coverBadge && <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 max-lg:hidden">{bookingInfo.state === 'not_accepting' ? <MciCalendarRemoveOutline className="size-3" aria-hidden /> : <MciClockAlertOutline className="size-3" aria-hidden />}{bookingInfo.coverBadge}</span>}
              </div>
              <div className="relative space-y-2 p-4 pt-20 md:p-6 max-lg:px-[18px] max-lg:pt-12 max-lg:pb-8 max-lg:flex max-lg:flex-col max-lg:gap-1 max-lg:space-y-0">
                {ornekIsletme && <span className="mb-0.5 inline-flex w-fit items-center gap-1 rounded-full border border-[#8A6A00]/35 bg-[#FFF8E1]/95 px-[7px] py-[3px] text-[10px] font-bold text-[#8A6A00] lg:hidden"><MciInformationOutline size={11} aria-hidden />Örnek İşletme</span>}
                <h2 className="font-display text-2xl font-extrabold break-words md:text-3xl max-lg:truncate max-lg:text-[26px] max-lg:tracking-tight">{attrs.name}</h2>
                <p className="flex items-center gap-1.5 text-sm lg:text-base max-lg:gap-1 max-lg:text-[13px] max-lg:font-semibold"><MciMapMarker className="size-4 shrink-0 max-lg:size-3.5 max-lg:text-[#FBC300]" aria-hidden /><span className="truncate">{locationText || 'Konum bilgisi yok'}</span></p>
                <div className="hidden flex-wrap gap-2 text-xs lg:text-sm font-bold lg:flex">
                  <span className={heroBadge}><IonStar className="size-3.5 text-mobile-brand" aria-hidden />{ratingText(average, reviewCount)}</span>
                  <span className={heroBadge}><IonCheckmarkCircle className="size-3.5 text-emerald-400" aria-hidden />Onaylı</span>
                  {attrs.is_official_service && <span className={heroBadge}><MciShieldCheck className="size-3.5" aria-hidden />Yetkili Servis</span>}
                  {attrs.provides_roadside_assistance && <span className={heroBadge}><MciTowTruck className="size-3.5" aria-hidden />Yol Yardımı</span>}
                </div>
                {vehicleChips.length > 0 && <div className="flex flex-wrap gap-2 text-xs lg:text-sm max-lg:-order-1 max-lg:mb-1 max-lg:flex-nowrap max-lg:gap-1.5 max-lg:overflow-x-auto max-lg:text-[11px] max-lg:font-semibold max-lg:[scrollbar-width:none]">
                  {vehicleChips.map(chip => <a key={chip} href="#araclar" onClick={showVehicles} className={cn(heroBadge, 'min-h-8 max-lg:shrink-0 max-lg:border max-lg:border-white/25', chip === 'Tüm Markalar' && 'max-lg:border-emerald-500/40', chip.startsWith('+') && 'max-lg:border-[#FBC300]/40')}>{chip === 'Tüm Markalar' ? <IonCheckmarkCircle className="size-3.5 text-[#10B981]" aria-hidden /> : <IonCarSport className={cn('size-3 lg:size-3.5', chip.startsWith('+') && 'max-lg:hidden')} aria-hidden />}{chip}</a>)}
                </div>}
              </div>
            </div>
            {/* Content sheet: below lg it rises 18px over the cover; from lg it is the card's own row. */}
            <div className="relative !-mt-[18px] rounded-t-[28px] bg-th-bg px-4 pt-4 md:px-6 lg:contents">
            <div className="grid grid-cols-3 divide-x divide-th-border/20 !mt-0 px-2 py-3 max-lg:mb-4 max-lg:rounded-[20px] max-lg:border max-lg:border-[#EFEFF2] max-lg:bg-white max-lg:px-0 max-lg:py-3 max-lg:divide-[#EFEFF2] max-lg:shadow-[0_4px_10px_rgba(90,90,90,0.06)] dark:max-lg:border-th-border/30 dark:max-lg:divide-th-border/30 dark:max-lg:bg-th-bg">
              {directions ? <a href={directions} target="_blank" rel="noopener noreferrer" className={quickAction}><span className={quickIcon + quickGold}><MciNavigationVariant size={20} aria-hidden /></span>Yol Tarifi</a>
                : <button type="button" disabled className={quickAction}><span className={quickIcon + quickGold}><MciNavigationVariant size={20} aria-hidden /></span>Yol Tarifi</button>}
              <ServiceCampaigns key={service.id+'-'+(currentUser?.id ?? 'guest')} id={service.id} name={attrs.name} jwt={currentUser?.jwt}/>
              <button type="button" onClick={handleFavoriteClick} disabled={favoriteLoading} aria-label={favoriteUnknown ? undefined : isFavorited ? 'Favorilerden çıkar' : 'Favorilere ekle'} className={quickAction}>
                {/* Mobile draws a white heart on a red gradient here; the site never puts a white icon on a gradient, so the heart itself is red. */}
                <span className={quickIcon + (isFavorited ? 'border border-th-border/20 bg-th-bg text-red-600 max-lg:bg-white max-lg:text-[#EF4444] dark:max-lg:bg-th-bg' : quickGold)}>{isFavorited ? <MciHeart size={20} aria-hidden /> : <MciHeartOutline size={20} aria-hidden />}</span>
                {favoriteUnknown ? 'Favoriyi tekrar kontrol et' : isFavorited ? 'Favoride' : 'Favori'}
              </button>
            </div>
            {(ornekIsletme || favoriteMessage || shareNote) && <div className="!mt-0 space-y-2 px-4 pb-4 text-sm lg:text-base max-lg:px-0">
              {ornekIsletme && <p className="flex items-start gap-2 rounded-xl border border-[#8A6A00]/25 bg-[#FFF8E1] p-3 text-xs lg:text-sm text-[#8A6A00] max-lg:rounded-[14px] max-lg:leading-[18px] max-lg:text-[#5A5A5A] lg:p-4"><MciInformationOutline className="size-[18px] shrink-0 lg:size-4" aria-hidden />{ORNEK_ISLETME_ACIKLAMA}</p>}
              {favoriteMessage && <p role="status" className="text-th-fg-sub">{favoriteMessage}</p>}
              {shareNote && <p role="status" className="break-all text-th-fg-sub">{shareNote}</p>}
            </div>}
            </div>
          </div>

          {/* Mobile tabBarContainer / tab: grey tray, radius 12 and 10, 13px text. */}
          <div role="tablist" aria-label="Servis bölümleri" onKeyDown={moveTab} className="md:col-span-2 grid grid-cols-4 gap-1 rounded-2xl border border-mobile-line bg-white p-1 dark:border-th-border/30 dark:bg-th-bg max-lg:rounded-xl max-lg:border-0 max-lg:bg-[#F1F1F4] dark:max-lg:bg-th-bg-alt">
            {TABS.map(([key, label]) => (
              <button key={key} id={'service-tab-' + key} type="button" role="tab" aria-selected={activeTab === key} aria-controls="service-panel" tabIndex={activeTab === key ? 0 : -1} onClick={() => setActiveTab(key)}
                className={cn('min-h-11 lg:min-h-12 rounded-xl px-0.25 text-[13px] font-semibold lg:text-base lg:font-bold max-lg:rounded-[10px] max-lg:whitespace-nowrap max-lg:tracking-tight min-[380px]:max-lg:tracking-normal', activeTab === key ? 'bg-mobile-brand text-mobile-ink' : 'text-th-fg-sub hover:text-th-fg')}>{label}</button>
            ))}
          </div>

          <div id="service-panel" role="tabpanel" aria-labelledby={'service-tab-' + activeTab} className={activeTab === 'overview' ? 'contents lg:flex lg:flex-col lg:gap-4' : 'min-w-0 md:col-span-2'}>
            {activeTab === 'overview' && <>
              <section aria-label="Özet" className={cn(panel, 'order-1 md:col-start-1 lg:order-none lg:p-5 max-lg:border-0 max-lg:p-3.5', phoneCard)}>
                {/* Mobile ozetKart: a 96px score box, the status pill on one line, and a grey box with an icon for each figure. */}
                <div className="flex items-center gap-4 max-lg:items-stretch max-lg:gap-3">
                  <button type="button" onClick={() => setActiveTab('reviews')} className="shrink-0 rounded-2xl bg-mobile-icon px-4 py-3 text-center dark:bg-brand-500/15 max-lg:w-24 max-lg:rounded-[18px] max-lg:border max-lg:border-[#FBC300]/25 max-lg:bg-[#FFFBEF] max-lg:px-1 max-lg:py-2.5 dark:max-lg:border-brand-500/25 dark:max-lg:bg-brand-500/15">
                    <span className="block text-2xl font-extrabold text-th-fg max-lg:text-[32px] max-lg:font-black max-lg:leading-9">{average ? average.toFixed(1).replace('.', ',') : '—'}</span>
                    <span className="hidden lg:block"><Stars value={average || 0} /></span>
                    <span className="max-lg:block lg:hidden"><Stars value={average || 0} size={12} /></span>
                    <span className="mt-1 block text-[11px] text-th-fg-sub max-lg:text-[10px] max-lg:font-semibold max-lg:text-[#8A8A8A] dark:max-lg:text-th-fg-sub">{reviewCount > 0 ? `${reviewCount} değerlendirme` : 'Henüz yorum yok'}</span>
                  </button>
                  <div className="min-w-0 flex-1 space-y-3 max-lg:space-y-2.5">
                    {status && <p className={cn('inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-xs lg:text-sm font-bold max-lg:gap-1.5 max-lg:px-2.5 max-lg:whitespace-nowrap', status.open ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 max-lg:bg-[#ECFDF5] max-lg:text-[#047857] dark:max-lg:bg-emerald-500/15 dark:max-lg:text-emerald-300' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 max-lg:bg-[#FFF7E6] max-lg:text-[#B45309] dark:max-lg:bg-amber-500/15 dark:max-lg:text-amber-300')}><span className={cn('size-2 shrink-0 rounded-full', status.open ? 'bg-emerald-500' : 'bg-amber-500')} />{status.text}</p>}
                    {metrics.length > 0 && <dl className="grid grid-cols-3 gap-2 text-center max-lg:gap-1.5">
                      {metrics.map(metric => { const Icon = METRIC_ICONS[metric.label]; return <div key={metric.label} className="flex min-w-0 flex-col max-lg:items-center max-lg:gap-px max-lg:rounded-2xl max-lg:bg-[#F8F8FA] max-lg:px-0.5 max-lg:py-2 dark:max-lg:bg-th-bg-alt">
                        {Icon && <Icon size={14} className="hidden text-[#B78900] max-lg:block dark:max-lg:text-mobile-brand" aria-hidden />}
                        <dd className="text-sm lg:text-base font-extrabold text-th-fg">{metric.value}</dd>
                        <dt className="text-[10px] text-th-fg-sub max-lg:text-[9px] max-lg:font-semibold max-lg:text-[#8A8A8A] dark:max-lg:text-th-fg-sub">{metric.label}</dt>
                      </div> })}
                    </dl>}
                  </div>
                </div>
                {attrs.description && <p className="whitespace-pre-wrap break-words text-sm lg:text-base leading-relaxed text-th-fg-sub">{attrs.description}</p>}
              </section>

              {popular.length > 0 && <section className={cn(panel, bare, 'order-2 md:col-start-1 lg:order-none lg:p-5')}>
                <div className="flex items-center justify-between gap-2 max-lg:-my-3 max-lg:min-h-11">
                  <h2 className={heading}>Popüler hizmetler</h2>
                  <button type="button" onClick={() => setActiveTab('services')} className={more}>Tüm fiyatlar ›</button>
                </div>
                <ul className={cn('divide-y divide-th-border/15 max-lg:divide-[#F2F2F5] max-lg:px-4 max-lg:py-1.5 dark:max-lg:divide-th-border/15', phoneCard)}>
                  {popular.map(row => { const Icon = SERVICE_ICONS[row.key] ?? MciCarWash; return <li key={row.key}>
                    <button type="button" onClick={() => setActiveTab('services')} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                      <span className={cn(tile, phoneTile, 'max-lg:size-[42px] max-lg:rounded-[14px]')}><Icon size={28} className={tileIcon} aria-hidden /></span>
                      <span className="min-w-0 flex-1"><span className="block text-sm lg:text-base font-semibold text-th-fg max-lg:font-bold">{SERVICE_LABELS[row.key] || row.key.replace(/_/g, ' ')}</span>{row.duration > 0 && <span className="text-[11px] lg:text-sm text-th-fg-sub">≈ {row.duration} dk · Otomobil</span>}</span>
                      <strong className="text-[17px] font-extrabold tracking-tight text-emerald-700 dark:text-emerald-400 lg:text-base lg:font-bold lg:tracking-normal lg:text-th-fg lg:dark:text-th-fg">{formatMoney(row.price)}</strong>
                    </button>
                  </li> })}
                </ul>
              </section>}

              {amenities.length > 0 && <section className={cn(panel, bare, 'order-3 md:col-start-1 lg:order-none lg:p-5')}>
                <h2 className={heading}>Olanaklar</h2>
                <ul className={cn('grid grid-cols-3 gap-3 lg:grid-cols-6 max-lg:gap-0 max-lg:px-1.5 max-lg:py-2.5', phoneCard)}>
                  {amenities.map(([key, label, Icon]) => <li key={key} className="flex min-w-0 flex-col items-center gap-1.5 text-center text-[11px] max-lg:py-2 max-lg:font-bold lg:text-sm text-th-fg"><span className={cn(tile, phoneTile, 'max-lg:size-[46px] max-lg:rounded-2xl')}><Icon size={28} className={tileIcon} aria-hidden /></span>{label}</li>)}
                </ul>
              </section>}
              <ServiceDiscountList id={service.id} className={cn(bare, 'order-4 md:col-span-2')}/>

              {lastReview && <section className={cn(panel, bare, 'order-6 md:col-span-2 lg:order-none lg:p-5')}>
                <div className="flex items-center justify-between gap-2 max-lg:-my-3 max-lg:min-h-11">
                  <h2 className={heading}>Müşteriler ne diyor?</h2>
                  <button type="button" onClick={() => setActiveTab('reviews')} className={more}>Tümü ({reviews.length}) ›</button>
                </div>
                <div className={cn('space-y-3 max-lg:space-y-0 max-lg:p-4', phoneCard)}>
                <MciFormatQuoteOpen size={26} className="text-[#FBC300]" aria-hidden />
                <p className="line-clamp-3 break-words text-sm lg:text-base text-th-fg max-lg:mt-0.5 max-lg:italic max-lg:leading-[21px]">{lastReview.comment}</p>
                <div className="flex items-center justify-between gap-2 text-sm lg:text-base font-semibold text-th-fg max-lg:!mt-3 max-lg:text-xs max-lg:font-bold"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#FBC300] font-extrabold text-[#5A5A5A] lg:hidden" aria-hidden>{(lastReview.user?.name || 'Müşteri')[0].toLocaleUpperCase('tr-TR')}</span><span className="max-lg:mr-auto">{lastReview.user?.name || 'Müşteri'}</span><Stars value={Number(lastReview.value) || 0} /></div>
                </div>
              </section>}
            </>}

            {activeTab === 'services' && <div className="space-y-4 max-lg:[&>div]:border-0 max-lg:[&>div]:bg-transparent max-lg:[&>div]:p-0 max-lg:[&>div]:shadow-none dark:max-lg:[&>div]:bg-transparent">
              {rows.length > 0 ? <div className={panel + ' lg:p-5'}>
                <ServiceChoices key={serviceSource} rows={rows} choices={choices} bookable={canBook && !ornekIsletme}
                  onChange={keys=>setDraftServices({source:serviceSource,keys})} onDiscounts={setDiscountKey}/>
              </div> : <section className={cn(panel, bare, 'lg:p-5')}>
                <h2 className={heading}>Hizmet Alanları</h2>
                {attrs.categories?.length > 0 ? <ul className="flex flex-wrap gap-2">
                  {attrs.categories.map((cat: any, idx: number) => <li key={idx} className="inline-flex items-center gap-1.5 rounded-full bg-th-overlay/5 px-3 py-2 text-sm lg:text-base text-th-fg max-lg:border max-lg:border-slate-400/20 max-lg:bg-[#F5F7FB] max-lg:text-[13px] max-lg:font-semibold dark:max-lg:bg-th-overlay/5"><IonCheckmarkCircle size={16} className="text-emerald-600 max-lg:text-[#10B981]" aria-hidden />{cat.name || cat.attributes?.name || 'Hizmet'}</li>)}
                </ul> : <p className="text-sm lg:text-base text-th-fg-sub">Hizmet bilgisi yok.</p>}
              </section>}
              <section id="araclar" className={cn(panel, bare, 'scroll-mt-16 lg:p-5')}>
                <h2 className={heading}>Desteklenen Araçlar</h2>
                {attrs.supports_all_vehicles ? <p className="flex items-center gap-2 text-sm lg:text-base text-th-fg max-lg:gap-3 max-lg:rounded-xl max-lg:border max-lg:border-emerald-500/20 max-lg:bg-emerald-500/10 max-lg:p-4 max-lg:font-semibold max-lg:text-emerald-700 dark:max-lg:text-emerald-400"><IonCheckmarkCircle size={24} className="shrink-0 text-emerald-600 max-lg:text-[#10B981]" aria-hidden />Servis tüm araç markalarına hizmet veriyor</p>
                  : brands.length > 0 ? <ul className="grid grid-cols-3 gap-3 md:grid-cols-5">
                    {brands.map(brand => <li key={brand} className="flex min-w-0 flex-col items-center gap-1.5 break-words text-center text-xs lg:text-sm text-th-fg max-lg:rounded-xl max-lg:border max-lg:border-slate-400/20 max-lg:bg-white max-lg:px-2 max-lg:py-3 max-lg:font-semibold max-lg:shadow-sm dark:max-lg:bg-th-bg"><span className={cn(tile, 'max-lg:size-11 max-lg:rounded-full max-lg:bg-[#FFF6D8] dark:max-lg:bg-brand-500/15')}><IonCarSport size={24} className="text-th-fg max-lg:text-[#E6B006] lg:size-7" aria-hidden /></span>{brand}</li>)}
                  </ul> : <p className="text-sm lg:text-base text-th-fg-sub max-lg:py-10 max-lg:text-center"><IonCarOutline size={40} className="mx-auto mb-3 text-th-fg-muted lg:hidden" aria-hidden />Desteklenen araç bilgisi bulunmuyor</p>}
              </section>
              <ServiceDiscountList id={service.id} className={bare}/>
            </div>}

            {activeTab === 'reviews' && <section className={cn(panel, bare, 'lg:p-5')}>
              <div className="flex items-center justify-between gap-2">
                <h2 className={heading}>Müşteri Yorumları</h2>
                {average ? <strong className="inline-flex items-center gap-1 text-lg text-th-fg max-lg:rounded-[20px] max-lg:bg-[#FFF6D8] max-lg:px-3 max-lg:py-1.5 max-lg:text-base dark:max-lg:bg-brand-500/15"><IonStar size={20} className="text-mobile-brand" aria-hidden />{average.toFixed(1).replace('.', ',')}</strong> : null}
              </div>
              {rating.total > 0 && <div className="space-y-1.5 max-lg:rounded-xl max-lg:bg-[#F5F7FB] max-lg:p-4 dark:max-lg:bg-th-bg-alt">
                {partial && <p className="text-xs lg:text-sm text-th-fg-sub">Yüklenen {rating.total} puanın dağılımı</p>}
                {rating.bars.map(bar => <div key={bar.star} role="img" aria-label={`${bar.star} yıldız: ${bar.count}`} className="flex items-center gap-2 text-xs lg:text-sm text-th-fg-sub">
                  <span className="w-3 max-lg:text-[13px] max-lg:font-semibold max-lg:text-th-fg">{bar.star}</span><IonStar size={14} className="text-mobile-brand" aria-hidden />
                  <span className="h-2 max-lg:h-1.5 flex-1 overflow-hidden rounded-full bg-th-overlay/10"><span className="block h-full rounded-full bg-mobile-brand" style={{ width: bar.percent + '%' }} /></span>
                  <span className="w-8 text-right">{bar.count}</span>
                </div>)}
              </div>}
              {reviews.length > 0 && <ul className="divide-y divide-th-border/15 max-lg:space-y-3 max-lg:divide-y-0">
                {reviews.map(review => <li key={review.id} className="space-y-2 py-4 max-lg:rounded-2xl max-lg:bg-[#F5F7FB] max-lg:p-4 dark:max-lg:bg-th-bg-alt">
                  <div className="flex items-center gap-3">
                    <span className={cn(tile, 'rounded-full bg-mobile-icon font-bold text-[#8A6A00] dark:bg-brand-500/15 dark:text-mobile-brand max-lg:size-11 max-lg:bg-slate-400/20 max-lg:text-[#4B5563] dark:max-lg:bg-slate-400/20 dark:max-lg:text-th-fg-sub')} aria-hidden><IonPerson size={24} className="lg:hidden" /><span className="hidden lg:inline">{(review.user?.name || 'Müşteri')[0].toLocaleUpperCase('tr-TR')}</span></span>
                    <div className="min-w-0"><p className="truncate text-[15px] max-lg:font-bold lg:text-base font-semibold text-th-fg">{review.user?.name || 'Müşteri'}</p><Stars value={Number(review.value) || 0} /></div>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm lg:text-base leading-relaxed text-th-fg-sub max-lg:leading-5">{review.comment || 'Yorum yok'}</p>
                  {review.createdAt && <p className="text-xs lg:text-sm text-th-fg-sub lg:text-th-fg-muted">{new Date(review.createdAt).toLocaleDateString('tr-TR')}</p>}
                  {currentUser && currentUser.id !== review.user?.id && <ReportReview id={review.id} userId={review.user?.id ?? null} userName={review.user?.name} onBlocked={(userId) => setReviews(rows => rows.filter(r => Number(r.user?.id) !== Number(userId)))} />}
                </li>)}
              </ul>}
              {reviewsLoading ? <Loader label="Yükleniyor..." className="flex justify-center" />
                : reviewError ? <p role="alert" className="text-sm lg:text-base text-th-fg">{reviews.length ? 'Yorumların tamamı yüklenemedi.' : 'Yorumlar yüklenemedi.'}</p>
                : !reviews.length && <p className="py-6 text-center text-base text-th-fg-sub max-lg:py-10"><IonChatbubblesOutline size={48} className="mx-auto mb-3 text-th-fg-muted lg:hidden" aria-hidden />Henüz yorum yok</p>}
            </section>}

            {activeTab === 'photos' && <section className={cn(panel, bare, 'lg:p-5')}>
              <h2 className={heading}>Fotoğraflar</h2>
              {galleryPhotos.length > 0 ? <div className="grid grid-cols-3 gap-2 xl:grid-cols-4">
                {galleryPhotos.map((url, idx) => (
                  <a key={url + idx} href={url} target="_blank" rel="noopener noreferrer" className="relative aspect-square overflow-hidden rounded-xl bg-th-bg-alt">
                    <Image src={url} alt={`${attrs.name} fotoğraf ${idx + 1}`} fill sizes="(max-width: 1279px) 33vw, 190px" className="object-cover" />
                  </a>
                ))}
              </div> : <p className="flex flex-col items-center gap-2 py-8 text-sm lg:text-base text-th-fg-sub max-lg:gap-3 max-lg:rounded-2xl max-lg:bg-[#F5F7FB] max-lg:py-[60px] max-lg:font-medium dark:max-lg:bg-th-bg-alt"><IonImagesOutline size={48} className="max-lg:text-th-fg-muted" aria-hidden />Henüz fotoğraf eklenmemiş</p>}
            </section>}
          </div>

          {/* The calendar is on every width; below lg it closes the page after the tab panel. A guest who taps a slot
              logs in first and the chosen date and time wait in pendingSlot. */}
          <section className={cn(panel, 'order-7 md:col-span-2 lg:p-5 max-lg:rounded-[22px] max-lg:border-0 max-lg:shadow-[0_6px_16px_rgba(90,90,90,0.08)] dark:max-lg:border')}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base lg:text-lg font-display font-bold text-th-fg">Randevu Takvimi</h2>
                <div className="flex items-center gap-1 max-lg:gap-0">
                  <button
                    type="button"
                    aria-label="Önceki ay"
                    onClick={() => setCalendarDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                    className="p-1.5 rounded-lg hover:bg-th-overlay/10 text-th-fg-sub hover:text-th-fg max-lg:grid max-lg:size-11 max-lg:place-items-center max-lg:p-0"
                  >
                    <MciChevronLeft className="w-5 h-5" aria-hidden />
                  </button>
                  <span className="text-sm lg:text-base font-medium text-th-fg min-w-[84px] max-lg:text-[13px] max-lg:whitespace-nowrap lg:min-w-[110px] text-center">
                    {calendarDate.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    aria-label="Sonraki ay"
                    onClick={() => setCalendarDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                    className="p-1.5 rounded-lg hover:bg-th-overlay/10 text-th-fg-sub hover:text-th-fg max-lg:grid max-lg:size-11 max-lg:place-items-center max-lg:p-0"
                  >
                    <MciChevronRight className="w-5 h-5" aria-hidden />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-[16rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]">
              <div>
              {(() => {
                const year = calendarDate.getFullYear()
                const month = calendarDate.getMonth()
                const firstDay = new Date(year, month, 1).getDay()
                const startOffset = firstDay === 0 ? 6 : firstDay - 1
                const daysInMonth = new Date(year, month + 1, 0).getDate()
                const todayStr = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10)
                const days = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']

                return (
                  <div>
                    <div className="grid grid-cols-7 mb-1">
                      {days.map(d => (
                        <div key={d} className="text-center text-[10px] font-semibold text-th-fg-muted py-1">{d}</div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {Array.from({ length: startOffset }).map((_, i) => (
                        <div key={`e-${i}`} />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, i) => {
                        const day = i + 1
                        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                        const isBusy = !!busySlots[dateStr]
                        const isToday = dateStr === todayStr
                        const isPast = dateStr < todayStr
                        const isSelected = selectedCalDay === dateStr

                        return (
                          <button
                            key={day}
                            aria-label={dateStr}
                            onClick={() => !isPast && setSelectedCalDay(isSelected ? null : dateStr)}
                            disabled={isPast}
                            className={cn(
                              'relative aspect-square flex items-center justify-center text-xs lg:text-sm rounded-lg transition-all',
                              isPast && 'text-th-fg-muted/40 cursor-default',
                              !isPast && !isBusy && !isSelected && 'hover:bg-th-overlay/10 text-th-fg',
                              isBusy && !isPast && 'bg-red-500/10 text-red-400 hover:bg-red-500/20',
                              isToday && !isSelected && 'ring-1 ring-brand-500/50 font-bold text-brand-400 max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand',
                              isSelected && 'bg-brand-500/20 text-brand-400 ring-1 ring-brand-500/40 font-bold max-lg:text-[#8A6A00] dark:max-lg:text-mobile-brand',
                            )}
                          >
                            {day}
                            {isBusy && !isPast && (
                              <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-400" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
              <div className="mt-4 flex items-center gap-4 text-[11px] text-th-fg-muted">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-green-400/60" />Müsait
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-red-400/60" />Dolu
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm ring-1 ring-brand-500/50" />Bugün
                </div>
              </div>
              </div>
              <div>
              {!selectedCalDay && <p className="text-sm lg:text-base text-th-fg-sub">Müsait saatleri görmek için bir gün seçin.</p>}
              {selectedCalDay && (() => {
                const dateLabel = new Date(selectedCalDay + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })
                const busyRanges = busySlots[selectedCalDay] || []

                // Seçili günün çalışma saatlerini bul
                const selDate = new Date(selectedCalDay + 'T00:00:00')
                const selDayKey = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][selDate.getDay()]
                const daySchedule = attrs.is_open_24_7
                  ? { isOpen: true, open: '00:00', close: '24:00' }
                  : attrs.working_hours?.[selDayKey]

                const isClosed = !attrs.is_open_24_7 && (!daySchedule || daySchedule.closed || !daySchedule.isOpen)
                const slots = isClosed ? [] : grid(attrs, selectedCalDay, 30)
                const today = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10)
                const last = new Date(Date.now() + 3 * 3600000 + 30 * 86400000).toISOString().slice(0, 10)
                const outsideWindow = selectedCalDay < today || selectedCalDay > last

                return (
                  <div className="mt-4 pt-4 border-t border-th-border/10">
                    <p className="text-xs lg:text-sm font-semibold text-th-fg-sub mb-3 capitalize">{dateLabel}</p>
                    {isClosed ? (
                      <p className="text-xs lg:text-sm text-red-400">Bu gün servis kapalı.</p>
                    ) : scheduleState !== 'ready' || outsideWindow || !canBook || ornekIsletme ? (
                      <p role="status">{scheduleState === 'error' ? 'Kapalı saatler alınamadı. Lütfen yeniden deneyin.' :
                        scheduleState === 'loading' ? <Loader size="small" label="Saatler yükleniyor…" status={false} /> : outsideWindow ? 'Bu tarih randevu aralığı dışında.' : 'Bu işletme randevu kabul etmiyor.'}</p>
                    ) : slots.length === 0 ? (
                      <p className="text-xs lg:text-sm text-th-fg-muted">Bu tarihte müsait saat bulunmuyor.</p>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5">
                        {slots.map((slot, i) => {
                          const busy = isSlotBusy(slot, busyRanges)
                          const clickable = !busy && canBook && !ornekIsletme
                          const slotUrl = `/randevu?date=${selectedCalDay}&time=${slot}&serviceId=${params.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+washQuery
                          return (
                            <button
                              key={i}
                              disabled={!clickable}
                              onClick={() => {
                                if (!clickable) return
                                if (!currentUser) { pendingSlot.current = slotUrl; openLogin('slot'); return }
                                if (!bookingAccess.allow()) return
                                router.push(slotUrl)
                              }}
                              className={cn(
                                'text-center text-[11px] px-1.5 py-1 rounded-lg font-medium border transition-all',
                                busy
                                    ? 'bg-red-500/10 border-red-500/20 text-red-400 cursor-not-allowed'
                                    : 'bg-green-500/10 border-green-500/20 text-green-400 hover:bg-green-500/20 hover:border-green-500/40 cursor-pointer'
                              )}
                            >
                              {slot}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}
              </div>
              </div>
          </section>
        </div>

        <aside className="contents lg:flex lg:flex-col lg:gap-4 lg:sticky lg:top-6">
          {/* Mobile fabContainer: 20px side padding, two buttons 1 : 1.6, radius 16, 52px high, 20px icons. */}
          <section aria-label="Randevu" className="fixed inset-x-0 bottom-0 z-30 border-t border-mobile-line bg-white px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-lg:[body:has([data-panel-bar])_&]:pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(90,90,90,0.12)] dark:border-th-border/30 dark:bg-th-bg md:px-6 lg:static lg:z-auto lg:rounded-2xl lg:border lg:p-4 lg:shadow-[0_8px_24px_rgba(90,90,90,0.06)]">
            {blocked && (
              <div className="mb-3 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 lg:p-4 max-lg:items-center max-lg:gap-[9px] max-lg:rounded-[14px] max-lg:border-[#FDE68A] max-lg:bg-[#FFFBEB] max-lg:px-[11px] max-lg:py-2.5">
                <span className="grid size-[30px] shrink-0 place-items-center rounded-full bg-[#FEF3C7] text-[#B45309] lg:contents">{bookingInfo.state === 'not_accepting' ? <MciCalendarRemoveOutline className="size-4 shrink-0 text-amber-700" aria-hidden /> : <MciClockAlertOutline className="size-4 shrink-0 text-amber-700" aria-hidden />}</span>
                <div>
                  <p className="text-xs lg:text-base font-semibold text-th-fg max-lg:font-extrabold max-lg:text-[#92400E]">{bookingInfo.title}</p>
                  <p className="text-[11px] lg:text-sm text-th-fg-sub max-lg:font-medium max-lg:leading-[15px] max-lg:text-[#B45309]">{bookingInfo.message}</p>
                </div>
              </div>
            )}
            <div className={cn('grid items-center gap-3', selection ? 'grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-1' : 'grid-cols-[1fr_1.6fr]')}>
              {selection ? <div role="status" className="flex items-center justify-between gap-2">
                <p className="text-[13px] lg:text-sm text-th-fg-sub"><strong className="block text-sm font-semibold lg:font-bold lg:text-base text-th-fg">{total.count} hizmet seçildi</strong><IonTimeOutline size={14} className="mr-1 inline align-[-2px] lg:hidden" aria-hidden />{total.duration} dk</p>
                <p className="shrink-0 whitespace-nowrap text-right text-[10px] text-th-fg-sub">{total.best < total.price && <s className="block text-xs lg:text-sm">{formatMoney(total.price)}</s>}<strong className={cn('block text-xl leading-6 lg:text-base text-th-fg', total.best < total.price && 'max-lg:text-emerald-700 dark:max-lg:text-emerald-400')}>{formatMoney(total.best)}</strong>KDV Dahil</p>
              </div> : <button type="button" onClick={openQuestionModal} className="flex min-h-[52px] lg:min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl lg:rounded-xl border-[1.5px] lg:border border-mobile-brand px-2 lg:px-0 py-3 text-sm lg:text-base font-bold text-th-fg"><MciChatQuestionOutline className="w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0" aria-hidden />Soru Sor</button>}
              {canBook && !ornekIsletme ? (
              <BookingLink href={`/randevu?servis=${encodeURIComponent(attrs.name)}&serviceId=${service.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+washQuery} className="flex min-h-[52px] lg:min-h-12 items-center justify-center gap-1.5 whitespace-nowrap btn-gold px-4 py-3 rounded-2xl lg:rounded-xl text-[15px] lg:text-base font-extrabold lg:font-bold lg:px-2 max-lg:!rounded-2xl max-lg:!font-extrabold">{selection ? <>Devam Et<IonArrowForward className="w-[18px] h-[18px] lg:w-4 lg:h-4 lg:shrink-0" aria-hidden /></> : <><MciCalendarCheck className="w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0" aria-hidden />Randevu Oluştur</>}</BookingLink>
              ) : (
              <button type="button" disabled aria-disabled="true" title={!typeOpen && flags ? 'Bu hizmet şu anda açık değil.' : bookingInfo.message || undefined} className="flex min-h-[52px] lg:min-h-12 items-center justify-center gap-2 lg:gap-1.5 lg:px-2 py-3 rounded-2xl lg:rounded-xl font-bold text-sm lg:text-base lg:leading-tight bg-th-overlay/20 text-th-fg-muted cursor-not-allowed"><MciCalendarRemoveOutline className="w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0" aria-hidden />{ctaLabel}</button>
              )}
            </div>
          </section>

          {directions && <section className={cn(panel, bare, 'order-4 min-w-0 md:col-start-2 lg:order-none lg:p-5', overviewOnly)}>
            <h2 className={heading}>Konum</h2>
            <div className={cn('space-y-3 max-lg:space-y-0 max-lg:overflow-hidden', phoneCard)}>
            {route && <ServiceMap services={[place]} single/>}
            <div className="flex items-center gap-3 max-lg:gap-2.5 max-lg:p-3.5">
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl lg:contents', phoneTile)}><MciMapMarker size={18} className="shrink-0 lg:size-5 lg:text-th-fg" aria-hidden /></span>
              <p className="min-w-0 flex-1 break-words text-[13px] max-lg:font-bold lg:text-base text-th-fg">{locationText || 'Haritada göster'}</p>
              <a href={directions} target="_blank" rel="noopener noreferrer" aria-label="Yol tarifi al" className="inline-flex min-h-11 lg:min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-mobile-brand px-4 text-xs lg:text-sm font-bold text-mobile-ink lg:px-5 max-lg:relative max-lg:min-h-[34px] max-lg:gap-1 max-lg:bg-gradient-to-b max-lg:from-[#FFD32E] max-lg:to-[#FBC300] max-lg:px-3 max-lg:font-extrabold max-lg:text-[#5A5A5A] max-lg:after:absolute max-lg:after:-inset-y-[5px] max-lg:after:inset-x-0"><MciNavigationVariant size={14} aria-hidden />Yol tarifi</a>
            </div>
            </div>
          </section>}

          {hours.length > 0 && <section className={cn(panel, bare, 'order-5 min-w-0 md:order-1 md:col-start-2 md:row-span-2 lg:order-none lg:p-5', overviewOnly)}>
            <h2 className={heading}>Çalışma saatleri</h2>
            <dl className={cn('text-[13px] lg:text-base max-lg:p-4', phoneCard)}>
              {hours.map(day => <div key={day.key} className={cn('flex justify-between gap-2 rounded-lg px-2 py-1.5 max-lg:rounded-[10px] max-lg:px-2.5 max-lg:py-2', day.today ? 'bg-mobile-icon font-bold text-th-fg dark:bg-brand-500/15 max-lg:bg-[#FFF6D6] max-lg:font-extrabold dark:max-lg:bg-brand-500/15' : 'text-th-fg-sub max-lg:font-semibold')}>
                <dt>{day.label}{day.today && ' · Bugün'}</dt><dd className={cn(!day.today && day.text !== 'Tatil' && 'max-lg:font-bold max-lg:text-th-fg')}>{day.text}</dd>
              </div>)}
            </dl>
          </section>}
        </aside>
      </div>
    </PanelPage>

    {washCampaigns.length > 0 && (
      <ServiceDiscounts row={rows.find(row => row.key === discountKey)} onClose={() => setDiscountKey(undefined)} onBook={openCampaign}
        onLogin={() => {
          // The sheet is a modal dialog: it closes first, then the login window opens; the row reopens afterwards.
          pendingDiscount.current = discountKey
          setDiscountKey(undefined)
          openLogin('discounts')
        }} state={campaign => {
        const eligibility = isUserEligibleForCampaign(campaign, Number(params.id), userCampaignContext)
        const refused = campaignGate.refusal?.id === campaign.id ? campaignGate.refusal.reason : null
        const ctaEnabled = canBook && !ornekIsletme && eligibility.eligible && campaignGate.busy == null && !refused
        return { enabled: ctaEnabled, reason: eligibility.reason, login: !currentUser && campaign.campaignType === 'loyalty', busy: campaignGate.busy != null, refusal: refused }
      }}/>
    )}

    {/* Mobile service-detail.tsx question modal */}
    {showQuestionModal && (
      <Sheet title="Servise Soru Sor" subtitle={attrs.name} onClose={() => setShowQuestionModal(false)}>
        {/* modalServiceInfo: the photo beside the location below lg; the name is the sheet's subtitle */}
        <div className="flex items-center gap-3 max-lg:rounded-xl max-lg:bg-[#F5F7FB] max-lg:p-3 dark:max-lg:bg-th-bg-alt">
          {fullImageUrl && <span className="relative size-[50px] shrink-0 overflow-hidden rounded-xl lg:hidden"><Image src={fullImageUrl} alt="" fill sizes="50px" className="object-cover" /></span>}
          <p className="flex items-center gap-1.5 text-[13px] lg:text-base text-th-fg-sub"><MciMapMarker className="size-4 shrink-0" aria-hidden />{locationText || 'Konum bilgisi yok'}</p>
        </div>
        {questionSent ? (
          <div role="status" className="text-center py-4">
            <IonCheckmarkCircle className="w-10 h-10 text-emerald-600 mx-auto mb-3" aria-hidden />
          <p className="text-sm lg:text-base text-th-fg font-semibold">Sorunuz başarıyla gönderildi! 💬</p>
            <p className="text-xs lg:text-sm text-th-fg-sub mt-1">Yanıtı <Link href="/profilim/sorular" className="underline">Soru &amp; Cevaplarım</Link> sayfasından takip edebilirsiniz.</p>
          </div>
        ) : (
          <form onSubmit={handleAskQuestion} className="space-y-3">
          {/* mobile service-detail.tsx:2034-2037: a visible "Sorunuz" label above the field */}
          <label htmlFor="th-soru" className="block text-[15px] max-lg:font-semibold lg:text-base font-medium text-th-fg">Sorunuz</label>
          <textarea autoFocus id="th-soru" aria-label="Sorunuz" value={questionText} onChange={e => setQuestionText(e.target.value)} rows={6} placeholder="Sorunuzu buraya yazın..." disabled={questionBusy}
              className="w-full resize-none rounded-xl border border-th-border/20 bg-th-bg-alt px-4 py-3 text-base text-th-fg placeholder:text-th-fg-muted disabled:opacity-60 max-lg:bg-[#F5F7FB] max-lg:p-4 dark:max-lg:bg-th-bg-alt" />
            {questionError && <p role="alert" className="text-sm lg:text-base text-red-700 dark:text-red-400">{questionError}</p>}
            <button type="submit" disabled={questionBusy || !questionText.trim()} className="w-full btn-gold py-3 rounded-xl font-bold text-sm lg:text-base flex items-center justify-center gap-2 disabled:opacity-60 max-lg:min-h-[52px] max-lg:!rounded-[14px] max-lg:text-base max-lg:!font-bold">
            {/* mobile :2063-2069: a spinner alone while sending, the send icon with "Gönder" otherwise */}
            {questionBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <><IonSend className="w-5 h-5 lg:w-4 lg:h-4" aria-hidden />Gönder</>}
            </button>
          </form>
        )}
      </Sheet>
    )}
    </>
  )
}
