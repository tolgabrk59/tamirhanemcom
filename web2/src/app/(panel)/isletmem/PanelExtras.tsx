'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MciArrowRight, MciCheck, MciCheckBold, MciClose, MciImageMultiple, MciRocketLaunch, MciSofaOutline, type LucideIcon } from '@/components/icons/mobil'
import { BrowserPush } from '@/components/BrowserPush'
import { galleryAfterAdd, mediaList } from '@/lib/businessRules'
import { api, mobileButton as btn, panel, token } from '@/lib/mobil'
import type { Service } from '@/lib/panelRules'
import { cn } from '@/lib/utils'

// The rows of the phone (OneriKarti.tsx:330-341): a box each, the button small at the right. Said on the card, so the
// notification row of BrowserPush gets the same look.
const ROWS = 'max-lg:[&_[data-suggestion]]:flex-nowrap max-lg:[&_[data-suggestion]]:gap-[11px] max-lg:[&_[data-suggestion]]:rounded-2xl max-lg:[&_[data-suggestion]]:border max-lg:[&_[data-suggestion]]:border-mobile-line dark:max-lg:[&_[data-suggestion]]:border-th-border/30 max-lg:[&_[data-suggestion]]:px-[11px] max-lg:[&_[data-suggestion]]:py-2.5 max-lg:[&_[data-suggestion]>span]:size-6 max-lg:[&_[data-suggestion]>span>svg]:size-5 max-lg:[&_[data-suggestion]>div]:min-w-0 max-lg:[&_[data-suggestion]_strong]:text-sm max-lg:[&_[data-suggestion]_strong]:font-semibold max-lg:[&_[data-suggestion]_p]:text-[11px] max-lg:[&_[data-suggestion]_p]:leading-[15px] max-lg:[&_[data-suggestion]_p]:text-th-fg-sub max-lg:[&_[data-suggestion]>:is(button,label)]:shrink-0 max-lg:[&_[data-suggestion]>:is(button,label)]:border max-lg:[&_[data-suggestion]>:is(button,label)]:border-gray-200 max-lg:[&_[data-suggestion]>:is(button,label)]:bg-white max-lg:[&_[data-suggestion]>:is(button,label)]:px-2.5 max-lg:[&_[data-suggestion]>:is(button,label)]:text-xs max-lg:[&_[data-suggestion]>:is(button,label)]:shadow-none'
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

const COLORS = ['#FFFFFF', '#5A5A5A', '#10B981']
const CONFETTI = Array.from({ length: 34 }, (_, i): CSSProperties => ({
  left: (i * 37) % 100 + '%', width: 7 + i % 4 * 2, height: 10 + i % 3 * 4, backgroundColor: COLORS[i % COLORS.length],
  animationDelay: (i * 73) % 900 + 'ms', animationDuration: 2400 + (i * 131) % 1400 + 'ms',
}))
const MOTION = `
@keyframes setup-fall { from { transform: translateY(-12vh) rotate(0) } to { transform: translateY(112vh) rotate(720deg) } }
@keyframes setup-pop { from { transform: scale(.4) } 70% { transform: scale(1.12) } to { transform: scale(1) } }
[data-confetti] { position: absolute; top: 0; border-radius: 2px; animation: setup-fall linear both }
[data-setup-tick] { animation: setup-pop .6s ease-out both }
@media (prefers-reduced-motion: reduce) { [data-confetti] { display: none } [data-setup-tick] { animation: none } }`

/** Mobile HazirKutlama: the whole screen, closed by the button, Escape or after 4600 ms. */
export function SetupComplete({ name }: { name: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Layout effect: close() gives the focus back while the element is still in the page.
  useLayoutEffect(() => {
    const el = dialog.current
    el?.showModal()
    const timeout = setTimeout(() => el?.close(), 4600)
    return () => { clearTimeout(timeout); el?.close() }
  }, [])
  return (
    <dialog ref={dialog} aria-labelledby="setup-complete" className="!m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-gradient-to-br from-[#FFE27A] via-[#FFC507] to-[#F5A300] p-0 text-center text-mobile-ink">
      <style>{MOTION}</style>
      {CONFETTI.map((style, i) => <span key={i} aria-hidden data-confetti style={style} />)}
      <div className="relative flex h-full flex-col items-center justify-center overflow-y-auto p-7">
        <span aria-hidden className="grid size-40 shrink-0 place-items-center rounded-full border-8 border-emerald-500 bg-white shadow-xl">
          <span data-setup-tick className="text-emerald-600"><MciCheckBold size={80} /></span>
        </span>
        <span className="mt-8 text-xs font-bold tracking-widest">KURULUM TAMAMLANDI</span>
        <h2 id="setup-complete" className="mt-2 !text-3xl !text-mobile-ink">Hazırsınız!</h2>
        <div className="mb-7 mt-3 max-w-sm break-words"><b>{name}</b> artık müşterilerden randevu almaya hazır. Paneliniz açılıyor.</div>
        <button type="button" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white px-7 font-bold text-mobile-ink shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-mobile-ink" onClick={() => dialog.current?.close()}>
          Paneli aç <MciArrowRight aria-hidden size={18} />
        </button>
      </div>
    </dialog>
  )
}

/** One suggestion; in the setup it also stays when it is done. */
function Suggestion({ name, title, text, Icon, done, setup, children }: {
  name: string; title: string; text: string; Icon: LucideIcon; done: boolean; setup: boolean; children: ReactNode
}) {
  return (
    <div data-suggestion={name} className="flex flex-wrap items-center gap-3 border-t border-th-border/10 pt-3">
      <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center', done ? 'text-emerald-600 dark:text-emerald-400' : 'text-th-fg')}>{done ? <MciCheckBold size={28} /> : <Icon size={28} />}</span>
      <div className="min-w-40 flex-1">
        {setup && <span className="block text-xs font-bold tracking-wide text-th-fg-sub max-lg:text-[10px]">{done ? 'TAMAMLANDI' : 'İSTEĞE BAĞLI'}</span>}
        <strong>{title}</strong>
        {!done && <p>{text}</p>}
      </div>
      {children}
    </div>
  )
}

export function PanelExtras({ service, userId, setup, onChanged }: Props) {
  const router = useRouter()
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
    <section className={cn(panel, ROWS, setup ? 'max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none max-lg:[&_[data-suggestion]]:bg-white dark:max-lg:[&_[data-suggestion]]:bg-transparent' : 'max-lg:rounded-3xl')} aria-label="Öneriler">
      <div className="flex items-center gap-3">
        {!setup && <span aria-hidden className="grid size-11 shrink-0 place-items-center text-th-fg max-lg:size-6"><MciRocketLaunch size={28} className="max-lg:size-5" /></span>}
        <div className={cn('min-w-0 flex-1', setup && 'max-lg:flex max-lg:items-baseline max-lg:justify-between max-lg:gap-2')}>
          <h2 className="max-lg:!text-base">{setup ? 'Öneriler' : 'İşletmenizi güçlendirin'}</h2>
          <p className="max-lg:!text-xs max-lg:!text-th-fg-sub">{setup ? 'sonra da yapabilirsiniz' : done + '/3 öneri tamam · müşteriler dolu sayfaları tercih eder'}</p>
        </div>
        {!setup && !finished && <button type="button" aria-label="Önerileri gizle" disabled={busy} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-th-overlay/5"
          onClick={() => { hide(true); try { localStorage.setItem(key, '1') } catch { /* Session only. */ } }}>
          <MciClose aria-hidden size={18} />
        </button>}
      </div>
      {!setup && (
        <div aria-hidden data-ladder className="flex items-center px-1">
          {[1, 2, 3].map(n => (
            <span key={n} className={cn('flex items-center', n > 1 && 'flex-1')}>
              {n > 1 && <span className={cn('h-1 flex-1', n <= done ? 'bg-mobile-brand' : 'bg-th-border/20')} />}
              <span className={cn('grid size-7 place-items-center rounded-full border-2 text-xs font-bold', n <= done ? 'border-mobile-brand bg-mobile-brand text-mobile-ink' : 'border-th-border/30 text-th-fg-sub')}>{n <= done ? <MciCheck size={14} /> : n}</span>
            </span>
          ))}
        </div>
      )}
      {finished && (
        <div role="status" className="flex items-center gap-3">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center text-emerald-600 dark:text-emerald-400"><MciCheckBold size={28} className="max-lg:size-5" /></span>
          <div><strong>Tüm öneriler tamam</strong><p>Sayfanız en güçlü haliyle görünüyor.</p></div>
        </div>
      )}
      {/* The rows keep their order and gaps in one box. Outside the setup, from lg, the box is a wrapping flex row: every
          suggestion left (the rows marked data-suggestion, the notification row of BrowserPush among them) grows evenly
          and is at least 16rem wide, so three, two or one fill the row and no column stays empty. An error takes a whole
          row under them (basis-full); in a grid it would span every track and keep the empty ones. The notification row
          is always the last item here, so it is never mounted again. */}
      <div data-suggestions className={cn('space-y-3 empty:hidden', !setup && 'lg:flex lg:flex-wrap lg:items-start lg:gap-x-6 lg:gap-y-3 lg:space-y-0 lg:[&>[data-suggestion]]:min-w-64 lg:[&>[data-suggestion]]:flex-1')}>
      {(setup || !galleryDone) && <Suggestion name="galeri" setup={setup} done={galleryDone} Icon={MciImageMultiple} title="Galeri fotoğrafları"
        text={count ? count + '/3 fotoğraf. Bekleme alanı ve yıkama hattından kareler ekleyin.' : 'Bekleme alanı, yıkama hattı ve biten işlerden en az 3 fotoğraf ekleyin.'}>
        <label className={cn(btn, '!text-mobile-ink cursor-pointer focus-within:ring-2 focus-within:ring-brand-500', busy && 'opacity-50')}>
          {busy ? 'Yükleniyor…' : 'Fotoğraf ekle'}
          <input className="sr-only" multiple type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
            onChange={e => { void append(Array.from(e.target.files || [])); e.target.value = '' }} />
        </label>
      </Suggestion>}
      {message && <p role="alert" className={setup ? undefined : 'lg:order-last lg:basis-full'}>{message}</p>}
      {(setup || !amenitiesDone) && <Suggestion name="imkan" setup={setup} done={amenitiesDone} Icon={MciSofaOutline} title="Servis imkanları"
        text="Bekleme salonu, çay-kahve, WiFi gibi imkanlarınızı işaretleyin.">
        <button type="button" className={btn} disabled={busy} onClick={() => router.push('/isletmem/imkanlar')}>İmkanları seç</button>
      </Suggestion>}
      {(setup || !push) && <BrowserPush id={userId} onSubscription={setPush} tag={setup ? 'İSTEĞE BAĞLI' : undefined} />}
      </div>
    </section>
  )
}
