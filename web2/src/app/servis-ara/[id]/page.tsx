'use client'
import { BookingLink, useBookingAccess } from '@/components/service-search/BookingAccess'
import ReportReview from '@/components/ReportReview'
import { grid } from '@/lib/wash'
import { api, token } from '@/lib/mobil'
import {
  buildUserCampaignContext, campaignsForService, galleryUrls, getServiceBookingInfo, isUserEligibleForCampaign,
  ornekIsletmeMi, ORNEK_ISLETME_ACIKLAMA, type CampaignPayload, type UserCampaignContext,
} from '@/lib/serviceAvailability'
import Link from 'next/link'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import ServiceMap from '@/components/service-search/ServiceMap'
import ServiceChoices from '@/components/service-search/ServiceChoices'
import ServiceCampaigns from '@/components/service-search/ServiceCampaigns'
import { drivingLink } from '@/lib/roadDistance'
import { offersWashKey } from '@/lib/discovery'
import Image from 'next/image'
import { ArrowLeft, Star, MapPin, Phone, Calendar, Clock, Shield, Truck, CheckCircle, ExternalLink, Share2, Mail, Tag, Wrench, ChevronLeft, ChevronRight, Heart, X, Eye, EyeOff, User, Lock, MessageCircle, Info, Camera, CalendarX, Send } from 'lucide-react'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'

export default function ServiceDetailPage() {
  const bookingAccess = useBookingAccess()
  const params = useParams()
  const wanted = useSearchParams().get('hizmet')
  const [draftServices, setDraftServices] = useState<{source:string; keys:string[]}>()
  const router = useRouter()
  const [service, setService] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'services' | 'reviews' | 'amenities' | 'about'>('services')
  const [aiSummary, setAiSummary] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [reviews, setReviews] = useState<any[]>([])
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [scheduleState, setScheduleState] = useState<'loading'|'ready'|'error'>('loading')
  const [busySlots, setBusySlots] = useState<Record<string, string[]>>({})
  const [calendarDate, setCalendarDate] = useState(new Date())
  const [selectedCalDay, setSelectedCalDay] = useState<string | null>(null)
  const [showLoginModal, setShowLoginModal] = useState(false)
  const [loginForm, setLoginForm] = useState({ username: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)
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
  const [loginIntent, setLoginIntent] = useState<'favorite' | 'question'>('favorite')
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
  }, [params.id, currentUser?.jwt])

  useEffect(() => {
    let active = true
    setScheduleState('loading')
    setBusySlots({})
    setSelectedCalDay(null)
    const fetchService = async () => {
      try {
        const response = await fetch(`/api/services/${params.id}`)
        const data = await response.json()
        if (data.success) {
          if (!active) return
          setService(data.data)
          fetchAiSummary(data.data)
          fetchAppointments()
        }
      } catch (error) {
        console.error('Servis yüklenemedi:', error)
      } finally {
        setLoading(false)
      }
    }

    const fetchAiSummary = async (serviceData: any) => {
      const attrs = serviceData.attributes || serviceData
      setAiLoading(true)
      try {
        const res = await fetch('/api/services/summary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceId: serviceData.id,
            name: attrs.name,
            rating: attrs.rating,
            reviewCount: attrs.reviewCount,
            categories: attrs.categories || [],
            location: attrs.location || '',
            features: {
              has_waiting_room: attrs.has_waiting_room,
              has_tea_coffee: attrs.has_tea_coffee,
              has_wifi: attrs.has_wifi,
              has_tv: attrs.has_tv,
              has_ac: attrs.has_ac,
              has_toilet: attrs.has_toilet,
              has_parking: attrs.has_parking,
              accepts_online_payment: attrs.accepts_online_payment,
              accepts_credit_card: attrs.accepts_credit_card,
              has_valet_service: attrs.has_valet_service,
              accepts_walk_in: attrs.accepts_walk_in,
            },
            discounts: attrs.discounts || [],
            workingHours: attrs.working_hours,
            is24_7: attrs.is_open_24_7,
            car_wash_pricing: attrs.car_wash_pricing || null,
          }),
        })
        const data = await res.json()
        if (data.success) setAiSummary(data.summary)
      } catch {
        // sessizce geç
      } finally {
        setAiLoading(false)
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
  }, [params.id])

  // Mobile service-detail.tsx: /wash-home-campaigns/grouped filtered to this business (client side).
  useEffect(() => {
    if (!params.id) return
    let active = true
    api('wash-home-campaigns/grouped')
      .then(res => { if (active) setWashCampaigns(campaignsForService(res?.data ?? res, Number(params.id))) })
      .catch(() => {})
    return () => { active = false }
  }, [params.id])

  // Mobile CarWashHome.fetchUserCampaignContext: guest → null, else my-all-service-stats.
  useEffect(() => {
    if (!currentUser?.jwt) { setUserCampaignContext(null); return }
    let active = true
    api('service-user-wash-counts/my-all-service-stats', 'GET', undefined, currentUser.jwt)
      .then(res => { if (active) setUserCampaignContext(buildUserCampaignContext(res)) })
      .catch(() => { if (active) setUserCampaignContext(null) })
    return () => { active = false }
  }, [currentUser?.jwt])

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
      setShowLoginModal(false)
      setLoginLoading(false)
      setLoginForm({username:'',password:''})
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

  async function writeFavorite(jwt: string, removeId: number | null) {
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
      favoriteNotice(data.message)
      window.dispatchEvent(new Event('th-favorites'))
    } catch (err) {
      if (current()) {
        setFavoriteUnknown(true)
        favoriteNotice(err instanceof Error ? err.message : 'Favori işlemi tamamlanamadı.')
      }
    } finally {
      if (current()) {
        writing.current = false
        setFavoriteLoading(false)
      }
    }
  }

  function handleFavoriteClick() {
    if (!currentUser) {
      setLoginIntent('favorite')
      setShowLoginModal(true)
      return
    }
    if (favoriteUnknown) return retryFavorite(n=>n+1)
    if (!favoriteLoading) void writeFavorite(currentUser.jwt, favoriteId)
  }

  function openQuestionModal() {
    if (!currentUser) {
      setLoginIntent('question')
      setShowLoginModal(true)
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
        setLoginIntent('question')
        setShowLoginModal(true)
        return
      }
      const e = err as Error & { code?: string }
      setQuestionError(e.code === 'UYGUNSUZ_IFADE' ? e.message : e.message || 'Soru gönderilemedi')
    } finally {
      if (currentUser.jwt === token()) setQuestionBusy(false)
    }
  }

  async function openCampaign(campaign: CampaignPayload) {
    if (!bookingAccess.allow()) return
    await api(`wash-home-campaigns/${campaign.id}/click`, 'POST', {}, currentUser?.jwt || '').catch(() => {})
    router.push(`/randevu?serviceId=${params.id}&campaign=${campaign.id}`)
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    const version = favoriteVersion.current
    setLoginLoading(true)
    setLoginError(null)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginForm.username, password: loginForm.password }),
      })
      const data = await res.json()
      if (version !== favoriteVersion.current || token()) return
      if (!data.success) {
        setLoginError(data.error || 'Giriş başarısız')
        setLoginLoading(false)
        return
      }
      // Oturumu kaydet
      const user = { id: data.user.id, username: data.user.username, jwt: data.jwt }
      localStorage.setItem('th_user', JSON.stringify(user))
      window.dispatchEvent(new Event('th-auth'))
      setCurrentUser(user)
      setShowLoginModal(false)
      setLoginForm({ username: '', password: '' })
      if (loginIntent === 'question') {
        setLoginLoading(false)
        setQuestionError(null)
        setQuestionSent(false)
        setShowQuestionModal(true)
        return
      }
      await writeFavorite(user.jwt, null)
    } catch {
      setLoginError('Bağlantı hatası')
    }
    setLoginLoading(false)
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

  if (loading) return <div className="min-h-screen pt-24 flex items-center justify-center"><div className="w-10 h-10 text-brand-500 animate-spin" /></div>
  if (!service) return <div className="min-h-screen pt-24 pb-16"><section className="section-container"><div className="glass-card p-12 text-center"><h1 className="text-2xl font-display font-bold text-th-fg mb-4">Servis Bulunamadı</h1><button onClick={() => router.back()} className="btn-gold px-6 py-3"><ArrowLeft className="w-4 h-4 mr-2" />Geri Dön</button></div></section></div>

  const attrs = service.attributes || service
  const serviceSource = service.id + '/' + (wanted || '')
  const choices = draftServices?.source === serviceSource ? draftServices.keys :
    wanted && offersWashKey(attrs.car_wash_pricing,wanted) ? [wanted] : []
  const washQuery = choices.length ? '&hizmet='+encodeURIComponent(choices.join(',')) : ''
  const place = {id:service.id,name:String(attrs.name || 'Servis'),latitude:Number(attrs.latitude),longitude:Number(attrs.longitude)}
  const route = drivingLink(place)
  const imageUrl = getImageUrl(attrs.ProfilePicture) || getImageUrl(attrs.pic) || getImageUrl(attrs.image)
  const IMAGE_BASE = 'https://api.tamirhanem.com'
  const fullImageUrl = imageUrl && (imageUrl.startsWith('http') ? imageUrl : IMAGE_BASE + imageUrl)
  // Mobile utils/serviceAvailability.ts: only available === false or missing hours block booking.
  const bookingInfo = getServiceBookingInfo(attrs)
  const ornekIsletme = ornekIsletmeMi(attrs)
  const canBook = bookingInfo.bookable
  const galleryPhotos = galleryUrls(attrs.gallery || attrs.Gallery, IMAGE_BASE)

  // working_hours yapısı: { monday: {isOpen, open, close}, tuesday: ... }
  // Türkçe gün adlarından İngilizce anahtarlara eşleme
  const DAY_MAP: Record<string, string> = {
    pazartesi: 'monday', salı: 'tuesday', çarşamba: 'wednesday',
    perşembe: 'thursday', cuma: 'friday', cumartesi: 'saturday', pazar: 'sunday',
  }
  const DAY_TR: Record<string, string> = {
    monday: 'Pazartesi', tuesday: 'Salı', wednesday: 'Çarşamba',
    thursday: 'Perşembe', friday: 'Cuma', saturday: 'Cumartesi', sunday: 'Pazar',
  }

  const openStatus = (() => {
    if (attrs.is_open_24_7) return { isOpen: true, nextTime: null, closingTime: null }
    const wh = attrs.working_hours
    if (!wh || typeof wh !== 'object') return { isOpen: null, nextTime: null, closingTime: null }
    const now = new Date()
    const trDay = now.toLocaleDateString('tr-TR', { weekday: 'long' }).toLowerCase()
    const dayKey = DAY_MAP[trDay]
    const daySchedule = dayKey ? wh[dayKey] : null
    if (!daySchedule || daySchedule.closed || !daySchedule.isOpen) return { isOpen: false, nextTime: 'Yarın', closingTime: null }
    const currentTime = now.getHours() * 60 + now.getMinutes()
    const [oh, om] = (daySchedule.open || '00:00').split(':').map(Number)
    const [ch, cm] = (daySchedule.close || '23:59').split(':').map(Number)
    const openMin = oh * 60 + om
    const closeMin = ch * 60 + cm
    const isOpen = currentTime >= openMin && currentTime <= closeMin
    return { isOpen, nextTime: isOpen ? null : 'Yarın', closingTime: isOpen ? daySchedule.close : null }
  })()

  return (
    <>
    <div className="min-h-screen pt-24 pb-16">
      <section className="section-container mb-6">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-th-overlay/5 border border-th-border/10 text-sm text-th-fg-sub">
          <a href="/oto-yikama" className="hover:text-brand-500">Anasayfa</a>
          <span>/</span>
          <Link href="/servis-ara" className="hover:text-brand-500">Servisler</Link>
          <span>/</span>
          <span className="text-th-fg font-medium">{attrs.name}</span>
        </div>
      </section>

      <div className="section-container grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <AnimatedSection>
            <div className="glass-card overflow-hidden">
              <div className="relative h-64 md:h-80 bg-th-bg-alt">
                {fullImageUrl ? <Image src={fullImageUrl} alt={attrs.name} fill className="object-cover" priority /> : <div className="h-full flex items-center justify-center"><Truck className="w-24 h-24 text-th-fg-muted" /></div>}
                {ornekIsletme && (
                  <span className="absolute top-4 left-4 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FFF8E1]/95 text-[#8A6A00] border border-[#8A6A00]/35">
                    <Info className="w-3 h-3" />Örnek İşletme
                  </span>
                )}
                {openStatus.isOpen !== null && (
                  <div className="absolute top-4 right-4">
                    <span className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md border', openStatus.isOpen ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-th-overlay/30 text-th-fg-sub border-th-border/30')}>
                      <div className={cn('w-2 h-2 rounded-full', openStatus.isOpen ? 'bg-green-400 animate-pulse' : 'bg-th-fg-muted')} />
                      {openStatus.isOpen ? 'Şu an açık' : 'Şu an mesai dışı'}
                    </span>
                  </div>
                )}
                {!canBook && bookingInfo.coverBadge && (
                  <div className="absolute inset-0 bg-black/35 flex items-end justify-center pb-4 pointer-events-none">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-black/60 text-white">
                      {bookingInfo.state === 'not_accepting' ? <CalendarX className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                      {bookingInfo.coverBadge}
                    </span>
                  </div>
                )}
              </div>
              <div className="p-6 md:p-8">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <h1 className="text-2xl md:text-3xl font-display font-bold text-th-fg mb-2">{attrs.name}</h1>
                    <div className="flex items-center gap-3 flex-wrap">
                      {attrs.rating && <div className="flex items-center gap-1"><Star className="w-4 h-4 text-brand-500 fill-brand-500" /><span className="font-bold text-th-fg">{attrs.rating.toFixed(1)}</span><span className="text-th-fg-sub text-sm">({attrs.reviewCount || 0})</span></div>}
                      {attrs.verified && <div className="flex items-center gap-1 text-green-400 text-sm"><CheckCircle className="w-4 h-4 fill-green-400/20" />Doğrulanmış</div>}
                    </div>
                  </div>
                  <button type="button" aria-label="Paylaş" onClick={() => void shareService()} className="p-2 rounded-lg hover:bg-th-overlay/10"><Share2 className="w-5 h-5 text-th-fg-sub" /></button>
                </div>
                <div className="mb-6">
                  {aiLoading ? (
                    <div className="space-y-2">
                      <div className="h-4 bg-th-overlay/10 rounded animate-pulse w-full" />
                      <div className="h-4 bg-th-overlay/10 rounded animate-pulse w-5/6" />
                      <div className="h-4 bg-th-overlay/10 rounded animate-pulse w-4/6" />
                    </div>
                  ) : aiSummary ? (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <span className="text-[10px] font-bold text-brand-400/70 uppercase tracking-wider px-2 py-0.5 bg-brand-500/10 rounded-full">AI Analizi</span>
                      </div>
                      <p className="text-th-fg-sub text-sm leading-relaxed">{aiSummary}</p>
                    </div>
                  ) : (
                    <p className="text-th-fg-sub">{attrs.description || 'Açıklama yok.'}</p>
                  )}
                </div>
                {ornekIsletme && (
                  <div className="flex items-start gap-2 mb-4 p-3 rounded-xl bg-[#FFF8E1]/90 border border-[#8A6A00]/25 text-[#8A6A00] text-xs">
                    <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{ORNEK_ISLETME_ACIKLAMA}</span>
                  </div>
                )}
                {!canBook && bookingInfo.message && (
                  <div className="flex items-start gap-3 mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                    {bookingInfo.state === 'not_accepting' ? <CalendarX className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" /> : <Clock className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />}
                    <div>
                      <p className="text-sm font-semibold text-th-fg">{bookingInfo.title}</p>
                      <p className="text-xs text-th-fg-sub">{bookingInfo.message}</p>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {canBook && !ornekIsletme ? (
                    <BookingLink href={`/randevu?servis=${encodeURIComponent(attrs.name)}&serviceId=${service.id}`+washQuery} className="flex items-center justify-center gap-2 btn-gold px-2 py-3 rounded-xl font-bold text-sm"><Calendar className="w-4 h-4" />Randevu Al</BookingLink>
                  ) : (
                    <button type="button" disabled aria-disabled="true" title={bookingInfo.message || undefined} className="flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm bg-th-overlay/20 text-th-fg-muted cursor-not-allowed"><CalendarX className="w-4 h-4" />{ornekIsletme ? 'Örnek İşletme' : bookingInfo.shortLabel}</button>
                  )}
                  <button type="button" onClick={openQuestionModal} className="flex items-center justify-center gap-2 border border-th-border/20 py-3 rounded-xl font-medium text-sm hover:border-brand-500/30 hover:text-brand-500"><MessageCircle className="w-4 h-4" />Soru Sor</button>
                  <ServiceCampaigns key={service.id+'-'+(currentUser?.id ?? 'guest')} id={service.id} name={attrs.name} jwt={currentUser?.jwt}/>
                  <a href={`/teklif-al?servis_id=${service.id}&servis_adi=${encodeURIComponent(attrs.name || '')}`} className="flex items-center justify-center gap-2 border border-th-border/20 py-3 rounded-xl font-medium text-sm hover:border-brand-500/30 hover:text-brand-500"><Tag className="w-4 h-4" />Teklif Al</a>
                  <button
                    onClick={handleFavoriteClick}
                    disabled={favoriteLoading}
                    className={cn(
                      'flex items-center justify-center gap-2 border py-3 rounded-xl font-medium text-sm transition-colors',
                      isFavorited
                        ? 'border-red-500/40 bg-red-500/10 text-red-400 hover:border-red-500/60 hover:bg-red-500/20'
                        : 'border-th-border/20 hover:border-red-500/30 hover:text-red-400',
                      favoriteLoading && 'opacity-60 cursor-wait'
                    )}
                  >
                    <Heart className={cn('w-4 h-4', isFavorited && 'fill-red-400')} />
                    {favoriteUnknown ? 'Favoriyi tekrar kontrol et' : isFavorited ? 'Favorilerde' : 'Favorilere Ekle'}
                  </button>
                  <button type="button" onClick={() => void shareService()} className="flex items-center justify-center gap-2 border border-th-border/20 py-3 rounded-xl font-medium text-sm hover:border-brand-500/30 hover:text-brand-500"><Share2 className="w-4 h-4" />Paylaş</button>
                </div>
                {favoriteMessage && <p role="status" className="text-sm text-th-fg-sub">{favoriteMessage}</p>}
                {shareNote && <p role="status" className="text-sm text-th-fg-sub">{shareNote}</p>}
              </div>
            </div>
          </AnimatedSection>

          {washCampaigns.length > 0 && (
            <AnimatedSection delay={0.1}>
              <div className="glass-card overflow-hidden">
                <div className="px-5 pt-4 pb-2">
                  <div className="flex items-center gap-2 mb-0.5">
                    <div className="flex items-center gap-1.5 bg-brand-500/10 border border-brand-500/20 rounded-full px-2.5 py-0.5">
                      <Tag className="w-3 h-3 text-brand-400" />
                      <span className="text-[11px] font-bold text-brand-400 uppercase tracking-wider">Aktif Kampanyalar</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-th-fg-muted mt-1">tamirhanem.com üyelerine özel geçerli kampanya fiyatlarıdır.</p>
                </div>
                <div className="flex gap-3 px-5 pb-5 pt-3 overflow-x-auto scrollbar-hide snap-x snap-mandatory">
                  {washCampaigns.map((c) => {
                    const eligibility = isUserEligibleForCampaign(c, Number(params.id), userCampaignContext)
                    const endDate = c.endDate ? new Date(c.endDate) : null
                    const ctaEnabled = canBook && !ornekIsletme && eligibility.eligible
                    return (
                      <div key={c.id} className="relative flex-shrink-0 snap-start w-60 rounded-xl overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-br from-brand-500/15 via-brand-600/10 to-transparent" />
                        <div className="absolute inset-0 border border-brand-500/25 rounded-xl" />
                        <div className="absolute -right-4 -top-4 w-16 h-16 rounded-full bg-brand-500/10" />
                        <div className="relative p-4">
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="min-w-0">
                              <p className="font-bold text-th-fg text-xs leading-tight truncate">{c.title}</p>
                              {c.description && <p className="text-[11px] text-th-fg-sub mt-0.5 line-clamp-2">{c.description}</p>}
                            </div>
                            {c.discountValue > 0 && (
                              <div className="flex-shrink-0 flex flex-col items-center justify-center w-11 h-11 rounded-xl bg-brand-500/20 border border-brand-500/30">
                                <span className="text-sm font-black text-brand-400 leading-none">
                                  {c.discountType === 'percentage' ? `%${c.discountValue}` : `${c.discountValue}₺`}
                                </span>
                                <span className="text-[8px] text-brand-400/70 font-medium uppercase">indirim</span>
                              </div>
                            )}
                          </div>
                          <div className="border-t border-dashed border-brand-500/20 my-2" />
                          {!eligibility.eligible && eligibility.reason && (
                            <p className="flex items-center gap-1 text-[11px] text-amber-400 mb-2"><Lock className="w-3 h-3 flex-shrink-0" />{eligibility.reason}</p>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={!ctaEnabled}
                              onClick={() => openCampaign(c)}
                              className={cn('inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold', ctaEnabled ? 'btn-gold' : 'bg-th-overlay/20 text-th-fg-muted cursor-not-allowed')}
                            >
                              <Calendar className="w-3 h-3" />Randevu Al
                            </button>
                            {endDate && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-th-overlay/10 text-th-fg-muted">
                                {endDate.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}&apos;e kadar
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </AnimatedSection>
          )}

          {attrs.car_wash_pricing && canBook && !ornekIsletme &&
            <ServiceChoices key={serviceSource} id={service.id} choices={choices} pricing={attrs.car_wash_pricing}
              onChange={keys=>setDraftServices({source:serviceSource,keys})}
              campaigns={washCampaigns} context={userCampaignContext} onCampaign={openCampaign}/>}
          {attrs.car_wash_pricing && (() => {
            const SERVICE_LABELS: Record<string, string> = {
              dis_yikama: 'Dış Yıkama', ic_temizlik: 'İç Temizlik',
              ic_dis_yikama: 'İç+Dış Yıkama', motor_yikama: 'Motor Yıkama',
              pasta_cila: 'Pasta & Cila', detayli_temizlik: 'Detaylı Temizlik',
              seramik_kaplama: 'Seramik Kaplama', koltuk_yikama: 'Koltuk Yıkama',
              tavan_doseme: 'Tavan Döşeme', jant_temizligi: 'Jant Temizliği',
              far_parlatma: 'Far Parlatma',
            }
            const VEHICLE_LABELS: Record<string, string> = {
              otomobil: 'Otomobil', suv: 'SUV', minibus: 'Minibüs', pickup: 'Pickup',
            }
            const pricing = attrs.car_wash_pricing
            const serviceKeys = Object.keys(pricing)
            const vehicleKeys = ['otomobil', 'suv', 'minibus', 'pickup'].filter(v =>
              serviceKeys.some(s => pricing[s]?.[v]?.active)
            )
            return (
              <AnimatedSection delay={0.12}>
                <div className="glass-card overflow-hidden">
                  <div className="px-6 pt-5 pb-3 flex items-center gap-2">
                    <span className="text-base font-display font-bold text-th-fg">Fiyat Listesi</span>
                    <span className="text-xs text-th-fg-muted">(KDV dahil)</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-th-border/10">
                          <th className="text-left px-6 py-2.5 text-xs font-semibold text-th-fg-muted">Hizmet</th>
                          {vehicleKeys.map(v => (
                            <th key={v} className="text-center px-4 py-2.5 text-xs font-semibold text-th-fg-muted whitespace-nowrap">
                              {VEHICLE_LABELS[v] || v}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-th-border/5">
                        {serviceKeys.filter(sk => vehicleKeys.some(v => pricing[sk]?.[v]?.active)).map((sk, idx) => (
                          <tr key={sk} className={idx % 2 === 0 ? '' : 'bg-th-overlay/[0.02]'}>
                            <td className="px-6 py-3 text-th-fg font-medium whitespace-nowrap">
                              {SERVICE_LABELS[sk] || sk}
                            </td>
                            {vehicleKeys.map(v => {
                              const slot = pricing[sk]?.[v]
                              return (
                                <td key={v} className="px-4 py-3 text-center">
                                  {slot?.active ? (
                                    <span className="font-semibold text-brand-400">{slot.price}₺</span>
                                  ) : (
                                    <span className="text-th-fg-muted/30">—</span>
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="px-6 py-3 text-[11px] text-th-fg-muted border-t border-th-border/5">
                    Fiyatlar bilgi amaçlıdır, servis tarafından değiştirilebilir.
                  </p>
                </div>
              </AnimatedSection>
            )
          })()}

          {galleryPhotos.length > 0 && (
            <AnimatedSection delay={0.13}>
              <div className="glass-card overflow-hidden">
                <div className="px-6 pt-5 pb-3 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-brand-500" />
                  <span className="text-base font-display font-bold text-th-fg">Fotoğraflar</span>
                  <span className="text-xs text-th-fg-muted">({galleryPhotos.length})</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 px-6 pb-6">
                  {galleryPhotos.map((url, idx) => (
                    <a key={url + idx} href={url} target="_blank" rel="noopener noreferrer" className="relative aspect-[4/3] rounded-xl overflow-hidden bg-th-bg-alt border border-th-border/10">
                      <Image src={url} alt={`${attrs.name} fotoğraf ${idx + 1}`} fill sizes="(max-width: 640px) 50vw, 33vw" className="object-cover hover:scale-105 transition-transform" />
                    </a>
                  ))}
                </div>
              </div>
            </AnimatedSection>
          )}

          <AnimatedSection delay={0.15}>
            <div className="glass-card">
              <div className="flex border-b border-th-border/10">
                {(['services', 'amenities', 'reviews', 'about'] as const).map((tab) => (
                  <button key={tab} onClick={() => setActiveTab(tab)} className={cn('flex-1 py-4 text-xs font-medium transition-colors border-b-2', activeTab === tab ? 'border-brand-500 text-brand-500' : 'border-transparent text-th-fg-sub hover:text-th-fg')}>
                    {tab === 'services' ? 'Hizmetler' : tab === 'amenities' ? 'İmkanlar' : tab === 'reviews' ? 'Yorumlar' : 'Hakkında'}
                  </button>
                ))}
              </div>
              <div className="p-6">
                {activeTab === 'services' && (
                  <div>
                    {attrs.categories?.length > 0 ? (
                      <div className="divide-y divide-th-border/10">
                        {attrs.categories.map((cat: any, idx: number) => {
                          const name = cat.name || cat.attributes?.name || 'Hizmet'
                          return (
                            <div key={idx} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                              <Wrench className="w-3.5 h-3.5 text-brand-500/60 flex-shrink-0" />
                              <span className="text-sm text-th-fg">{name}</span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-th-fg-sub text-sm">Hizmet bilgisi yok.</p>
                    )}
                  </div>
                )}
                {activeTab === 'reviews' && (
                  <div>
                    {reviewsLoading ? (
                      <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="space-y-2">
                            <div className="h-3 bg-th-overlay/10 rounded animate-pulse w-1/4" />
                            <div className="h-4 bg-th-overlay/10 rounded animate-pulse w-full" />
                            <div className="h-4 bg-th-overlay/10 rounded animate-pulse w-3/4" />
                          </div>
                        ))}
                      </div>
                    ) : reviewError ? <p role="alert">Yorumlar yüklenemedi.</p> : reviews.length > 0 ? (
                      <div className="divide-y divide-th-border/10">
                        {reviews.map((review) => (
                          <div key={review.id} className="py-4 first:pt-0 last:pb-0">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-xs font-bold text-brand-400">
                                  {(review.user?.username || 'K')[0].toUpperCase()}
                                </div>
                                <span className="text-sm font-medium text-th-fg">{review.user?.username || 'Kullanıcı'}</span>
                              </div>
                              {review.value && (
                                <div className="flex items-center gap-1">
                                  {Array.from({ length: 5 }).map((_, i) => (
                                    <Star key={i} className={cn('w-3.5 h-3.5', i < review.value ? 'text-brand-500 fill-brand-500' : 'text-th-fg-muted')} />
                                  ))}
                                </div>
                              )}
                            </div>
                            <p className="text-sm text-th-fg-sub leading-relaxed ml-10">{review.comment}</p>{currentUser && currentUser.id !== review.user?.id && <ReportReview id={review.id} userId={review.user?.id ?? null} userName={review.user?.username} onBlocked={(userId) => setReviews(rows => rows.filter(r => Number(r.user?.id) !== Number(userId)))} />}
                            {review.createdAt && (
                              <p className="text-[11px] text-th-fg-muted mt-1.5 ml-10">
                                {new Date(review.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-th-fg-sub text-sm">Henüz yorum yok.</p>
                    )}
                  </div>
                )}
                {activeTab === 'amenities' && (() => {
                  const AMENITIES = [
                    { key: 'has_waiting_room', label: 'Bekleme Salonu', icon: '🪑' },
                    { key: 'has_tea_coffee',   label: 'Çay / Kahve',   icon: '☕' },
                    { key: 'has_wifi',         label: 'Ücretsiz WiFi', icon: '📶' },
                    { key: 'has_tv',           label: 'TV',            icon: '📺' },
                    { key: 'has_ac',           label: 'Klima',         icon: '❄️' },
                    { key: 'has_toilet',       label: 'Tuvalet',       icon: '🚻' },
                    { key: 'has_parking',      label: 'Otopark',       icon: '🅿️' },
                    { key: 'accepts_online_payment', label: 'Online Ödeme', icon: '💳' },
                    { key: 'accepts_credit_card',    label: 'Kredi Kartı',  icon: '💰' },
                    { key: 'has_valet_service',      label: 'Vale Hizmeti', icon: '🚗' },
                    { key: 'accepts_walk_in',        label: 'Randevusuz Kabul', icon: '🚶' },
                  ]
                  const active   = AMENITIES.filter(a => attrs[a.key])
                  const inactive = AMENITIES.filter(a => !attrs[a.key])
                  return (
                    <div>
                      {active.length === 0 && inactive.length === 0 ? (
                        <p className="text-th-fg-sub text-sm">İmkan bilgisi henüz eklenmemiş.</p>
                      ) : (
                        <div className="space-y-4">
                          {active.length > 0 && (
                            <div>
                              <p className="text-xs font-semibold text-th-fg-muted uppercase tracking-wider mb-2">Mevcut</p>
                              <div className="divide-y divide-th-border/10">
                                {active.map(a => (
                                  <div key={a.key} className="flex items-center gap-3 py-2.5 first:pt-0">
                                    <span className="text-base w-6 text-center">{a.icon}</span>
                                    <span className="text-sm text-th-fg">{a.label}</span>
                                    <CheckCircle className="w-4 h-4 text-green-400 ml-auto flex-shrink-0" />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {inactive.length > 0 && (
                            <div>
                              <p className="text-xs font-semibold text-th-fg-muted uppercase tracking-wider mb-2">Mevcut Değil</p>
                              <div className="divide-y divide-th-border/5">
                                {inactive.map(a => (
                                  <div key={a.key} className="flex items-center gap-3 py-2.5 first:pt-0 opacity-40">
                                    <span className="text-base w-6 text-center">{a.icon}</span>
                                    <span className="text-sm text-th-fg-sub">{a.label}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()}
                {activeTab === 'about' && <div><h3 className="text-lg font-display font-bold text-th-fg mb-4">Hakkında</h3><p className="text-th-fg-sub text-sm leading-relaxed">{attrs.description || 'Bilgi yok.'}</p></div>}
              </div>
            </div>
          </AnimatedSection>
        </div>

        <div className="space-y-6">
          <AnimatedSection delay={0.2}>
            <div className="glass-card p-6">
              <h3 className="text-lg font-display font-bold text-th-fg mb-4">İletişim</h3>
              {route && <ServiceMap services={[place]} single/>}
              <div className="space-y-4">
                {attrs.phone && <div className="flex items-start gap-3"><div className="bg-green-500/10 p-2 rounded-lg"><Phone className="w-5 h-5 text-green-400" /></div><div><span className="text-xs text-th-fg-sub block">Telefon</span><a href={`tel:${attrs.phone}`} className="text-th-fg font-medium hover:text-brand-500">{attrs.phone}</a></div></div>}
                <div className="flex items-start gap-3"><div className="bg-brand-500/10 p-2 rounded-lg"><MapPin className="w-5 h-5 text-brand-500" /></div><div><span className="text-xs text-th-fg-sub block">Konum</span><p className="text-th-fg text-sm">{attrs.address || attrs.location || 'Bilinmiyor'}</p>{attrs.latitude && attrs.longitude && <a href={`https://www.google.com/maps?q=${attrs.latitude},${attrs.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-400 text-xs hover:text-brand-300 mt-1">Haritada Göster<ExternalLink className="w-3 h-3" /></a>}</div></div>
              </div>
            </div>
          </AnimatedSection>

          <AnimatedSection delay={0.3}>
            <div className="glass-card p-6">
              <h3 className="text-lg font-display font-bold text-th-fg mb-4">Çalışma Saatleri</h3>
              {attrs.is_open_24_7 ? (
                <div className="flex items-center gap-2 text-green-400 text-sm font-medium">
                  <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  7/24 Açık
                </div>
              ) : attrs.working_hours ? (
                <div className="space-y-2 text-sm">
                  {(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] as const).map((dayKey) => {
                    const schedule = attrs.working_hours[dayKey]
                    const isClosed = !schedule || schedule.closed || !schedule.isOpen
                    const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long' }).toLowerCase()
                    const isToday = DAY_MAP[today] === dayKey
                    return (
                      <div key={dayKey} className={cn('flex justify-between py-1.5 border-b border-th-border/5 last:border-0', isToday && 'bg-brand-500/5 rounded px-2 -mx-2')}>
                        <span className={cn('text-th-fg', isToday && 'font-semibold text-brand-400')}>{DAY_TR[dayKey]}</span>
                        <span className={cn('font-medium', isClosed ? 'text-red-400' : 'text-th-fg')}>
                          {isClosed ? 'Kapalı' : (schedule.open && schedule.close ? `${schedule.open} - ${schedule.close}` : 'Açık')}
                        </span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-th-fg-sub text-sm">Çalışma saatleri bilgisi mevcut değil.</p>
              )}
              {openStatus.closingTime && (
                <div className="mt-4 pt-4 border-t border-th-border/10">
                  <div className="flex items-center gap-2 text-th-fg-sub text-sm">
                    <Clock className="w-4 h-4" />Kapanış: <span className="text-th-fg font-medium">{openStatus.closingTime}</span>
                  </div>
                </div>
              )}
            </div>
          </AnimatedSection>

          {(attrs.is_official_service || attrs.provides_roadside_assistance) && (
            <AnimatedSection delay={0.5}>
              <div className="glass-card p-6">
                <div className="grid grid-cols-2 gap-3">
                  {attrs.is_official_service && <div className="bg-green-500/[0.08] border border-green-500/20 rounded-xl p-4 text-center"><Shield className="w-6 h-6 text-green-400 mx-auto mb-2" /><span className="text-xs font-medium text-green-300">Yetkili Servis</span></div>}
                  {attrs.provides_roadside_assistance && <div className="bg-blue-500/[0.08] border border-blue-500/20 rounded-xl p-4 text-center"><Truck className="w-6 h-6 text-blue-400 mx-auto mb-2" /><span className="text-xs font-medium text-blue-300">Yol Yardımı</span></div>}
                </div>
              </div>
            </AnimatedSection>
          )}

          <AnimatedSection delay={0.6}>
            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-display font-bold text-th-fg">Randevu Takvimi</h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Önceki ay"
                    onClick={() => setCalendarDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                    className="p-1.5 rounded-lg hover:bg-th-overlay/10 text-th-fg-sub hover:text-th-fg"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-medium text-th-fg min-w-[110px] text-center">
                    {calendarDate.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    aria-label="Sonraki ay"
                    onClick={() => setCalendarDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                    className="p-1.5 rounded-lg hover:bg-th-overlay/10 text-th-fg-sub hover:text-th-fg"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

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
                              'relative aspect-square flex items-center justify-center text-xs rounded-lg transition-all',
                              isPast && 'text-th-fg-muted/40 cursor-default',
                              !isPast && !isBusy && !isSelected && 'hover:bg-th-overlay/10 text-th-fg',
                              isBusy && !isPast && 'bg-red-500/10 text-red-400 hover:bg-red-500/20',
                              isToday && !isSelected && 'ring-1 ring-brand-500/50 font-bold text-brand-400',
                              isSelected && 'bg-brand-500/20 text-brand-400 ring-1 ring-brand-500/40 font-bold',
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
                    <p className="text-xs font-semibold text-th-fg-sub mb-3 capitalize">{dateLabel}</p>
                    {isClosed ? (
                      <p className="text-xs text-red-400">Bu gün servis kapalı.</p>
                    ) : scheduleState !== 'ready' || outsideWindow || !canBook || ornekIsletme ? (
                      <p role="status">{scheduleState === 'error' ? 'Kapalı saatler alınamadı. Lütfen yeniden deneyin.' :
                        scheduleState === 'loading' ? 'Saatler yükleniyor…' : outsideWindow ? 'Bu tarih randevu aralığı dışında.' : 'Bu işletme randevu kabul etmiyor.'}</p>
                    ) : slots.length === 0 ? (
                      <p className="text-xs text-th-fg-muted">Bu tarihte müsait saat bulunmuyor.</p>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5">
                        {slots.map((slot, i) => {
                          const busy = isSlotBusy(slot, busyRanges)
                          const clickable = !busy && canBook && !ornekIsletme
                          return (
                            <button
                              key={i}
                              disabled={!clickable}
                              onClick={() => {
                                if (!clickable || !bookingAccess.allow()) return
                                router.push(`/randevu?date=${selectedCalDay}&time=${slot}&serviceId=${params.id}`+washQuery)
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
          </AnimatedSection>
        </div>
      </div>
    </div>

    {/* Favorilere Ekle Login Modalı */}
    {showLoginModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setShowLoginModal(false); setLoginError(null) }} />
        <div className="relative w-full max-w-sm glass-card p-6 shadow-2xl">
          <button onClick={() => { setShowLoginModal(false); setLoginError(null) }} className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-th-overlay/10 text-th-fg-sub hover:text-th-fg transition-colors">
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center mb-6">
            <div className={cn('w-12 h-12 rounded-full border flex items-center justify-center mb-3', loginIntent === 'question' ? 'bg-brand-500/10 border-brand-500/20' : 'bg-red-500/10 border-red-500/20')}>
              {loginIntent === 'question' ? <MessageCircle className="w-6 h-6 text-brand-400" /> : <Heart className="w-6 h-6 text-red-400" />}
            </div>
            <h2 className="text-lg font-display font-bold text-th-fg">{loginIntent === 'question' ? 'Giriş Gerekli' : 'Favorilere Ekle'}</h2>
            <p className="text-sm text-th-fg-sub mt-1 text-center">{loginIntent === 'question' ? 'Servise soru sormak için giriş yapmanız gerekiyor.' : 'Devam etmek için hesabınıza giriş yapın'}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted" />
              <input
                type="text"
                placeholder="Kullanıcı adı veya e-posta"
                value={loginForm.username}
                onChange={e => setLoginForm(f => ({ ...f, username: e.target.value }))}
                required
                disabled={loginLoading}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-th-bg-alt border border-th-border/20 text-th-fg placeholder:text-th-fg-muted text-sm focus:outline-none focus:border-brand-500/50 focus:ring-1 focus:ring-brand-500/30 disabled:opacity-60"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted" />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Şifre"
                value={loginForm.password}
                onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))}
                required
                disabled={loginLoading}
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-th-bg-alt border border-th-border/20 text-th-fg placeholder:text-th-fg-muted text-sm focus:outline-none focus:border-brand-500/50 focus:ring-1 focus:ring-brand-500/30 disabled:opacity-60"
              />
              <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-th-fg-muted hover:text-th-fg">
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {loginError && (
              <p className="text-red-400 text-xs text-center px-2">{loginError}</p>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full btn-gold py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait"
            >
              {loginLoading ? (
                <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : loginIntent === 'question' ? (
                <MessageCircle className="w-4 h-4" />
              ) : (
                <Heart className="w-4 h-4" />
              )}
              {loginLoading ? 'Giriş yapılıyor...' : loginIntent === 'question' ? 'Giriş Yap & Soru Sor' : 'Giriş Yap & Favorilere Ekle'}
            </button>
          </form>

          <div className="mt-4 text-center text-xs text-th-fg-muted">
            Hesabınız yok mu?{' '}
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'register' } }))} className="text-brand-400 hover:text-brand-300 font-medium">Kayıt Ol</button>
          </div>
        </div>
      </div>
    )}

    {/* Soru Sor Modalı — mobile service-detail.tsx question modal */}
    {showQuestionModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Soru Sor">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowQuestionModal(false)} />
        <div className="relative w-full max-w-md glass-card p-6 shadow-2xl">
          <button onClick={() => setShowQuestionModal(false)} aria-label="Kapat" className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-th-overlay/10 text-th-fg-sub hover:text-th-fg transition-colors">
            <X className="w-4 h-4" />
          </button>
          <h2 className="text-lg font-display font-bold text-th-fg mb-1">Soru Sor</h2>
          <p className="text-sm text-th-fg-sub mb-4">{attrs.name} servisine sorunuzu iletin.</p>
          {questionSent ? (
            <div className="text-center py-4">
              <CheckCircle className="w-10 h-10 text-green-400 mx-auto mb-3" />
              <p className="text-sm text-th-fg font-semibold">Sorunuz başarıyla gönderildi!</p>
              <p className="text-xs text-th-fg-sub mt-1">Yanıtı <Link href="/profilim/sorular" className="text-brand-400 underline">Soru &amp; Cevaplarım</Link> sayfasından takip edebilirsiniz.</p>
            </div>
          ) : (
            <form onSubmit={handleAskQuestion} className="space-y-3">
              <textarea
                value={questionText}
                onChange={e => setQuestionText(e.target.value)}
                rows={4}
                placeholder="Sorunuzu yazın..."
                disabled={questionBusy}
                className="w-full px-4 py-3 rounded-xl bg-th-bg-alt border border-th-border/20 text-th-fg placeholder:text-th-fg-muted text-sm focus:outline-none focus:border-brand-500/50 focus:ring-1 focus:ring-brand-500/30 disabled:opacity-60 resize-none"
              />
              {questionError && <p role="alert" className="text-red-400 text-xs px-1">{questionError}</p>}
              <button type="submit" disabled={questionBusy} className="w-full btn-gold py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait">
                {questionBusy ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Send className="w-4 h-4" />}
                {questionBusy ? 'Gönderiliyor...' : 'Gönder'}
              </button>
            </form>
          )}
        </div>
      </div>
    )}
    </>
  )
}
