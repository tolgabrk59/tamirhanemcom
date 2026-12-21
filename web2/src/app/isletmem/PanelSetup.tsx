'use client'
import { useState, useRef, useEffect } from 'react'
import { api, token, field, panel, mobileButton as btn } from '@/lib/mobil'
import { setupSteps, type Service, type SetupStep } from '@/lib/panelRules'
const sections = { fiyat: 'fiyatlar', saat: 'saatler', iletisim: 'bilgiler' } as const
type Props = { service: Service; name: string; onChanged: () => Promise<void> }
export default function PanelSetup({ service, name, onChanged }: Props) {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const [busy, lock] = useState<SetupStep['key'] | ''>(''),
    [msg, notice] = useState('')
  const steps = setupSteps(service),
    done = steps.filter((a) => a.done).length
  async function run(key: SetupStep['key'], work: () => Promise<void>) {
    if (busy) return
    lock(key)
    notice('')
    try {
      await work()
      if (mounted.current) await onChanged()
    } catch (e) {
      notice((e as Error).message)
    } finally {
      lock('')
    }
  }
  function upload(file: File | null) {
    if (!file) return
    run('foto', async () => {
      const body = new FormData()
      body.append('files', file)
      const r = await fetch('/api/mobil?path=story-upload', { method: 'POST', headers: { Authorization: 'Bearer ' + token() }, body })
      const result = await r.json()
      if (!r.ok || !result[0]?.id) throw Error(result.message || 'Fotoğraf yüklenemedi')
      if (!mounted.current) return
      await api('services/' + service.id, 'PUT', { data: { ProfilePicture: result[0].id } })
    })
  }
  function locate(form: HTMLFormElement) {
    if (!navigator.geolocation) return notice('Tarayıcı konum paylaşmıyor.')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        ;(form.elements.namedItem('latitude') as HTMLInputElement).value = p.coords.latitude.toFixed(6)
        ;(form.elements.namedItem('longitude') as HTMLInputElement).value = p.coords.longitude.toFixed(6)
      },
      () => notice('Konum alınamadı. Koordinatları elle girin.'),
    )
  }
  return (
    <div className={panel}>
      <h2 className="font-bold text-xl">{name} · İşletme kurulumu</h2>
      <p>
        Panel açılmadan önce {steps.length} zorunlu adımın tamamlanması gerekir. {done}/{steps.length} tamamlandı.
      </p>
      <p role="status">{busy ? 'Kaydediliyor…' : msg}</p>
      <ol className="space-y-3">
        {steps.map((a) => (
          <li key={a.key} className="flex flex-wrap gap-3 items-start">
            <span aria-label={a.done ? 'Tamamlandı' : 'Eksik'}>{a.done ? '✓' : '○'}</span>
            <div className="flex-1 min-w-48 space-y-2">
              <strong>{a.title}</strong>
              <p>{a.text}</p>
              {a.key === 'foto' && (
                <label className={btn}>
                  {a.button}
                  <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={!!busy} onChange={(e) => { upload(e.target.files?.[0] || null); e.target.value = '' }} />
                </label>
              )}
              {a.key !== 'foto' && (
                <button type="button" className={btn} disabled={!!busy}
                  onClick={() => history.pushState(null, '', '?bolum=ayarlar#' + sections[a.key as keyof typeof sections])}>
                  {a.button}
                </button>
              )}
              {!a.done && a.key === 'iletisim' && (service.latitude == null || service.longitude == null) && (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const f = new FormData(e.currentTarget)
                    const latitude = Number(f.get('latitude')),
                      longitude = Number(f.get('longitude'))
                    if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) || !f.get('latitude') || !f.get('longitude'))
                      return notice('Enlem ve boylam değerlerini kontrol edin.')
                    run('iletisim', () => api('services/' + service.id, 'PUT', { data: { latitude, longitude } }))
                  }}
                >
                  <p>Telefon ve adres İşletmem sayfasından, konum buradan kaydedilir.</p>
                  <div className="flex gap-2">
                    <input className={field} name="latitude" inputMode="decimal" placeholder="Enlem" aria-label="Enlem" required />
                    <input className={field} name="longitude" inputMode="decimal" placeholder="Boylam" aria-label="Boylam" required />
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    <button type="button" className="underline" onClick={(e) => locate(e.currentTarget.form!)}>
                      Konumumu kullan
                    </button>
                    <button className={btn} disabled={!!busy}>
                      Konumu kaydet
                    </button>
                  </div>
                </form>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
