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

export function noShowConfirmation(row: Delivery, id: number) {
  const time = Date.parse(row.claimedAt || '')
  const at = Number.isFinite(time)
    ? ' ' + new Date(time).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }) + ' itibarıyla'
    : ''
  if (row.claimed) {
    return [
      'Teslim anlaşmazlığı • Randevu #' + id,
      'Müşteri' + at + ' aracı teslim ettiğini bildirdi. Lütfen müşteriyle görüşüp teslim durumunu doğrulayın.',
      'Devam ederseniz platform ekibi müşteriyle görüşecek. Karar verilene kadar müşteri gelmedi olarak işaretlenmeyecek.',
      'İncelemeye göndermek istiyor musunuz?',
    ].join('\n\n')
  }
  return [
    'Müşteri gelmedi mi? • Randevu #' + id,
    'Bu işlem geri alınamaz. Müşteriye bildirim gönderilecek ve güven puanı düşecek.',
    row.leadGen ? 'Tahsilat servis sahasında takip edilir.' : 'Hakediş süreci sözleşmedeki kurallara göre işlenir.',
    'Müşterinin gelmediğini onaylıyor musunuz?',
  ].join('\n\n')
}
