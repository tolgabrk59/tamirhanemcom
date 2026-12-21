export interface OBDCode {
  code: string
  title: string
  severity: 'Yüksek' | 'Orta' | 'Düşük'
  description: string
  causes: string[]
  symptoms: string[]
  costRange: string
  relatedCodes: string[]
}

export const popularCodes: { code: string; shortDesc: string }[] = [
  { code: 'P0300', shortDesc: 'Çoklu Ateşleme Hatası' },
  { code: 'P0171', shortDesc: 'Yakıt Karışımı Zayıf' },
  { code: 'P0420', shortDesc: 'Katalizör Verimi Düşük' },
  { code: 'P0442', shortDesc: 'Buharlaşmalı Emisyon Kaçağı' },
  { code: 'P0455', shortDesc: 'Büyük EVAP Kaçağı' },
  { code: 'P0128', shortDesc: 'Termostat Arıza' },
  { code: 'P0301', shortDesc: '1. Silindir Ateşleme' },
  { code: 'P0016', shortDesc: 'Kam Mili Konum' },
]

export const sampleCodeData: Record<string, OBDCode> = {
  P0300: {
    code: 'P0300',
    title: 'Rastgele/Çoklu Silindir Ateşleme Hatası',
    severity: 'Yüksek',
    description:
      'Bu kod, motorun bir veya birden fazla silindirinde düzensiz ateşleme meydana geldiğini gösterir. ECU, krank mili konum sensöründen gelen verilerde düzensizlik tespit ettiğinde bu kodu kaydeder. Uzun süreli ihmal edilirse katalitik konvertöre hasar verebilir.',
    causes: [
      'Ateşleme bobini arızası veya aşınması',
      'Buji aşınması veya hatalı aralık',
      'Yakıt enjektörü tıkanıklığı veya sızıntısı',
      'Yakıt pompası basınç düşüşü',
      'Vakum kaçağı',
    ],
    symptoms: [
      'Motor titremesi ve düzensiz rölanti',
      'Güç kaybı ve ivmelenme sorunları',
      'Yakıt tüketiminde belirgin artış',
      'Egzozdan düzensiz ses ve koku',
      'Motor kontrol lambası yanıp sönme',
    ],
    costRange: '500 TL - 3.000 TL',
    relatedCodes: ['P0301', 'P0302', 'P0303'],
  },
  P0171: {
    code: 'P0171',
    title: 'Yakıt Sistemi Zayıf Karışım (Bank 1)',
    severity: 'Orta',
    description:
      'Motor kontrol ünitesi, yakıt karışımının olması gerekenden daha zayıf (fazla hava, az yakıt) olduğunu tespit etmiştir. Uzun vadede motor hasarına neden olabilir.',
    causes: [
      'Vakum kaçağı',
      'Kirli veya arızalı MAF sensörü',
      'Zayıf yakıt pompası',
      'Tıkanmış yakıt filtresi',
      'Arızalı oksijen sensörü',
    ],
    symptoms: [
      'Düzensiz rölanti',
      'Güç kaybı',
      'Motor sarsıntısı',
      'Yakıt tüketimi değişikliği',
    ],
    costRange: '300 TL - 2.500 TL',
    relatedCodes: ['P0174', 'P0300', 'P0172'],
  },
  P0420: {
    code: 'P0420',
    title: 'Katalizör Sistemi Verimi Eşik Altında (Bank 1)',
    severity: 'Orta',
    description:
      'Katalitik konvertörün verimi, kabul edilebilir eşik değerinin altına düşmüştür. Bu genellikle katalizörün aşındığını veya arızalandığını gösterir.',
    causes: [
      'Aşınmış katalitik konvertör',
      'Arızalı oksijen sensörü',
      'Egzoz kaçağı',
      'Motor ateşleme sorunu',
    ],
    symptoms: [
      'Motor kontrol lambası',
      'Egzoz kokusu',
      'Emisyon testinde başarısızlık',
      'Hafif güç kaybı',
    ],
    costRange: '2.000 TL - 8.000 TL',
    relatedCodes: ['P0421', 'P0430', 'P0300'],
  },
}


// The web home and search already carry short descriptions for some codes.
export function catalogEntry(code: string) {
  if (!/^P[0-9]{4}$/.test(code)) return null
  const entry = sampleCodeData[code]
  if (entry) return entry
  const short = popularCodes.find(item => item.code === code)
  if (!short) return null
  return {code, title:short.shortDesc, description:'Bu kod için yalnızca kısa açıklama mevcut.',
    causes:[], symptoms:[], relatedCodes:[], costRange:'', severity:null}
}
