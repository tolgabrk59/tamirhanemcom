'use client'
import { useState } from 'react'
import { MciInformationOutline, MciLock, MciLockOpenVariantOutline, MciLockOutline } from '@/components/icons/mobil'
import { field, panel, mobileButton as btn } from '@/lib/mobil'
import { nextDays, dayRange, startOptions, endOptions, groupBlocks, blockLabel, dayLabel, clock, type Block, type Service } from '@/lib/panelRules'
import { cn } from '@/lib/utils'
import { useBusiness } from './BusinessProvider'

/** Weekday short / day / month short, like the mobile chips. */
const part = (date: string, kind: 'weekday' | 'day' | 'month') =>
  new Date(date + 'T00:00:00').toLocaleDateString('tr-TR',
    kind === 'day' ? { day: 'numeric' } : kind === 'weekday' ? { weekday: 'short' } : { month: 'short' })
const chip = 'min-h-11 lg:min-h-12 rounded-[14px] border border-th-border/30 px-4 py-2 text-sm lg:text-base font-bold disabled:opacity-50 max-lg:shrink-0 max-lg:border-mobile-line max-lg:bg-[#FAFBFC] max-lg:px-3.5 dark:border-th-border/30 dark:bg-transparent lg:px-5'

/**
  Keyboard for a group of `role="radio"` buttons, like native radios: one tab stop (the chosen one, else the first),
  the arrows and Home/End move and choose, disabled ones are skipped and the reached one scrolls into view.
  Spread on the group element; it reads the buttons on every commit, so no list of them is needed.
*/
export function radioGroupProps() {
  const group = { current: null as HTMLElement | null }
  const buttons = () => [...(group.current?.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])') ?? [])]
  const sync = () => {
    const all = buttons()
    const stop = all.find(node => node.getAttribute('aria-checked') === 'true') ?? all[0]
    for (const node of all) node.tabIndex = node === stop ? 0 : -1
  }
  return {
    ref: (node: HTMLElement | null) => { group.current = node; if (node) sync() },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      const all = buttons()
      const at = all.indexOf(document.activeElement as HTMLElement)
      if (at < 0) return
      const last = all.length - 1
      const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (at + 1) % all.length
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (at - 1 + all.length) % all.length
        : event.key === 'End' ? last : event.key === 'Home' ? 0 : -1
      if (next < 0) return
      event.preventDefault()
      all[next].focus()
      all[next].click()
      all[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
      sync()
    },
  }
}

/** One radio row; the buttons act like the mobile chips. */
function Radio({ value, checked, label, children, disabled, onPick }: {
  value: string; checked: boolean; label: string; children: React.ReactNode; disabled?: boolean; onPick: (value: string) => void
}) {
  return (
    <button type="button" role="radio" aria-checked={checked} aria-label={label} disabled={disabled}
      className={cn(chip, checked && 'bg-mobile-brand text-mobile-ink max-lg:border-mobile-brand max-lg:bg-mobile-brand dark:bg-mobile-brand')} onClick={() => onPick(value)}>
      {children}
    </button>
  )
}
type Props = {
  service: Service | null
  blocks: Block[]
  busy: boolean
  onClose: (data: { tarih: string; baslangic: string; bitis: string; aciklama?: string }) => Promise<boolean>
  onOpen: (id: number) => Promise<boolean>
}
export default function PanelClosedHours({ service, blocks, busy, onClose, onOpen }: Props) {
  const { say } = useBusiness()
  const days = nextDays(new Date())
  const [tarih, pickDay] = useState(days[0]),
    [baslangic, setStart] = useState(''),
    [bitis, setEnd] = useState(''),
    [aciklama, setNote] = useState('')
  const range = dayRange(service, tarih),
    starts = startOptions(range),
    ends = endOptions(range, baslangic),
    groups = groupBlocks(blocks)
  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
    <div>
      <div className="mb-2 flex gap-2.5 rounded-2xl border border-[#FDE68A] bg-[#FFF8E1] p-3 dark:bg-brand-500/10 lg:p-4">
        <MciInformationOutline aria-hidden className="size-5 shrink-0 text-th-fg" />
        <span className="text-sm lg:text-base text-th-fg max-lg:text-[13px] max-lg:leading-[18px]">Saatleriniz, siz kapatmadıkça randevuya açıktır. Kapattığınız aralığa müşteriler randevu alamaz; mevcut randevularınız etkilenmez.</span>
      </div>
      <h2 className="font-bold max-lg:mb-2.5 max-lg:mt-[22px] max-lg:!text-base max-lg:!font-extrabold">Saat kapat</h2>
      <section className={panel + ' max-lg:rounded-[20px] lg:p-5'}>
        <span className="mb-1 block text-sm lg:text-base font-medium text-th-fg-sub max-lg:text-xs max-lg:font-bold">Gün</span>
        <div {...radioGroupProps()} role="radiogroup" aria-label="Gün" className="flex gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-7 md:overflow-visible">
          {days.map((d) => (
            <Radio key={d} value={d} checked={d === tarih} disabled={busy}
              label={dayLabel(d) + (blocks.some((b) => b.tarih === d) ? ', kapalı saat var' : '')}
              onPick={value => { pickDay(value); setStart(''); setEnd('') }}>
              <span className="block text-xs lg:text-sm font-semibold leading-4 max-lg:min-w-[26px] max-lg:text-[11px]">{part(d, 'weekday')}</span>
              <span className="block text-lg font-extrabold leading-5">{part(d, 'day')}</span>
              <span className="block text-[11px] font-semibold leading-4">{part(d, 'month')}</span>
              {blocks.some((b) => b.tarih === d) && <span aria-hidden className="mx-auto mt-1 block size-1.5 rounded-full bg-[#EF4444]" />}
            </Radio>
          ))}
        </div>
        {range.closed ? (
          <p className="mt-3 text-sm lg:text-base text-th-fg-sub">Bu gün çalışma saatlerinizde kapalı görünüyor; zaten randevu alınamaz.</p>
        ) : (
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!baslangic || !bitis) return
              onClose({ tarih, baslangic, bitis, aciklama: aciklama.trim() || undefined }).then((ok) => {
                if (!ok) return
                setStart('')
                setEnd('')
                setNote('')
              })
            }}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm lg:text-base font-medium text-th-fg-sub max-lg:text-xs max-lg:font-bold">Başlangıç</span>
                <button type="button" className="min-h-11 lg:min-h-12 px-2 text-sm lg:text-base font-bold underline disabled:opacity-50 max-lg:px-0 max-lg:text-[13px]" disabled={busy}
                  onClick={() => { setStart(clock(range.open)); setEnd(clock(range.close)) }}>
                  Tüm günü kapat
                </button>
              </div>
              <div {...radioGroupProps()} role="radiogroup" aria-label="Başlangıç" className="mt-1 flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
                {starts.map((s) => (
                  <Radio key={s} value={s} checked={s === baslangic} disabled={busy} label={'Başlangıç ' + s}
                    onPick={value => { setStart(value); setEnd('') }}>
                    {s}
                  </Radio>
                ))}
              </div>
            </div>
            {baslangic && (
              <div>
                <span className="text-sm lg:text-base font-medium text-th-fg-sub max-lg:text-xs max-lg:font-bold">Bitiş</span>
                <div {...radioGroupProps()} role="radiogroup" aria-label="Bitiş" className="mt-1 flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
                  {ends.map((s) => (
                    <Radio key={s} value={s} checked={s === bitis} disabled={busy} label={'Bitiş ' + s} onPick={setEnd}>
                      {s}
                    </Radio>
                  ))}
                </div>
              </div>
            )}
            <label className="max-lg:!text-xs max-lg:!font-bold">
              Not (isteğe bağlı, yalnız siz görürsünüz)
              <input className={field + ' max-lg:rounded-[14px] max-lg:!mt-2 max-lg:bg-[#FAFBFC] max-lg:font-normal lg:min-h-12 lg:text-base'} value={aciklama} onChange={(e) => setNote(e.target.value)} maxLength={120}
                placeholder="Örn. telefonla gelen müşteri, öğle arası" />
            </label>
            <button disabled={busy || !baslangic || !bitis} className={btn + ' max-lg:min-h-[50px] max-lg:w-full max-lg:gap-2 max-lg:rounded-2xl max-lg:text-[15px] max-lg:font-extrabold'}>
              <MciLockOutline aria-hidden size={18} className="lg:hidden" />
              {baslangic && bitis ? `${baslangic}–${bitis} arasını kapat` : 'Saat aralığı seçin'}
            </button>
          </form>
        )}
      </section>
    </div>
    <div>
      <h2 className="font-bold max-lg:mb-2.5 max-lg:!text-base max-lg:!font-extrabold">Kapalı saatleriniz</h2>
      {groups.length === 0 ? (
        <section className={panel + ' max-lg:rounded-[20px] lg:p-5'}>
          <div className="flex items-center gap-2.5 rounded-xl bg-[#ECFDF5] p-3 dark:bg-emerald-500/10 max-lg:gap-3 max-lg:bg-transparent max-lg:p-0">
            <MciLockOpenVariantOutline aria-hidden className="size-5 shrink-0 max-lg:size-[22px] text-emerald-700 dark:text-emerald-400" />
            <div className="min-w-0">
              <strong className="block font-bold max-lg:text-sm">Kapalı saatiniz yok</strong>
              <span className="text-sm lg:text-base text-th-fg-sub max-lg:block max-lg:text-xs">Çalışma saatlerinizin tamamı randevuya açık.</span>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <section key={g.tarih} className={panel + ' !space-y-0 !p-0 max-lg:rounded-[20px]'}>
              <strong className="block px-4 py-3 max-lg:pb-1.5 max-lg:pt-3.5 max-lg:text-[13px] max-lg:font-extrabold">{dayLabel(g.tarih)}</strong>
              {g.rows.map((b) => (
                <div key={b.id} className="flex items-center gap-3 border-t border-th-border/10 px-4 py-3">
                  <span className="grid size-9 shrink-0 place-items-center max-lg:size-5">
                    <MciLock aria-hidden className="size-6 max-lg:size-4 text-red-600 dark:text-red-400" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold max-lg:text-[15px] max-lg:font-extrabold">{b.baslangic} – {b.bitis}</span>
                    <span className="block truncate text-sm lg:text-base text-th-fg-sub max-lg:text-xs">{blockLabel(b)}</span>
                  </span>
                  <button type="button" className="min-h-11 lg:min-h-12 rounded-xl border border-th-border/40 px-4 font-semibold disabled:opacity-50 max-lg:border-mobile-line max-lg:bg-[#FAFBFC] max-lg:text-[13px] max-lg:font-bold dark:border-th-border/40 dark:bg-transparent lg:px-5"
                    disabled={busy} onClick={() => {
                      say({
                        title: 'Saati yeniden aç',
                        message: `${dayLabel(b.tarih)} ${b.baslangic}–${b.bitis} yeniden randevuya açılsın mı?`,
                        buttons: [
                          { text: 'Vazgeç', style: 'cancel' },
                          { text: 'Aç', onPress: () => void onOpen(b.id) },
                        ],
                      })
                    }}>
                    Aç
                  </button>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
    </div>
  )
}
