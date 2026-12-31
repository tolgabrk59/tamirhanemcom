"use client"
import { useState, useEffect, useCallback, type ReactNode } from 'react'
import Link from 'next/link'
import { api, token, login, panel } from '@/lib/mobil'
import { hasAiConsent, setAiConsent, AI_CONSENT_TITLE, AI_CONSENT_TEXT } from '@/lib/aiConsent'
import { useDeleteAccount } from '@/lib/useDeleteAccount'
import { cn } from '@/lib/utils'
import type { LucideIcon } from '@/components/icons'
import {
  IonBanOutline, IonCameraOutline, IonChatbubbleEllipsesOutline, IonChevronForward, IonDocumentTextOutline, IonDownloadOutline, IonGlobeOutline,
  IonLocationOutline, IonMailOutline, IonMegaphoneOutline, IonPersonRemoveOutline, IonShieldCheckmark, IonTrashOutline,
} from '@/components/icons/mobil'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import { Loader } from '@/components/shared/Loader'
import AccountPage from '@/components/account/AccountPage'

const DELETE_NOTICE =
  'HESAP SİLME BİLDİRİMİ (KVKK m.11/1-e)\n\n' +
  'Hesap silme talebiniz 30 gün içinde işlenir. Bu süreçte:\n\n' +
  '• Açık randevularınız tamamlanır veya iptal edilir\n' +
  '• Cüzdan bakiyesi son kart ödemesine iade edilir\n' +
  '• Kişisel verileriniz anonim hale getirilir\n\n' +
  '⚠️ İSTİSNA: Vergi Usul Kanunu m.253 ve TTK m.82 gereği mali ve ticari kayıtlar (fatura, ödeme geçmişi) 10 YIL saklanır — bu yasal zorunluluktur.\n\n' +
  'Devam etmek istiyor musunuz?'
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

const card = cn(panel, 'divide-y divide-mobile-line space-y-0 overflow-hidden p-0 dark:divide-th-border/20 max-lg:rounded-[14px] max-lg:divide-[#E5E7EB] max-lg:border-[#E5E7EB] max-lg:shadow-none dark:max-lg:divide-th-border/20 dark:max-lg:border-th-border/30')
const heading = 'mb-2 !text-[13px] !font-bold lg:!text-sm'
const retry = 'min-h-11 shrink-0 text-sm font-bold text-th-fg underline decoration-[#FBC300] underline-offset-4'

type RowProps = { icon: LucideIcon; title?: string; desc?: string; danger?: boolean; busy?: boolean; children?: ReactNode }

/** One row of a card: 36px icon place, title and text; the control (switch, button, arrow) comes last. */
function Row({ icon: Icon, title, desc, danger, busy, children }: RowProps) {
  return (
    <span className="flex w-full items-center gap-3 p-3.5 text-left">
      <span data-icon-box className={cn('flex size-9 shrink-0 items-center justify-center rounded-[10px]', danger ? 'max-lg:bg-red-500/[0.08]' : 'max-lg:bg-[#FBC300]/[0.08]')}>
        <Icon aria-hidden className={cn('size-5 lg:size-[26px]', danger ? 'text-red-500 lg:text-red-600' : 'text-[#FBC300] lg:text-th-fg', busy && 'animate-pulse')} />
      </span>
      <span className="min-w-0 flex-1">
        {title && <span className={cn('block break-words text-sm font-bold', danger ? 'text-red-600' : 'text-th-fg')}>{title}</span>}
        {desc && <span className="mt-0.5 block text-[11px] font-medium leading-[15px] text-th-fg-sub lg:mt-0 lg:text-xs lg:font-normal">{desc}</span>}
      </span>
      {children}
    </span>
  )
}
const Arrow = ({ danger }: { danger?: boolean }) => <IonChevronForward aria-hidden className={cn('size-5 shrink-0', danger ? 'text-red-600' : 'text-th-fg-muted')} />
const action = 'block w-full text-left transition-colors hover:bg-brand-500/[0.06] disabled:opacity-60'

function Switch({ label, value, disabled, onChange }: { label: string; value: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={value} disabled={disabled} onClick={() => onChange(!value)} className="flex h-11 w-12 shrink-0 items-center disabled:opacity-60">
      <span className={cn('flex h-7 w-12 items-center rounded-full p-0.5 transition-colors', value ? 'bg-mobile-brand' : 'bg-gray-300 dark:bg-gray-600')}>
        <span className={cn('size-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none', value && 'translate-x-5')} />
      </span>
    </button>
  )
}

type Blocked = { kullaniciId: number; ad: string }

/** Mobile "Engellenen Kullanıcılar": removed without a question; a failed removal keeps the row. */
function BlockedUsers() {
  const [rows, setRows] = useState<Blocked[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const load = useCallback(() => {
    setError('')
    api('kullanici-engelleri').then(r => setRows(r.data || [])).catch(e => setError((e as Error).message))
  }, [])
  useEffect(load, [load])

  async function unblock(id: number) {
    setBusy(id)
    setError('')
    try {
      await api('kullanici-engelleri/' + id, 'DELETE')
      setRows(previous => previous && previous.filter(row => row.kullaniciId !== id))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-label="Engellenen Kullanıcılar">
      <h2 className={heading}>Engellenen Kullanıcılar</h2>
      <div className={card}>
        {error && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-1">
            <span role="alert" className="text-sm text-red-600">{error}</span>
            {!rows && <button type="button" className={retry} onClick={load}>Tekrar Dene</button>}
          </div>
        )}
        {!rows && !error && <Loader label="Yükleniyor..." className="flex justify-center p-3.5" />}
        {rows?.length === 0 && <Row icon={IonBanOutline} desc="Engellediğiniz kullanıcı yok. Bir yorumdaki veya sorudaki ⋯ düğmesinden kullanıcıyı engelleyebilirsiniz." />}
        {rows?.map(({ kullaniciId, ad }) => (
          <Row key={kullaniciId} icon={IonPersonRemoveOutline} title={ad}>
            <button type="button" className={retry} aria-label={ad + ' engelini kaldır'} disabled={busy !== null} onClick={() => unblock(kullaniciId)}>Kaldır</button>
          </Row>
        ))}
      </div>
    </section>
  )
}

export default function Privacy() {
  const [userId, setUserId] = useState<number | null>(null)
  // Last value confirmed by the server; null until loaded: no switch is drawn for an unknown consent.
  const [marketing, setMarketing] = useState<boolean | null>(null)
  const [marketingFailed, setMarketingFailed] = useState(false)
  // The value on its way to the server.
  const [saving, setSaving] = useState<boolean | null>(null)
  const [ai, setAi] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [alert, show] = useState<AlertState>(null)
  const close = useCallback(() => show(null), [])
  const { deleting, deleteAccount } = useDeleteAccount(userId, show)

  const loadConsent = useCallback(async () => {
    setMarketingFailed(false)
    try {
      const r = await api('privacy-profile')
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
      setMarketing(accepted)
    } catch {
      setMarketingFailed(true)
    }
  }, [])
  useEffect(() => {
    const id = storedUserId()
    setUserId(id)
    setAi(hasAiConsent(id))
    if (token()) void loadConsent()
  }, [loadConsent])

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
    if (!token() || !userId || saving !== null) return
    setSaving(v)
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
      setMarketing(v)
    } catch {
      show({ title: 'Hata', message: 'Tercih kaydedilemedi.' })
    } finally {
      setSaving(null)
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

  function askDelete() {
    if (!token()) return login()
    show({
      title: 'Hesabımı Sil',
      message: DELETE_NOTICE,
      buttons: [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Hesabımı Sil', style: 'destructive', onPress: deleteAccount },
      ],
    })
  }

  return (
    <AccountPage title="Gizlilik ve Veri" subtitle="KVKK haklarınızı buradan yönetin">
      {/* Two columns from lg; the reading and focus order stays the mobile one. */}
      <div data-privacy-columns className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-6">
          <section className="flex items-center gap-3 rounded-[14px] border border-brand-500/25 bg-brand-500/[0.08] p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full max-lg:bg-white dark:max-lg:bg-th-bg"><IonShieldCheckmark aria-hidden className="size-[22px] text-[#FBC300] lg:size-7 lg:text-th-fg" /></span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-th-fg">KVKK Haklarınız</span>
              <span className="mt-1 block text-xs leading-[18px] text-th-fg lg:mt-0 lg:leading-4">6698 sayılı KVKK m.11 uyarınca kişisel verilerinize dair tüm hakları bu ekrandan kullanabilirsiniz.</span>
            </span>
          </section>

          <section aria-label="Açık Rıza Tercihlerim">
            <h2 className={cn(heading, '!mb-1')}>Açık Rıza Tercihlerim</h2>
            <span className="mb-3 block text-[11px] italic lg:text-xs text-th-fg-sub">
              Aşağıdaki rıza pazarlama/tanıtım içindir. Servis akışı için gerekli olan veri işleme (konum, fotoğraf, ödeme) KVKK m.5/2-c &quot;sözleşmenin ifası&quot; kapsamındadır ve ayrı rıza gerekmez.
            </span>
            <div className={card}>
              <Row
                icon={IonChatbubbleEllipsesOutline}
                title="Asistan (Yapay Zekâ)"
                desc="Asistana yazdığınız mesajlar, eklediğiniz görseller ve yanıt için gereken hesap bilgileriniz (ad, araç, randevu, cüzdan) Google'ın Gemini hizmetine (yurt dışı) iletilir. İzni kapatırsanız asistan, siz yeniden izin verene kadar mesaj göndermez."
              >
                <Switch label="Asistan (Yapay Zekâ)" value={ai} onChange={changeAi} />
              </Row>
              <Row
                icon={IonMegaphoneOutline}
                title="Ticari Elektronik İleti (ETK)"
                desc="Kampanya, indirim ve tanıtım amaçlı SMS/e-posta/push bildirim almak istiyorum. Randevu/ödeme gibi işlemsel bildirimler her durumda gönderilir."
              >
                {marketing !== null ? <Switch label="Ticari Elektronik İleti (ETK)" value={saving ?? marketing} disabled={saving !== null} onChange={changeMarketing} />
                  : marketingFailed ? <button type="button" className={retry} onClick={loadConsent}>Tekrar Dene</button>
                    : <span role="status" className="size-6 shrink-0 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"><span className="sr-only">İleti izni yükleniyor</span></span>}
              </Row>
            </div>
          </section>

          <BlockedUsers />
        </div>

        <div className="min-w-0 space-y-6">
          <section aria-label="Hizmet Gereği İşlenen Veriler">
            <h2 className={heading}>Hizmet Gereği İşlenen Veriler</h2>
            <div className={card}>
              <Row icon={IonLocationOutline} title="Konum Verisi" desc="Yakınınızdaki servisleri listelemek için kullanılır. Cihaz konum iznini istediğiniz zaman sistem ayarlarından kapatabilirsiniz; konum olmadan manuel şehir seçimi ile devam edebilirsiniz." />
              <Row icon={IonCameraOutline} title="Profil Fotoğrafı" desc={'Opsiyonel bir alandır. "Profilimi Düzenle" ekranından istediğiniz zaman ekleyebilir veya kaldırabilirsiniz.'} />
              <Row icon={IonGlobeOutline} title="Yurt Dışı Aktarım" desc="Bildirimler için Apple APNs / Google FCM (ABD), Apple veya Google ile giriş yaparsanız kimlik doğrulama için Apple / Google (ABD), hata kayıtları için Sentry (ABD) ve izin verirseniz yapay zekâ asistanı için OpenAI (ABD) kullanılır. Asistan dışındakiler uygulamanın çalışması için gereklidir; detaylar KVKK Aydınlatma Metni'nde açıklanmıştır." />
            </div>
          </section>

          <section aria-label="KVKK Hakları">
            <h2 className={heading}>KVKK Hakları</h2>
            <div className={card}>
              <button type="button" className={action} disabled={downloading} onClick={download}>
                <Row icon={IonDownloadOutline} busy={downloading} title={downloading ? 'Verilerimi İndir…' : 'Verilerimi İndir'} desc="Hesabınıza ait tüm kişisel verileri JSON olarak dışa aktarın (KVKK m.11/2)."><Arrow /></Row>
              </button>
              <Link href="/profilim/yasal" className={action}>
                <Row icon={IonDocumentTextOutline} title="Yasal Dokümanlar" desc="Kullanıcı Sözleşmesi, KVKK, Mesafeli Sözleşme, İptal Politikası."><Arrow /></Row>
              </Link>
              <button type="button" className={action} onClick={() => show({ title: 'KVKK Başvuru', message: KVKK_CONTACT })}>
                <Row icon={IonMailOutline} title="KVKK Başvuru / İtiraz" desc="Bilgi talep, düzeltme, silme ve diğer KVKK m.11 haklarınız için başvuru kanalları."><Arrow /></Row>
              </button>
            </div>
          </section>

          <section aria-label="Tehlikeli Bölge">
            <h2 className={cn(heading, '!text-red-600')}>Tehlikeli Bölge</h2>
            <div className={cn(card, 'border-red-500/20 dark:border-red-500/30')}>
              <button type="button" className={action} disabled={deleting} onClick={askDelete}>
                <Row icon={IonTrashOutline} danger busy={deleting} title="Hesabımı Sil" desc="30 gün içinde işlenir. Mali kayıtlar VUK m.253 gereği 10 yıl saklanır."><Arrow danger /></Row>
              </button>
            </div>
          </section>
          <span className="block text-center text-[11px] italic leading-4 text-th-fg-sub lg:text-xs">
            Bu ekran KVKK m.11 kapsamındaki haklarınızı kullanmanızı sağlar. Şikâyet hakkı için: Kişisel Verileri Koruma Kurulu (https://www.kvkk.gov.tr).
          </span>
        </div>
      </div>
      <AppAlert alert={alert} onClose={close} />
    </AccountPage>
  )
}
