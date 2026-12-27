import { useState } from 'react'
import type { OfferDetails } from '@/lib/pastOffer'
import { money } from '@/lib/paymentStatus'

const zone = { timeZone: 'Europe/Istanbul' }
export function offerDay(value: string) {
  return value ? new Date(value).toLocaleDateString('tr-TR', { ...zone, day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
function dateTime(value: string, allDay = false) {
  if (!value) return ''
  if (allDay) return offerDay(value) + ' (Tüm Gün)'
  const time = new Date(value).toLocaleTimeString('tr-TR', { ...zone, hour: '2-digit', minute: '2-digit' })
  const range = time < '09:00' || time >= '18:00' ? time
    : time < '12:00' ? '09:00-12:00' : time < '15:00' ? '12:00-15:00' : '15:00-18:00'
  return offerDay(value) + ' ' + range
}
const km = (value: string) => value && Number.isFinite(Number(value)) ? Number(value).toLocaleString('tr-TR') + ' km' : value
type Entry = [string, string]
export default function OfferInfo({ info, name, owner = false, category, note }: {
  info: OfferDetails; name: string; owner?: boolean; category: string; note?: string
}) {
  const [active, expand] = useState('')
  const car = info.vehicle
  function section(title: string, entries: Entry[]) {
    const open = active === title
    return <div className="border-t border-th-border/15">
      <button type="button" className="flex min-h-12 w-full items-center justify-between text-left font-bold"
        aria-expanded={open} onClick={() => expand(open ? '' : title)}>
        {title}<span aria-hidden>{open ? '−' : '+'}</span>
      </button>
      {open && <dl className="space-y-3 pb-4 text-sm">
        {entries.map(([label, value]) => <div className="grid grid-cols-[2fr_3fr] gap-3" key={label}>
          <dt className="text-th-fg-sub">{label}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-words text-right font-medium">{value || 'Belirtilmemiş'}</dd>
        </div>)}
      </dl>}
    </div>
  }
  return <div className="text-th-fg">
    {section('Genel Bilgiler', [
      [owner ? 'Kullanıcı' : 'Servis', name], ['Hizmet Türü', category],
      ['Araç Sorunu', info.fault], ['Servis Adresi', info.serviceAddress || 'Adres bilgisi mevcut değil'],
      ...(info.technician ? [['Teknisyen', info.technician] as Entry] : []),
    ])}
    {car && section('Araç Bilgileri', [
      ['Araç', [car.brand, car.model].filter(Boolean).join(' ')], ['Yıl', car.year], ['Model', car.model],
      ['Plaka', car.plate], ['Yakıt Türü', car.fuel], ['Kilometre', km(car.mileage)],
      ['Son Bakım KM', km(car.maintenance)], ['Son Muayene', offerDay(car.inspection)],
    ])}
    {section('Tarih Bilgileri', [
      ['Oluşturulma', dateTime(info.created)],
      ...(info.preferred ? [['Tercih Edilen', dateTime(info.preferred, info.preferredAllDay)] as Entry] : []),
      ['Teklif Tarihi', offerDay(info.offered)],
      ['Randevu', info.slot ? offerDay(info.matched) + ' (' + info.slot + ')' : dateTime(info.matched)],
      ['Tamamlanma', offerDay(info.completed) || dateTime(info.completedAt)],
      ['Ödenecek Tutar', info.payment === null ? '' : money(info.payment)],
    ])}
    {section('Ek Bilgiler', [
      ['Randevu Notu', note || 'Not eklenmemiş'],
      ...(info.condition.length ? [['Araç Durumu', info.condition.join(', ')] as Entry] : []),
      ['Acil Durum', info.urgent ? 'Acil' : 'Normal'],
      ...(info.attachments.length ? [['Ekler', info.attachments.join('\n')] as Entry] : []),
    ])}
  </div>
}
