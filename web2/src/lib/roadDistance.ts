import { pointValid } from './favoriteRules'
import type { LatLng } from './discovery'

export type ServicePoint = { id: number; latitude?: number | null; longitude?: number | null }
export type Road = { km: number | null; minutes: number | null }
export const validPoint = (s: Pick<ServicePoint,'latitude'|'longitude'>): s is LatLng =>
  pointValid(s.latitude ?? NaN, s.longitude ?? NaN)
export function drivingLink(s: ServicePoint) {
  return validPoint(s) ? 'https://www.google.com/maps/dir/?api=1&destination=' +
    s.latitude + ',' + s.longitude + '&travelmode=driving' : null
}
export function driveTime(km: number | undefined, minutes?: number | null) {
  if (minutes != null) return Math.max(1, Math.round(minutes)) + ' dk'
  if (km == null) return ''
  const speed = km < 5 ? 20 : km < 20 ? 30 : km < 50 ? 45 : 60
  return '≈ ' + Math.max(1, Math.round(km * 60 / speed)) + ' dk'
}
export function roadKey(origin: LatLng, service: LatLng) {
  return origin.latitude.toFixed(4) + ',' + origin.longitude.toFixed(4) + '>' +
    service.latitude.toFixed(5) + ',' + service.longitude.toFixed(5)
}
export function roadTargets(origin: LatLng | null, services: ServicePoint[], resolveMissing = false) {
  if (!origin || !validPoint(origin)) return []
  const targets = new Map<number,string>()
  for (const s of services) if (validPoint(s)) targets.set(s.id,roadKey(origin,s))
  // services-with-campaigns omits coordinates. Only the server can resolve these IDs.
  if (resolveMissing) for (const s of services) {
    if (!targets.has(s.id) && Number.isSafeInteger(s.id) && s.id > 0 && s.latitude == null && s.longitude == null)
      targets.set(s.id,'')
  }
  return Array.from(targets, ([id,key]) => ({id,key}))
}
