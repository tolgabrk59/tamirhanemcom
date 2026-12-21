import { NextRequest, NextResponse } from 'next/server'
import { regionInput, serviceModes } from '@/lib/serviceMode'
const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
const rules: Record<string, RegExp> = {
  GET: /^(business-campaigns\/[1-9]\d{0,14}|questions\/wash-services|appointments\/[1-9]\d{0,14}\/odeme-durumu|appointments-odeme-durumu|questions\/my-questions|service-user-wash-counts\/my-all-service-stats|questions\/service-questions|legal-consent\/status|appointment-ratings\/[1-9]\d{0,14}\/[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,19}|customer-profile\/detail\/[1-9]\d{0,14}\/[1-9]\d{0,14}|customer-profile\/batch\/[1-9]\d{0,14}\/[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,49}|browser-push\/key|referrals\/my-code|hizmet-bekleme|bolge-bekleme\/durum|service-flags|customer-reviews\/batch\/[1-9]\d{0,14}(?:,[1-9]\d{0,14}){0,99}|customer-reviews\/can-review\/[1-9]\d*|user-consents|privacy-profile|notifications\/preferences|kullanici-engelleri|support-conversations\/(my|category\/(payment|account|appointment|app|feedback|other)|[1-9]\d*)|business-reviews\/[1-9]\d*\/[1-9]\d{0,3}|business-settlements\/[1-9]\d*\/[1-9]\d{0,3}|services\/[1-9]\d*|wash-home-campaigns\/my-service|app-config|service-discounts\/(active|my)|wash-home-campaigns\/grouped|platform-loyalty\/(my-status|eligible-services)|service-user-wash-counts\/(?:my-loyalty-progress|my-status\/[1-9]\d{0,14})|technicians(\/atamalar)?|saat-kapatmalari\/(benim|servis\/[1-9]\d*)|payment\/pending\/[1-9]\d*|account)$/,
  POST: /^(servis-islem-gecikmeleri|questions\/ask|wash-home-campaigns\/[1-9]\d*\/click|legal-consent\/accept|browser-push\/(subscribe|remove)|hizmet-bekleme|bolge-bekleme|icerik-bildirimleri|kullanici-engelleri|ratings|customer-reviews|user-consents|support-conversations\/(start|[1-9]\d*\/message)|story-upload|wash-home-campaigns\/my-service|appointments\/[1-9]\d*\/(hide-history|customer-no-show|no-show|extend-duration|refund-wallet|refund-card|customer-report-progress|confirm-attendance|archive|cancel|report-delay|report-issue|accept|reject|confirm-completion|vehicle-delivered|vehicle-received|send-reminder|request-new-date|matchDate|service-cancel)|technicians|saat-kapatmalari)$/,
  PUT: /^(appointment-note\/[1-9]\d{0,14}|user-preference|questions\/[1-9]\d*\/answer|notifications\/preferences|support-conversations\/[1-9]\d*\/read|services\/[1-9]\d*|wash-home-campaigns\/my-service\/[1-9]\d*|appointments\/[1-9]\d*\/(technician|update-progress)|technicians\/[1-9]\d*)$/,
  PATCH: /^wash-home-campaigns\/my-service\/[1-9]\d*\/toggle-active$/,
  DELETE: /^(users\/delete-account$|kullanici-engelleri|support-conversations|wash-home-campaigns\/my-service|technicians|saat-kapatmalari)\/[1-9]\d*$/,
}
// One Web2 process only. The backend owns durable uniqueness across replicas.
const joining = new Map<string, {body:string; response:Promise<Response>}>()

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
    !['service-flags','bolge-bekleme/durum','app-config', 'service-discounts/active', 'wash-home-campaigns/grouped'].includes(path)
  )
    return reply({ message: 'Giriş yapın' }, 401)
  try {
    if (path === 'questions/wash-services') {
      const url = base + '/services?populate=ProfilePicture&pagination[pageSize]=1000&sort=name:asc&filters[service_type][$eq]=car_wash'
      const response = await fetch(url, {headers:{Authorization:auth}, cache:'no-store', redirect:'error'})
      if (!response.ok) return reply({message:'Servisler yüklenemedi.'},response.status)
      const {data} = await response.json()
      const services = []
      for (const row of data) {
        const service = row.attributes || row
        if (service.service_type === 'car_wash' && Number.isSafeInteger(row.id) && service.name)
          services.push({id:row.id, name:service.name, location:service.location || ''})
      }
      return reply({data:services})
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
      const input = await req.json().catch(()=>({}))
      let target = path, payload: unknown
      if (path === 'user-preference') {
        if (typeof input.show_only_my_vehicle_content !== 'boolean') return reply({message:'Geçersiz tercih'},400)
        payload = {show_only_my_vehicle_content: input.show_only_my_vehicle_content}
      } else if (path === 'servis-islem-gecikmeleri') {
        const id = Number(input.data?.appointmentId)
        if (!Number.isInteger(id) || id < 1) return reply({message:'Geçersiz randevu'},400)
        payload = {data:{appointmentId:id}}
      } else {
        const note = typeof input.data?.pastnote === 'string' ? input.data.pastnote.trim() : ''
        if (!note || note.length > 2000) return reply({message:'Lütfen bir not girin.'},400)
        target = 'appointments/'+path.split('/')[1]
        payload = {data:{pastnote:note}}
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
    if (path === 'service-flags' || (path==='hizmet-bekleme' && req.method==='POST')) {
      // Mirror configStore: no flags uses defaults, flags without service_types enable nothing.
      let types: Record<string, {enabled?: boolean}> | undefined
      try {
        const res = await fetch(base + '/configs?populate=*', {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(4000)})
        if (res.ok) {
          const config = (await res.json()).data?.[0]
          const flags = (config?.attributes ?? config)?.feature_flags
          if (flags) types = flags.service_types || {}
        }
      } catch { /* Expo defaults to car wash on a cold start. */ }
      const disabled = serviceModes.filter(key => types ? types[key]?.enabled !== true : key !== 'car_wash')
      if(path==='service-flags')return reply({disabled},types?200:503)
      const input=await req.json().catch(()=>null)
      const hizmetTuru=input?.hizmetTuru
      if(!serviceModes.includes(hizmetTuru))return reply({message:'Geçersiz hizmet.'},400)
      if(!types)return reply({message:'Hizmet durumu doğrulanamadı.'},503)
      if(!disabled.includes(hizmetTuru))return reply({message:'Bu hizmet artık açık. Sayfayı yenileyin.'},409)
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
    if (path.startsWith('business-campaigns/') || path === 'story-upload' || path.startsWith('appointment-ratings/') || path.startsWith('business-reviews/') || path.startsWith('business-settlements/')) {
      const me = await fetch(base+'/users/me?populate=services',{headers:{Authorization:auth},cache:'no-store',redirect:'error'})
      if(!me.ok)return reply({message:'Unauthorized'},401)
      const user=await me.json(); const owned=[...(Array.isArray(user.services)?user.services:[]),...(user.service?[user.service]:[])];
      if(!owned.length || (path!=='story-upload' && !owned.some((v:{id:number})=>String(v.id)===path.split('/')[1])))return reply({message:'Forbidden'},403)
      if (path.startsWith('business-campaigns/')) {
        const id = Number(path.split('/')[1])
        const res = await fetch(base + '/wash-home-campaigns?filters[service][id][$eq]=' + id + '&populate=*', {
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
        if(!file || typeof file==='string' || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024)return reply({message:'JPEG, PNG or WebP, max 5 MB'},400)
        const upload=new FormData(); upload.append('files',file); const r=await fetch(base+'/upload',{method:'POST',headers:{Authorization:auth},body:upload,redirect:'error'}); return reply(await r.json(),r.status)
      }
    }
    const staffList = path === 'technicians' && req.method === 'GET' && service
    const manageStaff = req.nextUrl.searchParams.get('view') === 'management'
    const response = await fetch(
      base +
        '/' +
        (path.startsWith('customer-reviews/batch/') ? 'customer-reviews/batch?ids='+path.split('/')[2] : path.startsWith('business-reviews/') ? 'ratings?filters[service][id][$eq]=' + path.split('/')[1] + '&populate[user][fields][0]=name&populate[user][fields][1]=surname&populate[user][fields][2]=username&populate[user][populate][avatar][fields][0]=url&sort=id:desc&pagination[pageSize]=100&pagination[page]=' + path.split('/')[2] : path.startsWith('business-settlements/') ? 'randevu-hesaplasmalari?filters[servis][id][$eq]=' + path.split('/')[1] + '&populate[servis][fields][0]=id&populate[randevu][fields][0]=id&populate[randevu][fields][1]=status&populate[randevu][fields][2]=matchedDate&populate[randevu][fields][3]=selected_services&populate[randevu][fields][4]=paymentMethod&populate[randevu][populate][vehicle][fields][0]=brand&populate[randevu][populate][vehicle][fields][1]=model&populate[randevu][populate][vehicle][fields][2]=plate&populate[kullanici][fields][0]=name&populate[kullanici][fields][1]=surname&populate[kullanici][fields][2]=username&sort=createdAt:desc&pagination[pageSize]=100&pagination[page]=' + path.split('/')[2] : path === 'privacy-profile' ? 'users/me' : path === 'account'
          ? 'users/me?populate=services'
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
      const owned = new Map<number, { id: number; name: string; service_type?: string }>()
      for (const row of [...(Array.isArray(raw.services) ? raw.services : []), raw.service]) {
        if (!row?.id || owned.has(row.id)) continue
        const service = row.attributes ?? row
        owned.set(row.id, {
          id: row.id, name: service.name,
          service_type: typeof service.service_type === 'string' ? service.service_type : undefined,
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
