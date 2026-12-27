type Delivery = {
  status: string
  delivered?: boolean
  claimed?: boolean
  claimedAt?: string | null
  review?: boolean
  completedByService?: boolean
  servicePhone?: string
  customerPhone?: string
  leadGen?: boolean
  started?: string | null
}

function phoneNumber(value?: string) {
  const digits = value?.replace(/[\s()+.-]/g, '').replace(/^0090|^90(?=\d{10}$)|^0/, '')
  return digits && /^[2-5]\d{9}$/.test(digits) ? '90' + digits : null
}

export function deliveryView(row: Delivery, owner: boolean, minutes: number) {
  const approved = row.status === 'Onaylandı'
  const review = !!row.review
  const waiting = approved && !row.completedByService
  const delivered = row.delivered || row.claimed
  const overdue = waiting && minutes < -30
  const contact = owner
    ? approved && row.claimed && !review && phoneNumber(row.customerPhone)
    : approved && delivered && (review || overdue) && phoneNumber(row.servicePhone)
  const status = review
    ? owner ? 'Platform onayı bekleniyor' : 'Teslim durumu inceleniyor'
    : !owner && waiting && delivered
      ? overdue ? 'Servis henüz işlemi başlatmadı' : row.claimed ? 'Teslim beyanınız iletildi' : null
      : null

  return {
    status,
    contact: contact || null,
    showIssue: !owner && !review && (!waiting || (!!delivered && overdue)),
    showProgress: !owner && approved && !!delivered && !review,
  }
}

/** The business "no-show" confirmation, with the facts and their order of the mobile window (ConfirmationModal.tsx
 *  46-53 with a delivery claim, 68-80 without). */
export function noShowConfirmation(row: Delivery, id: number) {
  const time = Date.parse(row.claimedAt || '')
  const at = Number.isFinite(time)
    ? ' ' + new Date(time).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }) + ' itibarıyla'
    : ''
  if (row.claimed) {
    return [
      'Müşteri Aracını Teslim Ettiğini Bildirdi • Randevu #' + id,
      'Bu işlemden önce lütfen müşteriye ulaşın',
      'Müşteri' + at + ' aracını teslim ettiğini beyan etti.',
      'Müşteriyle görüşerek aracın sizde olup olmadığını teyit edin.',
      'Devam ederseniz kayıt platform onayına gönderilir; ekibimiz müşteriyi arayıp karar verir. Karar verilene kadar müşteri "gelmedi" olarak işaretlenmez.',
      'İncelemeye göndermek istiyor musunuz?',
    ].join('\n\n')
  }
  return [
    'Müşteri Gelmedi mi? • Randevu #' + id,
    'Bu işlem geri alınamaz',
    'Müşteriye bildirim gönderilecek',
    'Müşterinin güven puanı düşecek',
    row.leadGen ? 'Telafi hakkı tanımlanır; tahsilat servis sahasında takip edilir.' : 'Hakediş süreci sözleşmedeki kurallara göre işlenir.',
    'Müşterinin gelmediğini onaylıyor musunuz?',
  ].join('\n\n')
}

/** The business "Araç Hazır" confirmation (ConfirmationModal.tsx 55-67): what the customer is told and the 48 h
 *  collection window; the minutes of the job so far when it has a start, else "İşlem tamamlandı". */
export function vehicleReadyConfirmation(row: Delivery, id: number, now = Date.now()) {
  const started = Date.parse(row.started || '')
  const elapsed = Number.isFinite(started) ? Math.max(0, Math.round((now - started) / 60000)) : 0
  return [
    'Araç Hazır mı? • Randevu #' + id,
    'Müşteriye bildirim gönderilecek',
    'Müşteriye "Aracınız hazır" bildirimi gönderilecek',
    elapsed ? `İşlem süresi: ${elapsed} dakika` : 'İşlem tamamlandı',
    'Müşteri teslim almak için 48 saat içinde gelmeli',
    'Aracın hazır olduğunu onaylıyor musunuz?',
  ].join('\n\n')
}
