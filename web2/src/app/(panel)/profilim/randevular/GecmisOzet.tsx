import { IonCloseCircleOutline, IonStarOutline, IonWalletOutline, MciCarWash } from '@/components/icons/mobil'
import { money } from '@/lib/paymentStatus'

type Summary = ReturnType<typeof import('@/lib/pastOffer').pastAppointmentSummary>

export default function GecmisOzet({ summary }: { summary: Summary }) {
  const business = summary.title === 'Servis karnesi'
  // Mobile GecmisRandevuParcalari.tsx 121-171: the icon over each number, on a pale round (phone only).
  const items = [
    { label: business ? 'işlem' : 'yıkama', value: summary.completedCount, Icon: MciCarWash, look: 'bg-[#FFF4C7] text-[#8A6A00]' },
    { label: summary.totalLabel, value: money(summary.total), Icon: IonWalletOutline, look: 'bg-[#E3F7EC] text-[#0F7B3F]' },
    { label: summary.extraLabel, value: summary.extraCount, Icon: business ? IonCloseCircleOutline : IonStarOutline, look: business ? 'bg-[#FFECEC] text-[#E5484D]' : 'bg-[#FFECE4] text-[#E86A3A]' },
  ]
  return (
    <section aria-label="Geçmiş özeti" className="rounded-2xl border border-th-border/25 bg-brand-500/5 p-4 max-lg:rounded-[20px] max-lg:border-[#F1EAD6] max-lg:bg-gradient-to-br max-lg:from-white max-lg:to-[#FFF8DE] dark:max-lg:border-white/10 dark:max-lg:from-white/5 dark:max-lg:to-brand-500/10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold max-lg:text-[15px]">{summary.title}</h2>
        {summary.firstLabel && <p className="max-lg:!text-[11px] max-lg:text-th-fg-sub">İlk randevu: {summary.firstLabel}</p>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {items.map(({ Icon, look, ...item }) => (
          <div key={item.label} className="min-w-0 rounded-xl border border-th-border/20 bg-th-bg/70 p-2 max-lg:rounded-[14px] max-lg:border-[#F1EAD6] max-lg:bg-th-bg-alt/80 dark:max-lg:border-white/10">
            <span aria-hidden className={'mx-auto mb-1 grid size-[26px] place-items-center rounded-full lg:hidden ' + look}><Icon size={14} /></span>
            <strong className="block truncate tabular-nums">{item.value}</strong>
            <small className="text-th-fg-muted max-lg:text-[10.5px] max-lg:text-th-fg-sub">{item.label}</small>
          </div>
        ))}
      </div>
      {summary.frequent && (
        <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm max-lg:!text-xs">
          <span><MciCarWash size={14} className="mr-1.5 inline text-[#3B8FD9] lg:hidden" aria-hidden />En sık: <strong>{summary.frequent.name}</strong></span>
          <span className="tabular-nums">{summary.frequent.count} kez</span>
        </p>
      )}
    </section>
  )
}
