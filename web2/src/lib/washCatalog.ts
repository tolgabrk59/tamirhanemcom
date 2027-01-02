export const SERVICE_LABELS: Record<string, string> = {
  dis_yikama: 'Dış Yıkama',
  ic_temizlik: 'İç Temizlik',
  ic_dis_yikama: 'İç + Dış Yıkama',
  detayli_temizlik: 'Detaylı Temizlik',
  motor_yikama: 'Motor Yıkama',
  koltuk_yikama: 'Koltuk Yıkama',
  // O-08: types/carwash.ts ile tutarlı etiketler
  tavan_doseme: 'Tavan/Döşeme Temizliği',
  jant_temizligi: 'Jant Temizliği/Parlatma',
  far_parlatma: 'Far Parlatma',
  pasta_cila: 'Pasta/Cila',
  seramik_kaplama: 'Seramik Kaplama',
  boya_koruma: 'Boya Koruma Filmi',
  cam_filmi: 'Cam Filmi',
  koku_giderme: 'Araç Koku Giderme',
  antibakteriyel: 'Antibakteriyel Temizlik',
}

// Hizmet bağımlılıkları - Bir hizmet seçildiğinde hangi hizmetler disabled olmalı
// key: seçilen hizmet, value: disabled olacak hizmetler
export const SERVICE_DEPENDENCIES: Record<string, string[]> = {
  // İç + Dış yıkama seçildiğinde, ayrı iç ve dış yıkama seçilemez
  ic_dis_yikama: ['dis_yikama', 'ic_temizlik'],
  // Dış yıkama seçildiğinde, İç + Dış combo seçilemez
  dis_yikama: ['ic_dis_yikama'],
  // İç temizlik seçildiğinde, İç + Dış combo seçilemez
  ic_temizlik: ['ic_dis_yikama'],
  // Detaylı temizlik seçildiğinde, içerdiği tüm hizmetler seçilemez
  detayli_temizlik: [
    'ic_temizlik',
    'dis_yikama',
    'ic_dis_yikama',
    'koltuk_yikama',
    'koku_giderme',
    'antibakteriyel',
    'tavan_doseme',
    'jant_temizligi',
  ],
  // Eğer detaylı temizliğin içerdiği hizmetlerden biri seçiliyse, detaylı temizlik seçilemez
  koltuk_yikama: ['detayli_temizlik'],
  koku_giderme: ['detayli_temizlik'],
  antibakteriyel: ['detayli_temizlik'],
  tavan_doseme: ['detayli_temizlik'],
  jant_temizligi: ['detayli_temizlik'],
}

// Hangi hizmetlerin hangi paket tarafından KAPSILDIĞINI belirtir
// Bu hizmetler disable olduğunda "Dahil" badge'i gösterilir
// key: kapsanan hizmet, value: kapsayan paket
export const SERVICE_INCLUDED_BY: Record<string, string> = {
  // İç + Dış yıkama bu hizmetleri kapsıyor
  dis_yikama: 'ic_dis_yikama',
  ic_temizlik: 'ic_dis_yikama',
  // Detaylı temizlik bu hizmetleri kapsıyor
  koltuk_yikama: 'detayli_temizlik',
  koku_giderme: 'detayli_temizlik',
  antibakteriyel: 'detayli_temizlik',
  tavan_doseme: 'detayli_temizlik',
  jant_temizligi: 'detayli_temizlik',
}

// Paket hizmetlerin içerdiği alt hizmetler
// key: paket hizmet, value: içerdiği hizmetler
export const PACKAGE_CONTENTS: Record<string, string[]> = {
  ic_dis_yikama: ['dis_yikama', 'ic_temizlik'],
  detayli_temizlik: [
    'ic_temizlik',
    'dis_yikama',
    'koltuk_yikama',
    'koku_giderme',
    'antibakteriyel',
    'tavan_doseme',
    'jant_temizligi',
  ],
}
export function conflictsWithSelection(key: string, selected: string[]) {
  return selected.some(other => key === other ||
    SERVICE_DEPENDENCIES[key]?.includes(other) || SERVICE_DEPENDENCIES[other]?.includes(key))
}

/** The short campaign labels of the mobile app (E14-06); the story cards share them (E14-12). */
export const CAMPAIGN_SERVICE_LABELS: Record<string, string> = {
  ...SERVICE_LABELS,
  ic_dis_yikama: 'İç + Dış',
  tavan_doseme: 'Tavan Döşeme',
  jant_temizligi: 'Jant Temizliği',
  pasta_cila: 'Pasta Cila',
  boya_koruma: 'Boya Koruma',
  koku_giderme: 'Koku Giderme',
  antibakteriyel: 'Antibakteriyel',
}

export function keyOf(slug: string) {
  const names: Record<string, string> = {
    'i-c-temizlik': 'ic_temizlik',
    'i-c-dis-yikama': 'ic_dis_yikama',
    'tavan-doseme-temizligi': 'tavan_doseme',
    'jant-temizligi-parlatma': 'jant_temizligi',
    'boya-koruma-filmi': 'boya_koruma',
    'arac-koku-giderme': 'koku_giderme',
    'antibakteriyel-temizlik': 'antibakteriyel',
  }
  return names[slug] || slug.replace(/-/g, '_')
}
export function vehicleKind(model: string, saved?: string) {
  if (saved === 'otomobil' || saved === 'suv' || saved === 'minibus' || saved === 'pickup') return saved
  const name = model.toLowerCase()
  if (/suv|x5|q7|tiguan/.test(name)) return 'suv'
  if (/transporter|vito|caravelle/.test(name)) return 'minibus'
  if (/hilux|ranger|amarok/.test(name)) return 'pickup'
  return 'otomobil'
}
