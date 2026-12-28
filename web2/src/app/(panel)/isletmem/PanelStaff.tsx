'use client'

import { useState } from 'react'
import { Briefcase, CircleCheck, HardHat, Phone, Star, Trash2, UserPlus } from '@/components/icons'
import BottomSheet from '@/components/panel/BottomSheet'
import { field, panel } from '@/lib/mobil'
import { staffPayload, staffSummary, deleteWarning } from '@/lib/panelRules'
import { useBusiness } from './BusinessProvider'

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
  /** The "+" on the page opens the add form; the cards open the edit form on the same window. */
  form: boolean
  onForm: (open: boolean) => void
  onSave: (path: string, method: string, data?: object) => Promise<boolean>
}

/** The add/edit window. Controlled fields: a failed save keeps what was typed. */
function StaffForm({ busy, wash, serviceId, onSave, person, onClose }: {
  busy: boolean; wash: boolean; serviceId: number; person?: Person; onClose: () => void
  onSave: Props['onSave']
}) {
  const [error, setError] = useState('')
  const [refused, setRefused] = useState(false)
  const [name, setName] = useState(person?.name ?? '')
  const [age, setAge] = useState(person?.age ? String(person.age) : '')
  const [experience, setExperience] = useState(person?.experience ? String(person.experience) : '')
  const [job, setJob] = useState(person?.expertise || person?.specialization || '')
  const [phone, setPhone] = useState(person?.phone ? String(person.phone) : '')
  const role = wash ? 'Personel' : 'Teknisyen'
  const { notice } = useBusiness()

  async function submit() {
    setError('')
    setRefused(false)
    try {
      const data = staffPayload({ name, specialization: job, phone, age, experience }, serviceId, wash)
      if (await onSave(person ? 'technicians/' + person.id : 'technicians', person ? 'PUT' : 'POST', { data })) onClose()
      else setRefused(true)
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <BottomSheet title={person ? role + ' Düzenle' : 'Yeni ' + role + ' Ekle'} busy={busy} error={error || (refused ? notice : '')}
      onClose={onClose} onSubmit={submit} submitLabel={person ? 'Güncelle' : 'Kaydet'}>
      <label>{role} Adı *
        <input className={field + ' lg:min-h-12 lg:text-base'} value={name} placeholder="Adı ve Soyadı" onChange={e => setName(e.target.value)} />
      </label>
      {!wash && <div className="grid grid-cols-2 gap-2">
        <label>Yaş *<input className={field + ' lg:min-h-12 lg:text-base'} value={age} inputMode="numeric" maxLength={2} placeholder="25" onChange={e => setAge(e.target.value)} /></label>
        <label>Tecrübe (Yıl) *<input className={field + ' lg:min-h-12 lg:text-base'} value={experience} inputMode="numeric" maxLength={2} placeholder="5" onChange={e => setExperience(e.target.value)} /></label>
      </div>}
      <label>{wash ? 'Görev (isteğe bağlı)' : 'Uzmanlık Alanı'}
        <input className={field + ' lg:min-h-12 lg:text-base'} value={job} placeholder={wash ? 'İç temizlik, pasta cila, vb.' : 'Elektrik, Tesisat, vb.'} onChange={e => setJob(e.target.value)} />
      </label>
      <label>Telefon
        <input className={field + ' lg:min-h-12 lg:text-base'} type="tel" value={phone} placeholder="+90 555 123 45 67" onChange={e => setPhone(e.target.value)} />
      </label>
    </BottomSheet>
  )
}

export default function PanelStaff({ people, counts, form, onForm, ...props }: Props) {
  const [editing, edit] = useState<number | null>(null)
  const { say } = useBusiness()
  const { wash, busy, onSave } = props
  const role = wash ? 'Personel' : 'Teknisyen'
  const editingPerson = editing === null ? undefined : people.find(p => p.id === editing)
  return (
    <div className="space-y-4">
      {people.length === 0 && (
        <section className={panel + ' mx-auto max-w-sm text-center lg:p-5'}>
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-gradient-to-br from-[#FFD32E] to-[#FFC507]">
            <HardHat aria-hidden className="size-8 text-mobile-ink" />
          </span>
          <h2 className="mt-3 font-bold">Henüz {role} Yok</h2>
          <p className="mt-1 text-sm lg:text-base text-th-fg-sub">
            {wash
              ? 'Ekibinizi ekleyin; randevularda aracı kimin yıkadığını seçip iş sayılarını takip edin.'
              : 'Servisinize teknisyen ekleyerek randevuları onlara atayabilirsiniz.'}
          </p>
          <button type="button" className="mt-4 inline-flex min-h-11 lg:min-h-12 items-center justify-center gap-2 rounded-xl bg-mobile-brand px-4 font-bold text-mobile-ink disabled:opacity-50 lg:px-5"
            disabled={busy} onClick={() => onForm(true)}>
            <UserPlus aria-hidden className="size-4" /> {role} Ekle
          </button>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {people.map(p => {
          const summary = staffSummary(counts[p.id])
          const rows = [
            ...(!wash ? [{ Icon: Briefcase, text: p.experience ? p.experience + ' yıl tecrübe' : 'Tecrübe belirtilmemiş' }] : []),
            ...(!wash && counts[p.id]?.toplam ? [{ Icon: CircleCheck, text: summary }] : []),
            ...((p.expertise || p.specialization) ? [{ Icon: Star, text: p.expertise || p.specialization }] : []),
            ...(p.phone ? [{ Icon: Phone, text: String(p.phone) }] : []),
          ]
          return (
            <article key={p.id} className="relative rounded-2xl border border-th-border/20 p-4 lg:p-5">
              <button type="button" aria-label={(p.name || 'İsimsiz') + ' düzenle'} disabled={busy}
                className="absolute inset-0 z-10 rounded-2xl disabled:cursor-not-allowed"
                onClick={() => edit(editing === p.id ? null : p.id)} />
              <div className="flex items-center gap-3">
                <span className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FFD32E] to-[#FFC507] text-xl font-extrabold text-mobile-ink">
                  {(p.name || 'T').charAt(0).toLocaleUpperCase('tr-TR')}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{p.name || 'İsimsiz'}</strong>
                  <span className="block truncate text-sm lg:text-base text-th-fg-sub">{wash ? summary : p.age ? p.age + ' yaşında' : 'Yaş belirtilmemiş'}</span>
                </span>
                <button type="button" aria-label={(p.name || 'İsimsiz') + ' sil'} disabled={busy}
                  className="relative z-20 grid size-11 shrink-0 place-items-center rounded-full text-red-600 disabled:opacity-50 dark:text-red-400"
                  onClick={() => say({
                    title: wash ? 'Personeli Sil' : 'Teknisyeni Sil',
                    message: deleteWarning(p.name, wash),
                    buttons: [
                      { text: 'Vazgeç', style: 'cancel' },
                      { text: 'Sil', style: 'destructive', onPress: () => void onSave('technicians/' + p.id, 'DELETE') },
                    ],
                  })}>
                  <Trash2 aria-hidden className="size-5" />
                </button>
              </div>
              <div className="mt-3 space-y-1.5">
                {rows.map(({ Icon, text }, i) => (
                  <span key={i} className="flex items-center gap-2 text-sm lg:text-base text-th-fg-sub">
                    <Icon aria-hidden className="size-4 shrink-0" /> <span className="min-w-0 truncate">{text}</span>
                  </span>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs lg:text-sm text-th-fg-sub">
                <Briefcase aria-hidden className="size-3.5" /> Düzenlemek için dokunun
              </p>
            </article>
          )
        })}
      </div>
      {(form || editing !== null) && (
        <StaffForm key={editing ?? 'new'} {...props} person={editingPerson} onClose={() => { onForm(false); edit(null) }} />
      )}
    </div>
  )
}
