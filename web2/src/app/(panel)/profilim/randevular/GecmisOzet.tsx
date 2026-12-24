import { money } from '@/lib/paymentStatus'

type Summary = ReturnType<typeof import('@/lib/pastOffer').pastAppointmentSummary>

export default function GecmisOzet({ summary }: { summary: Summary }) {
  const items = [
    { label: summary.title === 'Servis karnesi' ? 'işlem' : 'yıkama', value: summary.completedCount },
    { label: summary.totalLabel, value: money(summary.total) },
    { label: summary.extraLabel, value: summary.extraCount },
  ]
  return (
    <section aria-label="Geçmiş özeti" className="rounded-2xl border border-th-border/25 bg-brand-500/5 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{summary.title}</h2>
        {summary.firstLabel && <p>İlk randevu: {summary.firstLabel}</p>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {items.map((item) => (
          <div key={item.label} className="min-w-0 rounded-xl border border-th-border/20 bg-th-bg/70 p-2">
            <strong className="block truncate tabular-nums">{item.value}</strong>
            <small className="text-th-fg-muted">{item.label}</small>
          </div>
        ))}
      </div>
      {summary.frequent && (
        <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>En sık: <strong>{summary.frequent.name}</strong></span>
          <span className="tabular-nums">{summary.frequent.count} kez</span>
        </p>
      )}
    </section>
  )
}
