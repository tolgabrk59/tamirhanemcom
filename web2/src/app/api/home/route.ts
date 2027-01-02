// Data for the car-wash home page (/oto-yikama). Each `kind` forwards to the Strapi endpoint the mobile
// home screen uses, with the visitor's own Authorization header when present (not for the kinds in NO_TOKEN),
// and returns a slim payload.
import { NextRequest, NextResponse } from 'next/server'
import { ACTIVE_STATUSES, normalizeCampaign, reviewName, ROUND_TYPES } from '@/lib/homeRules'
import { storyBackground, storyColor, storyPrices, type Story } from '@/lib/campaignStories'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const host = base.replace(/\/api$/, '')
const CAR_WASH_CATEGORY_ID = 3142
const CATEGORY_IDS = Array.from({ length: 15 }, (_, i) => 3150 + i)
const PRIVATE = ['search', 'appointments', 'favorites', 'directory']
// Read without the visitor's token: the list is the same for everyone, and Strapi's authenticated role may not
// read it (a signed-in customer got 403 where a guest got 200).
const NO_TOKEN = ['tips']

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>
const flat = (v: any): Row | null => {
  const row = v?.data !== undefined ? v.data : v
  return row && typeof row === 'object' ? { id: row.id, ...(row.attributes || row) } : null
}
const list = (v: any): any[] => (Array.isArray(v) ? v : Array.isArray(v?.data) ? v.data : [])
const imageUrl = (image: any): string | null => {
  const url = typeof image === 'string' ? image : image?.url || image?.data?.attributes?.url
  return typeof url === 'string' && url ? (url.startsWith('http') ? url : host + url) : null
}
const slideLink = (row: Row): string => {
  const link = [row.url, row.link, row.Url, row.Link].find(v => typeof v === 'string' && v.trim())
  return link ? link.trim() : ''
}
const num = (v: unknown) => (v != null && Number.isFinite(Number(v)) ? Number(v) : undefined)

function serviceOut(s: Row) {
  return {
    id: Number(s.id),
    name: String(s.name || 'Bilinmeyen Servis'),
    rating: s.rating ?? s.averageRating ?? null,
    reviewCount: Number(s.ratingCount) || 0,
    latitude: num(s.latitude),
    longitude: num(s.longitude),
    district: String(s.neighborhood || s.location || s.district || s.city || ''),
    image: imageUrl(s.ProfilePicture ?? s.profilePicture),
    available: s.available ?? null,
    ornekIsletme: (s.ornek_isletme ?? s.ornekIsletme) === true,
    pricing: s.car_wash_pricing || s.carWashPricing || null,
    has_parking: s.has_parking ?? null,
    has_wifi: s.has_wifi ?? null,
    has_tea_coffee: s.has_tea_coffee ?? null,
    accepts_credit_card: s.accepts_credit_card ?? null,
  }
}
function campaignOut(raw: Row) {
  const service = flat(raw.service)
  return {
    ...normalizeCampaign(raw),
    description: String(raw.description || ''),
    subtitle: String(raw.subtitle || ''),
    serviceName: String(raw.service_name || service?.name || ''),
    service: Number.isSafeInteger(service?.id) && service && service.id > 0 ? {
      id: Number(service.id), name: String(service.name || ''), location: String(service.location || ''),
      image: imageUrl(service.ProfilePicture), sample:service.ornek_isletme === true,
    } : null,
  }
}

// Only the explicit type request needs full story data. Grouped is also used by search.
function storyOut(raw: Row): Story {
  const c=campaignOut(raw)
  const photo=flat(list(raw.story_images)[0])
  const src=photo?.url || photo?.formats?.large?.url || photo?.formats?.medium?.url
  const image=typeof src==='string' && /^(?:https?:\/\/|\/(?!\/))/i.test(src) ? imageUrl(src) : null
  return {
    ...c, createdAt:raw.createdAt, background:storyBackground(raw.story_background_key), image,
    gradient:[storyColor(raw.gradient_start_color,'#FF6B6B'),storyColor(raw.gradient_end_color,'#FF8E53')],
    prices:storyPrices(flat(raw.service)?.car_wash_pricing,c),
    packagePrice:num(raw.package_discount_price),
  }
}
const isCarWash = (service: Row | null) =>
  !!service && (service.service_type === 'car_wash' || list(service.categories).some((c: any) => (c?.id ?? c) === CAR_WASH_CATEGORY_ID))

function target(kind: string, params: URLSearchParams): string | null {
  switch (kind) {
    case 'slides':
      // No order field in the schema: the records were made in the app's order, so the id is the order.
      return 'home-page-sliders?populate=*&sort=id:asc'
    case 'directory': {
      const query=params.get('q')?.trim()
      return query && query.length<=100 ? 'services?populate=*&filters[name][$containsi]='+encodeURIComponent(query) : null
    }
    case 'services':
      return 'services?filters[service_type][$eq]=car_wash&populate[ProfilePicture]=*&populate[categories]=*&populate[working_hours][populate]=*&pagination[pageSize]=50'
    case 'search':
      return 'services/car-wash'
    case 'discounted':
      return 'wash-home-campaigns/services-with-campaigns'
    case 'rounds':
      return 'wash-home-campaigns/grouped'
    case 'round':
      return ROUND_TYPES.some(type=>type===params.get('type')) ? 'wash-home-campaigns/type/' + params.get('type') : null
    case 'categories':
      return 'categories?populate=icon&' + CATEGORY_IDS.map((id, i) => `filters[id][$in][${i}]=${id}`).join('&')
    case 'weather':
      return 'weather'
    case 'reviews':
      return 'ratings?populate[user][fields][0]=name&populate[user][fields][1]=surname&populate[user][fields][2]=username&populate[user][populate][avatar][fields][0]=url&populate[user][populate][avatar][fields][1]=formats&populate[service][fields][0]=name&populate[service][fields][1]=service_type&filters[service][service_type][$eq]=car_wash&filters[comment][$ne]=null&sort=createdAt:desc&pagination[limit]=10&publicationState=live'
    case 'tips':
      return 'ipuclari?sort=sira:asc&filters[yayinda][$eq]=true&pagination[pageSize]=50'
    case 'appointments':
      return 'appointments?limit=40&populate[service][populate][0]=ProfilePicture&populate[vehicle]=*'
    case 'favorites':
      return 'favorites?populate[service][populate][0]=ProfilePicture&populate[service][populate][1]=categories&populate[service][populate][2]=working_hours'
    default:
      return null
  }
}

function shape(kind: string, raw: any): unknown {
  switch (kind) {
    case 'slides':
      return list(raw).map(flat).filter((row):row is Row=>!!row && Number.isSafeInteger(row.id) && row.id>0)
        .map(row=>({id:row.id,title:String(row.Title||''),subtitle:String(row.SubTitle||''),description:String(row.Description||row.SubTitle||''),
          badge:String(row.Badge||'Özel Kampanya'),image:imageUrl(row.SlideImage),
          // The slide's own link, only when the record carries one (the home carousel checks it before use).
          ...(slideLink(row) ? {url:slideLink(row)} : {})}))
    case 'services':
      return list(raw).map((s) => serviceOut(flat(s) as Row))
    case 'directory':
    case 'search':
      return list(raw).map(flat).filter((a):a is Row=>!!a && Number.isSafeInteger(a.id) && a.id>0).map((a) => {
        return { id: Number(a.id), name: String(a.name || ''), address: String(a.address || ''), keys: Array.isArray(a.available_service_keys) ? a.available_service_keys : [], image: imageUrl(a.ProfilePicture) || imageUrl(a.logo) }
      })
    case 'discounted':
      return list(raw).map((item: Row) => {
        const all = Array.isArray(item.allCampaigns) ? item.allCampaigns : []
        const campaigns = all.length
          ? all
          : [{ id: item.campaignId, title: item.campaignTitle || 'İndirim', campaignType: item.campaignType, discountType: item.discountType, discountValue: item.discountPercentage || item.discountAmount || 0, applicableServices: item.applicableServices, endDate: item.endDate }]
        return {
          ...serviceOut(item),
          discountType: item.discountType,
          discountPercentage: Number(item.discountPercentage) || 0,
          discountAmount: Number(item.discountAmount) || 0,
          campaignCount: Number(item.campaignCount) || 1,
          campaigns: campaigns.map(normalizeCampaign),
        }
      })
    case 'rounds':
      return list(raw).filter(r=>ROUND_TYPES.some(t=>t===r?.type)).map((r: Row) => ({
        id: r.id, type: r.type, label: r.label, subtitle: r.subtitle, campaignCount: Number(r.campaignCount) || 0,
        campaigns: list(r.campaigns ?? r.items).map(flat).filter((c):c is Row=>!!c && Number.isSafeInteger(c.id) && c.id>0).map(campaignOut),
        gradientColors: Array.isArray(r.gradientColors) && r.gradientColors.length===2
          ? r.gradientColors.map((v:unknown)=>storyColor(v,'#FF8E53')) : undefined,
      }))
    case 'categories':
      return list(raw).map((c) => {
        const a = flat(c) as Row
        return { id: Number(a.id), name: String(a.name || ''), icon: imageUrl(a.icon) }
      })
    case 'weather': {
      const w = raw?.data?.attributes || raw?.data || raw
      if (!w || w.temperature === undefined) return null
      return {
        city: w.city, temperature: w.temperature, humidity: w.humidity, windSpeed: w.windSpeed, weatherCode: w.weatherCode,
        isGoodForWash: w.isGoodForWash, precipitationProbability: w.precipitationProbability,
        washMessageTitle: w.washMessageTitle, washMessageSubtitle: w.washMessageSubtitle, washButtonText: w.washButtonText,
        recommendedServices: Array.isArray(w.recommendedServices) ? w.recommendedServices : [],
        lastUpdated: w.lastUpdated,
        forecast: list(w.forecast).map((f: Row) => ({ date: f.date, isGoodForWash: f.isGoodForWash })),
      }
    }
    case 'reviews':
      return list(raw).map((item) => {
        const a = flat(item) as Row
        const user = flat(a.user), service = flat(a.service), avatar = flat(user?.avatar)
        return {
          id: Number(a.id),
          userName: reviewName(user?.name, user?.surname),
          rating: Number(a.value) || 5,
          comment: String(a.comment || ''),
          serviceName: String(service?.name || 'Oto Yıkama'),
          serviceId: service?.id ? Number(service.id) : null,
          avatarUrl: imageUrl(avatar?.formats?.small?.url || avatar?.formats?.thumbnail?.url || avatar?.url),
          createdAt: String(a.createdAt || ''),
        }
      })
    case 'tips':
      return list(raw).map((item) => {
        const a = flat(item) as Row
        return { id: Number(a.id), color: String(a.renk || '#FFB800'), tip: String(a.metin || '') }
      })
    case 'appointments':
      return list(raw)
        .map((item) => flat(item) as Row)
        .filter((a) => ACTIVE_STATUSES.includes(a.status))
        .map((a) => {
          const service = flat(a.service), vehicle = flat(a.vehicle), category = flat(a.category)
          return {
            id: Number(a.id),
            ownerId: flat(a.user)?.id ?? null,
            status: String(a.status),
            serviceType: service ? service.service_type || null : null,
            carWashCategory: service ? isCarWash(service) : !!category && (category.id === CAR_WASH_CATEGORY_ID || ['car_wash', 'all'].includes(category.category_type)),
            hidden: a.hidden_by_user === true,
            archived: a.archived_by_user === true,
            serviceName: String(service?.name || 'Oto yıkama'),
            serviceImage: imageUrl(service?.ProfilePicture),
            serviceNames: list(a.selected_services).map((s: Row) => s?.serviceName || s?.name).filter(Boolean),
            vehicleLabel: vehicle ? [vehicle.brand, String(vehicle.model || '').split(' ')[0]].filter(Boolean).join(' ') || vehicle.plate || null : null,
            matchedDate: a.matchedDate || null,
            estimatedDuration: a.estimatedDuration ? Number(a.estimatedDuration) : null,
            processStartedAt: a.serviceStartedAt || a.processStartedAt || null,
            estimatedCompletionTime: a.estimatedCompletionTime || null,
            durationExtendedMinutes: Number(a.duration_extended_minutes || 0),
            vehicleReceivedAt: a.vehicleReceivedAt || null,
            vehicleReadyAt: a.vehicleReadyAt || null,
            vehicleDelivered: !!a.vehicleDelivered,
            customerClaimedDelivery: !!a.customerClaimedDelivery,
          }
        })
    case 'favorites':
      return list(raw)
        .map((f) => flat((flat(f) as Row).service))
        .filter(isCarWash)
        .map((s) => serviceOut(s as Row))
    default:
      return null
  }
}

const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const bearer = (req: NextRequest) => {
  const auth = req.headers.get('authorization') || ''
  return /^Bearer [\w.-]+$/.test(auth) ? auth : ''
}

export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get('kind') || ''
  const path = target(kind, req.nextUrl.searchParams)
  if (!path) return reply({ message: 'Geçersiz istek' }, 400)
  const auth = bearer(req)
  if (PRIVATE.includes(kind) && !auth) return reply({ message: 'Giriş yapın' }, 401)
  try {
    const r = await fetch(base + '/' + path, {
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...(auth && !NO_TOKEN.includes(kind) ? { Authorization: auth } : {}) },
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(kind === 'weather' ? 10000 : 15000)]),
    })
    const raw = await r.json().catch(() => null)
    if (!r.ok) return reply({ message: raw?.error?.message || 'Veri alınamadı' }, r.status)
    if (['round','rounds','search','directory','slides'].includes(kind) &&
        (raw?.error || raw?.success===false || (!Array.isArray(raw) && !Array.isArray(raw?.data))))
      return reply({message:kind==='search'?'Servisler okunamadı.':'Kampanyalar okunamadı.'},502)
    if (kind==='round') {
      const now=Date.now()
      const type=req.nextUrl.searchParams.get('type')
      const data=list(raw).map(flat).filter((c):c is Row=>!!c && Number.isSafeInteger(c.id) && c.id>0 &&
        c.campaign_type===type && c.is_active!==false && c.publishedAt!==null &&
        (!c.start_date || Date.parse(c.start_date)<=now) && (!c.end_date || Date.parse(c.end_date)>now))
      return reply({data:data.map(storyOut)})
    }
    return reply({ data: shape(kind, raw) })
  } catch {
    return reply({ message: 'Servise ulaşılamadı' }, 502)
  }
}

// POST /api/home?kind=click&id=<campaign id> — counts a campaign tap (public on Strapi, like the mobile app).
export async function POST(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || ''
  if (req.nextUrl.searchParams.get('kind') !== 'click' || !/^[1-9]\d{0,14}$/.test(id)) return reply({ message: 'Geçersiz istek' }, 400)
  const auth = bearer(req)
  try {
    const r = await fetch(`${base}/wash-home-campaigns/${id}/click`, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
      body: '{}',
      signal: AbortSignal.timeout(15000),
    })
    if (!r.ok) return reply({ message: 'İşlem gerçekleştirilemedi' }, r.status)
    return reply({ success: true })
  } catch {
    return reply({ message: 'Servise ulaşılamadı' }, 502)
  }
}
