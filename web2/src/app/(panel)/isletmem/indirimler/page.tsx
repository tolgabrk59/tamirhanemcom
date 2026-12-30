'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useState } from 'react'
import {
  IonCheckmarkDoneOutline, IonEyeOutline, IonHandLeftOutline, MciClockOutline, MciCrown, MciDeleteOutline, MciPause, MciPencil, MciPercent, MciPlayCircle, MciPlus, MciRefresh, MciTagMultiple,
  MciTagOffOutline,
} from '@/components/icons/mobil'
import { CAMPAIGN_TYPE_INFO, mediaUrl } from '@/lib/businessRules'
import { formatMoney } from '@/lib/homeRules'
import { mobileButton as btn } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import { Loader as LoadingSpinner } from '@/components/shared/Loader'
import { BusinessPage, DISCOUNTS, ServiceGate, useBusiness, useRouteData, type Loader } from '../BusinessProvider'
import ServiceDiscounts from '../ServiceDiscounts'
import { CAMPAIGNS, approvalState, readCampaigns, washOnly, type Promo } from './CampaignEditor'

export default function Discounts() {
  const { s, service, busy, say, refresh } = useBusiness()
  // null: the list has not answered yet. A failed list never looks empty.
  const [promos, list] = useState<Promo[] | null>(null)
  const [failed, fail] = useState(false)
  // The service discounts keep their own rows: the header Yenile bumps this key for them.
  const [otherKey, bumpOther] = useState(0)
  const [reading, setReading] = useState(true)
  const [otherReading, setOtherReading] = useState(false)
  useRouteData(useCallback<Loader>((id, live, service) => {
    setReading(true)
    return [service.then(async data => {
      if (!washOnly(data)) return
      try {
        const rows = await readCampaigns(id)
        if (live()) { list(rows); fail(false) }
      } catch (e) {
        if (live()) fail(true)
        throw e
      }
    }, () => { /* The page already shows that the business could not be read. */ }).finally(() => { if (live()) setReading(false) })]
  }, []))
  const wash = service ? washOnly(service) : !s.service_type || s.service_type === 'car_wash'
  const reload = () => { say(''); if (wash) void refresh(); else bumpOther(key => key + 1) }
  return (
    <BusinessPage
      variant="list" title="Servis İndirimlerim" subtitle="İndirimlerinizi yönetin"
      actions={
        <button type="button" aria-label="Yenile" disabled={busy || reading || otherReading} onClick={reload}
          className="grid size-11 place-items-center rounded-xl text-th-fg disabled:opacity-50 max-lg:rounded-full max-lg:bg-white/25 max-lg:text-[#4A4A4A]">
          <MciRefresh aria-hidden className="size-5" />
        </button>
      }
    >
      <ServiceGate>{gateService => washOnly(gateService)
        ? <Campaigns promos={promos} failed={failed} />
        : <ServiceDiscounts id={s.id} revision={otherKey} onLoading={setOtherReading} />}</ServiceGate>
    </BusinessPage>
  )
}

function Campaigns({ promos, failed }: { promos: Promo[] | null; failed: boolean }) {
  const { busy, refresh, save, say } = useBusiness()
  if (failed) return <p role="alert">İndirimler alınamadı. <button type="button" className="underline" disabled={busy} onClick={() => void refresh()}>Yeniden dene</button></p>
  if (!promos) return <LoadingSpinner label="İndirimler yükleniyor..." className="flex justify-center" />
  if (!promos.length) return (
    <section id="indirimler" className="rounded-2xl border border-th-border/20 p-6 text-center">
      <MciTagOffOutline aria-hidden className="mx-auto size-16 text-th-fg-sub" />
      <h2 className="mt-2 font-bold">Henüz indirim yok</h2>
      <p className="mt-1 text-sm lg:text-base text-th-fg-sub">İlk indiriminizi oluşturarak müşterilerinize özel fırsatlar sunun</p>
      <Link href={DISCOUNTS + '/yeni'} className={btn + ' mt-4 inline-flex max-lg:mt-6 max-lg:gap-2 max-lg:px-6 max-lg:text-[15px] max-lg:font-bold'}><MciPlus aria-hidden size={20} className="lg:hidden" />İndirim Oluştur</Link>
    </section>
  )
  return (
    <section id="indirimler">
      {/* One link: a FAB under <lg, a plain button from lg. E09-03. */}
      <Link href={DISCOUNTS + '/yeni'} aria-label="İndirim Oluştur"
        className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+24px)] max-lg:[body:has([data-panel-bar])_&]:bottom-[calc(65px+env(safe-area-inset-bottom)+24px)] z-30 grid size-14 place-items-center rounded-full bg-gradient-to-br from-[#FFD32E] to-[#FFC507] text-mobile-ink shadow-lg lg:static lg:mb-3 lg:ml-auto lg:h-11 lg:w-fit lg:rounded-xl lg:px-4 lg:shadow-none">
        <MciPlus aria-hidden className="size-7 lg:hidden" />
        <span className="hidden items-center gap-1.5 text-sm lg:text-base font-bold lg:inline-flex"><MciPlus aria-hidden className="size-4" /> İndirim Oluştur</span>
      </Link>
      <div className="grid gap-4 pb-24 md:grid-cols-2 lg:pb-0 xl:grid-cols-3 xl:items-start">
        {promos.map(c => {
          const image = c.thumbnail_image || c.story_images?.[0]
          const status = approvalState(c)
          const draft = c.publishedAt === null
          const badge = status === 'Yayında' ? { dot: '#10B981', bg: '#D1FAE5' }
            : status === 'Onay bekliyor' ? { dot: '#B45309', bg: '#FEF3C7' }
            : status === 'Süresi Doldu' ? { dot: '#EF4444', bg: '#FEE2E2' } : { dot: '#9CA3AF', bg: '#F3F4F6' }
          const info = CAMPAIGN_TYPE_INFO[c.campaign_type ?? '']
          const [from, to] = info?.gradientColors ?? (['#F093FB', '#F5576C'] as [string, string])
          const pill = c.discount_type === 'percentage' ? '%' + c.discount_value : formatMoney(Number(c.discount_value) || 0)
          const Icon = c.campaign_type === 'loyalty' ? MciCrown : c.campaign_type === 'happy_hours' ? MciClockOutline : c.campaign_type === 'vip_package' ? MciTagMultiple : MciPercent
          return (
            <article key={c.id} aria-label={c.title} className="overflow-hidden rounded-2xl border border-th-border/20 bg-th-border/5 max-lg:border-0 max-lg:bg-white max-lg:shadow-[0_4px_12px_rgba(90,90,90,0.08)] dark:border-solid dark:bg-th-overlay/[0.04]">
              <div className="h-1.5 max-lg:h-[3px] max-lg:![background:#FFC507]" style={{ background: `linear-gradient(90deg, ${from}, ${to})` }} />
              <div className="p-3 max-lg:p-0">
                <div className="max-lg:border-b max-lg:border-[#FFC507]/20 max-lg:bg-[#FFFBEE] max-lg:px-3.5 max-lg:py-3 dark:max-lg:bg-brand-500/10">
                <div className="flex items-center justify-between gap-2">
                  {info ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-th-overlay/5 px-2 py-0.5 text-xs lg:text-sm font-bold text-th-fg max-lg:rounded-md max-lg:text-[11px] max-lg:font-semibold">
                      <Icon aria-hidden className="size-3.5 max-lg:size-3" /> {info.subtitle}
                    </span>
                  ) : <span className="text-xs lg:text-sm font-bold text-th-fg-sub">Eski indirim</span>}
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs lg:text-sm font-bold max-lg:rounded-lg max-lg:text-[11px] max-lg:font-semibold', status === 'Yayında' ? 'max-lg:!text-emerald-800' : status === 'Onay bekliyor' ? 'max-lg:!text-amber-800' : status === 'Süresi Doldu' ? 'max-lg:!text-red-700' : 'max-lg:!text-gray-600')} style={{ backgroundColor: badge.bg, color: badge.dot }}>
                    <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: badge.dot }} /> {status}
                  </span>
                </div>
                <h2 className="mt-2 truncate font-bold max-lg:mt-1.5 max-lg:!text-[15px]">{c.title}</h2>
                <p className="truncate text-sm lg:text-base text-th-fg-sub max-lg:!text-xs max-lg:!text-th-fg-sub">{c.description || 'Açıklama yok'}</p>
                {!info && <span className="block text-xs lg:text-sm text-th-fg-sub">Türü değiştirmediğiniz sürece eski indirim türü korunur.</span>}
                {draft && <span className="mt-1 block text-xs lg:text-sm text-th-fg-sub">Onaylandıktan sonra yayınlanır. Düzenlerseniz yeniden onaya gönderilir.</span>}
                </div>
                <div className="mt-3 flex items-center gap-3 max-lg:mt-0 max-lg:p-3.5">
                  <span className="flex flex-col items-center rounded-xl px-3 py-1.5 text-white max-lg:min-w-20 max-lg:rounded-[14px] max-lg:px-3.5 max-lg:py-2.5 [text-shadow:0_1px_2px_rgba(0,0,0,.6)]" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}>
                    <strong className="text-base leading-5 max-lg:text-[22px] max-lg:font-black max-lg:leading-6">{pill}</strong>
                    <span className="text-[10px] font-bold leading-3">{c.discount_type === 'percentage' ? 'İNDİRİM' : 'TL İNDİRİM'}</span>
                  </span>
                  {c.end_date && <span className="min-w-0">
                    <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:text-[11px] max-lg:font-medium">Son Gün</span>
                    <strong className="max-lg:text-[15px]">{new Date(c.end_date).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' })}</strong>
                  </span>}
                  {image?.url && <Image alt="" width={52} height={52} unoptimized src={mediaUrl(image)} className="ml-auto size-[52px] rounded-lg object-cover max-lg:rounded-xl" />}
                </div>
                <div className="mt-3 flex items-center justify-center gap-3 border-t border-th-border/10 pt-2 text-sm lg:text-base text-th-fg-sub max-lg:mt-0 max-lg:justify-start max-lg:gap-2.5 max-lg:border-t-0 max-lg:px-3.5 max-lg:pb-2.5 max-lg:pt-0 max-lg:text-[11px] max-lg:font-medium">
                  <span className="inline-flex items-center gap-1"><IonEyeOutline aria-hidden className="size-3.5 max-lg:size-[13px]" /> {c.views || 0}<span className="sr-only"> görüntüleme</span></span>
                  <span className="inline-flex items-center gap-1"><IonHandLeftOutline aria-hidden className="size-3.5 max-lg:size-[13px]" /> {c.clicks || 0}<span className="sr-only"> tıklama</span></span>
                  <span className="inline-flex items-center gap-1"><IonCheckmarkDoneOutline aria-hidden className="size-3.5 max-lg:size-[13px]" /> {c.conversions || 0}<span className="sr-only"> dönüşüm</span></span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 pt-1 max-lg:mt-0 max-lg:justify-start max-lg:border-t max-lg:border-mobile-line max-lg:bg-[#FAFBFC] max-lg:px-3 max-lg:py-2.5 dark:border-th-border/20 dark:bg-transparent">
                  <Link href={DISCOUNTS + '/' + c.id} className="inline-flex min-h-11 lg:min-h-12 items-center gap-1 px-1 font-bold text-th-fg max-lg:rounded-[10px] max-lg:bg-gray-100 max-lg:px-3 max-lg:text-xs max-lg:font-semibold max-lg:text-amber-700 dark:max-lg:bg-th-overlay/10 dark:max-lg:text-brand-500">
                    <MciPencil aria-hidden className="size-4 max-lg:size-3.5" /> Düzenle
                  </Link>
                  <button type="button" disabled={busy} className={cn('inline-flex min-h-11 lg:min-h-12 items-center px-1 font-bold max-lg:gap-1 max-lg:rounded-[10px] max-lg:border max-lg:px-3 max-lg:text-xs max-lg:font-semibold', c.is_active
                    ? 'max-lg:border-amber-300 max-lg:bg-amber-50 max-lg:text-amber-700 dark:max-lg:bg-amber-500/10 dark:max-lg:text-amber-300' : 'max-lg:border-emerald-300 max-lg:bg-emerald-50 max-lg:text-emerald-700 dark:max-lg:bg-emerald-500/10 dark:max-lg:text-emerald-400')}
                    onClick={() => save(CAMPAIGNS + '/' + c.id + '/toggle-active', 'PATCH', {}, {
                      done: c.is_active
                        ? { title: 'Durduruldu', message: 'İndirim geçici olarak durduruldu. Dilediğiniz zaman tekrar başlatabilirsiniz.', tone: 'warning' }
                        : { title: 'Aktif Edildi', message: draft ? 'İndirim başarıyla aktifleştirildi. Onaylandıktan sonra müşterileriniz görebilir.' : 'İndirim başarıyla aktifleştirildi. Müşterileriniz artık bu indirimi görebilir.', tone: 'success' },
                      errorTitle: 'Hata',
                    })}>
                    {c.is_active ? <MciPause aria-hidden size={14} className="lg:hidden" /> : <MciPlayCircle aria-hidden size={14} className="lg:hidden" />}
                    {c.is_active ? 'Durdur' : 'Başlat'}
                  </button>
                  <button type="button" disabled={busy} className="inline-flex min-h-11 lg:min-h-12 items-center gap-1 px-1 font-bold text-red-600 dark:text-red-400 max-lg:ml-auto max-lg:rounded-[10px] max-lg:border max-lg:border-red-200 max-lg:bg-red-50 max-lg:px-3 max-lg:text-xs max-lg:font-semibold max-lg:text-red-700 dark:max-lg:border-red-500/30 dark:max-lg:bg-red-500/10"
                    onClick={() => say({
                      title: 'İndirimi Sil',
                      message: '"' + c.title + '" indirimini silmek istediğinize emin misiniz?',
                      buttons: [
                        { text: 'İptal', style: 'cancel' },
                        { text: 'Sil', style: 'destructive', onPress: () => void save(CAMPAIGNS + '/' + c.id, 'DELETE', undefined, {
                          done: { title: 'Başarılı', message: 'İndirim başarıyla silindi.', tone: 'success' },
                          errorTitle: 'Hata',
                        }) },
                      ],
                    })}>
                    <MciDeleteOutline aria-hidden className="size-4 max-lg:size-3.5" /> Sil
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
