import { discountText, formatMoney, type Campaign, type Pricing } from './homeRules'
import { CAMPAIGN_SERVICE_LABELS, conflictsWithSelection, SERVICE_LABELS } from './washCatalog'
import { bestWashOffer } from './wash'

export const STORY_MS = 10000
export const HOLD_MS = 150
export const SWIPE_PX = 100

export type Story = Campaign & {
  description:string
  createdAt?:string
  service:{id:number; name:string; image:string|null; location:string; sample:boolean}|null
  background:string|null
  image:string|null
  gradient:[string,string]
  prices:ReturnType<typeof storyPrices>
  packagePrice?:number
}

export function storyBackground(key: unknown) {
  return typeof key==='string' && /^bg_(?:10|[1-9])$/.test(key)
    ? '/discount-backgrounds/'+key.slice(3)+'.webp' : null
}

export function storyColor(value:unknown, fallback:string) {
  return typeof value==='string' && /^#[a-f\d]{6}$/i.test(value) ? value : fallback
}

// Never mix classes or apply a fixed basket discount to each service.
export function storyPrices(pricing:Pricing, c:Campaign) {
  const keys=c.applicableServices
  if (!pricing || !keys.length || keys.some((key,i)=>!Object.hasOwn(SERVICE_LABELS,key) || conflictsWithSelection(key,keys.slice(0,i)))) return null
  for (const vehicle of ['binek','otomobil','suv','minibus','pickup']) {
    const items=keys.map(serviceKey=>{
      const entry=pricing[serviceKey]?.[vehicle]
      return {serviceKey,serviceName:SERVICE_LABELS[serviceKey],duration:0,price:entry?.active ? Number(entry.price) : 0}
    })
    if (items.some(item=>!Number.isFinite(item.price) || item.price<=0)) continue
    const type=vehicle==='binek'?'otomobil':vehicle
    const {savings}=bestWashOffer([{id:c.id,title:c.title,campaign_type:c.campaignType,discount_type:c.discountType,
      discount_value:c.discountValue,applicable_vehicle_types:c.applicableVehicleTypes,
      min_order_amount:c.minOrderAmount,max_discount_amount:c.maxDiscountAmount ?? undefined}],items,type)
    if (!savings) continue
    const original=Math.round(items.reduce((sum,item)=>sum+item.price,0)*100)/100
    return {original,discounted:Math.round((original-savings)*100)/100,vehicle:type}
  }
  return null
}

export function storyAge(createdAt?:string, now=Date.now()) {
  if (!createdAt) return ''
  const seconds=Math.floor((now-Date.parse(createdAt))/1000)
  if (!Number.isFinite(seconds) || seconds<0) return ''
  if (seconds<60) return seconds+'sn'
  if (seconds<3600) return Math.floor(seconds/60)+'dk'
  if (seconds<86400) return Math.floor(seconds/3600)+'sa'
  if (seconds<604800) return Math.floor(seconds/86400)+'g'
  return Math.floor(seconds/604800)+'h'
}

const days:Record<string,string>={monday:'Pazartesi',tuesday:'Salı',wednesday:'Çarşamba',thursday:'Perşembe',friday:'Cuma',saturday:'Cumartesi',sunday:'Pazar'}
/** Only the fields the preview needs; the customer stories hand in their full Story. */
export type StoryTextCampaign = {
  campaignType:string
  discountType:'percentage'|'fixed_amount'
  discountValue:number
  applicableServices:string[]
  loyaltyWashCount?:number|null
  happyHoursDays?:string[]|null
  happyHoursStart?:string|null
  happyHoursEnd?:string|null
  prices?:ReturnType<typeof storyPrices>|null
  packagePrice?:number|null
}

export function storyText(c:StoryTextCampaign) {
  const discount=discountText(c)
  const count=c.loyaltyWashCount || 5
  const hours=(c.happyHoursStart || '10:00').slice(0,5)+'–'+(c.happyHoursEnd || '14:00').slice(0,5)
  const weekdays=c.happyHoursDays?.map(d=>days[d] || d).join(', ') || 'Belirlenen'
  const labels:Record<string,[string,string,string]>={
    first_wash:['İlk Yıkama','İLK YIKAMA İNDİRİMİ','Bu serviste aracınızı ilk kez yıkattığınızda belirtilen hizmetlerde geçerlidir.'],
    loyalty:['Müdavim','HER '+count+'. YIKAMADA '+discount+' İNDİRİM','Bu serviste her '+count+'. yıkamada '+discount+' indirim kazanırsınız.'],
    happy_hours:['Fırsat Saati','FIRSAT SAATİ '+hours,weekdays+' günleri '+hours+' saatleri arasında geçerlidir.'],
    vip_package:['Hizmet İndirimi','ÖZEL TEKLİF','Belirtilen hizmetlerde özel indirim fırsatı.'],
  }
  const [type,badge,description]=labels[c.campaignType] ?? ['Kampanya','KAMPANYA','Bu kampanyadan yararlanmak için randevu alın.']
  const services=c.applicableServices.map(key=>CAMPAIGN_SERVICE_LABELS[key] || key)
  const fallback=c.campaignType==='vip_package' && c.packagePrice ? formatMoney(c.packagePrice) : discount+' İndirim'
  return {type,badge,description,services,discount,fallback,
    priceLabel:c.campaignType==='loyalty'?'HER '+count+'. YIKAMADA':c.prices?'FIRSAT FİYATI':'KAMPANYA İNDİRİMİ'}
}

export function storyBooking(c:Story,now=Date.now()) {
  if (!c.service || !Number.isSafeInteger(c.service.id) || c.service.id<=0) return {reason:'İşletme bilgisi bulunamadı.'}
  if (c.service.sample) return {reason:'Örnek işletme randevu kabul etmiyor.'}
  if (c.endDate && !(Date.parse(c.endDate)>now)) return {reason:'Kampanyanın süresi doldu.'}
  return {url:'/randevu?serviceId='+c.service.id+'&campaign='+c.id}
}

export function storyGesture(ms:number,x:number,width:number,dx:number,dy:number) {
  if (dy>SWIPE_PX) return 'close'
  if (ms>=HOLD_MS || Math.abs(dx)>10 || Math.abs(dy)>10) return 'stay'
  return x<width/3?'previous':'next'
}
