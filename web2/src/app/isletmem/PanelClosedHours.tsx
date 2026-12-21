'use client'
import { useState } from 'react'
import { field, panel, mobileButton as btn } from '@/lib/mobil'
import { nextDays, dayRange, startOptions, endOptions, groupBlocks, blockLabel, dayLabel, clock, type Block, type Service } from '@/lib/panelRules'
type Props = {
  service: Service | null
  blocks: Block[]
  busy: boolean
  onClose: (data: { tarih: string; baslangic: string; bitis: string; aciklama?: string }) => Promise<boolean>
  onOpen: (id: number) => Promise<boolean>
}
export default function PanelClosedHours({ service, blocks, busy, onClose, onOpen }: Props) {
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
    <section className={panel}>
      <h2 className="font-bold">Kapalı Saatler</h2>
      <p>Kapattığınız saatlerde yeni randevu alınamaz. Mevcut randevularınız etkilenmez.</p>
      <label>
        Gün
        <select
          className={field}
          value={tarih}
          onChange={(e) => {
            pickDay(e.target.value)
            setStart('')
            setEnd('')
          }}
        >
          {days.map((d) => (
            <option key={d} value={d}>
              {dayLabel(d)}
              {blocks.some((b) => b.tarih === d) ? ' · kapalı saat var' : ''}
            </option>
          ))}
        </select>
      </label>
      {range.closed ? (
        <p>Bu gün çalışma saatlerinizde kapalı görünüyor; zaten randevu alınamaz.</p>
      ) : (
        <form
          className="space-y-2"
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
          <div className="flex gap-3 flex-wrap items-end">
            <label className="flex-1 min-w-32">
              Başlangıç
              <select
                className={field}
                value={baslangic}
                required
                onChange={(e) => {
                  setStart(e.target.value)
                  setEnd('')
                }}
              >
                <option value="">Seçin</option>
                {starts.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="flex-1 min-w-32">
              Bitiş
              <select className={field} value={bitis} required disabled={!baslangic} onChange={(e) => setEnd(e.target.value)}>
                <option value="">Seçin</option>
                {ends.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="underline"
              onClick={() => {
                setStart(clock(range.open))
                setEnd(clock(range.close))
              }}
            >
              Tüm günü kapat
            </button>
          </div>
          <input aria-label="Açıklama (isteğe bağlı)" className={field} value={aciklama} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Açıklama (isteğe bağlı)" />
          <button disabled={busy || !baslangic || !bitis} className={btn}>
            {baslangic && bitis ? `${baslangic}–${bitis} arasını kapat` : 'Saat aralığı seçin'}
          </button>
        </form>
      )}
      <h3 className="font-bold">Kapalı saatleriniz</h3>
      {groups.length === 0 && <p>Kapalı saatiniz yok. Çalışma saatlerinizin tamamı randevuya açık.</p>}
      {groups.map((g) => (
        <div key={g.tarih}>
          <strong>{dayLabel(g.tarih)}</strong>
          {g.rows.map((b) => (
            <p key={b.id}>
              {b.baslangic} – {b.bitis} · {blockLabel(b)}{' '}
              <button className="underline" disabled={busy} onClick={() => {
                if (confirm(`${dayLabel(b.tarih)} ${b.baslangic}–${b.bitis} yeniden randevuya açılsın mı?`)) void onOpen(b.id)
              }}>
                Aç
              </button>
            </p>
          ))}
        </div>
      ))}
    </section>
  )
}
