/** Notification preference rules, mirrors mobile app/(user)/NotificationSettings.tsx. */
export type PrefSub = { id: string; title: string; description: string }
export type PrefCategory = { id: string; title: string; description: string; subcategories: PrefSub[] }
export type Prefs = {
  masterEnabled: boolean
  categorySettings: Record<string, boolean>
  subSettings: Record<string, boolean>
}

export const CUSTOMER_CATEGORIES: PrefCategory[] = [
  {
    id: 'appointments',
    title: 'Randevu Hatırlatmaları',
    description: 'Yaklaşan randevularınız için bildirim alın',
    subcategories: [
      { id: 'appointment_reminder_1h', title: '1 Saat Önce', description: 'Randevunuzdan 1 saat önce hatırlatma' },
      { id: 'appointment_reminder_1d', title: '1 Gün Önce', description: 'Randevunuzdan 1 gün önce hatırlatma' },
      { id: 'appointment_confirmed', title: 'Randevu Onayı', description: 'Randevunuz onaylandığında bildirim' },
      { id: 'appointment_cancelled', title: 'Randevu İptali', description: 'Randevunuz iptal edildiğinde bildirim' },
    ],
  },
  {
    id: 'vehicle_reminders',
    title: 'Araç Hatırlatmaları',
    description: 'MTV, muayene ve sigorta tarihleriniz için uyarılar',
    subcategories: [
      { id: 'mtv_reminder', title: 'MTV Hatırlatması', description: 'MTV ödeme tarihi yaklaştığında' },
      { id: 'inspection_reminder', title: 'Muayene Hatırlatması', description: 'Araç muayene tarihi yaklaştığında' },
      { id: 'insurance_reminder', title: 'Sigorta Hatırlatması', description: 'Sigorta yenileme tarihi yaklaştığında' },
      { id: 'maintenance_reminder', title: 'Bakım Hatırlatması', description: 'Periyodik bakım zamanı geldiğinde' },
    ],
  },
  {
    id: 'service_updates',
    title: 'Servis Güncellemeleri',
    description: 'Aracınızın servis durumu ve işlem güncellemeleri',
    subcategories: [
      { id: 'service_started', title: 'İşlem Başladı', description: 'Aracınızın servisi başladığında' },
      { id: 'service_completed', title: 'İşlem Tamamlandı', description: 'Servis işlemi tamamlandığında' },
      { id: 'service_ready', title: 'Araç Hazır', description: 'Aracınız teslime hazır olduğunda' },
    ],
  },
  {
    id: 'promotions',
    title: 'Kampanya ve Teklifler',
    description: 'Özel indirimler ve avantajlı fırsatlar',
    subcategories: [{ id: 'loyalty_rewards', title: 'Sadakat Ödülleri', description: 'Sadakat programı ödülleriniz' }],
  },
  {
    id: 'spare_parts',
    title: 'Yedek Parça Bildirimleri',
    description: 'Stok durumu ve fiyat güncellemeleri',
    subcategories: [
      { id: 'stock_available', title: 'Stok Geldi', description: 'Beklediğiniz parça stoğa girdiğinde' },
      { id: 'price_drop', title: 'Fiyat Düştü', description: 'İzlediğiniz parçanın fiyatı düştüğünde' },
      { id: 'order_shipped', title: 'Sipariş Kargoya Verildi', description: 'Yedek parça siparişiniz kargoya verildiğinde' },
      { id: 'delivery_reminder', title: 'Teslimat Hatırlatması', description: 'Teslimat günü hatırlatması' },
    ],
  },
]

export const BUSINESS_CATEGORIES: PrefCategory[] = [
  {
    id: 'appointments',
    title: 'Randevu Bildirimleri',
    description: 'Talepler, iptaller ve randevu günü hatırlatmaları',
    subcategories: [
      { id: 'isletme_yeni_talep', title: 'Yeni Randevu Talebi', description: 'Müşteri işletmenize randevu talebi gönderdiğinde' },
      { id: 'isletme_yanit_hatirlatma', title: 'Yanıt Süresi Hatırlatması', description: 'Yanıtlamadığınız talebin süresi dolmak üzereyken' },
      { id: 'isletme_iptal_degisiklik', title: 'İptal ve Değişiklikler', description: 'Müşteri iptal ettiğinde, tarih değiştirmek istediğinde ya da talep yanıtsız kaldığında' },
      { id: 'isletme_musteri_durumu', title: 'Müşteri Durum Bildirimleri', description: 'Gecikme, katılım ve araç teslim bildirimleri' },
      { id: 'isletme_gun_hatirlatma', title: 'Randevu Günü Hatırlatmaları', description: 'Randevu saati, işlem süresi ve gelmeyen müşteri uyarıları' },
    ],
  },
  {
    id: 'system',
    title: 'Kazanç ve Geri Bildirim',
    description: 'Hakediş, ödeme, yorum ve sorular',
    subcategories: [
      { id: 'isletme_kazanc', title: 'Hakediş ve Ödemeler', description: 'Hakedişiniz oluştuğunda ve ödemeniz gönderildiğinde' },
      { id: 'isletme_yorum', title: 'Yeni Değerlendirme', description: 'Müşteri işletmenizi değerlendirdiğinde' },
      { id: 'isletme_soru', title: 'Müşteri Soruları', description: 'Müşteri işletmenize soru sorduğunda' },
      { id: 'isletme_favori', title: 'Favorilere Eklenme', description: 'İşletmeniz bir müşterinin favorilerine eklendiğinde' },
    ],
  },
]

/** Business accounts see their own list; customers lose spare_parts in car-wash mode. */
export function visibleCategories(isOwner: boolean, carWash = true): PrefCategory[] {
  if (isOwner) return BUSINESS_CATEGORIES
  return carWash ? CUSTOMER_CATEGORIES.filter((c) => c.id !== 'spare_parts') : CUSTOMER_CATEGORIES
}

/** Everything on, for both lists (mobile initial state). */
export function defaultPrefs(): Prefs {
  const categorySettings: Record<string, boolean> = {}
  const subSettings: Record<string, boolean> = {}
  for (const c of [...CUSTOMER_CATEGORIES, ...BUSINESS_CATEGORIES]) {
    categorySettings[c.id] = true
    for (const s of c.subcategories) subSettings[s.id] = true
  }
  return { masterEnabled: true, categorySettings, subSettings }
}

/** Server values are used only when masterEnabled is a boolean; non-empty maps are merged over the defaults. */
export function mergeServerPrefs(data: unknown): Prefs {
  const base = defaultPrefs()
  const d = data as Partial<Prefs> | null | undefined
  if (!d || typeof d.masterEnabled !== 'boolean') return base
  const filled = (v: unknown): v is Record<string, boolean> => !!v && typeof v === 'object' && Object.keys(v).length > 0
  return {
    masterEnabled: d.masterEnabled,
    categorySettings: filled(d.categorySettings) ? { ...base.categorySettings, ...d.categorySettings } : base.categorySettings,
    subSettings: filled(d.subSettings) ? { ...base.subSettings, ...d.subSettings } : base.subSettings,
  }
}

const preferenceKey = (id: number) => 'th-notification-prefs-' + id

export function cachedPrefs(id: number): Prefs {
  try {
    if (Number.isSafeInteger(id) && id > 0) {
      return mergeServerPrefs(JSON.parse(localStorage.getItem(preferenceKey(id)) || 'null'))
    }
  } catch { /* A missing or unreadable copy uses the mobile defaults. */ }
  return defaultPrefs()
}

export function cachePrefs(id: number, prefs: Prefs) {
  if (!Number.isSafeInteger(id) || id < 1) return
  try {
    localStorage.setItem(preferenceKey(id), JSON.stringify({
      masterEnabled: prefs.masterEnabled,
      categorySettings: prefs.categorySettings,
      subSettings: prefs.subSettings,
    }))
  } catch { /* Browser storage is optional. */ }
}

export function categoryOn(p: Prefs, categoryId: string): boolean {
  return !!p.categorySettings[categoryId] && p.masterEnabled
}

export function subOn(p: Prefs, categoryId: string, subId: string): boolean {
  return !!p.subSettings[subId] && categoryOn(p, categoryId)
}

/** Master sets every visible category and sub-setting. */
export function toggleMaster(p: Prefs, value: boolean, cats: PrefCategory[]): Prefs {
  const categorySettings = { ...p.categorySettings }
  const subSettings = { ...p.subSettings }
  for (const c of cats) {
    categorySettings[c.id] = value
    for (const s of c.subcategories) subSettings[s.id] = value
  }
  return { masterEnabled: value, categorySettings, subSettings }
}

/** Category flips its shown value, sets all its subs, and turns master on when switched on. */
export function toggleCategory(p: Prefs, categoryId: string, cats: PrefCategory[]): Prefs {
  const value = !categoryOn(p, categoryId)
  const subSettings = { ...p.subSettings }
  for (const s of cats.find((c) => c.id === categoryId)?.subcategories || []) subSettings[s.id] = value
  return {
    masterEnabled: value ? true : p.masterEnabled,
    categorySettings: { ...p.categorySettings, [categoryId]: value },
    subSettings,
  }
}

export function toggleSub(p: Prefs, subId: string): Prefs {
  return { ...p, subSettings: { ...p.subSettings, [subId]: !p.subSettings[subId] } }
}

// Survive client-side navigation without letting an older save overtake a newer one.
const pendingSaves = new Map<number, Promise<void>>()
export function pendingPreferenceSave(id: number) {
  return pendingSaves.get(id) ?? Promise.resolve()
}

export function queuePreferenceSave(id: number, write: () => Promise<void>) {
  const next = pendingPreferenceSave(id).then(write)
  const settled = next.catch(() => {}).finally(() => {
    if (pendingSaves.get(id) === settled) pendingSaves.delete(id)
  })
  pendingSaves.set(id, settled)
  return next
}
