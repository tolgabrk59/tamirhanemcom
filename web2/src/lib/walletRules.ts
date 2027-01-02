/** Wallet and payment history texts, mirrors mobile utils/walletApi.ts, Wallet.tsx and PaymentHistory.tsx. */
export type WalletTx = {
  kind: string
  type: string // 'giris' | 'cikis' | 'belirsiz'
  status: string
  provider?: string | null
  guarantee?: boolean
  appointmentId?: number | null
  historyId?: number | null
  reason?: string
  storeName?: string
}

export const TX_LABELS: Record<string, string> = {
  DEPOSIT_PAYMENT: 'Güvence Blokesi',
  REFUND: 'İade',
  NO_SHOW_FORFEIT: 'Gelmeme Kesintisi',
  FORFEIT: 'Kesinti',
  CAR_WASH_PAYMENT: 'Oto Yıkama Ödemesi',
  COMPLETION_BONUS: 'Tamamlama Bonusu',
  TOKEN_PURCHASE: 'Kredi Yükleme',
  GUVENCE_REFUND: 'Güvence İadesi',
  STOPAJ_DEDUCTION: 'Stopaj Kesintisi',
  REFERRAL_REWARD: 'Davet Ödülü',
  PROMO_CREDIT: 'Promosyon Kredisi',
  CREDIT_EXPIRY: 'Kredi Süresi Doldu',
}

export const TX_STATES: Record<string, string> = {
  PENDING: 'Bekliyor',
  HELD: 'Blokeli',
  SETTLED: 'Tamamlandı',
  FORFEITED: 'İptal Edildi',
}

const isForfeit = (t: WalletTx) => t.kind === 'NO_SHOW_FORFEIT' || t.kind === 'FORFEIT'
export const isGuaranteeRefund = (t: WalletTx) => t.kind === 'REFUND' && t.guarantee === true

export function statusLabel(status: string): string {
  return TX_STATES[status] || status || 'Bilinmiyor'
}

/** Wallet list title. */
export function walletTitle(t: WalletTx): string {
  return isGuaranteeRefund(t) ? 'Güvence Bloke İadesi' : TX_LABELS[t.kind] || 'İşlem'
}

/** Use only the reason extracted from structured notes by the transaction route. */
export function walletSubtitle(t: WalletTx): string {
  if (!t.appointmentId) {
    if (!t.reason || /^manuel/i.test(t.reason.trim())) return ''
    return t.historyId ? '#' + t.historyId + ' - ' + t.reason : t.reason
  }
  const id = '#' + t.appointmentId + ' nolu '
  const named = id + (t.storeName ? t.storeName + ' ' : '')
  if (isGuaranteeRefund(t)) return named + 'güvence bloke iadesi'
  switch (t.kind) {
    case 'CAR_WASH_PAYMENT':
      return named + 'oto yıkama ödemesi'
    case 'DEPOSIT_PAYMENT':
      return named + 'randevu bloke tutarı'
    case 'REFUND':
    case 'GUVENCE_REFUND':
      return named + 'randevu iade tutarı'
    case 'COMPLETION_BONUS':
      return named + 'randevu tamamlama bonusu'
    case 'NO_SHOW_FORFEIT':
    case 'FORFEIT':
      return t.guarantee || t.kind === 'NO_SHOW_FORFEIT'
        ? id + 'randevu güvence kesintisi'
        : id + 'randevu hizmet bedeli kesintisi (iade yok)'
    default:
      return id + 'randevu'
  }
}

export function transactionDirection(t: WalletTx, historyOnly: boolean) {
  if (historyOnly && isForfeit(t)) return 'cikis'
  if (historyOnly && t.kind === 'REFUND') return 'giris'
  return t.type
}

/** Payment history row: title, sub-line and sign. */
export function historyLine(t: WalletTx): { title: string; subtitle: string; prefix: '+' | '-' } {
  const credit = transactionDirection(t, true) === 'giris'
  if (isForfeit(t)) return { title: walletTitle(t) || 'Kesinti', subtitle: walletSubtitle(t) || 'Randevu kesintisi', prefix: '-' }
  if (t.kind === 'REFUND') return { title: 'İade', subtitle: 'Bakiye iadesi', prefix: '+' }
  if (t.kind === 'DEPOSIT_PAYMENT')
    return t.provider === 'WALLET' || t.provider === 'MANUAL'
      ? { title: 'Cüzdan Ödemesi', subtitle: 'TamirHANEm cüzdanından ödeme', prefix: credit ? '+' : '-' }
      : { title: 'Kart Ödemesi', subtitle: 'Banka/Kredi kartı ile ödeme', prefix: credit ? '+' : '-' }
  if (credit) return { title: TX_LABELS[t.kind] || 'Kredi', subtitle: walletSubtitle(t) || 'Cüzdana eklenen kredi', prefix: '+' }
  return { title: TX_LABELS[t.kind] || 'İşlem', subtitle: walletSubtitle(t) || 'Ödeme işlemi', prefix: '-' }
}

/** Wallet amount tone: guarantee refund or held is blue, credit green, debit red. */
export function amountTone(t: WalletTx): 'blue' | 'green' | 'red' {
  return isGuaranteeRefund(t) || t.status === 'HELD' ? 'blue' : t.type === 'giris' ? 'green' : 'red'
}

/** 19 Ara 2026 */
export function shortDate(value: string): string {
  if (!value) return 'Tarih yok'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'Geçersiz tarih'
  return new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)
}


export type WalletRight = {
  id: number
  service: string
  all: boolean
  deadline: number
  credit?: number
  value?: number
  amount: number
}

export function activeCredit(right: WalletRight | null, now: number) {
  if (!right || (right.deadline && right.deadline <= now)) return null
  return Number(right.credit || right.value || right.amount || 0)
}
