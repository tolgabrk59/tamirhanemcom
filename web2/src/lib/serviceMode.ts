export const serviceLabels = {
  car_wash: 'Oto Yıkama',
  industrial: 'Oto Sanayi',
  roadside: 'Yol Yardım',
  car_rental: 'Araç Kiralama',
  insurance: 'Sigorta / Kasko',
  all: 'Tüm Hizmetler',
}
export type ServiceMode = keyof typeof serviceLabels
export const serviceModes=Object.keys(serviceLabels) as ServiceMode[]
// Web targets per mode; the wash home and the wash category list are unchanged.
const servicePages:Partial<Record<ServiceMode,string>>={
  car_wash:'/oto-yikama',
  industrial:'/oto-sanayi',
  insurance:'/oto-sigorta',
  car_rental:'/oto-kiralama',
  // /servis-ara filters by tip (CATEGORY_TYPES); tip=all is its unfiltered "Ana Kategori" entry.
  roadside:'/servis-ara?tip=roadside',
  all:'/servis-ara?tip=all',
}
export function serviceDestination(mode:ServiceMode, enabled:ServiceMode[], washKey?:string) {
  if (!enabled.includes(mode)) return null
  if (mode==='car_wash' && washKey) return '/servis-ara?tip=car_wash&hizmet='+encodeURIComponent(washKey)
  return servicePages[mode] ?? null
}

export function regionInput(city:unknown,district:unknown='') {
  const place=/^[\p{L}][\p{L}\s.'-]+$/u
  // 2026-12-29 (p24-c): a district may open with a number (Samsun's 19 Mayıs) as long as it has a letter; a bare number is still refused.
  const ilcePlace=/^[\p{L}\d][\p{L}\d\s.'-]+$/u
  if(typeof city!=='string'||typeof district!=='string')return null
  const il=city.replace(/\s+/g,' ').trim()
  const ilce=district.replace(/\s+/g,' ').trim()
  return il.length<=40 && place.test(il) && ilce.length<=60 && (!ilce || (ilcePlace.test(ilce) && /\p{L}/u.test(ilce))) ? {il,ilce} : null
}

export function enabledModes(disabled: unknown): ServiceMode[] {
  if (!Array.isArray(disabled)) return ['car_wash']
  return serviceModes.filter(key => !disabled.includes(key))
}

/** The car_wash flag closes only /hizmet-sec (D1). Lists, detail and booking always treat wash as open,
 *  also before the flags arrive; every other type stays closed until its flag says otherwise. */
export function bookableModes(flags: readonly ServiceMode[] | undefined): ServiceMode[] {
  return [...new Set<ServiceMode>(['car_wash', ...(flags ?? [])])]
}

/** A visitor who came for an offered type other than wash waits for the flags: booking before they arrive
 *  would silently turn the request into a wash. A wash key, a wash tip or no tip never waits (D1). */
export function awaitsFlags(flags: readonly ServiceMode[] | undefined, tip: string | null | undefined, serviceTypes: readonly string[] | undefined, washKey?: string): boolean {
  return !flags && !washKey && !!tip && tip !== 'all' && tip !== 'car_wash' && !!serviceTypes?.includes(tip)
}

export function selectedMode(enabled: ServiceMode[], stored: string | null) {
  const choice = enabled.find(key => key === stored) ?? (enabled.includes('all') ? 'all' : enabled[0])
  // The mobile insurance entry opens the general service flow.
  return { choice, type: choice === 'insurance' ? 'all' : choice }
}
