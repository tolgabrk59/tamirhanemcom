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
export function serviceDestination(mode:ServiceMode, enabled:ServiceMode[], washKey?:string) {
  if (!enabled.includes(mode)) return null
  if (mode==='car_wash' && washKey) return '/servis-ara?tip=car_wash&hizmet='+encodeURIComponent(washKey)
  // Expo's (tabs)/Home is itself a redirect to CarWashHome.
  return '/oto-yikama'
}

export function regionInput(city:unknown,district:unknown='') {
  const place=/^[\p{L}][\p{L}\s.'-]+$/u
  if(typeof city!=='string'||typeof district!=='string')return null
  const il=city.replace(/\s+/g,' ').trim()
  const ilce=district.replace(/\s+/g,' ').trim()
  return il.length<=40 && place.test(il) && ilce.length<=60 && (!ilce || place.test(ilce)) ? {il,ilce} : null
}

export function enabledModes(disabled: unknown): ServiceMode[] {
  if (!Array.isArray(disabled)) return ['car_wash']
  return serviceModes.filter(key => !disabled.includes(key))
}

export function selectedMode(enabled: ServiceMode[], stored: string | null) {
  const choice = enabled.find(key => key === stored) ?? (enabled.includes('all') ? 'all' : enabled[0])
  // The mobile insurance entry opens the general service flow.
  return { choice, type: choice === 'insurance' ? 'all' : choice }
}
