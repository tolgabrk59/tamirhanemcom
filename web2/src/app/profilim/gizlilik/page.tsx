"use client"
import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, token, login, panel } from '@/lib/mobil'
import { hasAiConsent, setAiConsent, AI_CONSENT_TITLE, AI_CONSENT_TEXT } from '@/lib/aiConsent'
import { ShieldCheck } from 'lucide-react'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import AccountPage from '@/components/account/AccountPage'

const switchCls = 'w-5 h-5 shrink-0 accent-[#FFC507]'
const row = 'flex w-full items-start justify-between gap-4 rounded-xl border border-th-border/15 px-4 py-3 text-left transition-colors hover:border-brand-500/40'

const DELETE_NOTICE =
  'HESAP SİLME BİLDİRİMİ (KVKK m.11/1-e)\n\n' +
  'Hesap silme talebiniz 30 gün içinde işlenir. Bu süreçte:\n\n' +
  '• Açık randevularınız tamamlanır veya iptal edilir\n' +
  '• Cüzdan bakiyesi son kart ödemesine iade edilir\n' +
  '• Kişisel verileriniz anonim hale getirilir\n\n' +
  '⚠️ İSTİSNA: Vergi Usul Kanunu m.253 ve TTK m.82 gereği mali ve ticari kayıtlar (fatura, ödeme geçmişi) 10 YIL saklanır — bu yasal zorunluluktur.\n\n' +
  'Devam etmek istiyor musunuz?'
const DELETED_TEXT =
  'Kişisel verileriniz anonimleştirildi. Mali kayıtlar (VUK m.253, TTK m.82 gereği) 10 yıl saklanmaya devam edecektir. TamirHanem ailesine katıldığınız için teşekkür ederiz.'
const DELETED_PARTIAL_TEXT = 'Hesabınız kapatıldı. Bazı ek kayıtlarınızın silinmesi ekibimizce tamamlanacaktır.'
const KVKK_CONTACT =
  'Aşağıdaki kanallardan başvurunuzu iletebilirsiniz:\n\n' +
  '• E-posta: kvkk@next-ai.com.tr\n' +
  '• Yazılı: Esentepe Mah. Sancak Cad. Real Tower Plaza Kat:2 Daire:14 Çorlu / Tekirdağ\n\n' +
  'Başvurunuz 30 gün içinde ücretsiz yanıtlanır.'

function storedUserId(): number | null {
  try {
    const id = Number(JSON.parse(localStorage.getItem('th_user') || '{}')?.id)
    return Number.isSafeInteger(id) && id > 0 ? id : null
  } catch {
    return null
  }
}

function Toggle({ title, desc, value, disabled, onChange }: { title: string; desc: string; value: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm opacity-70 max-w-prose">{desc}</span>
      </span>
      <input type="checkbox" role="switch" className={switchCls + ' mt-1'} checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

function Info({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-semibold">{title}</p>
      <p className="text-sm opacity-70">{children}</p>
    </div>
  )
}

export default function Privacy() {
  const router = useRouter()
  const [userId, setUserId] = useState<number | null>(null)
  // Last value confirmed by the server; null until loaded.
  const [serverMarketing, setServerMarketing] = useState<boolean | null>(null)
  const [marketing, setMarketing] = useState(false)
  const [ai, setAi] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [alert, show] = useState<AlertState>(null)
  const close = useCallback(() => show(null), [])

  useEffect(() => {
    const id = storedUserId()
    setUserId(id)
    setAi(hasAiConsent(id))
    if (!token()) return
    api('privacy-profile')
      .then(async (r) => {
        if (Number.isSafeInteger(r.id)) {
          setUserId(r.id)
          setAi(hasAiConsent(r.id))
        }
        let accepted = r.consent_marketing_accepted === true
        // users/me may not expose the summary field; the newest marketing record is the same value.
        if (typeof r.consent_marketing_accepted !== 'boolean') {
          const list: { attributes?: { consent_type?: string; accepted?: boolean } }[] = (await api('user-consents')).data || []
          accepted = list.find((c) => c.attributes?.consent_type === 'marketing')?.attributes?.accepted === true
        }
        setServerMarketing(accepted)
        setMarketing(accepted)
      })
      .catch(() => {})
  }, [])

  function changeAi(v: boolean) {
    if (!v) {
      setAiConsent(userId, false)
      setAi(false)
      return
    }
    show({
      title: AI_CONSENT_TITLE,
      message: AI_CONSENT_TEXT,
      buttons: [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Kabul Ediyorum', onPress: () => { setAiConsent(userId, true); setAi(hasAiConsent(userId)) } },
      ],
    })
  }

  async function changeMarketing(v: boolean) {
    setMarketing(v)
    // Posted only when signed in and different from the server value, like mobile.
    if (!token() || !userId || v === (serverMarketing || false)) return
    try {
      const now = new Date().toISOString()
      await api('user-consents', 'POST', {
        data: {
          user: userId,
          consent_type: 'marketing',
          document_version: 'v1.1',
          accepted: v,
          accepted_at: v ? now : null,
          withdrawn_at: !v ? now : null,
          metadata: { source: 'privacy_settings' },
        },
      })
      setServerMarketing(v)
    } catch {
      setMarketing(serverMarketing || false)
      show({ title: 'Hata', message: 'Tercih kaydedilemedi.' })
    }
  }

  async function download() {
    if (!token() || downloading) return
    setDownloading(true)
    try {
      const data = await api('/api/user/export')
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'tamirhanem-verilerim.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      show({
        title: 'Veri İndirme Tamamlandı',
        message: 'Kişisel verileriniz JSON dosyası olarak dışa aktarıldı. KVKK m.11/2 hakkınız kullanılmıştır.',
      })
    } catch (e) {
      show({
        title: 'İndirme Başarısız',
        message: (e as Error).message || 'Veri indirilemedi. destek@next-ai.com.tr adresinden manuel talep edebilirsiniz.',
      })
    } finally {
      setDownloading(false)
    }
  }

  function goHome() {
    router.replace('/')
    login()
  }

  async function confirmDelete() {
    if (!token() || deleting) return
    setDeleting(true)
    try {
      const r = await api('users/delete-account', 'DELETE')
      const complete = r?.cleanupComplete !== false
      const serverMessage = typeof r?.message === 'string' ? r.message : ''
      setAiConsent(userId, false)
      localStorage.removeItem('th_user')
      window.dispatchEvent(new Event('th-auth'))
      window.dispatchEvent(new CustomEvent('th-logout'))
      show({
        title: 'Hesabınız Silindi',
        message: complete ? DELETED_TEXT : serverMessage || DELETED_PARTIAL_TEXT,
        buttons: [{ text: 'Tamam', onPress: goHome }],
      })
    } catch (e) {
      show({
        title: 'Silme Başarısız',
        message: (e as Error).message || 'Silme işlemi tamamlanamadı. Lütfen destek@next-ai.com.tr üzerinden başvurun.',
      })
    } finally {
      setDeleting(false)
    }
  }

  function askDelete() {
    if (!token()) return login()
    show({
      title: 'Hesabımı Sil',
      message: DELETE_NOTICE,
      buttons: [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Hesabımı Sil', style: 'destructive', onPress: confirmDelete },
      ],
    })
  }

  return (
    <AccountPage title="Gizlilik ve Veri" subtitle="KVKK haklarınızı buradan yönetin" icon={ShieldCheck}>
      <section className={panel}>
        <Info title="KVKK Haklarınız">
          6698 sayılı KVKK m.11 uyarınca kişisel verilerinize dair tüm hakları bu ekrandan kullanabilirsiniz.
        </Info>
      </section>

      <h2 className="font-bold pt-2">Açık Rıza Tercihlerim</h2>
      <p className="text-sm opacity-70 max-w-prose">
        Aşağıdaki rıza pazarlama/tanıtım içindir. Servis akışı için gerekli olan veri işleme (konum, fotoğraf, ödeme) KVKK m.5/2-c &quot;sözleşmenin ifası&quot; kapsamındadır ve ayrı rıza gerekmez.
      </p>
      <section className={panel}>
        <Toggle
          title="Asistan (Yapay Zekâ)"
          desc="Asistana yazdığınız mesajlar, eklediğiniz görseller ve yanıt için gereken hesap bilgileriniz (ad, araç, randevu, cüzdan) Google'ın Gemini hizmetine (yurt dışı) iletilir. İzni kapatırsanız asistan, siz yeniden izin verene kadar mesaj göndermez."
          value={ai}
          onChange={changeAi}
        />
        <Toggle
          title="Ticari Elektronik İleti (ETK)"
          desc="Kampanya, indirim ve tanıtım amaçlı SMS/e-posta/push bildirim almak istiyorum. Randevu/ödeme gibi işlemsel bildirimler her durumda gönderilir."
          value={marketing}
          onChange={changeMarketing}
        />
      </section>

      <section className={panel + ' space-y-0 p-0 overflow-hidden'}>
        <Link href="/profilim/engellenenler" className={row}>
          <span className="font-semibold">Engellenen Kullanıcılar</span>
          <span className="text-th-fg-muted" aria-hidden>›</span>
        </Link>
      </section>

      <h2 className="font-bold pt-2">Hizmet Gereği İşlenen Veriler</h2>
      <section className={panel}>
        <Info title="Konum Verisi">
          Yakınınızdaki servisleri listelemek için kullanılır. Cihaz konum iznini istediğiniz zaman sistem ayarlarından kapatabilirsiniz; konum olmadan manuel şehir seçimi ile devam edebilirsiniz.
        </Info>
        <Info title="Profil Fotoğrafı">
          Opsiyonel bir alandır. &quot;Profilimi Düzenle&quot; ekranından istediğiniz zaman ekleyebilir veya kaldırabilirsiniz.
        </Info>
        <Info title="Yurt Dışı Aktarım">
          Bildirimler için Apple APNs / Google FCM (ABD), Apple veya Google ile giriş yaparsanız kimlik doğrulama için Apple / Google (ABD), hata kayıtları için Sentry (ABD) ve izin verirseniz yapay zekâ asistanı için OpenAI (ABD) kullanılır. Asistan dışındakiler uygulamanın çalışması için gereklidir; detaylar KVKK Aydınlatma Metni&apos;nde açıklanmıştır.
        </Info>
      </section>

      <h2 className="font-bold pt-2">KVKK Hakları</h2>
      <section className={panel + ' space-y-2'}>
        <button type="button" className={row} disabled={downloading} onClick={download}>
          <span>
            <span className="block font-semibold">{downloading ? 'Verilerimi İndir…' : 'Verilerimi İndir'}</span>
            <span className="block text-sm opacity-70">Hesabınıza ait tüm kişisel verileri JSON olarak dışa aktarın (KVKK m.11/2).</span>
          </span>
          <span className="text-th-fg-muted" aria-hidden>↓</span>
        </button>
        <Link href="/profilim#yasal" className={row}>
          <span>
            <span className="block font-semibold">Yasal Dokümanlar</span>
            <span className="block text-sm opacity-70">Kullanıcı Sözleşmesi, KVKK, Mesafeli Sözleşme, İptal Politikası.</span>
          </span>
          <span className="text-th-fg-muted" aria-hidden>›</span>
        </Link>
        <button type="button" className={row} onClick={() => show({ title: 'KVKK Başvuru', message: KVKK_CONTACT })}>
          <span>
            <span className="block font-semibold">KVKK Başvuru / İtiraz</span>
            <span className="block text-sm opacity-70">Bilgi talep, düzeltme, silme ve diğer KVKK m.11 haklarınız için başvuru kanalları.</span>
          </span>
          <span className="text-th-fg-muted" aria-hidden>›</span>
        </button>
        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm">
          <Link href="/kvkk" className="font-semibold text-th-fg underline decoration-[#FFC507] underline-offset-4">KVKK aydınlatma metni</Link>
          <Link href="/hesap-silme" className="font-semibold text-th-fg underline decoration-[#FFC507] underline-offset-4">Hesap silme koşulları</Link>
        </div>
      </section>

      <h2 className="font-bold pt-2 text-red-600">Tehlikeli Bölge</h2>
      <section className={panel + ' border-red-500/30 space-y-0 p-0 overflow-hidden'}>
        <button type="button" className={row + ' hover:border-red-500/50'} disabled={deleting} onClick={askDelete}>
          <span>
            <span className="block font-semibold text-red-600">Hesabımı Sil</span>
            <span className="block text-sm opacity-70">30 gün içinde işlenir. Mali kayıtlar VUK m.253 gereği 10 yıl saklanır.</span>
          </span>
          <span className="text-th-fg-muted" aria-hidden>›</span>
        </button>
      </section>
      <p className="text-xs opacity-70">
        Bu ekran KVKK m.11 kapsamındaki haklarınızı kullanmanızı sağlar. Şikâyet hakkı için: Kişisel Verileri Koruma Kurulu (https://www.kvkk.gov.tr).
      </p>
      <AppAlert alert={alert} onClose={close} />
    </AccountPage>
  )
}
