/** Assistant (AI) consent, stored per account on this device. Mirrors mobile utils/yapayZekaIzni.ts. */
const LEGACY_KEY = 'yapay_zeka_izni_v1'
const PREFIX = 'yapay_zeka_izni_v3_'

export const AI_CONSENT_TITLE = 'Asistan ve Yapay Zekâ'
export const AI_CONSENT_TEXT =
  'TamirHanem Asistanı yanıtlarını bir yapay zekâ hizmetiyle oluşturur. ' +
  'Asistana yazdığınız mesajlar, eklediğiniz görseller ve sorunuzu yanıtlamak için gereken hesap bilgileriniz ' +
  "(adınız, araç, randevu ve cüzdan bilgileriniz) yanıt üretilmesi amacıyla Google'ın Gemini yapay zekâ hizmetine (yurt dışı) iletilir. " +
  'Lütfen asistana kimlik numarası, şifre veya kart bilgisi yazmayın.\n\n' +
  "Ayrıntılar Gizlilik Politikası'ndadır. İzin vermezseniz asistan dışındaki tüm özellikleri kullanmaya devam edebilirsiniz; " +
  'izninizi Profil > Gizlilik ve Veri bölümünden geri alabilirsiniz.'

function key(userId: number | string | null | undefined) {
  const id = userId == null ? '' : String(userId).trim()
  return PREFIX + (id || 'anonim')
}

export function hasAiConsent(userId: number | string | null | undefined): boolean {
  try {
    localStorage.removeItem(LEGACY_KEY)
    return localStorage.getItem(key(userId)) === 'kabul'
  } catch {
    return false
  }
}

export function setAiConsent(userId: number | string | null | undefined, granted: boolean): void {
  try {
    if (granted) localStorage.setItem(key(userId), 'kabul')
    else localStorage.removeItem(key(userId))
  } catch {}
}
