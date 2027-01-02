import { NextRequest, NextResponse } from 'next/server'
import { regionInput, serviceModes } from '@/lib/serviceMode'
const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const rules: Record<string, RegExp> = {
  GET: /^(business-campaigns\/[1-9]\d{0,14}|questions\/(?:wash-)?services|ratings\/car-wash|appointments\/[1-9]\d{0,14}\/odeme-durumu|appointments-odeme-durumu|questions\/my-questions|service-user-wash-counts\/my-all-service-stats|questions\/service-questions|legal-consent\/status|appointment-ratings\/[1-9]\d{0,14}\/[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,19}|customer-profile\/detail\/[1-9]\d{0,14}\/[1-9]\d{0,14}|customer-profile\/batch\/[1-9]\d{0,14}\/[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,49}|browser-push\/key|referrals\/my-code|hizmet-bekleme|bolge-bekleme\/durum|service-flags|customer-reviews\/batch\/[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,99}|customer-reviews\/can-review\/[1-9]\d*|user-consents|privacy-profile|notifications\/preferences|kullanici-engelleri|support-conversations\/(my|category\/(payment|account|appointment|app|feedback|other)|[1-9]\d*)|business-reviews\/[1-9]\d*\/[1-9]\d{0,3}|business-settlements\/[1-9]\d*\/[1-9]\d{0,3}|business-earnings\/[1-9]\d{0,14}|services\/[1-9]\d*|wash-home-campaigns\/my-service|wash-home-campaigns\/[1-9]\d{0,14}\/eligibility|app-config|service-discounts\/(active|my|service\/[1-9]\d{0,14})|wash-home-campaigns\/grouped|platform-loyalty\/(my-status|eligible-services)|service-user-wash-counts\/(?:my-loyalty-progress|my-status\/[1-9]\d{0,14})|technicians(\/atamalar)?|saat-kapatmalari\/(benim|servis\/[1-9]\d*)|payment\/pending\/[1-9]\d*|account)$/,
  // guest-auth/login (user decision 2026-12-25): the web makes one guest session per visitor on the first real interaction
  // on a panel page (src/lib/mobil.ts ensureGuest); the backend quota (guest-auth.js:9-10) is respected through Retry-After.
  POST: /^(guest-auth\/login|servis-islem-gecikmeleri|questions\/ask|wash-home-campaigns\/[1-9]\d*\/click|legal-consent\/accept|browser-push\/(subscribe|remove)|hizmet-bekleme|bolge-bekleme|icerik-bildirimleri|kullanici-engelleri|ratings|customer-reviews|user-consents|support-conversations\/(start|[1-9]\d*\/message)|story-upload|wash-home-campaigns\/my-service|appointments\/[1-9]\d*\/(hide-history|customer-no-show|no-show|extend-duration|refund-wallet|refund-card|customer-report-progress|confirm-attendance|archive|cancel|report-delay|report-issue|accept|reject|confirm-completion|vehicle-delivered|vehicle-received|send-reminder|request-new-date|matchDate|service-cancel)|technicians|saat-kapatmalari)$/,
  PUT: /^(appointment-note\/[1-9]\d{0,14}|user-preference|questions\/[1-9]\d*\/answer|notifications\/preferences|support-conversations\/[1-9]\d*\/read|services\/[1-9]\d*|wash-home-campaigns\/my-service\/[1-9]\d*|appointments\/[1-9]\d*\/(technician|update-progress)|technicians\/[1-9]\d*)$/,
  PATCH: /^wash-home-campaigns\/my-service\/[1-9]\d*\/toggle-active$/,
  DELETE: /^(users\/delete-account$|kullanici-engelleri|support-conversations|wash-home-campaigns\/my-service|technicians|saat-kapatmalari)\/[1-9]\d*$/,
}
// One Web2 process only. The backend owns durable uniqueness across replicas.
const joining = new Map<string, {body:string; response:Promise<Response>}>()

// Mobile TopRated.tsx reviews: public wash ratings, newest first. The visitor's own session is forwarded when
// there is one, never a server token. The list works without reviews, so an upstream failure is an empty list.
async function washRatings(auth: string) {
  const query = 'filters[service][service_type][$eq]=car_wash&sort=createdAt:desc&pagination[pageSize]=100' +
    '&populate[user][fields][0]=name&populate[user][fields][1]=surname&populate[user][fields][2]=username&populate[appointment][fields][0]=id&populate[service][fields][0]=id'
  try {
    const response = await fetch(base + '/ratings?' + query, {
      headers: auth ? { Authorization: auth } : {}, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    })
    const rows = response.ok ? (await response.json())?.data : null
    if (!Array.isArray(rows)) return []
    const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
    const data = []
    for (const row of rows.slice(0, 100)) {
      const a = row?.attributes ?? row
      const serviceId = Number(a?.service?.data?.id ?? a?.service?.id), value = Number(a?.value)
      if (!Number.isSafeInteger(serviceId) || serviceId < 1 || !(value >= 1 && value <= 5)) continue
      const user = a.user?.data?.attributes ?? a.user?.data ?? a.user
      // The backend fills an empty name with the username; that is not a name to show.
      const name = text(user?.name) === text(user?.username) ? '' : text(user?.name), surname = text(user?.surname)
      data.push({
        serviceId, value, comment: text(a.comment), createdAt: text(a.createdAt),
        person: name ? name + (surname ? ' ' + surname[0].toLocaleUpperCase('tr-TR') + '.' : '') : 'Müşteri',
        verified: !!(a.appointment?.data?.id ?? a.appointment?.id),
      })
    }
    return data
  } catch {
    return []
  }
}

// HAKEDIS.md §2: only the documented fields of randevu-hesaplasmalari/ozet, each in its documented type; anything else is null.
type Raw = Record<string, unknown> | null | undefined
// service-discounts/service/:id: the non-wash discounts of one business. Public in the backend copy
// (auth:false); whether the live backend serves it is unverified, so anything but a clean list is an error
// and the page draws no section. An upstream refusal keeps its own status: an unknown route is a 404, not a 5xx.
class UpstreamStatus extends Error { constructor(readonly status: number) { super() } }
async function publicDiscounts(id: string) {
  const response = await fetch(base + '/service-discounts/service/' + id, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new UpstreamStatus([400, 401, 403, 404, 410, 422, 429].includes(response.status) ? response.status : 502)
  const body = await response.json().catch(() => null)
  const rows: unknown[] | null = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : null
  if (!rows) throw new Error()
  const now = Date.now()
  const flat = (value: unknown): Record<string, unknown> => {
    const row = value as { attributes?: Record<string, unknown> } | null
    return row?.attributes && typeof row.attributes === 'object' ? { ...row.attributes, id: (row as { id: unknown }).id } : (row ?? {}) as Record<string, unknown>
  }
  return rows.map(flat).filter(row => {
    const start = Date.parse(String(row.start_date ?? '')), end = Date.parse(String(row.end_date ?? ''))
    return Number.isSafeInteger(row.id) && row.is_active !== false && !(row.start_date && !(start <= now)) && !(row.end_date && !(end >= now))
  }).map(row => ({
    id: Number(row.id), title: String(row.title ?? ''), description: String(row.description ?? ''),
    category: categoryName(row.category),
    discountType: row.discount_type === 'fixed_amount' ? 'fixed_amount' as const : 'percentage' as const,
    discountValue: Number(row.discount_value) || 0,
    originalPrice: row.original_price == null ? null : Number(row.original_price),
    startDate: String(row.start_date ?? ''), endDate: String(row.end_date ?? ''),
  })).filter(row => row.title && row.discountValue > 0)
}

function categoryName(value: unknown): string | null {
  const name = (value as { name?: unknown } | null | undefined)?.name
  return typeof name === 'string' && name.trim() ? name.trim() : null
}

// 'YYYY-MM-DD' that is a real calendar day (mobile PastOffers.tsx:728-740 sends a date picker's choice).
function calendarDay(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return year >= 1900 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function earningsSummary(raw: Raw, id: number) {
  // Strapi returns a decimal column as text ("408.00"): plain decimal text counts as its number, anything else is not an amount.
  const amount = (value: unknown) => {
    const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN
    return Number.isFinite(n) && n >= 0 ? n : null
  }
  const count = (value: unknown) => {
    const n = amount(value)
    return n !== null && Number.isSafeInteger(n) ? n : null
  }
  const text = (value: unknown) => typeof value === 'string' ? value : null
  const k = raw?.kazanilan as Raw, b = raw?.bekleyen as Raw, o = raw?.odenen as Raw, e = raw?.beklenen as Raw, a = raw?.askida as Raw
  if (!raw || Number(raw.servisId) !== id || !k || !b || !o || !e || !a || !Array.isArray(raw.kalemler)) return null
  const sums = [k.bugun, k.hafta, k.ay, k.yil, k.toplam, b.toplam, b.nomupay, b.iban, b.incelemede, o.toplam, e.toplam].map(amount)
  const counts = [k.adet, b.adet, o.adet, e.adet, a.adet].map(count)
  if ([...sums, ...counts].includes(null)) return null
  const [bugun, hafta, ay, yil, toplam, pending, nomupay, iban, incelemede, paid, expected] = sums
  const [earnedCount, pendingCount, paidCount, expectedCount, heldCount] = counts
  const kalemler = []
  for (const item of raw.kalemler as Raw[]) {
    const owed = item?.sinif === 'odendi' || item?.sinif === 'bekleyen'
    const tutar = amount(item?.tutar)
    if (!item || !Number.isSafeInteger(item.randevuId) || Number(item.randevuId) < 1 || tutar === null) return null
    if (!owed && item.sinif !== 'beklenen' && item.sinif !== 'askida') return null
    if (item.kanal == null ? owed : item.kanal !== 'nomupay' && item.kanal !== 'platform_iban') return null
    kalemler.push({
      randevuId: item.randevuId, sinif: item.sinif, tutar, kanal: item.kanal ?? null,
      asama: text(item.asama), tarih: text(item.tarih), odemeTarihi: text(item.odemeTarihi),
    })
  }
  return {
    servisId: id, hesaplandi: text(raw.hesaplandi),
    kazanilan: { bugun, hafta, ay, yil, toplam, adet: earnedCount },
    bekleyen: { toplam: pending, adet: pendingCount, nomupay, iban, incelemede },
    odenen: { toplam: paid, adet: paidCount },
    beklenen: { toplam: expected, adet: expectedCount },
    askida: { adet: heldCount },
    kalemler,
  }
}

async function handle(req: NextRequest) {
  const path = req.nextUrl.searchParams.get('path') || ''
  const auth = req.headers.get('authorization') || ''
  const service = req.nextUrl.searchParams.get('service')
  const scoped = /^(technicians(?:\/atamalar)?|saat-kapatmalari(?:\/benim|\/[1-9]\d*)?)$/.test(path)

  const reply = (data: unknown, status = 200) =>
    NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
  if(service !== null && (!scoped || !/^[1-9]\d*$/.test(service))) return reply({message:'Invalid service'},400)
  async function join(route:'bolge-bekleme'|'hizmet-bekleme',payload:Record<string,string>){
    const me=await fetch(base+'/users/me',{
      headers:{Authorization:auth},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000),
    })
    if(!me.ok)return reply({message:'Oturum doğrulanamadı.'},me.status>=400?me.status:502)
    const user=await me.json()
    if(!Number.isSafeInteger(user?.id)||user.id<=0)return reply({message:'Hesap doğrulanamadı.'},502)
    if(user.blocked)return reply({message:'Bu hesapla kayıt yapılamıyor.'},403)
    const key=route+'/'+user.id+'/'+(payload.hizmetTuru || '')
    const body=JSON.stringify(payload)
    const pending=joining.get(key)
    if(pending){
      if(pending.body!==body)return reply({message:'Başka bir bölge kaydı sürüyor. Lütfen daha sonra tekrar deneyin.'},409)
      return (await pending.response).clone()
    }
    const response=sendJoin(route,body).finally(()=>joining.delete(key))
    joining.set(key,{body,response})
    return (await response).clone()
  }
  async function sendJoin(route:string,body:string){
    const response=await fetch(base+'/'+route,{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:auth,'Content-Type':'application/json'},body,
    })
    const result=await response.json().catch(()=>null)
    if (!response.ok || result?.ok!==true || result.error || result.success===false)
      return reply({message:result?.error?.message || 'Bekleme listesi kaydı doğrulanamadı.'},response.ok?502:response.status)
    return reply({ok:true,mesaj:typeof result.mesaj==='string'?result.mesaj:'Listedesiniz.'},response.status)
  }
  if (!(req.method==='DELETE' && path==='users/delete-account') && !rules[req.method]?.test(path)) return reply({ message: 'İşlem bulunamadı' }, 404)
  if (
    !/^Bearer \S+$/.test(auth) &&
    !['guest-auth/login','service-flags','bolge-bekleme/durum','app-config', 'service-discounts/active', 'wash-home-campaigns/grouped', 'ratings/car-wash','browser-push/key'].includes(path) && !/^service-discounts\/service\/[1-9]\d{0,14}$/.test(path)
  )
    return reply({ message: 'Giriş yapın' }, 401)
  try {
    if (path === 'guest-auth/login') {
      // Mobile contexts/AuthContext.tsx:164-168: POST {} with no token; the backend makes the guest and a 7-day JWT
      // (guest-auth.js:28-99). The client's IP is not forwarded: the backend sees the address this gateway connects from.
      // A 429 keeps Retry-After so the client waits the quota out; nothing here gets around it.
      const r = await fetch(base + '/guest-auth/login', {
        method: 'POST', body: '{}', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json' },
      })
      const body = r.status === 204 ? {} : await r.json().catch(() => null)
      if (r.status === 429) {
        const retry = r.headers.get('Retry-After')
        return NextResponse.json(
          { message: body?.error?.message || 'Çok fazla misafir oturumu isteği. Lütfen biraz sonra tekrar deneyin.' },
          { status: 429, headers: { 'Cache-Control': 'private, no-store', ...(retry && /^\d+$/.test(retry) ? { 'Retry-After': retry } : {}) } },
        )
      }
      if (!r.ok) return reply({ message: body?.error?.message || 'Misafir oturumu oluşturulamadı.' }, r.status)
      const id = Number(body?.user?.id)
      if (typeof body?.jwt !== 'string' || !body.jwt || !Number.isSafeInteger(id) || id <= 0) return reply({ message: 'Misafir oturumu doğrulanamadı.' }, 502)
      return reply({ jwt: body.jwt, user: { id } })
    }
    if (/^wash-home-campaigns\/[1-9]\d{0,14}\/eligibility$/.test(path)) {
      // Mobile hooks/useWashHomeCampaigns.ts:79-104: GET wash-home-campaigns/:id/eligibility. The backend route is public
      // and reads the signed-in user from the token (custom-routes.js:74-83); the controller only counts, it writes nothing
      // (wash-home-campaign.js:459-565). The campaign entity of its reply stays here: the screen has it from the list.
      // Anything but a clean answer is an error, so the screen keeps its own rule instead of acting on a guess.
      const r = await fetch(base + '/' + path, { method: 'GET', headers: { Authorization: auth }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) })
      const body = r.status === 204 ? {} : await r.json().catch(() => null)
      if (!r.ok) return reply({ message: body?.error?.message || 'Kampanya uygunluğu kontrol edilemedi.', code: typeof body?.error?.details?.code === 'string' ? body.error.details.code : undefined }, r.status)
      if (typeof body?.eligible !== 'boolean') return reply({ message: 'Kampanya uygunluğu doğrulanamadı.' }, 502)
      const offered = body.discount
      const discount = offered && (offered.type === 'percentage' || offered.type === 'fixed_amount') && Number.isFinite(Number(offered.value))
        ? { type: offered.type, value: Number(offered.value), maxAmount: offered.maxAmount != null && Number.isFinite(Number(offered.maxAmount)) ? Number(offered.maxAmount) : null }
        : null
      return reply({ eligible: body.eligible, reason: typeof body.reason === 'string' ? body.reason : null, discount })
    }
    // Mobile QuestionsAndAnswers.tsx fetchServices: every service, or the wash ones when car_wash is the chosen type.
    if (path === 'questions/wash-services' || path === 'questions/services') {
      const wash = path === 'questions/wash-services'
      const url = base + '/services?populate=ProfilePicture&pagination[pageSize]=1000&sort=name:asc' + (wash ? '&filters[service_type][$eq]=car_wash' : '')
      const response = await fetch(url, {headers:{Authorization:auth}, cache:'no-store', redirect:'error'})
      if (!response.ok) return reply({message:'Servisler yüklenemedi.'},response.status)
      const {data} = await response.json()
      const services = []
      for (const row of data) {
        const service = row.attributes || row
        if ((wash && service.service_type !== 'car_wash') || !Number.isSafeInteger(row.id) || !service.name) continue
        const photo = service.ProfilePicture?.url ?? service.ProfilePicture?.data?.attributes?.url
        services.push({
          id:row.id, name:service.name, location:service.location || '',
          rating:Number(service.rating) || 0, ratingCount:Number(service.ratingCount) || 0,
          picture:typeof photo !== 'string' || !photo ? '' : /^https?:\/\//.test(photo) ? photo : base.replace(/\/api$/, '') + photo,
        })
      }
      return reply({data:services})
    }
    if (path === 'ratings/car-wash') return reply({data: await washRatings(auth)})
    if (/^service-discounts\/service\/[1-9]\d{0,14}$/.test(path)) {
      try { return reply({data: await publicDiscounts(path.split('/').pop()!)}) }
      catch (error) { return reply({ message: 'İndirimler bulunamadı.' }, error instanceof UpstreamStatus ? error.status : 502) }
    }
    if (path.endsWith('odeme-durumu')) {
      // Mobile hooks/useOdemeDurumu.ts: single (optional rol) and batch (ids, at most 50) payment status.
      const rol = req.nextUrl.searchParams.get('rol'), ids = req.nextUrl.searchParams.get('ids') || ''
      if (rol !== null && rol !== 'musteri' && rol !== 'servis') return reply({message:'Geçersiz rol'},400)
      const batch = path === 'appointments-odeme-durumu'
      if (batch && !/^[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,49}$/.test(ids)) return reply({message:'Geçersiz randevu'},400)
      const query = [batch ? 'ids='+ids : '', rol ? 'rol='+rol : ''].filter(Boolean).join('&')
      const timeout = AbortSignal.timeout(15_000)
      const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout
      try {
        const r = await fetch(base + '/' + path + (query ? '?' + query : ''), {
          headers: { Authorization: auth }, cache: 'no-store', redirect: 'error', signal,
        })
        const body = await r.json().catch(() => ({}))
        signal.throwIfAborted()
        if (!r.ok) return reply({message:body.error?.message||'Ödeme bilgisi alınamadı'},r.status)
        return reply({data:body.data ?? null})
      } catch (error) {
        if (timeout.aborted) return reply({ message: 'Ödeme bilgisi zamanında alınamadı.' }, 504)
        throw error
      }
    }
    if (path.startsWith('appointment-note/') || path === 'user-preference' || path === 'servis-islem-gecikmeleri') {
      // Fixed payload shapes; nothing else from the browser reaches these endpoints.
      const input = (await req.json().catch(()=>({}))) || {}
      let target = path, payload: unknown
      if (path === 'user-preference') {
        if (typeof input.show_only_my_vehicle_content !== 'boolean') return reply({message:'Geçersiz tercih'},400)
        payload = {show_only_my_vehicle_content: input.show_only_my_vehicle_content}
      } else if (path === 'servis-islem-gecikmeleri') {
        const id = Number(input.data?.appointmentId)
        if (!Number.isInteger(id) || id < 1) return reply({message:'Geçersiz randevu'},400)
        payload = {data:{appointmentId:id}}
      } else {
        // Mobile app/(user)/PastOffers.tsx:728-760 and 826-857 save through this same road with one field at a time:
        // pastnote (as before), CompletedDate 'YYYY-MM-DD', PaymentHistory (a finite number of 0 or more). Anything else,
        // or two fields, is refused here; the backend's own refusal (appointment.js:3382-3390, 400 FIELDS_NOT_ALLOWED)
        // keeps its status at the reply below. Session and ownership stay the backend's (is-owner, appointment.js:3391-3399).
        const data = input.data && typeof input.data === 'object' ? input.data : {}
        const fields = Object.keys(data)
        let field: Record<string, unknown>
        if (fields.length === 1 && fields[0] === 'pastnote') {
          const note = typeof data.pastnote === 'string' ? data.pastnote.trim() : ''
          if (!note || note.length > 2000) return reply({message:'Lütfen bir not girin.'},400)
          field = {pastnote:note}
        } else if (fields.length === 1 && fields[0] === 'CompletedDate') {
          if (typeof data.CompletedDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.CompletedDate) || !calendarDay(data.CompletedDate)) return reply({message:'Geçersiz tarih.'},400)
          field = {CompletedDate:data.CompletedDate}
        } else if (fields.length === 1 && fields[0] === 'PaymentHistory') {
          const amount = data.PaymentHistory
          if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return reply({message:'Geçersiz tutar.'},400)
          field = {PaymentHistory:amount}
        } else return reply({message:'Geçersiz alan.'},400)
        target = 'appointments/'+path.split('/')[1]
        payload = {data:field}
      }
      const r = await fetch(base+'/'+target,{method:req.method,headers:{'Content-Type':'application/json',Authorization:auth},cache:'no-store',redirect:'error',body:JSON.stringify(payload)})
      const body = r.status === 204 ? {} : await r.json().catch(()=>({}))
      if (!r.ok) return reply({message:body.error?.message||'İşlem gerçekleştirilemedi',code:typeof body.error?.details?.code==='string'?body.error.details.code:undefined},r.status)
      return reply({ok:true,success:body.success})
    }
    if (path.startsWith('customer-profile/detail/')) {
      const [, , serviceId, customerId] = path.split('/')
      const r = await fetch(base+'/customer-profile/'+customerId+'?serviceId='+serviceId,{
        headers:{Authorization:auth},cache:'no-store',redirect:'error'
      })
      if (!r.ok) return reply({message:'Müşteri bilgisi alınamadı.'},r.status)
      const profile=(await r.json()).data
      if (Number(profile?.id)!==Number(customerId)) return reply({message:'Bilgi bulunamadı'},404)
      const reviews=profile.reviews
      const comment=reviews?.recentReviews?.[0]?.comment
      return reply({data:{
        count:Number(reviews?.totalReviews)||0,average:Number(reviews?.avgRating)||0,
        comment:typeof comment==='string'?comment:'',
      }})
    }
    if (path.startsWith('customer-profile/batch/')) {
      const [, , serviceId, ids] = path.split('/')
      const r = await fetch(base+'/customer-profile/batch?ids='+ids+'&serviceId='+serviceId,{
        headers:{Authorization:auth},cache:'no-store',redirect:'error'
      })
      if (!r.ok) return reply({message:'Müşteri puanları alınamadı.'},r.status)
      const rows = (await r.json()).data
      const allowed = new Set(ids.split(',').map(Number))
      const data = []
      for (const {userId,profile} of rows) {
        if (!allowed.has(userId) || profile?.trustScore == null) continue
        const score=Number(profile.trustScore)
        if (!Number.isFinite(score) || score<0 || score>100) continue
        const metrics=profile.metrics || {}
        data.push({userId,score,completed:Number(metrics.completedAppointments)||0,
          cancelled:Number(metrics.cancelledAppointments)||0,attendance:Number(metrics.attendanceRate)||0,
          average:Number(profile.reviews?.avgRating)||0,count:Number(profile.reviews?.totalReviews)||0,
          badges:Array.isArray(profile.badges)?profile.badges.map((v:{name:string})=>v?.name).filter((n:unknown)=>typeof n==='string'):[]})
      }
      return reply({data})
    }
    if (path === 'service-flags') {
      // Public remote-configs row (feature_flags JSON); no token is sent, so permissions cannot be bypassed.
      // Mirror configStore: no flags uses defaults, flags without service_types enable nothing.
      let types: Record<string, {enabled?: boolean}> | undefined
      let closed = false
      try {
        const res = await fetch(base + '/remote-configs', {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(4000)})
        // 403/404: the live backend closes or lacks this endpoint on purpose and its row is empty, so the flag source
        // is missing, not broken; the safe default is then a verified answer. 5xx and a failed read stay a 503.
        if(res.status===403||res.status===404) closed = true
        else if (res.ok) {
          const config = (await res.json()).data?.[0]
          const flags = (config?.attributes ?? config)?.feature_flags
          if (flags) types = flags.service_types || {}
        }
      } catch { /* Expo defaults to car wash on a cold start. */ }
      const disabled = serviceModes.filter(key => types ? types[key]?.enabled !== true : key !== 'car_wash')
      return reply({disabled},types||closed?200:503)
    }
    if (path==='hizmet-bekleme' && req.method==='POST') {
      // Mobile ServiceTypeSelection.tsx:2371-2376 posts {hizmetTuru} straight to the backend with the session; the flags
      // are not read first (a closed remote-configs used to stop every registration with a 503 here).
      const input=await req.json().catch(()=>null)
      const hizmetTuru=input?.hizmetTuru
      if(!serviceModes.includes(hizmetTuru))return reply({message:'Geçersiz hizmet.'},400)
      return await join('hizmet-bekleme',{hizmetTuru})
    }
    if (path === 'hizmet-bekleme') {
      const response=await fetch(base+'/hizmet-bekleme',{cache:'no-store',redirect:'error',headers:{Authorization:auth},signal:AbortSignal.timeout(8000)})
      const result=await response.json().catch(()=>null)
      if(!response.ok || !Array.isArray(result?.data) || result.error || result.success===false)
        return reply({message:'Bekleme listesi alınamadı.'},response.ok?502:response.status)
      return reply({data:serviceModes.filter(key=>result.data.includes(key))})
    }
    if (path === 'bolge-bekleme/durum' || path==='bolge-bekleme') {
      const write=path==='bolge-bekleme'
      const input=write ? await req.json().catch(()=>null) : {il:req.nextUrl.searchParams.get('il') || ''}
      const area=regionInput(input?.il,input?.ilce)
      if(!area && (write || input?.il!==''))return reply({message:'İl ve ilçe bilgilerini kontrol edin.'},400)
      const status = await fetch(base+'/bolge-bekleme/durum?il='+encodeURIComponent(area?.il || ''),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)})
      if (!status.ok) return reply({message:'Bölge bilgisi alınamadı.'},502)
      const visibility=await status.json().catch(()=>null)
      if(typeof visibility?.goster!=='boolean' || visibility.error || visibility.success===false)
        return reply({message:'Bölge bilgisi doğrulanamadı.'},502)
      if(!write)return reply({goster:visibility.goster})
      if(!visibility.goster || !area)return reply({message:'Bu il için bekleme listesi kapalı.'},409)
      return await join('bolge-bekleme',area)
    }
    if (path.startsWith('business-campaigns/') || path === 'story-upload' || path.startsWith('appointment-ratings/') || path.startsWith('business-reviews/') || path.startsWith('business-settlements/') || path.startsWith('business-earnings/')) {
      const me = await fetch(base+'/users/me?populate=services',{headers:{Authorization:auth},cache:'no-store',redirect:'error'})
      if(!me.ok)return reply({message:'Unauthorized'},401)
      const user=await me.json(); const owned=[...(Array.isArray(user.services)?user.services:[]),...(user.service?[user.service]:[])];
      if(!owned.length || (path!=='story-upload' && !owned.some((v:{id:number})=>String(v.id)===path.split('/')[1])))return reply({message:'Forbidden'},403)
      if (path.startsWith('business-earnings/')) {
        // Mobile ServisPaneli.tsx hakedisOzet and OdemeTakibi.tsx sunucuOzet: the server computes the earnings.
        const id = Number(path.split('/')[1])
        const timeout = AbortSignal.timeout(15_000)
        try {
          const r = await fetch(base + '/randevu-hesaplasmalari/ozet?servisId=' + id + '&kalemler=1', {
            headers: { Authorization: auth }, cache: 'no-store', redirect: 'error', signal: timeout,
          })
          const body = await r.json().catch(() => null)
          if (!r.ok) return reply({ message: 'Hakediş özeti alınamadı.' }, r.status)
          const data = earningsSummary(body?.data, id)
          // A reply in another shape is never passed on: the screen would show a wrong amount.
          return data ? reply({ data }) : reply({ message: 'Hakediş özeti doğrulanamadı.' }, 502)
        } catch (error) {
          if (timeout.aborted) return reply({ message: 'Hakediş özeti zamanında alınamadı.' }, 504)
          throw error
        }
      }
      if (path.startsWith('business-campaigns/')) {
        const id = Number(path.split('/')[1])
        const res = await fetch(base + '/wash-home-campaigns?filters[service][id][$eq]=' + id + '&populate=*&publicationState=preview', {
          headers: { Authorization: auth }, cache: 'no-store', redirect: 'error',
        })
        if (!res.ok) return reply({message: 'İndirimler alınamadı.'}, res.status)
        const json = await res.json()
        const rows = Array.isArray(json) ? json : json.data
        if (!Array.isArray(rows)) return reply({message: 'İndirimler alınamadı.'}, 502)
        const data = []
        for (const row of rows) {
          const c = row.attributes ?? row
          if (Number(c.service?.data?.id ?? c.service?.id ?? c.service) !== id) continue
          const media = (item: {id: number; url?: string; attributes?: {url?: string}}) =>
            ({ id: item.id, url: item.attributes?.url ?? item.url })
          const thumbnail = c.thumbnail_image?.data ?? c.thumbnail_image
          const images = c.story_images?.data ?? c.story_images
          data.push({
            id: row.id, service: {id}, title: c.title, description: c.description, terms_conditions: c.terms_conditions,
            // null: a draft that waits for the administrator's approval (the owner sees it, customers do not).
            publishedAt: c.publishedAt,
            campaign_type: c.campaign_type, is_active: c.is_active, discount_type: c.discount_type, discount_value: c.discount_value,
            start_date: c.start_date, end_date: c.end_date, applicable_car_wash_services: c.applicable_car_wash_services,
            loyalty_wash_count: c.loyalty_wash_count, happy_hours_days: c.happy_hours_days,
            happy_hours_start: c.happy_hours_start, happy_hours_end: c.happy_hours_end,
            story_background_key: c.story_background_key, story_overlay_color: c.story_overlay_color, story_font_color: c.story_font_color,
            thumbnail_image: thumbnail?.id ? media(thumbnail) : null, story_images: Array.isArray(images) ? images.map(media) : [],
            views: c.views, clicks: c.clicks, conversions: c.conversions,
          })
        }
        return reply({data})
      }
      if(path.startsWith('appointment-ratings/')){
        const [,serviceId,rawIds]=path.split('/')
        const ids=rawIds.split(',')
        const filters=ids.map((id,i)=>'filters[appointment][id][$in]['+i+']='+id).join('&')
        const r=await fetch(base+'/ratings?filters[service][id][$eq]='+serviceId+'&'+filters+'&sort=id:desc&pagination[pageSize]=100',
          {headers:{Authorization:auth},cache:'no-store',redirect:'error'})
        if(!r.ok)return reply({message:'Puanlar alınamadı.'},r.status)
        const data=[]
        for(const item of (await r.json()).data){
          const a=item.attributes??item
          const id=Number(a.appointment?.data?.id??a.appointment?.id)
          const value=Number(a.value)
          if(ids.includes(String(id)) && String(a.service?.data?.id??a.service?.id)===serviceId &&
            Number.isInteger(value)&&value>=1&&value<=5)data.push({id,value})
        }
        return reply({data})
      }
      if(path==='story-upload') {
        const form=await req.formData(); const file=form.get('files');
        if(!file || typeof file==='string' || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024)return reply({message:'JPEG, PNG veya WebP biçiminde, en fazla 5 MB bir görsel seçin.'},400)
        const upload=new FormData(); upload.append('files',file); const r=await fetch(base+'/upload',{method:'POST',headers:{Authorization:auth},body:upload,redirect:'error'}); return reply(await r.json(),r.status)
      }
    }
    const staffList = path === 'technicians' && req.method === 'GET' && service
    const manageStaff = req.nextUrl.searchParams.get('view') === 'management'
    const response = await fetch(
      base +
        '/' +
        (path.startsWith('customer-reviews/batch/') ? 'customer-reviews/batch?ids='+path.split('/')[2] : path.startsWith('business-reviews/') ? 'ratings?filters[service][id][$eq]=' + path.split('/')[1] + '&populate[user][fields][0]=name&populate[user][fields][1]=surname&populate[user][fields][2]=username&populate[user][populate][avatar][fields][0]=url&sort=createdAt:desc&pagination[pageSize]=100&pagination[page]=' + path.split('/')[2] : path.startsWith('business-settlements/') ? 'randevu-hesaplasmalari?filters[servis][id][$eq]=' + path.split('/')[1] + '&populate[servis][fields][0]=id&populate[randevu][fields][0]=id&populate[randevu][fields][1]=status&populate[randevu][fields][2]=matchedDate&populate[randevu][fields][3]=selected_services&populate[randevu][fields][4]=paymentMethod&populate[randevu][populate][vehicle][fields][0]=brand&populate[randevu][populate][vehicle][fields][1]=model&populate[randevu][populate][vehicle][fields][2]=plate&populate[kullanici][fields][0]=name&populate[kullanici][fields][1]=surname&populate[kullanici][fields][2]=username&sort=createdAt:desc&pagination[pageSize]=100&pagination[page]=' + path.split('/')[2] : path === 'privacy-profile' ? 'users/me' : path === 'account'
          ? 'users/me?populate[services][populate]=ProfilePicture'
          : path.startsWith('services/') && req.method === 'GET'
            ? path + '?populate[working_hours][populate]=*&populate[ProfilePicture][fields][0]=url&populate[gallery][fields][0]=url&populate[categories][fields][0]=id'
            : staffList
              ? 'technicians?filters[service][id][$eq]=' + service + (manageStaff
                ? '&populate=*&pagination[limit]=100&sort=createdAt:desc'
                : '&pagination[limit]=100&sort=name:asc')
              : path + (service ? '?service=' + service : path==='technicians' && req.method==='GET' ? '?pagination[limit]=100' : '')),
      {
        method: req.method,
        cache: 'no-store',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
        body: ['POST', 'PUT', 'PATCH'].includes(req.method) ? JSON.stringify(await req.json().catch(() => ({}))) : undefined,
      },
    )
    const raw = response.status === 204 ? { ok: true } : await response.json()
    if (!response.ok || raw.success === false)
      return reply(
        { message: raw.error?.message || raw.message || 'İşlem gerçekleştirilemedi', code: typeof raw.error?.details?.code === 'string' ? raw.error.details.code : undefined },
        response.ok ? 422 : response.status,
      )
    if (path.startsWith('business-settlements/')) {
      const serviceId = Number(path.split('/')[1])
      const data = []
      // Settlement responses may contain bank details, provider identifiers and free-form audit logs.
      for (const item of raw.data) {
        const a = item.attributes ?? item
        if (Number(a.servis?.data?.id ?? a.servis?.id) !== serviceId) continue
        const {createdAt, odenen_tutar, komisyon_orani, platform_komisyonu, servis_payi,
          kullanici_iade, durum, senaryo, odeme_kanali, sgate_released_at, odeme_tarihi,
          tamamlandi_at, platform_kredi_faturasi} = a
        const appointment = a.randevu?.data ?? a.randevu
        const visit = appointment?.attributes ?? appointment
        const customer = a.kullanici?.data ?? a.kullanici
        const person = customer?.attributes ?? customer
        const vehicle = visit?.vehicle?.data ?? visit?.vehicle
        const car = vehicle?.attributes ?? vehicle
        const slot = visit?.matchedDate?.[0]
        const visitId = Number(appointment?.id)
        data.push({id:item.id, attributes:{
          createdAt, odenen_tutar, komisyon_orani, platform_komisyonu, servis_payi,
          kullanici_iade, durum, senaryo, odeme_kanali, sgate_released_at, odeme_tarihi,
          tamamlandi_at, platform_kredi_faturasi,
          visit: Number.isSafeInteger(visitId) && visitId > 0 ? {
            id:visitId, status:visit.status, paymentMethod:visit.paymentMethod,
            appointmentDate:slot?.date, timeSlot:slot?.timeSlot,
            customerName:[person?.name, person?.surname].filter(Boolean).join(' ') || person?.username,
            vehicleBrand:car?.brand, vehicleModel:car?.model, vehiclePlate:car?.plate,
            serviceItems:Array.isArray(visit.selected_services)
              ? visit.selected_services.map((v:{serviceName?:string; name?:string; price?:number}) =>
                ({name:v.serviceName || v.name || 'Hizmet',price:Number(v.price)||0})) : [],
          } : null,
        }})
      }
      return reply({data,meta:{pagination:raw.meta?.pagination}})
    }
    if(path==='privacy-profile') { const {id,username,email,name,surname,firstName,lastName,phone,consent_marketing_accepted,consent_terms_version,consent_kvkk_version}=raw; return reply({id,username,email,name,surname,firstName,lastName,phone,consent_marketing_accepted,consent_terms_version,consent_kvkk_version}) }
    if (path === 'account') {
      const owned = new Map<number, { id: number; name: string; service_type?: string; location: string; picture: string }>()
      for (const row of [...(Array.isArray(raw.services) ? raw.services : []), raw.service]) {
        if (!row?.id || owned.has(row.id)) continue
        const service = row.attributes ?? row
        const place = service.district || service.location
        const photo = service.ProfilePicture?.url ?? service.ProfilePicture?.data?.attributes?.url
        owned.set(row.id, {
          id: row.id, name: service.name,
          service_type: typeof service.service_type === 'string' ? service.service_type : undefined,
          location: typeof place === 'string' ? place : '',
          picture: typeof photo !== 'string' || !photo ? '' : /^https?:\/\//.test(photo) ? photo : base.replace(/\/api$/, '') + photo,
        })
      }
      const services = Array.from(owned.values())
      return reply({ id: raw.id, services, service: services[0] || null })
    }
    if (path.startsWith('payment/pending/'))
      return reply({ status: raw.status, appointmentId: raw.appointmentId, error: raw.error })
    return reply(raw)
  } catch {
    return reply({ message: 'Servise ulaşılamadı. İşlemi tekrarlamadan önce kaydı kontrol edin.' }, 502)
  }
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE, handle as PATCH }
