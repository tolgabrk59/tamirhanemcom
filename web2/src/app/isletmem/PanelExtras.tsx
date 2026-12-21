'use client'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle, Images, Sofa, X } from 'lucide-react'
import { BrowserPush } from '@/components/BrowserPush'
import { galleryAfterAdd, mediaList } from '@/lib/businessRules'
import { api, mobileButton as btn, panel, token } from '@/lib/mobil'
import type { Service } from '@/lib/panelRules'

const amenities = [
  'has_waiting_room', 'has_tea_coffee', 'has_wifi', 'has_tv', 'has_ac',
  'has_toilet', 'has_parking', 'has_valet_service', 'accepts_credit_card', 'accepts_walk_in',
] as const

type Props = {
  service: Service & Partial<Record<typeof amenities[number], boolean>> & { gallery?: unknown }
  userId: number
  setup: boolean
  onChanged: () => Promise<void>
}

export function SetupComplete({ name }: { name: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const timeout = setTimeout(() => el.close(), 4600)
    return () => { clearTimeout(timeout); el.close() }
  }, [])
  return (
    <dialog ref={dialog} aria-labelledby="setup-complete" className="m-auto w-[90vw] max-w-sm rounded-3xl bg-th-bg p-7 text-center text-th-fg backdrop:bg-black/50">
      <CheckCircle className="mx-auto mb-4 text-emerald-600" size={48} />
      <span className="text-xs font-bold tracking-wider text-th-fg-sub">KURULUM TAMAMLANDI</span>
      <h2 id="setup-complete" className="mt-2">Hazırsınız!</h2>
      <p className="my-4 break-words">{name} artık müşterilerden randevu almaya hazır. Paneliniz açılıyor.</p>
      <button type="button" className={btn} onClick={() => dialog.current?.close()}>Paneli aç</button>
    </dialog>
  )
}

export function PanelExtras({ service, userId, setup, onChanged }: Props) {
  const key = 'panel_oneri_gizli_' + service.id
  const [hidden, hide] = useState(() => {
    try { return localStorage.getItem(key) === '1' } catch { return false }
  })
  const [busy, lock] = useState(false)
  const [message, notice] = useState('')
  const [push, setPush] = useState<boolean | null>(null)
  const [finished, finish] = useState(false)
  const mounted = useRef(false)
  const count = mediaList(service.gallery).length
  const galleryDone = count >= 3
  const amenitiesDone = amenities.filter(k => service[k] === true).length >= 2
  const done = Number(galleryDone) + Number(amenitiesDone) + Number(push === true)
  const incomplete = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    if (setup || push === null) return
    if (done < 3) { incomplete.current = true; finish(false); return }
    if (!incomplete.current) return
    finish(true)
    const timer = setTimeout(() => finish(false), 2200)
    return () => clearTimeout(timer)
  }, [setup, push, done])

  async function append(files: File[]) {
    if (!files.length || busy) return
    if (files.length > 6) return notice('En fazla 6 fotoğraf seçebilirsiniz')
    const jwt = token()
    const current = () => mounted.current && !!jwt && jwt === token()
    const path = 'services/' + service.id
    lock(true)
    notice('')
    try {
      const added: number[] = []
      for (const file of files) {
        if (!current()) return
        const body = new FormData()
        body.append('files', file)
        const res = await fetch('/api/mobil?path=story-upload', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt }, body })
        const data = await res.json()
        if (!res.ok || !data[0]?.id) throw Error(data.message || 'Fotoğraf yüklenemedi')
        added.push(data[0].id)
      }
      if (!current()) return
      // Re-read the gallery after uploading so additions made during the upload are retained.
      const result = await api(path, 'GET', undefined, jwt)
      const latest = result.data?.attributes || result.data || result
      if (!current()) return
      if (!Array.isArray(latest.gallery?.data ?? latest.gallery)) throw Error('Galeri bilgileri alınamadı.')
      const gallery = galleryAfterAdd(mediaList(latest.gallery), added)
      await api(path, 'PUT', { data: { gallery } }, jwt)
      if (current()) await onChanged()
    } catch (e) {
      if (current()) notice((e as Error).message)
    } finally {
      if (current()) lock(false)
    }
  }

  if (!setup && (hidden || (done === 3 && !finished))) return null
  return (
    <section className={panel} aria-label="Öneriler">
      {finished ? <p role="status" className="font-semibold">Tüm öneriler tamam</p> : (
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2>{setup ? 'Öneriler' : 'İşletmenizi güçlendirin'}</h2>
            <p>{setup ? 'Sonra da yapabilirsiniz' : done + '/3 öneri tamam'}</p>
          </div>
          {!setup && <button type="button" aria-label="Önerileri gizle" disabled={busy} className="rounded-xl p-3 hover:bg-th-overlay/5"
            onClick={() => { hide(true); try { localStorage.setItem(key, '1') } catch { /* Session only. */ } }}>
            <X size={18} />
          </button>}
        </div>
      )}
      {(setup || !galleryDone) && <div className="flex flex-wrap items-center gap-3 border-t border-th-border/10 pt-3">
        <Images size={20} aria-hidden />
        <div className="min-w-40 flex-1">
          <strong>Galeri fotoğrafları</strong>
          <p>{galleryDone ? 'Tamamlandı' : count + '/3 fotoğraf · Bekleme alanı ve yıkama hattından kareler ekleyin.'}</p>
        </div>
        <label className={btn + ' cursor-pointer focus-within:ring-2 focus-within:ring-brand-500'}>
          {busy ? 'Yükleniyor…' : 'Fotoğraf ekle'}
          <input className="sr-only" multiple type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
            onChange={e => { void append(Array.from(e.target.files || [])); e.target.value = '' }} />
        </label>
      </div>}
      {message && <p role="alert">{message}</p>}
      {(setup || !amenitiesDone) && <div className="flex flex-wrap items-center gap-3 border-t border-th-border/10 pt-3">
        <Sofa size={20} aria-hidden />
        <div className="min-w-40 flex-1">
          <strong>Servis imkanları</strong>
          <p>{amenitiesDone ? 'Tamamlandı' : 'Bekleme salonu, çay-kahve, WiFi gibi imkanlarınızı işaretleyin.'}</p>
        </div>
        <button type="button" className={btn} disabled={busy} onClick={() => history.pushState(null, '', '?bolum=ayarlar#imkanlar')}>İmkanları seç</button>
      </div>}
      {(setup || !push) && <BrowserPush id={userId} onSubscription={setPush} />}
    </section>
  )
}
