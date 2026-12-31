// Loopback-only probe for /servis-ara links against the real Web2 API routes with a fixture Strapi (same
// harness as hero-flags.browser.cjs: exported runIndustrialSearch(browser, origin, width); `node
// scripts/industrial-search.browser.cjs` boots the existing production build and the mock on 127.0.0.1 only and
// never builds, installs or touches a remote system).
//
// The page auto-searches on mount (servis-ara/page.tsx "Auto-search if URL has params") before /api/categories
// has answered, so that request carries only categoryType and takes the API's keyword fallback
// (api/services/search/route.ts CATEGORY_TYPE_KEYWORDS). Once the categories arrive the page repeats the search
// carrying their names (categories=...), which takes the named path. Both phases must list exactly the same
// businesses, and nothing else may ever be mounted (MutationObserver on added nodes, so a card removed within
// the same tick still counts). /api/categories is held at the page level and then fetched through the real Next
// route by Playwright (never from the browser cache, so a swapped Strapi catalog is always seen); Strapi is
// filled with mixed businesses; the automatic searches submit nothing (a capture-phase submit listener counts).
//   A: tip=industrial lists only the industrial businesses before and after the names. An untyped business
//      whose only signal is a name-only "Çekici" category must not fall back to industrial (the route's
//      isIndustrialService does so today).
//   B (control): tip=all shows every type, which proves the fixture is mixed and the page renders the others.
//   C: tip=roadside lists the explicit roadside business, that name-only Çekici and an explicit roadside
//      business with no category association at all, before and after the names (the named path must not drop
//      the latter for lacking a named category; the route's byName requirement does so today).
//   E: industrial with the explicit "Motor Bakım" sub-category, chosen in the drop-down and sent with "Ara"
//      (E1) or opened as the kategori= deep link (E2). The request must carry category and categoryType
//      together, and only the industrial business of that category may be listed, never the wash business that
//      carries the same category name (page.tsx sends category alone; route.ts matches a lone category by name).
//   D: tip=roadside with a partial category list ("Yol Yardım" only, no "Çekici"): before and after the names
//      the list still holds the Çekici, untyped and categoryless roadside businesses.
//   F: the homepage Categories widget links a category without a type as /servis-ara?kategori=Periyodik Bakım
//      (no tip). The search page must search by that category alone (no categoryType; page.tsx defaults the
//      type to car_wash today) and list exactly the two providers of the category, neither industrial nor
//      wash, as the first and the settled results. Separate Strapi fixture for this scenario only.
//      FH: the same through the Hero search suggestion (Hero.tsx maps a null type to industrial today).
//   S: the Hero service suggestion of one business per type opens /servis-ara?q=<name> only; the search page
//      must search by that text alone (no categoryType, no category names, no default place) and show the
//      suggested business in the first and the settled results, including a business outside Tekirdağ / Çorlu
//      (page.tsx still defaults a free-text link to car_wash today).
//   L: the Hero location suggestion of a district ("Kadıköy, İstanbul" / "Çorlu, Tekirdağ") with the form's own
//      submit, of a city ("İstanbul", also for a lower-case "istanbul": Hero.tsx lower-cases the dotted İ into
//      "i̇" today) and of "Çan, Çanakkale" (Biga Oto of the same city must stay out: route.ts matches the district
//      as a substring of the whole place string, so "Çan" is satisfied by the city name; also opened as a link,
//      which isolates the API side): the landing URL carries konum alone, the search must send the city and the
//      district, invent no type and list only that place's businesses of every type, first and settled. Mixed
//      fixture; every place's failure is reported, the first one is rethrown.
//   M: a link that names a type (tip=industrial) or a category alone (kategori=Oto Elektrik, the shape
//      Categories.tsx buildHref and Hero.tsx handleSelectCategory give a category without a type) on the
//      multi-city catalog: the search must carry no city and no district (page.tsx defaulted Tekirdağ / Çorlu
//      for both), so the industrial businesses and the category's providers of Çorlu, Kadıköy (İstanbul) and
//      Biga are the first and the settled results, before and after the category names; the category-only
//      link gains no type once the names arrive. Separate runs per link on the L fixture.
//   I: every service flag on (the mock's remote-configs row): the active Hero "Oto Sigorta" card opens
//      /oto-sigorta, which keeps its two insurance links and offers "Tüm Hizmetler" to /servis-ara?tip=all
//      next to each; the general list must be searched with no type, no text and no place and show the mixed
//      catalog of every city, İstanbul included, as the first and the settled results over both pages; the
//      insurance link stays a dedicated insurance list of Çorlu and Kadıköy without a place.
//   N: the live shape of a mixed untyped provider, isolated: no service_type, name-only categories whose
//      category_type is null in Strapi too (3133 "Motor Onarımı", 3125 "Periyodik Bakım", 3144 "Çekici ve Yol
//      Yardım"). Live ids 2, 5 and 6 carry the first two, 5 and 6 also the tow category. Each category is judged
//      on its own (route.ts matchesCategoryType kept such providers out of industrial by a negative keyword
//      test): tip=industrial lists 2, 5 and 6 as the first and the settled results, before and after the names
//      (categories=Motor Onarımı,Periyodik Bakım), also as the "Motor Onarımı" / "Periyodik Bakım" deep links;
//      tip=roadside lists 5, 6 and the tow-only control, never 2. The page's drop-downs (page.tsx read every
//      null category_type as industrial) offer the tow category under roadside and not under industrial;
//      choosing it there and sending "Ara" searches category + categoryType and lists 5, 6 and the tow-only
//      control. Separate fixture.
//   SH: shared rows, isolated (the mobile filter's rule, frontend/utils/serviceTypeFilter.ts): a business with
//      service_type 'all' is listed under every main type and a category typed 'all' sits in every main type's
//      drop-down. Each main type has an exclusive category with one business and one business of the type
//      carrying only the shared category; the 'all' business and an untyped business typed 'all' through its
//      category's category_type carry it too. For every type the first and the settled results are exactly
//      those four and the drop-down offers the shared category next to the exclusive one; choosing the shared
//      category under a type keeps the type: only that type's shared business, the 'all' business and the
//      category-typed one are listed, never another type's shared business. Separate fixture.
//   SHW: the bare wash page (/servis-ara, the mobile "Yakındaki Oto Yıkamalar" list) asks the nearby catalog, which
//      the route reads from Strapi with filters[categories][id][$eq]=3142, the live main wash category (route.ts:307;
//      mobile CarWashHome). The mock applies that filter like Strapi does, so before "Filtreler" the page has
//      received and mounted exactly the fixture's wash businesses carrying 3142 (at least one) and nothing else; the
//      fixture links the wash business of the exclusive category to that id for it. The names build the drop-downs.
//   NC: the four live null categories under industrial, isolated: 3126 "Yağ Değişimi", 3135 "Süspansiyon ve
//      Direksiyon", 3143 "Aksesuar ve Modifikasyon" and 3146 "Turbo ve Performans" carry no category_type and
//      no keyword of any type, so the page offers them under industrial (its default for a null type); their
//      untyped providers must be industrial too (route.ts matchesCategoryType kept a provider whose names
//      classify as nothing out of every type). First and settled the industrial list is exactly those
//      providers, the drop-down exactly the four names, and each name chosen in the drop-down and sent with
//      "Ara" lists exactly that category's providers; an untyped tow-only control is never mounted.
//      Separate fixture, on the production build and the loopback fixture Strapi like every scenario.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const out = 'output/playwright/industrial-search'

const INDUSTRIAL = [
  { id: 501, name: 'Çorlu Oto Elektrik Ustası', type: 'industrial', category: { id: 11, name: 'Oto Elektrik' } },
  { id: 502, name: 'Mekanik Atölyesi', type: 'industrial', category: { id: 12, name: 'Mekanik' } },
  { id: 503, name: 'Kaporta Boya Merkezi', type: 'industrial', category: { id: 13, name: 'Kaporta' } },
  // Carries the "Motor Bakım" category: the target of the explicit sub-category search (E).
  { id: 504, name: 'Usta Motor Bakım', type: 'industrial', category: { id: 14, name: 'Motor Bakım' } },
]
const ROADSIDE = [
  { id: 602, name: 'Yol Yardım Çekici', type: 'roadside', category: { id: 21, name: 'Çekici' } },
  // No service_type: the only type signal is the name-only "Çekici" category (its category_type is empty in
  // Strapi), which the API's keyword fallback reads. The business name itself carries no keyword.
  { id: 605, name: 'Acil Müdahale Grubu', type: null, category: { id: 21, name: 'Çekici' } },
  // An explicit roadside business with no category association at all: its own type is the only signal, so
  // the named search (categories=Çekici) must keep it although it has no named category.
  { id: 606, name: 'Trakya Yol Yardım', type: 'roadside', categories: [] },
]
const OTHERS = [
  { id: 601, name: 'Parlak Oto Yıkama', type: 'car_wash', category: { id: 3142, name: 'Oto Yıkama' }, pricing: true },
  { id: 603, name: 'Güvenli Araç Kiralama', type: 'car_rental', category: { id: 22, name: 'Araç Kiralama' } },
  { id: 604, name: 'Güven Sigorta Acentesi', type: 'insurance', category: { id: 23, name: 'Sigorta' } },
  // A wash business carrying the same "Motor Bakım" category name: the sub-category search must not list it (E).
  { id: 607, name: 'Parlak Oto Yıkama Motor Bakım', type: 'car_wash', category: { id: 14, name: 'Motor Bakım' }, pricing: true },
]
const BUSINESSES = [...INDUSTRIAL, ...ROADSIDE, ...OTHERS]
const idsOf = list => list.map(b => b.id).sort((a, b) => a - b)
const INDUSTRIAL_IDS = idsOf(INDUSTRIAL)
const ROADSIDE_IDS = idsOf(ROADSIDE)
const ALL_IDS = idsOf(BUSINESSES)
const MOTOR = INDUSTRIAL.find(b => b.category.name === 'Motor Bakım')
const SAME_CATEGORY_WASH = OTHERS.find(b => b.category.name === 'Motor Bakım')
const CATEGORIES = [
  { id: 11, name: 'Oto Elektrik', type: 'industrial' },
  { id: 12, name: 'Mekanik', type: 'industrial' },
  { id: 13, name: 'Kaporta', type: 'industrial' },
  { id: 14, name: 'Motor Bakım', type: 'industrial' },
  { id: 3142, name: 'Oto Yıkama', type: 'car_wash' },
  { id: 21, name: 'Çekici', type: 'roadside' },
  { id: 22, name: 'Araç Kiralama', type: 'car_rental' },
  { id: 23, name: 'Sigorta', type: 'insurance' },
]
// The same catalog with a partial roadside list: "Yol Yardım" only, although the businesses carry "Çekici" (D).
const PARTIAL_CATEGORIES = [...CATEGORIES.filter(c => c.type !== 'roadside'), { id: 25, name: 'Yol Yardım', type: 'roadside' }]
// Strapi v4 rows as api/services/search reads them: attributes + categories.data. Nested category entries carry
// their name only; a business is typed by its own service_type, except the untyped one, which has none.
const row = business => ({
  id: business.id,
  attributes: {
    name: business.name,
    location: business.location ?? 'Çorlu',
    district: business.district ?? 'Çorlu',
    city: business.city ?? 'Tekirdağ',
    service_type: business.type,
    latitude: '41.16',
    longitude: '27.88',
    rating: 4 + (business.id % 10) / 10,
    ratingCount: 12,
    is_open_24_7: true,
    available: true,
    phone: '5550100',
    supported_vehicles: { brands: [{ brand: 'Ford' }] },
    categories: { data: (business.categories ?? [business.category]).map(c => ({ id: c.id, attributes: { name: c.name } })) },
    ...(business.pricing ? { car_wash_pricing: { dis_yikama: { otomobil: { active: true, price: 200, duration: 25 } } } } : {}),
  },
})
const SERVICES = BUSINESSES.map(row)
// F: a category whose category_type is null in Strapi. Its two providers are neither industrial nor wash; a
// wash and an industrial business without the category ride along as negatives. Separate Strapi fixture.
const F_CATEGORY = { id: 31, name: 'Periyodik Bakım', type: null, services: [701, 702] }
const F_PROVIDERS = [
  { id: 701, name: 'Filo Araç Kiralama', type: 'car_rental', category: F_CATEGORY },
  { id: 702, name: 'Trafik Sigorta Acentesi', type: 'insurance', category: F_CATEGORY },
]
const F_FIXTURE = {
  services: [...F_PROVIDERS, INDUSTRIAL[0], OTHERS[0]].map(row),
  categories: [F_CATEGORY, CATEGORIES[4], CATEGORIES[0]],
}
const F_HREF = '/servis-ara?' + new URLSearchParams({ kategori: F_CATEGORY.name })
// S: one Hero service suggestion per type plus one business outside the default Tekirdağ / Çorlu place, which a
// free-text link must not inherit. The service list is swapped for this scenario only.
const OUTSIDE = { id: 608, name: 'Kadıköy Sigorta ve Kasko', type: 'insurance', category: { id: 23, name: 'Sigorta' }, location: 'Kadıköy', district: 'Kadıköy', city: 'İstanbul', outside: true }
const S_BUSINESSES = [501, 502, 503, 601, 602, 603, 604].map(id => BUSINESSES.find(b => b.id === id)).concat([OUTSIDE])
const S_SERVICES = [...SERVICES, row(OUTSIDE)]
// L: mixed businesses in several areas, so that a dropped place, an invented type or a loose place match shows:
// Kadıköy (İstanbul) holds every type besides 608, Çorlu (Tekirdağ) keeps the eleven above, and Çanakkale holds
// two districts, Biga and Çan, so a district match that leaks into its city name is seen. Separate fixture only.
const KADIKOY = [
  { id: 509, name: 'Kadıköy Oto Elektrik', type: 'industrial', category: { id: 11, name: 'Oto Elektrik' }, location: 'Kadıköy', district: 'Kadıköy', city: 'İstanbul' },
  { id: 609, name: 'Moda Oto Yıkama', type: 'car_wash', category: { id: 3142, name: 'Oto Yıkama' }, pricing: true, location: 'Kadıköy', district: 'Kadıköy', city: 'İstanbul' },
  { id: 610, name: 'Kadıköy Araç Kiralama', type: 'car_rental', category: { id: 22, name: 'Araç Kiralama' }, location: 'Kadıköy', district: 'Kadıköy', city: 'İstanbul' },
  { id: 611, name: 'Kadıköy Yol Yardım', type: 'roadside', category: { id: 21, name: 'Çekici' }, location: 'Kadıköy', district: 'Kadıköy', city: 'İstanbul' },
]
const BIGA = { id: 512, name: 'Biga Oto', type: 'industrial', category: { id: 11, name: 'Oto Elektrik' }, location: 'Biga', district: 'Biga', city: 'Çanakkale' }
const CAN = { id: 612, name: 'Çan Oto', type: 'car_wash', category: { id: 3142, name: 'Oto Yıkama' }, pricing: true, location: 'Çan', district: 'Çan', city: 'Çanakkale' }
const L_FIXTURE = { categories: CATEGORIES, services: [...S_SERVICES, ...KADIKOY.map(row), row(BIGA), row(CAN)] }
// The Hero offers "İlçe, Şehir" for a district and the city name alone for a city; the search page must turn
// either into that city and district. `via: 'link'` opens the same URL without the Hero (the API side alone).
const L_PLACES = [
  { key: 'kadikoy', kind: 'district', typed: 'Kadıköy', label: 'Kadıköy, İstanbul', city: 'İstanbul', district: 'Kadıköy', ids: idsOf([...KADIKOY, OUTSIDE]) },
  { key: 'corlu', kind: 'district', typed: 'Çorlu', label: 'Çorlu, Tekirdağ', city: 'Tekirdağ', district: 'Çorlu', ids: ALL_IDS },
  { key: 'can-link', via: 'link', kind: 'district', label: 'Çan, Çanakkale', city: 'Çanakkale', district: 'Çan', ids: [CAN.id], never: [BIGA.id] },
  { key: 'istanbul', kind: 'city', typed: 'istanbul', label: 'İstanbul', city: 'İstanbul', district: '', ids: idsOf([...KADIKOY, OUTSIDE]), never: [BIGA.id] },
  { key: 'can', kind: 'district', typed: 'Çan', label: 'Çan, Çanakkale', city: 'Çanakkale', district: 'Çan', ids: [CAN.id], never: [BIGA.id] },
]
// N: the live shape of a mixed untyped provider. Live ids 2, 5 and 6 have no service_type and carry the
// name-only categories "Motor Onarımı" (3133) and "Periyodik Bakım" (3125); 5 and 6 also "Çekici ve Yol
// Yardım" (3144). The catalog holds the real ids and names with their live category_type, null for all three:
// the page must still offer the tow category under roadside (page.tsx CATEGORY_TYPE_KEY reads 3144 and the
// roadside keywords) and not under industrial, and the API judges each category on its own, so all three
// providers are industrial and 5, 6 are roadside as well; the tow-only control (id 7) is roadside and never
// industrial. The business names carry no keyword of any type.
const N_MOTOR = { id: 3133, name: 'Motor Onarımı' }
const N_PERIODIC = { id: 3125, name: 'Periyodik Bakım' }
const N_TOW_CATEGORY = { id: 3144, name: 'Çekici ve Yol Yardım' }
const N_MIXED = [
  { id: 2, name: 'Demir Oto Merkez', type: null, categories: [N_MOTOR, N_PERIODIC] },
  { id: 5, name: 'Karakaya Destek Grubu', type: null, categories: [N_MOTOR, N_PERIODIC, N_TOW_CATEGORY] },
  { id: 6, name: 'Yıldız Müdahale Ekibi', type: null, categories: [N_MOTOR, N_PERIODIC, N_TOW_CATEGORY] },
]
const N_TOW = { id: 7, name: 'Marmara Destek Ekibi', type: null, categories: [N_TOW_CATEGORY] }
const N_CATEGORIES = [{ ...N_MOTOR, type: null }, { ...N_PERIODIC, type: null }, { ...N_TOW_CATEGORY, type: null }]
const N_FIXTURE = { categories: N_CATEGORIES, services: [...N_MIXED, N_TOW].map(row) }
const N_INDUSTRIAL_IDS = idsOf(N_MIXED)
const N_ROADSIDE_IDS = idsOf([...N_MIXED.slice(1), N_TOW])
// SH: the shared rows. One exclusive category (id 901+, the wash one the live main category) and one exclusive
// business (80x) per main type, one business of the type carrying only the shared category (81x), the 'all'
// business (820) and an untyped business typed 'all' through its category (821). Names carry no keyword of any type.
const SH_SHARED = { id: 900, name: 'Ortak Hizmet', type: 'all' }
// The live main wash category. The nearby wash list is read from Strapi with filters[categories][id][$eq]=3142
// (api/services/search/route.ts:307, like the mobile CarWashHome list), so the wash business of the exclusive
// category carries that id and the mock's filter finds it; the drop-downs are built from the names alone.
const WASH_MAIN_ID = 3142
const SH_TYPES = [
  { type: 'industrial', exclusive: 'Oto Elektrik', only: 801, shared: 811, names: ['Demir Ustalar', 'Mavi Ustalar'] },
  { type: 'roadside', exclusive: 'Çekici', only: 802, shared: 812, names: ['Kırmızı Destek', 'Beyaz Destek'] },
  { type: 'car_wash', exclusive: 'Oto Yıkama', only: 803, shared: 813, names: ['Yeşil Merkez', 'Turuncu Merkez'], pricing: true },
  { type: 'car_rental', exclusive: 'Araç Kiralama', only: 804, shared: 814, names: ['Sarı Filo', 'Mor Filo'] },
  { type: 'insurance', exclusive: 'Sigorta', only: 805, shared: 815, names: ['Acente Bir', 'Acente İki'] },
]
const SH_CATEGORIES = SH_TYPES.map((t, i) => (t.type === 'car_wash' ? { id: WASH_MAIN_ID, name: t.exclusive, type: t.type } : { id: 901 + i, name: t.exclusive, type: t.type })).concat([SH_SHARED])
const SH_ALL = { id: 820, name: 'Her İş Merkez', type: 'all', categories: [SH_SHARED] }
const SH_CATEGORY_TYPED = { id: 821, name: 'Ortak Kategori Ustası', type: null, categories: [{ ...SH_SHARED, category_type: 'all' }] }
const SH_BUSINESSES = SH_TYPES.flatMap((t, i) => [
  { id: t.only, name: t.names[0], type: t.type, category: SH_CATEGORIES[i], ...(t.pricing ? { pricing: true } : {}) },
  { id: t.shared, name: t.names[1], type: t.type, categories: [SH_SHARED], ...(t.pricing ? { pricing: true } : {}) },
]).concat([SH_ALL, SH_CATEGORY_TYPED])
// The route reads a nested category's category_type; the harness rows carry names only, so a category that
// declares one gets it on its row.
const shRow = business => {
  const service = row(business)
  for (const c of business.categories ?? []) {
    if (c.category_type) service.attributes.categories.data.find(entry => entry.id === c.id).attributes.category_type = c.category_type
  }
  return service
}
const SH_FIXTURE = { categories: SH_CATEGORIES, services: SH_BUSINESSES.map(shRow) }
const shIds = t => [t.only, t.shared, SH_ALL.id, SH_CATEGORY_TYPED.id].sort((a, b) => a - b)
const shChosenIds = t => [t.shared, SH_ALL.id, SH_CATEGORY_TYPED.id].sort((a, b) => a - b)
// The wash businesses of the shared catalog: the bare wash page's own nearby list may mount only these.
const SH_WASH_IDS = idsOf(SH_BUSINESSES.filter(b => b.type === 'car_wash'))
// ...and exactly those carrying the main wash category are what Strapi answers to its filter, so the landing list.
const SH_NEARBY_IDS = idsOf(SH_BUSINESSES.filter(b => (b.categories ?? [b.category]).some(c => c.id === WASH_MAIN_ID)))
// NC: the four live null categories with untyped providers. One provider per category, one carrying two; the
// tow-only control (3144, roadside on the page and for the API) is never industrial. Names carry no keyword.
const NC_NULL = [
  { id: 3126, name: 'Yağ Değişimi' },
  { id: 3135, name: 'Süspansiyon ve Direksiyon' },
  { id: 3143, name: 'Aksesuar ve Modifikasyon' },
  { id: 3146, name: 'Turbo ve Performans' },
]
const NC_CONTROL_CATEGORY = { id: 3144, name: 'Çekici ve Yol Yardım' }
const NC_PROVIDERS = [
  { id: 931, name: 'Kuzey Oto Merkez', type: null, categories: [NC_NULL[0]] },
  { id: 932, name: 'Güney Oto Merkez', type: null, categories: [NC_NULL[1]] },
  { id: 933, name: 'Doğu Oto Merkez', type: null, categories: [NC_NULL[2]] },
  { id: 934, name: 'Batı Oto Merkez', type: null, categories: [NC_NULL[3]] },
  { id: 935, name: 'Merkez Garaj', type: null, categories: [NC_NULL[0], NC_NULL[3]] },
]
const NC_CONTROL = { id: 940, name: 'Marmara Destek Ekibi', type: null, categories: [NC_CONTROL_CATEGORY] }
const NC_FIXTURE = {
  categories: [...NC_NULL, NC_CONTROL_CATEGORY].map(c => ({ ...c, type: null })),
  services: [...NC_PROVIDERS, NC_CONTROL].map(row),
}
const NC_INDUSTRIAL_IDS = idsOf(NC_PROVIDERS)
const ncProvidersOf = category => idsOf(NC_PROVIDERS.filter(b => b.categories.some(c => c.name === category.name)))
const ALL_ROWS = [...S_SERVICES, ...KADIKOY.map(row), row(BIGA), row(CAN), ...F_FIXTURE.services, ...N_FIXTURE.services, ...SH_FIXTURE.services, ...NC_FIXTURE.services]
const nameOf = id => ALL_ROWS.find(service => service.id === id)?.attributes.name ?? String(id)
// M / I read the L catalog as what a link without a place must list: the industrial businesses and the "Oto
// Elektrik" providers of Çorlu, Kadıköy (İstanbul) and Biga, the insurance businesses of Çorlu and Kadıköy,
// and the İstanbul businesses of every type.
const L_ROWS = L_FIXTURE.services
const L_IDS = idsOf(L_ROWS)
const typeOf = id => L_ROWS.find(service => service.id === id)?.attributes.service_type ?? null
const lIds = pick => idsOf(L_ROWS.filter(pick))
const ISTANBUL_IDS = lIds(service => service.attributes.city === 'İstanbul')
const M_INDUSTRIAL_IDS = lIds(service => service.attributes.service_type === 'industrial')
const M_ELECTRIC_IDS = lIds(service => service.attributes.categories.data.some(c => c.attributes.name === 'Oto Elektrik'))
const M_INSURANCE_IDS = lIds(service => service.attributes.service_type === 'insurance')
// I: every service flag on, so the Hero's "Oto Sigorta" card is active; the fixture's default {} leaves car
// wash only (the /api/mobil service-flags route reads this row).
const FLAGS_ON = { service_types: Object.fromEntries(['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all'].map(key => [key, { enabled: true }])) }
// useServiceMode keys the stored choice by account; the public home page is a guest (account 0).
const GUEST_KEY = ['th', 'service', 'type', '0'].join('-')
// What the mock Strapi currently serves; a scenario may swap it (D: the categories, F, S, L, N, SH and NC: the
// lists, I: the service flags). Every earlier scenario runs with every service flag explicitly enabled, the
// shape the live remote-configs row has when all modes are open (the pages read them through
// /api/mobil?path=service-flags); a scenario that needs another state sets it itself.
const fixture = { categories: CATEGORIES, services: SERVICES, flags: FLAGS_ON }
// The filter search names its cards in h3, the wash list (tip=car_wash) in h2.
const CARD = ':is(h2, h3) a[href^="/servis-ara/"]'

module.exports = async function runIndustrialSearch(browser, origin, width) {
  assert.match(process.env.STRAPI_API_URL, /^http:\/\/127\.0\.0\.1:\d+\/api$/)
  fs.mkdirSync(out, { recursive: true })
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  const page = await context.newPage()
  const errors = []
  const consoleErrors = []
  const serverErrors = []
  const searches = [] // params of every search the page issued
  const searchLog = [] // params, status and ids of every search answer: direct API evidence per phase
  let finished = 0 // searches that completed or failed
  const isSearch = request => new URL(request.url()).pathname === '/api/services/search'
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
  page.on('request', request => { if (isSearch(request)) searches.push(Object.fromEntries(new URL(request.url()).searchParams)) })
  page.on('requestfinished', request => { if (isSearch(request)) finished++ })
  page.on('requestfailed', request => { if (isSearch(request)) finished++ })
  page.on('response', async response => {
    const url = new URL(response.url())
    if (url.pathname === '/api/services/search') {
      const body = await response.json().catch(() => null)
      searchLog.push({ params: Object.fromEntries(url.searchParams), status: response.status(), ids: Array.isArray(body?.data) ? body.data.map(s => s.id).sort((a, b) => a - b) : null })
    }
    if (response.status() >= 500) serverErrors.push({ path: url.pathname + url.search, status: response.status() })
  })
  // Every business card ever mounted: the observer reads added nodes themselves, so a card removed within the
  // same tick is still recorded. Every form submit is counted. The intro is marked seen so the first-visit
  // dialog never covers the page.
  await page.addInitScript(card => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    const seen = window.__cards = { ever: new Set() }
    window.__submits = 0
    document.addEventListener('submit', () => { window.__submits++ }, true)
    const pick = node => {
      if (node.nodeType !== 1 || !node.matches || !node.matches(card)) return
      seen.ever.add(parseInt(node.getAttribute('href').split('/').pop(), 10))
    }
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        pick(node)
        if (node.querySelectorAll) node.querySelectorAll(card).forEach(pick)
      }
    }).observe(document, { childList: true, subtree: true })
  }, CARD)
  const cards = () => page.evaluate(card => [...document.querySelectorAll(card)].map(a => parseInt(a.getAttribute('href').split('/').pop(), 10)), CARD)
  const ever = () => page.evaluate(() => [...window.__cards.ever])
  const submits = () => page.evaluate(() => window.__submits)
  const names = ids => [...ids].sort((a, b) => a - b).map(nameOf)
  const loading = () => page.getByText(/^Servisler (aranıyor|yükleniyor)\.\.\.$/).count().then(count => count > 0)
  // Polls until at least one card is mounted; `at` is the ms after the call it appeared (null when none did).
  const firstCards = async timeout => {
    const start = Date.now()
    let ids = []
    while (Date.now() - start < timeout) {
      ids = await cards()
      if (ids.length) return { ids: ids.sort((a, b) => a - b), at: Date.now() - start }
      await page.waitForTimeout(50)
    }
    return { ids: [], at: null }
  }
  // Polls until at least `issued` searches were sent and every one of them finished and left the loading state.
  const waitSearchesSettled = async (issued, timeout = 30000) => {
    const start = Date.now()
    while (Date.now() - start < timeout) {
      if (searches.length >= issued && finished >= searches.length && !(await loading())) return true
      await page.waitForTimeout(50)
    }
    return false
  }
  // Polls the mounted cards until the same list is read three times in a row (150 ms apart); returns sorted ids.
  const stableCards = async (timeout = 30000) => {
    const start = Date.now()
    let last = null
    let same = 0
    while (Date.now() - start < timeout) {
      const ids = (await cards()).sort((a, b) => a - b)
      same = last && ids.join() === last.join() ? same + 1 : 0
      if (same >= 2) return ids
      last = ids
      await page.waitForTimeout(150)
    }
    return last ?? []
  }
  // The ids of the cards that are actually shown (laid out and not hidden), not only mounted.
  const visibleIds = () => page.evaluate(card => [...document.querySelectorAll(card)]
    .filter(a => a.getClientRects().length > 0 && getComputedStyle(a).visibility !== 'hidden')
    .map(a => parseInt(a.getAttribute('href').split('/').pop(), 10)), CARD)
  // Polls until at least `count` searches were sent.
  const waitSearchesIssued = async count => {
    const start = Date.now()
    while (Date.now() - start < 10000) {
      if (searches.length >= count) return true
      await page.waitForTimeout(50)
    }
    return false
  }
  // The placeholder renders before flags resolve. Wait for an enabled option in this all-on fixture.
  const filter = () => page.locator('select:has(option:text-is("Ana Kategori")):has(option[value="roadside"])')
  const subFilter = () => page.locator('select:has(option:text-is("Alt Kategori"))')
  // The city filter (its blank option reads "İl") and the retained sub-category of a category-only link,
  // whose blank option reads "Alt Kategori (ana kategori seçili değil)".
  const city = () => page.locator('select:has(option:text-is("İl"))')
  const retained = () => page.locator('select[aria-label="Alt kategori"]')
  // Holds /api/categories at the page level until gate.release(); the request is then fetched through the real
  // Next route by Playwright (never from the browser cache) and gate.held counts the held requests.
  const holdCategories = async () => {
    const gate = { held: 0, matcher: url => url.pathname === '/api/categories', release: () => {} }
    const hold = new Promise(resolve => { gate.release = resolve })
    await page.route(gate.matcher, async route => { gate.held++; await hold; await route.fulfill({ response: await route.fetch() }) })
    return gate
  }
  // One typed link with the category names held. Phase 1 "before names": the mount search carries only
  // categoryType. Phase 2 "after names": the page repeats the search carrying categories=... . Both phases
  // must list exactly `expected`, nothing else may ever be mounted, and nothing is submitted. `subOptions` is
  // the complete sub-category list the names must produce; `catalog` swaps the Strapi category list.
  const typed = async (label, tip, expected, subOptions, catalog) => {
    const searchStart = searches.length
    const expectedIds = idsOf(expected)
    const others = ids => ids.filter(id => !expectedIds.includes(id))
    const gate = await holdCategories()
    const previousCatalog = fixture.categories
    if (catalog) fixture.categories = catalog
    try {
      await page.goto(origin + '/servis-ara?tip=' + tip, { waitUntil: 'domcontentloaded' })
      await filter().waitFor({ timeout: 30000 })
      assert.equal(await filter().inputValue(), tip, `${label}: the category filter initialises "${tip}" from tip`)
      const first = await firstCards(5000)
      assert.ok(gate.held >= 1, `${label}: the categories request was held`)
      assert.deepEqual(others(first.ids), [], `${label}: the first results mounted while the category names were still pending are "${tip}" only ` + JSON.stringify(names(first.ids)))
      const before = await ever()
      assert.deepEqual(others(before), [], `${label}: no other business type was ever mounted while the category names were pending ` + JSON.stringify(names(before)))
      assert.deepEqual(first.ids, expectedIds, `${label}: before the category names the search lists exactly the expected businesses ` + JSON.stringify(names(first.ids)))
      const beforeSearches = searches.slice(searchStart)
      assert.ok(beforeSearches.length >= 1, `${label}: the page searched by itself`)
      assert.ok(beforeSearches.every(s => s.categoryType === tip && !s.categories), `${label}: the searches before the names carry only categoryType=${tip} ` + JSON.stringify(beforeSearches))
      assert.equal(await submits(), 0, `${label}: nothing was submitted before the names`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-names-held.png`) })

      gate.release()
      // The names arrive: the sub-category filter fills with exactly `subOptions` and the page repeats the
      // search carrying them.
      await subFilter().locator('option', { hasText: subOptions[0] }).waitFor({ state: 'attached', timeout: 30000 })
      const options = (await subFilter().locator('option').allTextContents()).map(text => text.trim())
      assert.deepEqual(options, ['Alt Kategori', ...subOptions], `${label}: the sub-category filter lists exactly the "${tip}" names ` + JSON.stringify(options))
      assert.ok(await waitSearchesSettled(searchStart + beforeSearches.length + 1), `${label}: the page repeated the search once the category names arrived ` + JSON.stringify(searches))
      const afterSearches = searches.slice(searchStart + beforeSearches.length)
      assert.ok(afterSearches.some(s => s.categories && s.categoryType === tip), `${label}: the repeated search carries the category names ` + JSON.stringify(afterSearches))
      const settled = await stableCards()
      assert.deepEqual(settled, expectedIds, `${label}: after the category names the search lists exactly the same businesses ` + JSON.stringify(names(settled)))
      const everIds = (await ever()).sort((a, b) => a - b)
      assert.deepEqual(everIds, expectedIds, `${label}: exactly the expected businesses were ever mounted ` + JSON.stringify(names(everIds)))
      assert.equal(await submits(), 0, `${label}: nothing was submitted after the names`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-settled.png`) })
      return {
        filter: tip,
        heldRequests: gate.held,
        subOptions: options.slice(1),
        beforeNames: { ids: first.ids, names: names(first.ids), atMs: first.at, ever: names(before), searches: beforeSearches },
        afterNames: { ids: settled, names: names(settled), ever: names(everIds), searches: afterSearches },
      }
    } finally {
      fixture.categories = previousCatalog
      gate.release()
      await page.unroute(gate.matcher)
    }
  }
  // Industrial with the explicit "Motor Bakım" sub-category, chosen in the drop-down and sent with "Ara"
  // (`click`) or opened as the kategori= deep link: the request must carry category and categoryType together,
  // and only the industrial business of that category may be listed, never the wash business carrying the same
  // category name. A drop-down search submits exactly once; a deep link submits nothing.
  const subcategory = async (label, click) => {
    const name = MOTOR.category.name
    await page.goto(origin + (click ? '/servis-ara?tip=industrial' : '/servis-ara?tip=industrial&kategori=' + encodeURIComponent(name)), { waitUntil: 'domcontentloaded' })
    await filter().waitFor({ timeout: 30000 })
    assert.equal(await filter().inputValue(), 'industrial', `${label}: the category filter initialises "industrial" from tip`)
    await subFilter().locator('option', { hasText: name }).waitFor({ state: 'attached', timeout: 30000 })
    assert.ok(await waitSearchesSettled(1), `${label}: the automatic searches finished ` + JSON.stringify(searches))
    if (click) {
      const before = searches.length
      await subFilter().selectOption(name)
      assert.equal(await subFilter().inputValue(), name, `${label}: the drop-down holds the sub-category`)
      await subFilter().locator('xpath=ancestor::form[1]').locator('button[type=submit]').click()
      assert.ok(await waitSearchesSettled(before + 1), `${label}: "Ara" issued the search ` + JSON.stringify(searches.slice(before)))
      assert.equal(await submits(), 1, `${label}: "Ara" submitted exactly once`)
    } else {
      assert.equal(await subFilter().inputValue(), name, `${label}: the deep link selects the sub-category`)
      assert.equal(await submits(), 0, `${label}: nothing was submitted`)
    }
    const last = searches[searches.length - 1]
    assert.equal(last.category, name, `${label}: the search names the sub-category ` + JSON.stringify(last))
    assert.equal(last.categoryType, 'industrial', `${label}: the search names the service type together with the sub-category ` + JSON.stringify(last))
    const ids = await stableCards()
    assert.deepEqual(ids, [MOTOR.id], `${label}: only the industrial business of that category is listed ` + JSON.stringify(names(ids)))
    const everIds = await ever()
    assert.ok(!everIds.includes(SAME_CATEGORY_WASH.id), `${label}: the wash business carrying the same category was never mounted ` + JSON.stringify(names(everIds)))
    await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}.png`) })
    return { request: last, ids, names: names(ids), ever: names(everIds), submits: await submits() }
  }
  // The homepage offers the typeless category two ways: the Categories widget link (Categories.tsx buildHref,
  // no tip) and the Hero search suggestion (Hero.tsx handleSelectCategory). Both must land on /servis-ara with
  // the category alone and no tip; the search page must send no categoryType with it, and the two providers of
  // the category, neither industrial nor wash, are the first and the settled results. The search page's own
  // /api/categories request is held so the first results come from the mount search alone.
  const homepageCategoryLink = async (label, via) => {
    const expectedIds = idsOf(F_PROVIDERS)
    const check = (list, when) => {
      assert.ok(list.length >= 1, `${label}: ${when} the page searched by itself`)
      for (const s of list) {
        assert.equal(s.category, F_CATEGORY.name, `${label}: ${when} the search names the category ` + JSON.stringify(list))
        assert.ok(!('categoryType' in s), `${label}: ${when} the search carries no categoryType for a category without a type ` + JSON.stringify(list))
      }
    }
    let searchStart = searches.length
    let gate = { release: () => {}, matcher: null }
    Object.assign(fixture, F_FIXTURE)
    // Keep Chromium's HTTP cache disabled across the fixture change.
    const freshCatalog = route => route.continue()
    await page.route('**/api/categories', freshCatalog)
    try {
      await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
      let entry
      if (via === 'hero') {
        // Typing in the Hero search lists the category under "Kategoriler"; its button navigates through
        // router.push (no href), so the landing URL is the proof.
        const input = page.locator('#home-service-search')
        await page.waitForFunction(() => { const all = document.querySelectorAll('#home-service-search'); return all.length === 1 && all[0].getClientRects().length > 0 }, null, { timeout: 30000 }) // streamed copy, see #home-location-search below
        await input.waitFor({ timeout: 30000 })
        const suggested = page.waitForResponse(response => {
          const url = new URL(response.url())
          return url.pathname === '/api/services/search' && url.searchParams.get('q') === 'Periyodik'
        }, { timeout: 30000 })
        await input.fill('Periyodik')
        await suggested
        const suggestion = page.getByRole('button', { name: F_CATEGORY.name, exact: true })
        await suggestion.waitFor({ timeout: 30000 })
        assert.equal(await suggestion.count(), 1, `${label}: the Hero lists the category once under its suggestions`)
        entry = { click: () => suggestion.click(), what: 'Hero suggestion "' + F_CATEGORY.name + '"' }
      } else {
        const link = page.locator(`a[href="${F_HREF}"]`)
        await link.waitFor({ timeout: 30000 })
        assert.equal(await link.count(), 1, `${label}: the homepage Categories widget shows one link for the category`)
        const href = new URL(await link.getAttribute('href'), origin)
        assert.equal(href.pathname, '/servis-ara', `${label}: the category links to the search page ` + href.pathname + href.search)
        assert.equal(href.searchParams.get('kategori'), F_CATEGORY.name, `${label}: the link names the category ` + href.pathname + href.search)
        assert.equal(href.searchParams.has('tip'), false, `${label}: a category without a type is linked without tip ` + href.pathname + href.search)
        entry = { click: () => link.click(), what: href.pathname + href.search }
      }
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-home.png`) })
      searchStart = searches.length
      gate = await holdCategories()
      await page.evaluate(() => window.__cards.ever.clear())
      const categoriesArrived = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories', { timeout: 60000 })
      await entry.click()
      await page.waitForURL(url => new URL(url).pathname === '/servis-ara', { timeout: 60000 })
      await filter().waitFor({ timeout: 30000 })
      const landed = new URL(page.url())
      assert.equal(landed.searchParams.get('kategori'), F_CATEGORY.name, `${label}: the entry lands on /servis-ara?kategori=` + F_CATEGORY.name + ' ' + landed.pathname + landed.search)
      assert.equal(landed.searchParams.has('tip'), false, `${label}: the landing URL carries no tip ` + landed.pathname + landed.search)
      const first = await firstCards(5000)
      assert.ok(gate.held >= 1, `${label}: the categories request was held`)
      const firstSearches = searches.slice(searchStart)
      assert.deepEqual(first.ids, expectedIds, `${label}: the first results are exactly the two providers of the category ` + JSON.stringify(names(first.ids)))
      assert.deepEqual((await ever()).sort((a, b) => a - b), expectedIds, `${label}: nothing else was ever mounted while the category names were pending ` + JSON.stringify(names(await ever())))
      check(firstSearches, 'first:')
      assert.equal(await submits(), 0, `${label}: nothing was submitted`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-first.png`) })

      gate.release()
      await categoriesArrived
      await waitSearchesSettled(searchStart + firstSearches.length)
      const settled = await stableCards()
      const all = searches.slice(searchStart)
      check(all, 'settled:')
      assert.deepEqual(settled, expectedIds, `${label}: the settled results are exactly the two providers of the category ` + JSON.stringify(names(settled)))
      assert.deepEqual((await ever()).sort((a, b) => a - b), expectedIds, `${label}: exactly the two providers were ever mounted ` + JSON.stringify(names(await ever())))
      assert.equal(await submits(), 0, `${label}: nothing was submitted after the names`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-settled.png`) })
      return {
        via,
        entry: entry.what,
        landed: landed.pathname + landed.search,
        filter: await filter().inputValue(),
        subFilter: await page.locator('form select').nth(1).inputValue(),
        subOptions: (await page.locator('form select').nth(1).locator('option').allTextContents()).map(text => text.trim()),
        first: { ids: first.ids, names: names(first.ids), atMs: first.at, searches: firstSearches },
        settled: { ids: settled, names: names(settled), ever: names(await ever()) },
        searches: all,
      }
    } finally {
      gate.release()
      if (gate.matcher) await page.unroute(gate.matcher)
      await page.unroute('**/api/categories', freshCatalog)
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }
  }
  // The Hero service suggestion (Hero.tsx handleSelectService) opens /servis-ara?q=<name> only. The search
  // page must search by that text alone: no categoryType, no category names, no default place, and the
  // suggested business must be visible in the first and the settled results, for every type and for a
  // business outside the default Tekirdağ / Çorlu place. One homepage visit per business.
  const heroServiceSuggestions = async () => {
    const results = []
    Object.assign(fixture, { categories: CATEGORIES, services: S_SERVICES })
    try {
      for (const business of S_BUSINESSES) {
        const label = 'S' + business.id
        await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
        const input = page.locator('#home-service-search')
        await page.waitForFunction(() => { const all = document.querySelectorAll('#home-service-search'); return all.length === 1 && all[0].getClientRects().length > 0 }, null, { timeout: 30000 }) // streamed copy, see #home-location-search below
        await input.waitFor({ timeout: 30000 })
        const suggested = page.waitForResponse(response => {
          const url = new URL(response.url())
          return url.pathname === '/api/services/search' && url.searchParams.get('q') === business.name
        }, { timeout: 30000 })
        await input.fill(business.name)
        await suggested
        // The service suggestion shows the business name in its own <p>; the category suggestions are buttons too.
        const button = page.locator('button:has(p:text-is(' + JSON.stringify(business.name) + '))')
        await button.waitFor({ timeout: 30000 })
        assert.equal(await button.count(), 1, `${label}: the Hero lists "${business.name}" once under its suggestions`)
        const searchStart = searches.length
        const gate = await holdCategories()
        try {
          await page.evaluate(() => window.__cards.ever.clear())
          const categoriesArrived = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories', { timeout: 60000 })
          await button.click()
          await page.waitForURL(url => new URL(url).pathname === '/servis-ara', { timeout: 60000 })
          const landed = new URL(page.url()).searchParams
          assert.equal(landed.get('q'), business.name, `${label}: the suggestion lands on /servis-ara?q=<name> ` + page.url())
          assert.ok(!landed.has('tip') && !landed.has('kategori') && !landed.has('konum'), `${label}: the suggestion link names only the text ` + page.url())
          await filter().waitFor({ timeout: 30000 })
          assert.ok(await waitSearchesIssued(searchStart + 1), `${label}: the page searched by itself`)
          const check = (list, when) => {
            assert.ok(list.length >= 1, `${label}: ${when} the page searched by itself`)
            for (const s of list) {
              assert.equal(s.q, business.name, `${label}: ${when} the search carries the suggested text ` + JSON.stringify(list))
              assert.ok(!('categoryType' in s) && !('categories' in s) && !('category' in s), `${label}: ${when} the free-text search carries no categoryType ` + JSON.stringify(list))
              if (business.outside) assert.ok(!s.city && !s.district, `${label}: ${when} the free-text search inherits no default place ` + JSON.stringify(list))
            }
          }
          check(searches.slice(searchStart), 'first:')
          await firstCards(5000)
          const first = await visibleIds()
          assert.ok(first.includes(business.id), `${label}: "${business.name}" is visible in the first results ` + JSON.stringify(names(first)))
          await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-first.png`) })
          gate.release()
          await categoriesArrived
          await waitSearchesSettled(searchStart + 1)
          check(searches.slice(searchStart), 'settled:')
          const settled = await stableCards()
          assert.ok(settled.includes(business.id), `${label}: "${business.name}" is still listed after the category names ` + JSON.stringify(names(settled)))
          const visible = await visibleIds()
          assert.ok(visible.includes(business.id), `${label}: "${business.name}" is visible after the category names ` + JSON.stringify(names(visible)))
          assert.equal(await submits(), 0, `${label}: nothing was submitted`)
          results.push({ id: business.id, name: business.name, type: business.type, outside: !!business.outside, landed: landed.toString(), searches: searches.slice(searchStart), first, settled, visible })
        } finally {
          gate.release()
          await page.unroute(gate.matcher)
        }
      }
      return results
    } finally {
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }
  }
  // The Hero location suggestion of a district ("Kadıköy, İstanbul" / "Çorlu, Tekirdağ" / "Çan, Çanakkale") or a
  // city ("İstanbul", also for a lower-case "istanbul": Hero.tsx handleLocationChange lower-cases the dotted İ
  // into "i̇" today, so the city never matches; "Çan" fills its eight slots with loose matches in city-list order
  // before the exact district of Çanakkale, which is never offered today): handleSelectLocation writes the label
  // into the field and handleSearch sends it as konum with the form's own submit button and no service text. A
  // place with via "link" opens the same URL directly, which isolates the API side: route.ts matches the district
  // as a substring of the whole place string, so "Çan" is satisfied by the city name Çanakkale and Biga Oto of the
  // same city is listed today. The landing URL carries konum alone; the search page must send the city (and the
  // district), invent no type for a location-only link and list only the businesses of that place, of every type,
  // first and settled (page.tsx resolved a single name only and defaulted such a link to car_wash). Every place
  // runs on its own document; all failures are collected and the first one is rethrown.
  const heroDistrictSuggestions = async () => {
    const results = []
    const failures = []
    Object.assign(fixture, L_FIXTURE)
    try {
      for (const place of L_PLACES) {
        const label = 'L-' + place.key
        const expectedIds = place.ids
        const others = ids => ids.filter(id => !expectedIds.includes(id))
        const checkPage = (ids, when, size) => {
          assert.deepEqual(others(ids), [], `${label}: ${when} no business outside ${place.label} is listed ` + JSON.stringify(names(ids)))
          assert.equal(ids.length, size, `${label}: ${when} the page lists the ${size} businesses of ${place.label} ` + JSON.stringify(names(ids)))
        }
        let gate = { release: () => {}, matcher: null }
        let offers = []
        let searchStart
        try {
          let submitsBefore = 0
          let categoriesArrived
          if (place.via === 'link') {
            gate = await holdCategories()
            categoriesArrived = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories', { timeout: 60000 })
            searchStart = searches.length
            await page.goto(origin + '/servis-ara?konum=' + encodeURIComponent(place.label), { waitUntil: 'domcontentloaded' })
          } else {
            await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
            const form = page.locator('form:has(#home-location-search)')
            const input = page.locator('#home-location-search')
            // While the page is still arriving, React may hold the streamed (hidden) copy before and beside the live one: wait for a single, visible field. A lasting copy fails here.
            await page.waitForFunction(() => { const all = document.querySelectorAll('#home-location-search'); return all.length === 1 && all[0].getClientRects().length > 0 }, null, { timeout: 30000 })
            await input.waitFor({ timeout: 30000 })
            await input.fill(place.typed)
            // A district suggestion shows the "İlçe, Şehir" label in its own <p> and is marked "İlçe"; a city shows
            // its name and is marked "İl". What is offered is polled, so a missing suggestion fails with the list.
            const marker = place.kind === 'city' ? 'İl' : 'İlçe'
            const offered = form.locator('button[type=button]:has(p:text-is("İl")), button[type=button]:has(p:text-is("İlçe"))').locator('p.font-medium')
            const offerStart = Date.now()
            while (Date.now() - offerStart < 10000) {
              offers = (await offered.allTextContents()).map(text => text.trim())
              if (offers.includes(place.label)) break
              await page.waitForTimeout(50)
            }
            assert.ok(offers.includes(place.label), `${label}: the Hero offers "${place.label}" for "${place.typed}" ` + JSON.stringify(offers))
            const suggestion = form.locator('button[type=button]:has(p:text-is(' + JSON.stringify(place.label) + ')):has(p:text-is(' + JSON.stringify(marker) + '))')
            await suggestion.waitFor({ timeout: 10000 })
            assert.equal(await suggestion.count(), 1, `${label}: the Hero offers "${place.label}" once as a ${place.kind} suggestion`)
            submitsBefore = await submits()
            searchStart = searches.length
            gate = await holdCategories()
            await page.evaluate(() => window.__cards.ever.clear())
            categoriesArrived = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories', { timeout: 60000 })
            await suggestion.click()
            assert.equal(await input.inputValue(), place.label, `${label}: the suggestion fills the field with "${place.label}"`)
            assert.equal(new URL(page.url()).pathname, '/', `${label}: choosing the suggestion stays on the homepage ` + page.url())
            assert.equal(await submits(), submitsBefore, `${label}: choosing the suggestion submits nothing`)
            const submit = form.locator('button[type=submit]')
            assert.equal(await submit.count(), 1, `${label}: the Hero form has one submit button`)
            await submit.click()
            await page.waitForURL(url => new URL(url).pathname === '/servis-ara', { timeout: 60000 })
          }
          const landed = new URL(page.url()).searchParams
          assert.equal(landed.get('konum'), place.label, `${label}: the entry lands on /servis-ara?konum=<${place.label}> ` + page.url())
          assert.ok(!landed.has('q') && !landed.has('tip') && !landed.has('kategori') && !landed.has('hizmet'), `${label}: the landing URL carries the location only ` + page.url())
          await filter().waitFor({ timeout: 30000 })
          assert.ok(await waitSearchesIssued(searchStart + 1), `${label}: the page searched by itself`)
          const check = (list, when) => {
            assert.ok(list.length >= 1, `${label}: ${when} the page searched by itself`)
            for (const s of list) {
              assert.equal(s.city, place.city, `${label}: ${when} the search carries the city ` + JSON.stringify(list))
              if (place.district) assert.equal(s.district, place.district, `${label}: ${when} the search carries the district ` + JSON.stringify(list))
              else assert.ok(!('district' in s), `${label}: ${when} a city-only search carries no district ` + JSON.stringify(list))
              assert.ok(!('categoryType' in s) && !('categories' in s) && !('category' in s) && !('q' in s), `${label}: ${when} a location-only search carries no type and no text ` + JSON.stringify(list))
            }
          }
          check(searches.slice(searchStart), 'first:')
          assert.equal(await filter().inputValue(), '', `${label}: the Ana Kategori filter stays blank for a location-only link, no type is invented`)
          const first = await firstCards(5000)
          assert.ok(gate.held >= 1, `${label}: the categories request was held`)
          const firstIds = (await stableCards()).sort((a, b) => a - b)
          checkPage(firstIds, 'first:', Math.min(expectedIds.length, 10))
          assert.deepEqual(others(await ever()), [], `${label}: nothing outside ${place.label} was ever mounted while the category names were pending ` + JSON.stringify(names(await ever())))
          await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-first.png`) })

          gate.release()
          await categoriesArrived
          await waitSearchesSettled(searches.length)
          const settled = (await stableCards()).sort((a, b) => a - b)
          assert.ok(await waitSearchesSettled(searches.length), `${label}: the searches finished ` + JSON.stringify(searches.slice(searchStart)))
          check(searches.slice(searchStart), 'settled:')
          checkPage(settled, 'settled:', Math.min(expectedIds.length, 10))
          const visible = await visibleIds()
          assert.deepEqual(others(visible), [], `${label}: nothing outside ${place.label} is visible ` + JSON.stringify(names(visible)))
          let second = []
          if (expectedIds.length > 10) {
            await page.getByRole('button', { name: 'Sayfa 2', exact: true }).click()
            await page.locator(CARD).nth(1).waitFor({ state: 'detached' })
            second = (await stableCards()).sort((a, b) => a - b)
            checkPage(second, 'second page:', expectedIds.length - 10)
          }
          const everIds = (await ever()).sort((a, b) => a - b)
          assert.deepEqual(everIds, expectedIds, `${label}: exactly the businesses of ${place.label} were ever mounted ` + JSON.stringify(names(everIds)))
          for (const id of place.never ?? []) assert.ok(!everIds.includes(id), `${label}: ${nameOf(id)} of the same city is never mounted for "${place.label}" ` + JSON.stringify(names(everIds)))
          assert.equal(await submits(), place.via === 'link' ? 0 : submitsBefore + 1, place.via === 'link' ? `${label}: the link submitted nothing` : `${label}: only the homepage search was submitted`)
          await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-settled.png`) })
          results.push({ key: place.key, via: place.via ?? 'hero', kind: place.kind, typed: place.typed ?? '', label: place.label, city: place.city, district: place.district, offered: offers, landed: landed.toString(), filter: await filter().inputValue(), searches: searches.slice(searchStart), first: firstIds, firstAtMs: first.at, firstMounted: first.ids.length, settled, visible, second, ever: everIds, outside: others(everIds), leaked: (place.never ?? []).filter(id => everIds.includes(id)) })
        } catch (error) {
          failures.push(`${label}: ${error.message}`)
          results.push({ key: place.key, via: place.via ?? 'hero', kind: place.kind, label: place.label, offered: offers, failed: error.message, searches: searches.slice(searchStart ?? searches.length) })
          await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-FAIL.png`) }).catch(() => {})
        } finally {
          gate.release()
          if (gate.matcher) await page.unroute(gate.matcher)
        }
      }
      if (failures.length) {
        fs.writeFileSync(path.join(out, `industrial-search-${width}-L-FAIL.json`), JSON.stringify({ width, results }, null, 2))
        throw new assert.AssertionError({ message: `${failures.length} of ${L_PLACES.length} location selections failed:\n  ` + failures.join('\n  ') })
      }
      return results
    } finally {
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }
  }
  // M / I: one link opened without a place, with the category names held. Phase 1 "first": the mount search.
  // A type link (tip) carries categoryType alone; a category-only link (kategori) carries the category alone.
  // Neither may carry a city or a district (page.tsx defaulted Tekirdağ / Çorlu for both), so the multi-city
  // catalog's businesses of the link are the first results, the İstanbul one among them, and nothing else is
  // ever mounted. Phase 2 "settled": the type link repeats its search with the names (still no place); the
  // category-only link gains no type once the names arrive. `open` clicks a real entry instead of the link.
  const placelessLink = async (label, link) => {
    const expected = link.expected
    const others = ids => ids.filter(id => !expected.includes(id))
    const inIstanbul = ids => ids.filter(id => ISTANBUL_IDS.includes(id))
    const subOptions = CATEGORIES.filter(c => c.type === link.tip).map(c => c.name)
    const noPlace = (list, when) => {
      assert.ok(list.length >= 1, `${label}: ${when} the page searched by itself`)
      for (const s of list) {
        assert.ok(!('city' in s) && !('district' in s), `${label}: ${when} the search carries no default city or district ` + JSON.stringify(list))
        assert.ok(!('q' in s) && !('konum' in s), `${label}: ${when} the link carries no text ` + JSON.stringify(list))
      }
    }
    const shaped = (list, when) => {
      for (const s of list) {
        if (link.tip) assert.ok(s.categoryType === link.tip && !('category' in s), `${label}: ${when} the search names the type ${link.tip} alone ` + JSON.stringify(list))
        else assert.ok(s.category === link.category && !('categoryType' in s) && !('categories' in s), `${label}: ${when} the search names the category alone, no type is invented ` + JSON.stringify(list))
      }
    }
    const searchStart = searches.length
    const gate = await holdCategories()
    try {
      const categoriesArrived = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories', { timeout: 60000 })
      await (link.open ? link.open() : page.goto(origin + link.href, { waitUntil: 'domcontentloaded' }))
      await filter().waitFor({ timeout: 30000 })
      const landed = new URL(page.url())
      assert.equal(landed.pathname + landed.search, link.href, `${label}: the entry lands on ${link.href} ` + landed.pathname + landed.search)
      assert.equal(await filter().inputValue(), link.tip ?? '', `${label}: the category filter ${link.tip ? 'initialises "' + link.tip + '" from tip' : 'stays blank for a category-only link, no type is invented'}`)
      assert.ok(await waitSearchesIssued(searchStart + 1), `${label}: the page searched by itself`)
      const first = await firstCards(5000)
      assert.ok(gate.held >= 1, `${label}: the categories request was held`)
      const beforeSearches = searches.slice(searchStart)
      noPlace(beforeSearches, 'first:')
      shaped(beforeSearches, 'first:')
      assert.deepEqual(first.ids, expected, `${label}: the first results list the businesses of the link from every city ` + JSON.stringify(names(first.ids)))
      assert.ok(inIstanbul(first.ids).length >= 1, `${label}: an İstanbul business is among the first results ` + JSON.stringify(names(first.ids)))
      assert.deepEqual(others(await ever()), [], `${label}: nothing outside the link was ever mounted while the category names were pending ` + JSON.stringify(names(await ever())))
      const firstVisible = await visibleIds()
      assert.ok(inIstanbul(firstVisible).length >= 1, `${label}: an İstanbul business is visible in the first results ` + JSON.stringify(names(firstVisible)))
      assert.equal(await city().inputValue(), '', `${label}: the İl filter is blank, no city is selected`)
      assert.equal(await submits(), 0, `${label}: nothing was submitted`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-first.png`) })

      gate.release()
      await categoriesArrived
      if (link.tip) await subFilter().locator('option', { hasText: subOptions[0] }).waitFor({ state: 'attached', timeout: 30000 })
      await waitSearchesSettled(searches.length)
      const all = searches.slice(searchStart)
      const afterSearches = searches.slice(searchStart + beforeSearches.length)
      noPlace(all, 'settled:')
      shaped(afterSearches, 'settled:')
      if (link.tip) {
        assert.ok(afterSearches.some(s => s.categories && s.categoryType === link.tip), `${label}: the repeated search carries the category names with the type ` + JSON.stringify(all))
        const options = (await subFilter().locator('option').allTextContents()).map(text => text.trim())
        assert.deepEqual(options, ['Alt Kategori', ...subOptions], `${label}: the sub-category filter lists exactly the "${link.tip}" names ` + JSON.stringify(options))
      } else {
        assert.equal(await retained().inputValue(), link.category, `${label}: the sub-category filter keeps the category of the link`)
      }
      const settled = await stableCards()
      assert.deepEqual(settled, expected, `${label}: the settled results list the same businesses ` + JSON.stringify(names(settled)))
      const visible = await visibleIds()
      assert.ok(inIstanbul(visible).length >= 1, `${label}: an İstanbul business is visible in the settled results ` + JSON.stringify(names(visible)))
      const everIds = (await ever()).sort((a, b) => a - b)
      assert.deepEqual(everIds, expected, `${label}: exactly the businesses of the link were ever mounted ` + JSON.stringify(names(everIds)))
      assert.equal(await filter().inputValue(), link.tip ?? '', `${label}: the category filter still holds ${link.tip ? link.tip : 'no type'}`)
      assert.equal(await city().inputValue(), '', `${label}: the İl filter is still blank`)
      assert.equal(await submits(), 0, `${label}: nothing was submitted`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-settled.png`) })
      return {
        href: link.href,
        via: link.open ? 'link click' : 'link',
        filter: await filter().inputValue(),
        city: await city().inputValue(),
        first: { ids: first.ids, names: names(first.ids), atMs: first.at, visible: firstVisible, searches: beforeSearches },
        settled: { ids: settled, visible, ever: names(everIds), searches: afterSearches },
        istanbul: names(inIstanbul(everIds)),
        searches: all,
      }
    } finally {
      gate.release()
      await page.unroute(gate.matcher)
    }
  }
  // I: the real way into the general list. The active "Oto Sigorta" card of the Hero is clicked: the click
  // re-reads the flags, stores the choice and opens /oto-sigorta (serviceMode servicePages). That page keeps
  // its two insurance links (tip=insurance) and offers "Tüm Hizmetler" (tip=all) next to each. The general
  // list is searched with no type, no text and no place and shows the mixed catalog of every city, İstanbul
  // included, first and settled over both pages; the insurance link is a dedicated insurance list of both
  // cities without a place. Every search and API answer of the flow is recorded.
  const insuranceEntry = async () => {
    const outcome = {}
    const keys = Object.keys
    const card = page.locator('section button[aria-label^="Oto Sigorta"]').first()
    const allLinks = page.locator('a[href="/servis-ara?tip=all"]')
    const insuranceLinks = page.locator('a[href="/servis-ara?tip=insurance"]')
    Object.assign(fixture, L_FIXTURE, { flags: FLAGS_ON })
    try {
      await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
      await card.waitFor({ timeout: 30000 })
      await page.waitForFunction(() => document.querySelector('section button[aria-label^="Oto Sigorta"]')?.getAttribute('aria-label') === 'Oto Sigorta · Aktif', null, { timeout: 60000 })
      assert.equal(await card.isDisabled(), false, 'I: the "Oto Sigorta" card is enabled')
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-I-home.png`) })
      await Promise.all([page.waitForURL(url => new URL(url).pathname === '/oto-sigorta', { timeout: 60000 }), card.click()])
      await page.getByRole('heading', { level: 1, name: 'Araç Sigortanızı Karşılaştırın', exact: true }).waitFor({ timeout: 30000 })
      assert.equal(await page.evaluate(key => localStorage.getItem(key), GUEST_KEY), 'insurance', 'I: the Hero stores the insurance choice')
      assert.deepEqual((await insuranceLinks.allTextContents()).map(text => text.trim()), ['Sigorta Noktası Ara', 'Sigorta Tekliflerini Gör'], 'I: the two insurance links of /oto-sigorta remain')
      assert.deepEqual((await allLinks.allTextContents()).map(text => text.trim()), ['Tüm Hizmetler', 'Tüm Hizmetler'], 'I: "Tüm Hizmetler" sits next to each insurance link')
      outcome.landed = new URL(page.url()).pathname
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-I-oto-sigorta.png`) })

      const searchStart = searches.length
      const logStart = searchLog.length
      const gate = await holdCategories()
      try {
        await page.evaluate(() => window.__cards.ever.clear())
        const categoriesArrived = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories', { timeout: 60000 })
        await Promise.all([page.waitForURL(url => new URL(url).pathname === '/servis-ara', { timeout: 60000 }), allLinks.first().click()])
        const landed = new URL(page.url())
        assert.equal(landed.pathname + landed.search, '/servis-ara?tip=all', 'I: "Tüm Hizmetler" lands on /servis-ara?tip=all ' + landed.pathname + landed.search)
        await filter().waitFor({ timeout: 30000 })
        assert.ok(await waitSearchesIssued(searchStart + 1), 'I: the page searched by itself')
        const check = list => {
          assert.ok(list.length >= 1, 'I: the page searched by itself')
          for (const s of list) assert.deepEqual(keys(s), [], 'I: the general list is searched with no type, no text and no place ' + JSON.stringify(list))
        }
        check(searches.slice(searchStart))
        assert.equal(await filter().inputValue(), '', 'I: tip=all opens the unfiltered list (blank "Ana Kategori")')
        assert.equal(await city().inputValue(), '', 'I: the İl filter is blank, no city is selected')
        const first = await firstCards(5000)
        assert.ok(gate.held >= 1, 'I: the categories request was held')
        const firstIds = (await stableCards()).sort((a, b) => a - b)
        assert.equal(firstIds.length, Math.min(L_IDS.length, 10), 'I: the first page of the general list ' + JSON.stringify(names(firstIds)))
        assert.ok(firstIds.every(id => L_IDS.includes(id)), 'I: only catalog businesses are listed ' + JSON.stringify(names(firstIds)))
        assert.ok(ISTANBUL_IDS.some(id => firstIds.includes(id)), 'I: an İstanbul business is among the first results ' + JSON.stringify(names(firstIds)))
        assert.ok(new Set(firstIds.map(typeOf)).size >= 3, 'I: the first results mix the business types ' + JSON.stringify(firstIds.map(typeOf)))
        assert.deepEqual((await ever()).filter(id => !L_IDS.includes(id)), [], 'I: nothing outside the catalog was ever mounted while the category names were pending ' + JSON.stringify(names(await ever())))
        assert.equal(await submits(), 0, 'I: nothing was submitted')
        await page.screenshot({ path: path.join(out, `industrial-search-${width}-I-all-first.png`) })

        gate.release()
        await categoriesArrived
        await waitSearchesSettled(searches.length)
        check(searches.slice(searchStart))
        const settled = (await stableCards()).sort((a, b) => a - b)
        assert.deepEqual(settled, firstIds, 'I: the settled first page is the same list ' + JSON.stringify(names(settled)))
        const visible = await visibleIds()
        assert.ok(ISTANBUL_IDS.some(id => visible.includes(id)), 'I: an İstanbul business is visible in the settled results ' + JSON.stringify(names(visible)))
        await page.getByRole('button', { name: 'Sayfa 2', exact: true }).click()
        const remaining = L_IDS.length - firstIds.length
        await page.locator(CARD).nth(remaining).waitFor({ state: 'detached' })
        const second = (await stableCards()).sort((a, b) => a - b)
        assert.equal(second.length, remaining)
        assert.deepEqual([...firstIds, ...second].sort((a, b) => a - b), L_IDS)
        const everIds = (await ever()).sort((a, b) => a - b)
        assert.deepEqual(everIds, L_IDS, 'I: the general list shows every business of the catalog across the cities ' + JSON.stringify(names(everIds)))
        assert.ok(ISTANBUL_IDS.every(id => everIds.includes(id)), 'I: every İstanbul business of the catalog is listed ' + JSON.stringify(names(everIds)))
        const api = searchLog.slice(logStart).filter(entry => !keys(entry.params).length)
        assert.deepEqual(api.map(entry => [entry.status, entry.ids]), [[200, L_IDS]], 'I: the API answers the placeless search with the whole catalog')
        assert.equal(await submits(), 0, 'I: nothing was submitted')
        await page.screenshot({ path: path.join(out, `industrial-search-${width}-I-all-settled.png`) })
        outcome.all = { landed: landed.pathname + landed.search, filter: await filter().inputValue(), city: await city().inputValue(), first: { ids: firstIds, names: names(firstIds), atMs: first.at, types: firstIds.map(typeOf) }, settled, visible, second, ever: names(everIds), istanbul: names(ISTANBUL_IDS), searches: searches.slice(searchStart), api }
      } finally {
        gate.release()
        await page.unroute(gate.matcher)
      }

      // The dedicated insurance link stays an insurance list, without a place.
      await page.goto(origin + '/oto-sigorta', { waitUntil: 'domcontentloaded' })
      await insuranceLinks.first().waitFor({ timeout: 30000 })
      outcome.insurance = await placelessLink('I-insurance', {
        href: '/servis-ara?tip=insurance',
        tip: 'insurance',
        expected: M_INSURANCE_IDS,
        open: async () => {
          await Promise.all([page.waitForURL(url => new URL(url).pathname === '/servis-ara', { timeout: 60000 }), insuranceLinks.first().click()])
        },
      })
      return outcome
    } finally {
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES, flags: FLAGS_ON })
    }
  }
  // N: the explicit sub-category deep link of the mixed providers (tip=industrial&kategori=<name>): the single
  // automatic search carries category and categoryType together and lists the three mixed providers, first and
  // settled; the tow-only control is never mounted and nothing is submitted.
  const nDeepLink = async (label, name) => {
    const searchStart = searches.length
    await page.goto(origin + '/servis-ara?tip=industrial&kategori=' + encodeURIComponent(name), { waitUntil: 'domcontentloaded' })
    await filter().waitFor({ timeout: 30000 })
    assert.equal(await filter().inputValue(), 'industrial', `${label}: the category filter initialises "industrial" from tip`)
    assert.ok(await waitSearchesIssued(searchStart + 1), `${label}: the page searched by itself`)
    await subFilter().locator('option', { hasText: name }).waitFor({ state: 'attached', timeout: 30000 })
    assert.ok(await waitSearchesSettled(searches.length), `${label}: the search finished ` + JSON.stringify(searches.slice(searchStart)))
    assert.equal(await subFilter().inputValue(), name, `${label}: the deep link selects the sub-category`)
    const own = searches.slice(searchStart)
    assert.equal(own.length, 1, `${label}: the deep link is searched once ` + JSON.stringify(own))
    assert.equal(own[0].category, name, `${label}: the search names the sub-category ` + JSON.stringify(own))
    assert.equal(own[0].categoryType, 'industrial', `${label}: the search names the service type together with the sub-category ` + JSON.stringify(own))
    assert.equal(await submits(), 0, `${label}: nothing was submitted`)
    const ids = await stableCards()
    assert.deepEqual(ids, N_INDUSTRIAL_IDS, `${label}: the mixed providers of the category are listed ` + JSON.stringify(names(ids)))
    const everIds = (await ever()).sort((a, b) => a - b)
    assert.deepEqual(everIds, N_INDUSTRIAL_IDS, `${label}: nothing else is ever mounted, the tow-only control never ` + JSON.stringify(names(everIds)))
    await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}.png`) })
    return { request: own[0], ids, names: names(ids), ever: names(everIds), submits: await submits() }
  }
  // N: the tow category is chosen in the roadside drop-down and sent with "Ara". With its category_type null
  // in the catalog, the drop-down must still offer it under roadside; the search carries the category with the
  // type (category + categoryType) and lists 5, 6 and the tow-only control, never 2; the form is submitted
  // exactly once.
  const nSelect = async (label, tip, name, expectedIds) => {
    const searchStart = searches.length
    await page.goto(origin + '/servis-ara?tip=' + tip, { waitUntil: 'domcontentloaded' })
    await filter().waitFor({ timeout: 30000 })
    assert.equal(await filter().inputValue(), tip, `${label}: the category filter initialises "${tip}" from tip`)
    await subFilter().locator('option', { hasText: name }).waitFor({ state: 'attached', timeout: 30000 })
    const options = (await subFilter().locator('option').allTextContents()).map(text => text.trim())
    assert.deepEqual(options, ['Alt Kategori', name], `${label}: the "${tip}" drop-down offers "${name}" although its category_type is null ` + JSON.stringify(options))
    assert.ok(await waitSearchesSettled(searches.length), `${label}: the automatic searches finished ` + JSON.stringify(searches.slice(searchStart)))
    await subFilter().selectOption(name)
    assert.equal(await subFilter().inputValue(), name, `${label}: the drop-down holds "${name}"`)
    const before = searches.length
    await subFilter().locator('xpath=ancestor::form[1]').locator('button[type=submit]').click()
    assert.ok(await waitSearchesSettled(before + 1), `${label}: "Ara" issued the search ` + JSON.stringify(searches.slice(searchStart)))
    const own = searches.slice(searchStart)
    const last = own[own.length - 1]
    assert.equal(last.category, name, `${label}: the search names the chosen category ` + JSON.stringify(last))
    assert.equal(last.categoryType, tip, `${label}: the search names the "${tip}" type together with the category ` + JSON.stringify(last))
    assert.equal(await submits(), 1, `${label}: "Ara" submitted exactly once`)
    const ids = await stableCards()
    assert.deepEqual(ids, expectedIds, `${label}: the chosen category lists the mixed providers and the tow-only control ` + JSON.stringify(names(ids)))
    const everIds = (await ever()).sort((a, b) => a - b)
    assert.deepEqual(everIds, expectedIds, `${label}: nothing else, 2 is never mounted ` + JSON.stringify(names(everIds)))
    await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}.png`) })
    return { options, request: last, ids, names: names(ids), ever: names(everIds), submits: await submits() }
  }
  // SH: one main type on the shared fixture. Phase 1 "first": the mount search carries categoryType alone
  // and lists exactly the type's four businesses (the 'all' business and the category-typed one included).
  // Phase 2 "settled": the drop-down offers the shared category next to the type's exclusive one, and the
  // search repeated with the names still carries the type and the shared category and lists the same four; the
  // 'all' business is visible. Nothing is submitted. (tip=car_wash is a screen of its own: shWash.)
  const shType = async (label, entry, expectedIds) => {
    const type = entry.type
    const subOptions = [entry.exclusive, SH_SHARED.name]
    const others = ids => ids.filter(id => !expectedIds.includes(id))
    const searchStart = searches.length
    const gate = await holdCategories()
    try {
      await page.goto(origin + '/servis-ara?tip=' + type, { waitUntil: 'domcontentloaded' })
      await filter().waitFor({ timeout: 30000 })
      assert.equal(await filter().inputValue(), type, `${label}: the category filter initialises "${type}" from tip`)
      assert.ok(await waitSearchesIssued(searchStart + 1), `${label}: the page searched by itself`)
      const first = await firstCards(5000)
      assert.ok(gate.held >= 1, `${label}: the categories request was held`)
      const beforeSearches = searches.slice(searchStart)
      for (const s of beforeSearches) assert.ok(s.categoryType === type && !('categories' in s) && !('category' in s), `${label}: first: the search carries categoryType=${type} alone ` + JSON.stringify(beforeSearches))
      assert.deepEqual(first.ids, expectedIds, `${label}: the first results are the type's businesses with the 'all' business and the category-typed one ` + JSON.stringify(names(first.ids)))
      assert.deepEqual(others(await ever()), [], `${label}: nothing of another type was ever mounted while the category names were pending ` + JSON.stringify(names(await ever())))
      assert.equal(await submits(), 0, `${label}: nothing was submitted`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-first.png`) })

      gate.release()
      await subFilter().locator('option', { hasText: SH_SHARED.name }).waitFor({ state: 'attached', timeout: 30000 })
      const options = (await subFilter().locator('option').allTextContents()).map(text => text.trim())
      assert.deepEqual(options, ['Alt Kategori', ...subOptions], `${label}: the "${type}" drop-down offers the shared category next to the exclusive one ` + JSON.stringify(options))
      assert.ok(await waitSearchesSettled(searchStart + beforeSearches.length + 1), `${label}: the searches finished ` + JSON.stringify(searches.slice(searchStart)))
      const afterSearches = searches.slice(searchStart + beforeSearches.length)
      for (const s of searches.slice(searchStart)) assert.equal(s.categoryType, type, `${label}: every search keeps the type ` + JSON.stringify(searches.slice(searchStart)))
      assert.ok(afterSearches.some(s => s.categories && s.categories.split(',').includes(SH_SHARED.name)), `${label}: the repeated search carries the shared category with the type ` + JSON.stringify(afterSearches))
      const settled = await stableCards()
      assert.deepEqual(settled, expectedIds, `${label}: the settled results are the same four businesses ` + JSON.stringify(names(settled)))
      const visible = await visibleIds()
      assert.ok(visible.includes(SH_ALL.id), `${label}: the 'all' business is visible under "${type}" ` + JSON.stringify(names(visible)))
      assert.deepEqual((await ever()).sort((a, b) => a - b), expectedIds, `${label}: exactly the type's businesses were ever mounted ` + JSON.stringify(names(await ever())))
      assert.equal(await submits(), 0, `${label}: nothing was submitted after the names`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-settled.png`) })
      return { type, filter: type, subOptions: options.slice(1), first: { ids: first.ids, atMs: first.at, searches: beforeSearches }, settled: { ids: settled, visible, searches: afterSearches }, searches: searches.slice(searchStart) }
    } finally {
      gate.release()
      await page.unroute(gate.matcher)
    }
  }
  // SH: tip=car_wash opens the wash list, not the filter search: no form or drop-down, the sort chips, and one
  // search carrying categoryType=car_wash and catalog=wash. The arriving category names repeat nothing (the list
  // is the wash catalog, GET /services/car-wash, which holds explicit wash businesses only: neither the 'all'
  // business nor the untyped one, exactly like the mobile list).
  const shWash = async (label, entry) => {
    const expectedIds = [entry.only, entry.shared].sort((a, b) => a - b)
    const searchStart = searches.length
    const gate = await holdCategories()
    try {
      await page.goto(origin + '/servis-ara?tip=car_wash', { waitUntil: 'domcontentloaded' })
      await page.getByRole('heading', { level: 1, name: 'Oto Yıkama Servisleri', exact: true }).waitFor({ timeout: 30000 })
      const first = await firstCards(10000)
      assert.ok(gate.held >= 1, `${label}: the categories request was held`)
      assert.deepEqual(first.ids, expectedIds, `${label}: the first results are the wash catalog ` + JSON.stringify(names(first.ids)))
      const onlyWash = () => assert.deepEqual(searches.slice(searchStart), [{ catalog: 'wash', categoryType: 'car_wash' }], `${label}: one search, the wash catalog alone ` + JSON.stringify(searches.slice(searchStart)))
      onlyWash()
      const namesIn = page.waitForResponse(response => new URL(response.url()).pathname === '/api/categories')
      gate.release()
      await namesIn
      await page.waitForTimeout(500)
      assert.ok(await waitSearchesSettled(searchStart + 1), `${label}: the search finished`)
      onlyWash()
      for (const [what, locator] of [['main category', filter()], ['sub-category', retained()], ['city', city()], ['filter form', page.locator('form:has(select)')], ['sort drop-down', page.locator('select[aria-label="Sıralama"]')], ['filter search heading', page.getByRole('heading', { name: 'Servis Ara', exact: true })], ['page buttons', page.getByRole('button', { name: /^Sayfa \d+$/ })]])
        assert.equal(await locator.count(), 0, `${label}: the wash list has no ${what}`)
      const chips = page.getByRole('group', { name: 'Sıralama', exact: true }).getByRole('button')
      assert.deepEqual(await chips.evaluateAll(all => all.map(el => [el.textContent, el.getAttribute('aria-pressed')])), [['Puan', 'true'], ['Yakınlık', 'false'], ['İndirim', 'false']], `${label}: the sort chips, rating first`)
      const settled = await stableCards()
      assert.deepEqual(settled, expectedIds, `${label}: the settled results are the same ` + JSON.stringify(names(settled)))
      assert.deepEqual((await visibleIds()).sort((a, b) => a - b), expectedIds, `${label}: every one is visible`)
      assert.deepEqual((await ever()).sort((a, b) => a - b), expectedIds, `${label}: nothing of another type was ever mounted ` + JSON.stringify(names(await ever())))
      const links = await page.locator(CARD).evaluateAll(all => all.map(a => a.getAttribute('href')))
      assert.ok(links.every(href => href.endsWith('?tip=car_wash')), `${label}: every card keeps the wash type ` + JSON.stringify(links))
      assert.equal(await submits(), 0, `${label}: nothing was submitted`)
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}-settled.png`) })
      return { type: 'car_wash', subOptions: [], first: { ids: first.ids, atMs: first.at }, settled: { ids: settled }, searches: searches.slice(searchStart) }
    } finally {
      gate.release()
      await page.unroute(gate.matcher)
    }
  }
  // SH: the shared category chosen under a main type and sent with "Ara": the search carries the category with
  // the type and lists only that type's shared business, the 'all' business and the category-typed one; no
  // other type's shared business is ever mounted; the form is submitted exactly once.
  // The wash type has its drop-down on the bare page only. That page is now the nearby wash list (lib/discovery.listView;
  // mobile CarWashHome "Yakındaki Oto Yıkamalar" → nearbyservices): it asks for the nearby catalog by itself and
  // mounts those wash businesses; its filter form opens in the "Filtreler" window and "Ara" there shows the search page.
  const shSelect = async (label, entry, expectedIds, everIds) => {
    const type = entry.type
    const searchStart = searches.length
    const logStart = searchLog.length
    await page.goto(origin + '/servis-ara' + (type === 'car_wash' ? '' : '?tip=' + type), { waitUntil: 'domcontentloaded' })
    const landing = type === 'car_wash' ? new Set() : null
    if (landing) await page.getByRole('button', { name: 'Filtreler', exact: true }).click()
    await filter().waitFor({ timeout: 30000 })
    assert.equal(await filter().inputValue(), type, `${label}: the category filter holds "${type}"`)
    await subFilter().locator('option', { hasText: SH_SHARED.name }).waitFor({ state: 'attached', timeout: 30000 })
    const options = (await subFilter().locator('option').allTextContents()).map(text => text.trim())
    assert.deepEqual(options, ['Alt Kategori', entry.exclusive, SH_SHARED.name], `${label}: the "${type}" drop-down offers the shared category next to the exclusive one ` + JSON.stringify(options))
    if (landing) {
      // The nearby search is issued on mount: wait until it is issued and finished before the mounted cards are read.
      const nearbyIssued = async () => {
        const start = Date.now()
        while (Date.now() - start < 10000) {
          if (searches.slice(searchStart).some(s => s.catalog === 'nearby' && !s.category)) return true
          await page.waitForTimeout(50)
        }
        return false
      }
      assert.ok(await nearbyIssued(), `${label}: the bare page asked the nearby list by itself ` + JSON.stringify(searches.slice(searchStart)))
      assert.ok(await waitSearchesSettled(searches.length), `${label}: the landing's automatic searches finished ` + JSON.stringify(searches.slice(searchStart)))
      // The nearby list is what Strapi answers to filters[categories][id][$eq]=3142 (the mock applies it like Strapi):
      // exactly the fixture's wash businesses of the main category, at least one, as the API's answer and as mounted.
      assert.ok(SH_NEARBY_IDS.length && SH_NEARBY_IDS.includes(entry.only) && SH_NEARBY_IDS.every(id => SH_WASH_IDS.includes(id)), `${label}: the fixture links wash businesses, the exclusive one included, to the main category ${WASH_MAIN_ID} ` + JSON.stringify(names(SH_NEARBY_IDS)))
      const nearby = searchLog.slice(logStart).filter(entry => entry.params.catalog === 'nearby')
      assert.deepEqual(nearby.map(entry => [entry.status, entry.ids]), [[200, SH_NEARBY_IDS]], `${label}: the nearby search answered exactly the wash businesses of the main category ` + JSON.stringify(nearby))
      for (const id of await ever()) landing.add(id)
      // The landing set is what the page mounted by itself: exactly those businesses, never one of another type.
      const mounted = [...landing].sort((a, b) => a - b)
      assert.deepEqual(mounted, SH_NEARBY_IDS, `${label}: the landing list mounted exactly the wash businesses of the main category, nothing of another type ` + JSON.stringify(names(mounted)))
    }
    assert.ok(await waitSearchesSettled(searches.length), `${label}: the automatic searches finished ` + JSON.stringify(searches.slice(searchStart)))
    await subFilter().selectOption(SH_SHARED.name)
    assert.equal(await subFilter().inputValue(), SH_SHARED.name, `${label}: the drop-down holds the shared category`)
    const before = searches.length
    await subFilter().locator('xpath=ancestor::form[1]').locator('button[type=submit]').click()
    assert.ok(await waitSearchesSettled(before + 1), `${label}: "Ara" issued the search ` + JSON.stringify(searches.slice(searchStart)))
    const last = searches[searches.length - 1]
    assert.equal(last.category, SH_SHARED.name, `${label}: the search names the shared category ` + JSON.stringify(last))
    assert.equal(last.categoryType, type, `${label}: the search names the "${type}" type together with the shared category ` + JSON.stringify(last))
    assert.equal(await submits(), 1, `${label}: "Ara" submitted exactly once`)
    const ids = await stableCards()
    assert.deepEqual(ids, expectedIds, `${label}: only the "${type}" businesses carrying the shared category are listed ` + JSON.stringify(names(ids)))
    const everIdsNow = (await ever()).sort((a, b) => a - b)
    // On the bare page the landing's own nearby list (wash businesses) was mounted before the search; nothing else may.
    const everText = `${label}: nothing of another type was ever mounted ` + JSON.stringify(names(everIdsNow))
    if (landing) assert.deepEqual(everIdsNow.filter(id => !landing.has(id) && !expectedIds.includes(id)), [], everText)
    else assert.deepEqual(everIdsNow, everIds, everText)
    await page.screenshot({ path: path.join(out, `industrial-search-${width}-${label}.png`) })
    return { type, request: last, ids, names: names(ids), landing: landing ? names([...landing].sort((a, b) => a - b)) : null, ever: names(everIdsNow), submits: await submits() }
  }
  // NC: the four live null categories under industrial with untyped providers. Phase 1 "first": the mount
  // search carries categoryType=industrial alone and lists exactly the untyped providers, the tow-only control
  // never. Phase 2 "settled": the drop-down offers exactly the four null categories (the page's default for a
  // null type) and the search repeated with their names lists the same providers. Then each category is chosen
  // in the drop-down and sent with "Ara" on the same page: the search carries category + categoryType and
  // lists exactly that category's providers; the control is never mounted; each "Ara" submits once.
  const nullCategories = async () => {
    const expected = NC_INDUSTRIAL_IDS
    const others = ids => ids.filter(id => !expected.includes(id))
    const searchStart = searches.length
    const gate = await holdCategories()
    try {
      await page.goto(origin + '/servis-ara?tip=industrial', { waitUntil: 'domcontentloaded' })
      await filter().waitFor({ timeout: 30000 })
      assert.equal(await filter().inputValue(), 'industrial', 'NC: the category filter initialises "industrial" from tip')
      assert.ok(await waitSearchesIssued(searchStart + 1), 'NC: the page searched by itself')
      const first = await firstCards(5000)
      assert.ok(gate.held >= 1, 'NC: the categories request was held')
      const beforeSearches = searches.slice(searchStart)
      for (const s of beforeSearches) assert.ok(s.categoryType === 'industrial' && !('categories' in s) && !('category' in s), 'NC: first: the search carries categoryType=industrial alone ' + JSON.stringify(beforeSearches))
      assert.deepEqual(first.ids, expected, 'NC: the first results are exactly the untyped providers of the null categories ' + JSON.stringify(names(first.ids)))
      assert.deepEqual(others(await ever()), [], 'NC: the tow-only control was never mounted while the category names were pending ' + JSON.stringify(names(await ever())))
      assert.equal(await submits(), 0, 'NC: nothing was submitted')
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-NC-first.png`) })

      gate.release()
      await subFilter().locator('option', { hasText: NC_NULL[0].name }).waitFor({ state: 'attached', timeout: 30000 })
      const options = (await subFilter().locator('option').allTextContents()).map(text => text.trim())
      assert.deepEqual(options, ['Alt Kategori', ...NC_NULL.map(c => c.name)], 'NC: the industrial drop-down offers exactly the four null categories ' + JSON.stringify(options))
      assert.ok(await waitSearchesSettled(searchStart + beforeSearches.length + 1), 'NC: the search was repeated once the category names arrived ' + JSON.stringify(searches.slice(searchStart)))
      const afterSearches = searches.slice(searchStart + beforeSearches.length)
      const namesOf = s => (s.categories ?? '').split(',')
      assert.ok(afterSearches.some(s => s.categoryType === 'industrial' && NC_NULL.every(c => namesOf(s).includes(c.name)) && !namesOf(s).includes(NC_CONTROL_CATEGORY.name)), 'NC: the repeated search carries the four names with the type, not the tow category ' + JSON.stringify(afterSearches))
      const settled = await stableCards()
      assert.deepEqual(settled, expected, 'NC: the settled results are the same untyped providers ' + JSON.stringify(names(settled)))
      assert.deepEqual(others(await ever()), [], 'NC: the tow-only control was never mounted after the names ' + JSON.stringify(names(await ever())))
      assert.equal(await submits(), 0, 'NC: nothing was submitted before a choice')
      await page.screenshot({ path: path.join(out, `industrial-search-${width}-NC-settled.png`) })

      const chosen = []
      for (const [index, category] of NC_NULL.entries()) {
        await subFilter().selectOption(category.name)
        assert.equal(await subFilter().inputValue(), category.name, `NC: the drop-down holds "${category.name}"`)
        const before = searches.length
        await subFilter().locator('xpath=ancestor::form[1]').locator('button[type=submit]').click()
        assert.ok(await waitSearchesSettled(before + 1), `NC: "Ara" issued the search for "${category.name}" ` + JSON.stringify(searches.slice(searchStart)))
        const last = searches[searches.length - 1]
        assert.equal(last.category, category.name, `NC: the search names "${category.name}" ` + JSON.stringify(last))
        assert.equal(last.categoryType, 'industrial', `NC: the search names industrial together with "${category.name}" ` + JSON.stringify(last))
        assert.equal(await submits(), index + 1, `NC: "Ara" submitted exactly ${index + 1} time(s)`)
        const ids = await stableCards()
        const expectedIds = ncProvidersOf(category)
        assert.deepEqual(ids, expectedIds, `NC: "${category.name}" lists exactly its untyped providers ` + JSON.stringify(names(ids)))
        assert.deepEqual(others(await ever()), [], `NC: the tow-only control was never mounted for "${category.name}" ` + JSON.stringify(names(await ever())))
        await page.screenshot({ path: path.join(out, `industrial-search-${width}-NC-${index + 1}.png`) })
        chosen.push({ name: category.name, request: last, ids, names: names(ids) })
      }
      return {
        filter: await filter().inputValue(),
        subOptions: options.slice(1),
        first: { ids: first.ids, atMs: first.at, searches: beforeSearches },
        settled: { ids: settled, searches: afterSearches },
        chosen,
        searches: searches.slice(searchStart),
      }
    } finally {
      gate.release()
      await page.unroute(gate.matcher)
    }
  }
  const report = {}
  try {
    report.A = await typed('A', 'industrial', INDUSTRIAL, ['Oto Elektrik', 'Mekanik', 'Kaporta', 'Motor Bakım'])

    // ──── B (control): tip=all → the unfiltered list shows every type of business ────
    const searchesBeforeB = searches.length
    await page.goto(origin + '/servis-ara?tip=all', { waitUntil: 'domcontentloaded' })
    await filter().waitFor({ timeout: 30000 })
    assert.equal(await filter().inputValue(), '', 'B: tip=all opens the unfiltered list (blank "Ana Kategori")')
    const all = await firstCards(30000)
    assert.ok(all.ids.length >= 1, 'B: the control list rendered')
    assert.ok(await waitSearchesSettled(searchesBeforeB + 1), 'B: the search finished ' + JSON.stringify(searches.slice(searchesBeforeB)))
    const firstPage = await stableCards()
    assert.equal(firstPage.length, 10)
    await page.getByRole('button', { name: 'Sayfa 2', exact: true }).click()
    await page.locator(CARD).nth(1).waitFor({ state: 'detached' })
    assert.equal(await page.getByRole('button', { name: 'Sayfa 2', exact: true }).getAttribute('aria-current'), 'page', 'B: the second page is the current one')
    assert.equal(await page.getByRole('button', { name: 'Sayfa 1', exact: true }).getAttribute('aria-current'), null, 'B: only one page is current')
    const secondPage = await stableCards()
    assert.equal(secondPage.length, 1)
    const allIds = [...firstPage, ...secondPage].sort((a,b) => a-b)
    assert.deepEqual(allIds, ALL_IDS, 'B: the control lists every business, including the other types ' + JSON.stringify(names(allIds)))
    assert.deepEqual((await ever()).sort((a, b) => a - b), ALL_IDS, 'B: exactly the mixed fixture was mounted')
    assert.equal(await submits(), 0, 'B: nothing was submitted')
    await page.screenshot({ path: path.join(out, `industrial-search-${width}-B-all.png`) })
    report.B = { filter: '', ids: allIds, names: names(allIds), searches: searches.slice(searchesBeforeB) }

    report.C = await typed('C', 'roadside', ROADSIDE, ['Çekici'])

    // ──── E: industrial + explicit "Motor Bakım" sub-category → category and categoryType travel together ────
    report.E1 = await subcategory('E1-dropdown', true)
    report.E2 = await subcategory('E2-deeplink', false)

    // ──── D: tip=roadside with a partial category list ("Yol Yardım" only) ────
    report.D = await typed('D', 'roadside', ROADSIDE, ['Yol Yardım'], PARTIAL_CATEGORIES)

    // ---- F: the homepage entries of a category without a type (Periyodik Bakim): widget link, Hero suggestion ----
    report.F = await homepageCategoryLink('F', 'widget')
    report.FH = await homepageCategoryLink('FH', 'hero')

    // ---- S: the Hero service suggestion for every type -> q only, the suggested business visible first and settled ----
    report.S = await heroServiceSuggestions()

    // ---- L: the Hero district suggestion -> konum only; city+district in the search, no type, nothing outside ----
    report.L = await heroDistrictSuggestions()

    // ---- M: tip=industrial and a category-only link on the multi-city catalog -> no default place, İstanbul included ----
    Object.assign(fixture, L_FIXTURE)
    try {
      report.M = {
        tip: await placelessLink('M-tip', { href: '/servis-ara?tip=industrial', tip: 'industrial', expected: M_INDUSTRIAL_IDS }),
        category: await placelessLink('M-category', { href: '/servis-ara?kategori=Oto%20Elektrik', category: 'Oto Elektrik', expected: M_ELECTRIC_IDS }),
      }
    } finally {
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }

    // ---- I: active Hero insurance card -> /oto-sigorta -> "Tüm Hizmetler" -> the general list; the insurance link kept ----
    report.I = await insuranceEntry()

    // ---- N: live mixed untyped providers (null category_type catalog) -> industrial lists 2, 5, 6 and leaves the tow category out of its drop-down; roadside lists 5, 6, 7, offers the tow category and "Ara" searches it ----
    Object.assign(fixture, N_FIXTURE)
    try {
      report.N = {
        industrial: await typed('N-industrial', 'industrial', N_MIXED, ['Motor Onarımı', 'Periyodik Bakım'], N_CATEGORIES),
        roadside: await typed('N-roadside', 'roadside', [...N_MIXED.slice(1), N_TOW], [N_TOW_CATEGORY.name], N_CATEGORIES),
        motor: await nDeepLink('N-motor', N_MOTOR.name),
        periyodik: await nDeepLink('N-periyodik', N_PERIODIC.name),
      }
      assert.ok(report.N.roadside.subOptions.includes(N_TOW_CATEGORY.name), 'N: the roadside drop-down offers "' + N_TOW_CATEGORY.name + '" although its category_type is null ' + JSON.stringify(report.N.roadside.subOptions))
      assert.ok(!report.N.industrial.subOptions.includes(N_TOW_CATEGORY.name), 'N: the industrial drop-down leaves out "' + N_TOW_CATEGORY.name + '" ' + JSON.stringify(report.N.industrial.subOptions))
      report.N.selected = await nSelect('N-select', 'roadside', N_TOW_CATEGORY.name, N_ROADSIDE_IDS)
    } finally {
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }

    // ---- SH: shared rows -> the 'all' category in every drop-down and the 'all' business under every type; choosing the shared category keeps the type ----
    Object.assign(fixture, SH_FIXTURE)
    // Keep HTTP caching off when moving from the previous catalog to the shared one.
    const freshSharedCatalog = route => route.continue()
    await page.route('**/api/categories', freshSharedCatalog)
    try {
      report.SH = {
        types: [],
        selected: [],
      }
      for (const entry of SH_TYPES) report.SH.types.push(entry.type === 'car_wash' ? await shWash('SH-car_wash', entry) : await shType('SH-' + entry.type, entry, shIds(entry)))
      for (const type of ['industrial', 'roadside', 'car_wash']) {
        const entry = SH_TYPES.find(t => t.type === type)
        report.SH.selected.push(await shSelect('SH-select-' + type, entry, shChosenIds(entry), type === 'car_wash' ? shChosenIds(entry) : shIds(entry)))
      }
    } finally {
      await page.unroute('**/api/categories', freshSharedCatalog)
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }

    // ---- NC: the four live null categories under industrial with untyped providers -> first/settled list, drop-down, and each chosen + "Ara" ----
    Object.assign(fixture, NC_FIXTURE)
    // Keep HTTP caching off when moving from the shared catalog to the null-category one.
    const freshNullCatalog = route => route.continue()
    await page.route('**/api/categories', freshNullCatalog)
    try {
      report.NC = await nullCategories()
    } finally {
      await page.unroute('**/api/categories', freshNullCatalog)
      Object.assign(fixture, { categories: CATEGORIES, services: SERVICES })
    }

    assert.deepEqual(errors, [], 'page errors')
    assert.deepEqual(serverErrors, [], 'no 5xx')
    fs.writeFileSync(path.join(out, `industrial-search-${width}.json`), JSON.stringify({ width, ...report, searchLog, consoleErrors: consoleErrors.length, consoleMessages: [...new Set(consoleErrors)].slice(0, 12) }, null, 2))
    const { A, B, C, D, E1, E2, F, FH } = report
    const fType = [...new Set(F.searches.map(s => s.categoryType ?? 'none'))].join('/')
    const fhType = [...new Set(FH.searches.map(s => s.categoryType ?? 'none'))].join('/')
    const how = r => (r.request.categoryType ? 'category+categoryType' : 'category only')
    console.log(width, 'PASS industrial search: A(industrial before-names ' + A.beforeNames.ids.length + ' after-names ' + A.afterNames.ids.length + ' ever ' + A.afterNames.ever.length + ' of ' + INDUSTRIAL_IDS.length + ') B(' + B.ids.length + ' of ' + ALL_IDS.length + ') C(roadside before-names ' + C.beforeNames.ids.length + ' after-names ' + C.afterNames.ids.length + ') E1(' + how(E1) + ' → ' + E1.ids.join() + ') E2(' + how(E2) + ' → ' + E2.ids.join() + ') D(partial roadside before-names ' + D.beforeNames.ids.length + ' after-names ' + D.afterNames.ids.length + ' sub-options ' + D.subOptions.join() + ') | searches ' + searches.length + ' | 5xx:', serverErrors.length, '| console errors:', consoleErrors.length)
    console.log(width, 'F: homepage category link -> first ' + F.first.ids.join() + ' settled ' + F.settled.ids.join() + ' of ' + idsOf(F_PROVIDERS).length + ' | categoryType ' + fType + ' | filter ' + JSON.stringify(F.filter) + ' | sub-options ' + JSON.stringify(F.subOptions) + ' | link ' + F.entry)
    console.log(width, 'FH: Hero suggestion -> first ' + FH.first.ids.join() + ' settled ' + FH.settled.ids.join() + ' of ' + idsOf(F_PROVIDERS).length + ' | categoryType ' + fhType + ' | filter ' + JSON.stringify(FH.filter) + ' | sub-options ' + JSON.stringify(FH.subOptions) + ' | landed ' + FH.landed)
    const sVisible = key => report.S.filter(r => r[key].includes(r.id)).length
    console.log(width, 'S: Hero service suggestions ' + report.S.length + ' [' + report.S.map(r => r.id + (r.outside ? '*' : '')).join(',') + '; * outside the default place] | categoryType seen ' + report.S.filter(r => r.searches.some(s => 'categoryType' in s)).length + ' | first visible ' + sVisible('first') + ' | settled visible ' + sVisible('visible') + ' | searches ' + searches.length)
    console.log(width, 'L: Hero location suggestions ' + report.L.length + ' [' + report.L.map(r => r.label + ' (' + r.kind + (r.via === 'link' ? ', link' : ', Hero "' + r.typed + '" -> ' + r.offered.length + ' offered') + ') -> ' + r.searches.map(s => [s.city, s.district].filter(Boolean).join('/') || 'no place').join(';')).join(' | ') + '] | categoryType seen ' + report.L.filter(r => r.searches.some(s => 'categoryType' in s)).length + ' | outside listed ' + report.L.filter(r => r.outside.length).length + ' | leaked ' + report.L.filter(r => r.leaked.length).length + ' | pages ' + report.L.map(r => r.first.length + '+' + r.second.length + '/' + r.ever.length).join(',') + ' | filter ' + report.L.map(r => JSON.stringify(r.filter)).join(','))
    console.log(width, 'M: links without a place on the multi-city catalog -> tip=industrial first ' + report.M.tip.first.ids.join() + ' settled ' + report.M.tip.settled.ids.join() + ' of ' + M_INDUSTRIAL_IDS.length + ' (filter ' + JSON.stringify(report.M.tip.filter) + ', city ' + JSON.stringify(report.M.tip.city) + ') | kategori=Oto Elektrik first ' + report.M.category.first.ids.join() + ' settled ' + report.M.category.settled.ids.join() + ' of ' + M_ELECTRIC_IDS.length + ' (filter ' + JSON.stringify(report.M.category.filter) + ', city ' + JSON.stringify(report.M.category.city) + ') | İstanbul ' + report.M.tip.istanbul.join(',') + ' / ' + report.M.category.istanbul.join(',') + ' | searches ' + searches.length)
    console.log(width, 'I: Hero "Oto Sigorta" card -> ' + report.I.landed + ' -> ' + report.I.all.landed + ' first ' + report.I.all.first.ids.join() + ' settled ' + report.I.all.settled.join() + ' second ' + report.I.all.second.join() + ' of ' + L_IDS.length + ' (filter ' + JSON.stringify(report.I.all.filter) + ', city ' + JSON.stringify(report.I.all.city) + ', types ' + [...new Set(report.I.all.first.types)].join('/') + ') | İstanbul ' + report.I.all.istanbul.join(',') + ' | insurance link -> ' + report.I.insurance.settled.ever.join(',') + ' | searches ' + searches.length)
    console.log(width, 'N: mixed untyped providers (null category_type catalog) -> industrial first ' + report.N.industrial.beforeNames.ids.join() + ' after-names ' + report.N.industrial.afterNames.ids.join() + ' drop-down ' + report.N.industrial.subOptions.join() + ' | roadside first ' + report.N.roadside.beforeNames.ids.join() + ' after-names ' + report.N.roadside.afterNames.ids.join() + ' drop-down ' + report.N.roadside.subOptions.join() + ' | deep links ' + N_MOTOR.name + ' -> ' + report.N.motor.ids.join() + ', ' + N_PERIODIC.name + ' -> ' + report.N.periyodik.ids.join() + ' | "' + N_TOW_CATEGORY.name + '" chosen under roadside + Ara -> ' + report.N.selected.ids.join() + ' (options ' + JSON.stringify(report.N.selected.options) + ', submits ' + report.N.selected.submits + ') | expected industrial ' + N_INDUSTRIAL_IDS.join() + ', roadside ' + N_ROADSIDE_IDS.join() + ' | searches ' + searches.length)
    console.log(width, 'SH: shared rows -> ' + report.SH.types.map(r => r.type + ' drop-down ' + JSON.stringify(r.subOptions) + ' first ' + r.first.ids.join() + ' settled ' + r.settled.ids.join()).join(' | ') + ' | shared category chosen under ' + report.SH.selected.map(r => r.type + ' -> ' + r.ids.join()).join(', ') + ' | searches ' + searches.length)
    console.log(width, 'NC: null categories under industrial with untyped providers -> first ' + report.NC.first.ids.join() + ' settled ' + report.NC.settled.ids.join() + ' drop-down ' + JSON.stringify(report.NC.subOptions) + ' | chosen + Ara ' + report.NC.chosen.map(c => c.name + ' -> ' + c.ids.join()).join(' | ') + ' | searches ' + searches.length)
  } catch (error) {
    fs.writeFileSync(path.join(out, `industrial-search-${width}-FAIL.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('industrial-search', width, { url: page.url(), cards: await cards().catch(() => null), ever: await ever().catch(() => null), searches, searchLog })
    throw error
  } finally {
    await context.close()
  }
}

if (require.main === module) {
  ;(async () => {
    const http = require('node:http')
    const { chromium } = require('playwright')
    const { GUEST } = require('./_guest-session.cjs')
    const listen = server =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
      })
    const mock = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://localhost')
      const { pathname } = url
      const reply = (data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      // Fixture Strapi: mixed businesses, their categories (fixture.categories), a tiny brand catalog; everything
      // else empty.
      // The panel's one guest session on the first click of a guest (lib/mobil.ts ensureGuest); answered like wash-entry.browser.cjs.
      if (pathname === '/api/guest-auth/login') return reply(GUEST)
      // A relation filter is applied as Strapi does: filters[categories][id][$eq]=<id> keeps the businesses carrying
      // that category (the nearby wash list asks for 3142); a request without it still gets every row.
      const categoryFilter = url.searchParams.get('filters[categories][id][$eq]')
      if (pathname === '/api/services') return reply({ data: categoryFilter === null ? fixture.services : fixture.services.filter(service => (service.attributes.categories?.data ?? []).some(c => String(c.id) === categoryFilter)) })
      // The backend lists explicit wash businesses only (service.js findCarWashServices, service_type car_wash).
      if (pathname === '/api/services/car-wash') return reply({ data: fixture.services.filter(service => service.attributes.service_type === 'car_wash') })
      if (pathname === '/api/categories') return reply({ data: fixture.categories.map(c => ({ id: c.id, attributes: { name: c.name, category_type: c.type, services: { data: (c.services ?? []).map(id => ({ id })) } } })) })
      if (pathname === '/api/arac-dataveri/unique-brands') return reply({ data: ['FORD', 'TOYOTA'] })
      if (pathname === '/api/remote-configs') return reply({ data: [{ id: 1, attributes: { feature_flags: fixture.flags } }] })
      // The shared flag read of the pages (components/ServiceMode useServiceMode -> api/mobil route.ts:152-165):
      // the enabled modes, or 503 when the row carries no flags (a config outage, wash only).
      if (pathname === '/api/mobil' && url.searchParams.get('path') === 'service-flags') {
        const types = fixture.flags?.service_types
        const modes = ['car_wash', 'industrial', 'roadside', 'car_rental', 'insurance', 'all']
        if (!types) return reply({ disabled: modes.filter(key => key !== 'car_wash') }, 503)
        return reply({ disabled: modes.filter(key => types[key]?.enabled !== true) })
      }
      const emptyPage = { data: [], meta: { pagination: { page: 1, pageCount: 1, total: 0 } } }
      if (['/api/favorites', '/api/appointments', '/api/home-page-sliders', '/api/wash-home-campaigns/grouped', '/api/service-discounts/active', '/api/ratings', '/api/notifications'].includes(pathname)) return reply(emptyPage)
      if (pathname === '/api/bolge-bekleme/durum') return reply({ goster: false })
      if (pathname === '/api/arac-dataveris') return reply({ data: [] })
      if (pathname === '/api/users/me') return reply({ message: 'Unauthorized' }, 401)
      if (pathname === '/api/notifications/preferences') return reply({ data: { masterEnabled: true, categorySettings: {} } })
      if (pathname === '/api/wallets/me') return reply({ data: { balance: 0 } })
      return reply({})
    })
    process.env.STRAPI_API_URL = await listen(mock) + '/api'
    process.env.NODE_ENV = 'production'
    const app = require('next')({ dev: false, hostname: '127.0.0.1' })
    const server = http.createServer(app.getRequestHandler())
    let browser
    try {
      await app.prepare()
      const origin = await listen(server)
      browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
      for (const width of process.env.PROBE_WIDTH ? [Number(process.env.PROBE_WIDTH)] : [390, 1366]) await module.exports(browser, origin, width)
    } finally {
      if (browser) await browser.close()
      server.close()
      server.closeAllConnections()
      mock.close()
      mock.closeAllConnections()
      await app.close().catch(() => {})
    }
  })().then(
    () => process.exit(0),
    error => {
      console.error(error)
      process.exit(1)
    },
  )
}
