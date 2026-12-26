/**
 * Result window after an appointment action: title, message and one "Tamam" button.
 * The texts are those of the mobile showResultModal calls (app/(tabs)/CarWashMyAppointments.tsx;
 * extend-duration from components/appointments/AppointmentDetailModals.tsx).
 * An action without a mobile result window returns null and keeps the status line.
 */
export type ActionResult = { tone: 'success' | 'info' | 'error'; title: string; message: string }

export type ActionFacts = {
  owner: boolean
  /** Status of the answer (accept, matchDate) or the requested status (update-progress). */
  status?: string
  serverMessage?: string
  leadGen?: boolean
  /** no-show: the platform decides. */
  pendingReview?: boolean
  /** request-new-date: proposals the business may still make. */
  remaining?: number
  /** report-delay. */
  minutes?: number
  /** customer-no-show: days of the free make-up right. */
  rebookDays?: number
  /** confirm-completion: formatted bonus when the answer has bonusAdded. */
  bonus?: string
  /** cancel: sentence about the refund, with its leading space. */
  refund?: string
  /** accept, matchDate: the closed range ("10:00–10:30"), or 'failed' when closing it failed. */
  slot?: string
}

/** mobile LATE_CANCEL_REBOOK_DAYS */
const REBOOK_DAYS = 7
const done = (title: string, message: string, tone: ActionResult['tone'] = 'success'): ActionResult => ({ tone, title, message })

export function actionResult(key: string, f: ActionFacts): ActionResult | null {
  switch (key) {
    case 'accept':
    case 'matchDate':
      if (!f.owner) return null
      if (f.status !== 'Onaylandı') return key === 'matchDate' ? done('Başarılı', 'Tarih önerisi müşteriye gönderildi!') : null
      if (f.slot === 'failed')
        return done('Randevu onaylandı', 'Müşteri bilgilendirildi, ancak saat kapatılamadı. Kapalı Saatler ekranından yeniden deneyebilirsiniz.')
      return done('Başarılı', 'Randevu onaylandı! Müşteri bilgilendirildi.' + (f.slot ? ' ' + f.slot + ' arası yeni randevulara kapatıldı.' : ''))
    case 'reject':
      return done('Başarılı', 'Randevu reddedildi.')
    case 'request-new-date':
      return done('İletildi', 'Servise yeni tarih talebiniz iletildi.' + (Number.isFinite(f.remaining) ? ' Servisin kalan öneri hakkı: ' + f.remaining + '.' : ''))
    case 'service-cancel':
      return done('İptal Edildi', 'Randevu iptal edildi. Müşteri bilgilendirildi.')
    case 'cancel':
      return done('Başarılı', 'Randevu iptal edildi.' + (f.refund || ''))
    case 'confirm-completion':
      return f.bonus
        ? done('🎁 Tebrikler!', 'Randevunuz tamamlandı! ' + f.bonus + ' bonus cüzdanınıza eklendi. Teşekkür ederiz!')
        : done('Başarılı', f.serverMessage || 'Onayınız kaydedildi!')
    case 'report-issue':
      return done('Sorun Bildirildi', 'Sorun bildiriminiz alındı. En kısa sürede incelenecektir. '
        + (f.leadGen ? 'Tamamlama süreci' : 'Ödeme') + ' sorun çözülene kadar bekletilecektir.')
    case 'vehicle-delivered':
      return done('Bildirildi', 'Araç teslim beyanınız servise iletildi. Servis onayı bekleniyor.')
    case 'customer-no-show':
      return done('Bildirildi', 'Randevuya katılamayacağınız bildirildi. İade yapılmaz; ' + (f.rebookDays || REBOOK_DAYS)
        + ' gün içinde aynı servisten ücretsiz telafi randevusu oluşturabilirsiniz.', 'info')
    case 'customer-report-progress':
      return done('Bildirildi', 'Aracınızın işlemde olduğu servise bildirildi.')
    case 'report-delay':
      return done('Bildirildi', f.minutes + ' dakika gecikme bildirimi servise iletildi.')
    case 'update-progress':
      return done('Başarılı', f.status === 'İşlem Başladı'
        ? 'İşlem başlatıldı, müşteri bilgilendirildi.' : 'Araç hazır olarak işaretlendi, müşteri bilgilendirildi.')
    case 'extend-duration':
      return done('Süre uzatıldı', f.serverMessage || 'Müşteri yeni bitiş saatiyle bilgilendirildi.')
    case 'no-show':
      return f.pendingReview
        ? done('Platform Onayı Bekleniyor', 'Ekibimiz müşteriyle görüşüp teslim durumunu doğrulayacak. Karar size bildirilecek.', 'info')
        : done('Kaydedildi', 'Müşteri gelmedi olarak işaretlendi. 24 saat içinde tekrar randevu alırsa ücretsiz.')
    case 'send-reminder':
      return done('Hatırlatma Gönderildi', 'Müşteriye uygulama bildirimi ve SMS gönderildi. '
        + (f.leadGen ? 'Müşteri onay verdiğinde randevu tamamlandı olarak kapanır.' : 'Müşteri onay verirse süreç devam eder.'))
    case 'archive':
      return done('Arşivlendi', 'Randevu aktif listenizden kaldırıldı. Geçmiş Randevularım bölümünden görüntüleyebilirsiniz.')
    case 'review':
      return done('Teşekkürler!', f.owner ? 'Müşteri değerlendirmeniz başarıyla kaydedildi.' : 'Değerlendirmeniz başarıyla kaydedildi.')
  }
  return null
}

const ERROR_TITLES: Record<string, string> = {
  archive: 'Arşivlenemedi',
  'send-reminder': 'Hatırlatma Gönderilemedi',
  'extend-duration': 'Süre uzatılamadı',
}

/** A failed action: the server's own message under the mobile error title. */
export function actionError(key: string, message: string): ActionResult {
  return done(ERROR_TITLES[key] || 'Hata', message || 'İşlem başarısız', 'error')
}

/** Refund sentence of a customer cancellation (mobile handleConfirmCancel). */
export function cancelRefundNote(choice: string, percent: number, rebookOnly: boolean): string {
  if (choice === 'free_rebooking') return ' İade yerine ' + REBOOK_DAYS + ' gün içinde aynı servisten ücretsiz randevu alabilirsiniz.'
  if (choice === 'wallet_refund') return ' %' + percent + ' cüzdan iadeniz başlatıldı.'
  if (choice === 'card_refund') return ' %' + percent + ' kart iadeniz başlatıldı.'
  if (percent > 0) return ' %' + percent + ' iade işleminiz başlatıldı.'
  return rebookOnly ? ' ' + REBOOK_DAYS + ' gün içinde aynı servisten ücretsiz randevu alabilirsiniz.' : ''
}
