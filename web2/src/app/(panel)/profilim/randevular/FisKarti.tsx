'use client'
/*
 Receipt card of a past visit (mobile components/pastAppointments/GecmisRandevuParcalari.tsx, FisKarti 271-440):
 the date block, the business or customer with the status pill, the TR plate badge, the service chips with "+N" (FisBaslik);
 the perforation (FisAyirici, Kesik 259-269); the price, struck when cancelled, with the line under it (FisFiyat 389-397).
 The card around them, its actions and the payment strip stay those of the list (AppointmentList).
*/
import type { LucideIcon } from '@/components/icons'
import { IonCheckmarkCircle, IonCloseCircle, IonLocationOutline, IonTime, MciAutoFix, MciCarSeat, MciCarWash, MciEngineOutline, MciTire, MciWaterOutline } from '@/components/icons/mobil'
import { money } from '@/lib/paymentStatus'
import { altBilgi, DURUM_RENK_YEDEK, DURUM_YAZI, durumEtiketi, durumRengi, gorunenHizmetler, hizmetIkonu, kisaAdres, plakaYazi, randevuTuru, TARIH_RENK, TARIH_YAZI, tamTarihYazi, tarihParcalari, type HizmetIkonu, type Tur } from '@/lib/fisKarti'
import type { Appointment } from './AppointmentList'

type Props = { a: Appointment; owner: boolean; status: string }
type HapProps = { status: string; owner: boolean; tur?: Tur; teslimat?: boolean }
type FiyatProps = { a: Appointment; etiket?: string }

const IKONLAR: Record<HizmetIkonu, LucideIcon> = { koltuk: MciCarSeat, cila: MciAutoFix, motor: MciEngineOutline, jant: MciTire, su: MciWaterOutline }
const DURUM_IKON: Record<Tur, LucideIcon> = { iptal: IonCloseCircle, gelmedi: IonTime, tamam: IonCheckmarkCircle }

/** 334-339: the status pill: a tint of the tone of the status (287) with the words of the status (288). 112 px and one line (598-599): a long
 *  status is cut with an ellipsis on the phone too ("KATILIM SAĞLANAMADI", carwashStatus.ts:135); the whole text stays in the DOM for a screen
 *  reader, the title shows it on hover. Without tur: the desktop list row and the chosen visit beside it, 12 px, never cut and without an icon
 *  (tur knows finished visits only: a waiting request would get the check mark). teslimat: a delivery sentence (deliveryView) is no status:
 *  the fallback tone, in capitals like the card title it stands for. */
export function DurumHapi({ status, owner, tur, teslimat }: HapProps) {
  const renk = teslimat ? DURUM_RENK_YEDEK : durumRengi(status)
  const etiket = durumEtiketi(status, owner)
  const [yaziAcik, yaziKoyu] = DURUM_YAZI[renk] || DURUM_YAZI[DURUM_RENK_YEDEK]
  const DurumIkon = tur && DURUM_IKON[tur]
  const kalip = !tur
    ? 'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ' + (teslimat ? 'uppercase ' : '')
    : 'inline-flex max-w-[112px] shrink-0 items-center gap-[3px] rounded-full px-[7px] py-[3.5px] text-[9.5px] font-semibold '
  return (
    <span title={etiket} className={kalip + yaziAcik + ' ' + yaziKoyu} style={{ backgroundColor: renk + '17' }}>
      {DurumIkon && <DurumIkon size={11} aria-hidden />}
      <span className={tur && 'truncate'}>{etiket}</span>
    </span>
  )
}

/** 301-376: the top of the receipt. */
export default function FisBaslik({ a, owner, status }: Props) {
  const tur = randevuTuru(a.status)
  const [from, to] = TARIH_RENK[tur]
  const z = tarihParcalari(a.appointmentDate, a.timeSlot)
  // 325-332: the short address of the service under its name. The business card names the customer: no address under it (325 reads a.service?.address).
  const adres = owner ? '' : kisaAdres(a.serviceAddress)
  const { gorunen, fazla } = gorunenHizmetler(a.services)
  const gizli = a.services.slice(gorunen.length)
  const plate = plakaYazi(a.vehiclePlate)
  const arac = [a.vehicleBrand, a.vehicleModel].filter(Boolean).join(' ')
  const tamTarih = tamTarihYazi(a.appointmentDate, a.timeSlot)
  return (
    <div className="flex gap-3 pt-3 pb-2.5">
      {/* The card (panel: p-4) gives the side padding: the payment line and the price start at the same left edge (585: padding 12 in the mobile card, which has none). */}
      {/* 302-310: 54 px wide, the day, the month, and the time under a hairline. The block's own colours in both themes. */}
      <div aria-hidden className="tarih-blok w-[54px] shrink-0 self-start rounded-2xl pt-[7px] pb-1.5 text-center" style={{ background: `linear-gradient(160deg, ${from}, ${to})`, color: TARIH_YAZI }}>
        <div className="text-[21px] leading-6 font-bold tabular-nums">{z ? z.gun : '--'}</div>
        <div className="text-[10px] font-semibold tracking-[1px]">{z ? z.ay : ''}</div>
        {!!z?.saat && <div className="mt-[5px] border-t border-white/60 pt-1 text-[10.5px] font-medium tabular-nums">{z.saat}</div>}
      </div>
      {/* The block is for the eye: a screen reader gets the whole date and the whole slot here. */}
      {!!tamTarih && <span className="sr-only">{tamTarih}</span>}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          {/* 314-320, 547: the photo of the business, or its stand-in: mobile's car-wash without its blue disc. */}
          <span aria-hidden className="grid size-[30px] shrink-0 place-items-center"><MciCarWash size={24} className="text-[#3B8FD9]" /></span>
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-sm font-semibold">
              {owner ? a.customerName || 'Müşteri #' + a.id : a.serviceName || 'Oto Yıkama Servisi'}
            </strong>
            {/* 325-332, 596-597: the short address with a location mark under the name, one line. Mobile's #8E8A80 reads 3.3:1 on the white
                card; the muted text colour of the panel reads 4.5:1 in both themes. */}
            {!!adres && (
              <span className="adres-satir mt-px flex items-center gap-0.5 text-[11px] text-th-fg-sub">
                <IonLocationOutline size={11} aria-hidden className="shrink-0" />
                <span className="truncate">{adres}</span>
              </span>
            )}
          </span>
          {/* 287-288: the status shown (the list's delivery sentence or display status), for the customer or the business. */}
          <DurumHapi status={status} owner={owner} tur={tur} />
        </div>
        {(!!plate || !!arac) && (
          <div className="flex items-center gap-[7px]">
            {/* 345-350: the plate: a blue TR strip and the plate in capitals. */}
            {!!plate && (
              <span className="inline-flex h-5 shrink-0 overflow-hidden rounded-[5px] border border-[#D9DEE8] bg-white">
                <span className="flex w-3 items-end justify-center bg-[#2457C5] pb-0.5 text-[6.5px] font-bold leading-none text-white">TR</span>
                <span className="self-center px-1.5 text-[10.5px] font-semibold tracking-[0.8px] text-[#5A5A5A]">{plate}</span>
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-[11.5px] text-th-fg-sub">{arac}</span>
          </div>
        )}
        {/* 358-374: up to two service chips, then "+N". */}
        {gorunen.length > 0 && (
          <div className="flex flex-wrap gap-[5px]">
            {gorunen.map((hizmet, i) => {
              const Icon = IKONLAR[hizmetIkonu(hizmet)]
              return (
                <span key={i} className="inline-flex max-w-[150px] items-center gap-[3px] rounded-lg border border-[#F1EAD6] bg-white/80 px-2 py-1 text-[10.5px] font-medium text-[#5A5A5A] dark:border-th-border/40 dark:bg-th-bg-alt dark:text-th-fg">
                  <Icon size={11} className="shrink-0 text-[#8A6A00] dark:text-brand-500" aria-hidden />
                  <span className="truncate">{hizmet}</span>
                </span>
              )
            })}
            {fazla > 0 && (
              <span className="rounded-lg border border-[#FFE48A] bg-[#FFF4C7] px-2 py-1 text-[10.5px] font-medium text-[#5A5A5A]">+{fazla}</span>
            )}
            {/* 290-292 hide the rest for the eye; a screen reader still hears them. */}
            {gizli.length > 0 && <span className="sr-only">Diğer hizmetler: {gizli.join(', ')}</span>}
          </div>
        )}
      </div>
    </div>
  )
}

/** 259-269, 635-646: the perforation. The card clips (overflow-hidden, 583): each 16 px notch sits half outside the edge, the
 *  dashes run between them (14 px in), across the whole width of the card past the padding of the panel (-mx-4). */
export function FisAyirici() {
  return (
    <div aria-hidden className="relative -mx-4 h-3.5">
      <div className="absolute inset-x-3.5 top-1/2 border-t border-dashed border-[#E8DDBE] dark:border-th-border/40" />
      <span className="absolute -left-2 top-1/2 size-4 -translate-y-1/2 rounded-full border border-[#EFE4C4] bg-[var(--surface)] dark:border-th-border/30" />
      <span className="absolute -right-2 top-1/2 size-4 -translate-y-1/2 rounded-full border border-[#EFE4C4] bg-[var(--surface)] dark:border-th-border/30" />
    </div>
  )
}

/** 389-397, 647-651: the price, struck and grey when cancelled, and the line under it; the payment and refund words (etiket) follow it. */
export function FisFiyat({ a, etiket }: FiyatProps) {
  const tur = randevuTuru(a.status)
  const alt = [altBilgi({ duration: a.duration, tur, paymentMethod: a.paymentMethod }), etiket].filter(Boolean).join(' · ')
  return (
    <div className="min-w-0 flex-1">
      <strong className={'block text-[17px] font-bold tabular-nums ' + (tur === 'iptal' ? 'text-th-fg-sub line-through' : 'text-[#0F7B3F] dark:text-emerald-400')}>
        {money(Number(a.price) || 0)}
      </strong>
      {!!alt && <span className="block text-[10.5px] text-th-fg-sub">{alt}</span>}
    </div>
  )
}
