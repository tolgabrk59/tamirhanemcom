'use client'
import { useEffect, useRef, useState } from 'react'
import { MciDotsHorizontal } from '@/components/icons/mobil'
import { api } from '@/lib/mobil'
import { cn } from '@/lib/utils'

type Props = {
  id: number
  /** Reported content: a review, or a question (shown to the business as the mobile "⋯" menu). */
  tur?: 'yorum' | 'soru'
  /** Author; when given, "Kullanıcıyı Engelle" is offered (mobile utils/icerikBildirimi.ts). */
  userId?: number | null
  userName?: string
  onBlocked?: (userId: number, message: string) => void
}

export default function ReportReview({ id, tur = 'yorum', userId, userName, onBlocked }: Props) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [notice, setNotice] = useState('')
  const menu = tur === 'soru'
  // The "⋯" menu closes like a menu: Escape (the focus goes back to its button) or a press anywhere else.
  const root = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!menu) return
    const outside = (event: PointerEvent) => { const node = root.current; if (node?.open && !node.contains(event.target as Node)) node.open = false }
    const escape = (event: KeyboardEvent) => {
      const node = root.current
      if (event.key !== 'Escape' || !node?.open) return
      node.open = false
      node.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape, true)
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true) }
  }, [menu])
  if (sent) return <p role="status" className={menu ? 'basis-full !text-xs' : undefined}>{notice}</p>
  async function block() {
    if (busy || !userId) return
    if (!window.confirm(`${userName || 'Bu kullanıcı'} engellensin mi? Bu kişinin yorumları ve soruları artık size gösterilmez. Engeli Gizlilik ve Veri bölümünden kaldırabilirsiniz.`)) return
    setBusy(true)
    try {
      const response = await api('kullanici-engelleri', 'POST', { kullaniciId: Number(userId) })
      const message = response.mesaj || 'Kullanıcı engellendi.'
      setNotice(message)
      setSent(true)
      onBlocked?.(Number(userId), message)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Kullanıcı engellenemedi.')
    } finally { setBusy(false) }
  }
  return <details ref={root} className={menu ? 'relative shrink-0 text-sm' : 'my-2 text-sm'}>
    {menu
      ? <summary aria-label={userId ? 'Soruyu bildir veya müşteriyi engelle' : 'Soruyu bildir'} className="-my-2 flex size-11 cursor-pointer list-none items-center justify-center rounded-full text-th-fg-sub hover:bg-th-overlay/5 [&::-webkit-details-marker]:hidden"><MciDotsHorizontal aria-hidden className="size-[18px] lg:size-5" /></summary>
      : <summary className="cursor-pointer py-3">{userId ? 'Bildir / Engelle' : 'Yorumu bildir'}</summary>}
    <div className={menu ? 'absolute right-0 top-full z-10 w-64 rounded-xl border border-th-border/20 bg-white p-3 shadow-lg dark:bg-th-bg' : undefined}>
    {menu && <p className="font-bold">Soruyu Bildir</p>}
    <form className="flex flex-wrap gap-2 py-2" onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      const sebep = new FormData(event.currentTarget).get('sebep')
      setBusy(true)
      try {
        const response = await api('icerik-bildirimleri', 'POST', { tur, icerikId: id, sebep })
        setNotice(response.mesaj || 'Bildiriminiz alındı.')
        setSent(true)
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'Bildirim gönderilemedi.')
      } finally { setBusy(false) }
    }}>
      <select required name="sebep" aria-label="Bildirim nedeni" defaultValue="" disabled={busy} className={menu ? 'min-h-11 w-full rounded-lg border border-th-border/20 bg-transparent px-2' : 'min-h-11'}>
        <option disabled value="">Neden seçin</option>
        <option value="hakaret">Hakaret veya küfür</option>
        <option value="yaniltici">Yanıltıcı veya sahte</option>
        <option value="spam">Reklam veya spam</option>
        <option value="kisisel_bilgi">Kişisel bilgi paylaşımı</option>
        <option value="diger">Diğer</option>
      </select>
      <button disabled={busy} type="submit" className="min-h-11 min-w-11 underline">Bildir</button>
      {userId ? <button disabled={busy} type="button" onClick={block} className={cn('min-h-11 underline text-red-400', menu && '!text-red-600 dark:!text-red-400')}>Kullanıcıyı Engelle</button> : null}
    </form>
    {notice && <p role="alert">{notice}</p>}
    </div>
  </details>
}
