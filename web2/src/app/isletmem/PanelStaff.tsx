'use client'
import { useState } from 'react'
import { field, panel, mobileButton as btn } from '@/lib/mobil'
import { staffPayload, staffSummary, deleteWarning } from '@/lib/panelRules'
export type Person = {
  id: number; name: string; phone?: string | number | null; expertise?: string | null
  specialization?: string | null; aktif?: boolean; age?: number | null; experience?: number | null
}
export type JobCounts = Record<string, { ay: number; toplam: number }>
type Props = {
  people: Person[]
  counts: JobCounts
  busy: boolean
  wash: boolean
  serviceId: number
  onSave: (path: string, method: string, data?: object, form?: HTMLFormElement) => Promise<boolean>
}
function StaffForm({ busy, wash, serviceId, onSave, person, onDone }: Omit<Props, 'people' | 'counts'> & {
  person?: Person; onDone?: () => void
}) {
  const [error, setError] = useState('')
  const role = wash ? 'Personel' : 'Teknisyen'
  async function submit(form: HTMLFormElement) {
    const fields = new FormData(form)
    const read = (key: string) => String(fields.get(key) || '')
    setError('')
    try {
      const data = staffPayload({
        name: read('name'), specialization: read('specialization'), phone: read('phone'),
        age: read('age'), experience: read('experience'),
      }, serviceId, wash)
      if (person) {
        if (await onSave('technicians/' + person.id, 'PUT', { data })) onDone?.()
      } else await onSave('technicians', 'POST', { data }, form)
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }}>
      <input className={field} name="name" defaultValue={person?.name} aria-label="Ad soyad" placeholder="Ad soyad" />
      {!wash && <div className="grid grid-cols-2 gap-2">
        <label>Yaş<input className={field} name="age" inputMode="numeric" maxLength={2} defaultValue={person?.age || ''} /></label>
        <label>Tecrübe (yıl)<input className={field} name="experience" inputMode="numeric" maxLength={2} defaultValue={person?.experience || ''} /></label>
      </div>}
      <input className={field} name="specialization" defaultValue={person?.expertise || person?.specialization || ''}
        aria-label={wash ? 'Görev' : 'Uzmanlık alanı'} placeholder={wash ? 'Görev (isteğe bağlı)' : 'Uzmanlık alanı'} />
      <input className={field} name="phone" type="tel" defaultValue={person?.phone || ''} aria-label="Telefon" placeholder="Telefon (isteğe bağlı)" />
      {error && <p role="alert">{error}</p>}
      <button className={btn} disabled={busy}>{person ? 'Kaydet' : role + ' ekle'}</button>
    </form>
  )
}

export default function PanelStaff({ people, counts, ...props }: Props) {
  const [editing, edit] = useState<number | null>(null)
  const { wash, busy, onSave } = props
  const role = wash ? 'Personel' : 'Teknisyen'
  return (
    <section className={panel}>
      <h2 className="font-bold">{wash ? role : 'Teknisyen Yönetimi'}</h2>
      {people.length === 0 && <p>Henüz {wash ? 'personel' : 'teknisyen'} eklenmedi.</p>}
      {people.map(p => (
        <div key={p.id} className="space-y-2">
          <div className="flex flex-wrap gap-3 items-center">
            <span className="min-w-0 break-words">
              <strong>{p.name || 'İsimsiz'}</strong>
              {(p.expertise || p.specialization) && ' · ' + (p.expertise || p.specialization)}
              {p.phone ? ' · ' + p.phone : ''}
              <br />
              {!wash && <small>{p.age ? p.age + ' yaşında' : 'Yaş belirtilmemiş'} · {p.experience ? p.experience + ' yıl tecrübe' : 'Tecrübe belirtilmemiş'}<br /></small>}
              {(wash || !!counts[p.id]?.toplam) && <small>{staffSummary(counts[p.id])}</small>}
            </span>
            <button className="underline" disabled={busy} onClick={() => edit(editing === p.id ? null : p.id)}>
              {editing === p.id ? 'Vazgeç' : 'Düzenle'}
            </button>
            <button className="text-red-500" disabled={busy} onClick={async () => {
              if (confirm(deleteWarning(p.name, wash)) && await onSave('technicians/' + p.id, 'DELETE') && editing === p.id) edit(null)
            }}>Sil</button>
          </div>
          {editing === p.id && <StaffForm {...props} person={p} onDone={() => edit(null)} />}
        </div>
      ))}
      <h3 className="font-bold">{role} ekle</h3>
      <StaffForm {...props} />
    </section>
  )
}
