'use client'
import { useState } from 'react'
import { api } from '@/lib/mobil'

type Props = {
  id: number
  /** Review author; when given, "Kullanıcıyı Engelle" is offered (mobile utils/icerikBildirimi.ts). */
  userId?: number | null
  userName?: string
  onBlocked?: (userId: number) => void
}

export default function ReportReview({ id, userId, userName, onBlocked }: Props) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [notice, setNotice] = useState('')
  if (sent) return <p role="status">{notice}</p>
  async function block() {
    if (busy || !userId) return
    if (!window.confirm(`${userName || 'Bu kullanıcı'} engellensin mi? Bu kişinin yorumları ve soruları artık size gösterilmez. Engeli Gizlilik ve Veri bölümünden kaldırabilirsiniz.`)) return
    setBusy(true)
    try {
      const response = await api('kullanici-engelleri', 'POST', { kullaniciId: Number(userId) })
      setNotice(response.mesaj || 'Kullanıcı engellendi.')
      setSent(true)
      onBlocked?.(Number(userId))
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Kullanıcı engellenemedi.')
    } finally { setBusy(false) }
  }
  return <details className="my-2 text-sm">
    <summary className="cursor-pointer">{userId ? 'Bildir / Engelle' : 'Yorumu bildir'}</summary>
    <form className="flex flex-wrap gap-2 py-2" onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      const sebep = new FormData(event.currentTarget).get('sebep')
      setBusy(true)
      try {
        const response = await api('icerik-bildirimleri', 'POST', { tur: 'yorum', icerikId: id, sebep })
        setNotice(response.mesaj || 'Bildiriminiz alındı.')
        setSent(true)
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'Bildirim gönderilemedi.')
      } finally { setBusy(false) }
    }}>
      <select required name="sebep" aria-label="Bildirim nedeni" defaultValue="" disabled={busy}>
        <option disabled value="">Neden seçin</option>
        <option value="hakaret">Hakaret veya küfür</option>
        <option value="yaniltici">Yanıltıcı veya sahte</option>
        <option value="spam">Reklam veya spam</option>
        <option value="kisisel_bilgi">Kişisel bilgi paylaşımı</option>
        <option value="diger">Diğer</option>
      </select>
      <button disabled={busy} type="submit" className="min-h-11 underline">Bildir</button>
      {userId ? <button disabled={busy} type="button" onClick={block} className="min-h-11 underline text-red-400">Kullanıcıyı Engelle</button> : null}
    </form>
    {notice && <p role="alert">{notice}</p>}
  </details>
}
