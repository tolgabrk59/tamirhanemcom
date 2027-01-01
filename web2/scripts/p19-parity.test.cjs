// P19 (2026-12-25): the real differences the 390/820/1366 width measurement found, fixed against the mobile
// source (app/(screens)/CarWashAppointment.tsx:8013-8015, app/(tabs)/CarWashMyAppointments.tsx:8021-8023,
// app/(screens)/service-detail.tsx:934). Run: node --test scripts/p19-parity.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { appPath, srcFile } = require('./_paths.cjs')

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

test('P19-1 /randevu: the mobile header "Oto Yıkama Randevusu" + "Adım N/M" from the visible steps; the other types keep "Randevu Al" in the same short pattern', () => {
  const page = read(appPath('randevu/page.tsx'))
  // The tall hero (display title + sentence) is gone; the panel page carries the title like every other panel page.
  assert.ok(!page.includes('Randevu <span className="text-gold">Al</span>'), 'no display title')
  assert.ok(!page.includes('Aracın için en uygun servise hızlıca randevu oluştur.'), 'no sentence under the title')
  // Phone parity: the className grows with the price summary (the summary lines the page edges below lg); title and subtitle are the same.
  const header = '<PanelPage variant="split" aside={priceSummary} className={\'overflow-x-clip pb-28\' + (priceSummary ? \' max-lg:-mx-4 max-lg:px-4 md:max-lg:-mx-6 md:max-lg:px-6\' : \'\')} title={wash ? \'Oto Yıkama Randevusu\' : \'Randevu Al\'} subtitle={index < 0 ? \'\' : `Adım ${index + 1}/${visibleSteps.length}`}>'
  assert.ok(page.includes(header), 'the panel page carries the mobile title and "Adım N/M"')
  // A step the entry hides (index -1, e.g. the provider step of a fixed entry) is not "Adım 1/N": the subline stays empty.
  assert.ok(!page.includes('Math.max(index, 0)'), 'no "Adım 1/N" for a hidden step')
  // The telafi and campaign headings are not part of this change.
  assert.ok(page.includes('<h1 className="text-xl font-bold">Telafi randevusu</h1>'), 'telafi heading kept')
  assert.ok(page.includes('<h1 className="text-xl font-bold">Kampanyalı randevu</h1>'), 'campaign heading kept')
  // The step bar stays as it was (number + label in one button; booking-steps.browser.cjs reads it); B1 only put the
  // mobile 3 px progress bar above it and made the margin shorter (booking-ui-parity.test.cjs).
  assert.ok(page.includes('<nav aria-label="Randevu adımları" className="mb-4">'), 'step bar kept')
  assert.ok(!page.includes('AnimatedSection'), 'the hero wrapper is no longer imported')
})

test('P19-2 /randevu: yellow text on the light card is readable now, and so are the pending step numbers', () => {
  const page = read(appPath('randevu/page.tsx'))
  for (const old of [
    // Selected saved vehicle: name, car icon and check.
    "selectedVehicleId === String(v.id) ? 'text-brand-500' : 'text-th-fg-sub'",
    "selectedVehicleId === String(v.id) ? 'text-brand-500' : 'text-th-fg'",
    "<Check className=\"w-4 h-4 text-brand-500 shrink-0\" />",
    // "Yeni araç ekle" selected.
    "selectedVehicleId === 'new' ? 'text-brand-500' : 'text-th-fg-sub'",
    // Body type selected, category chip, summary heading, rating in the summary.
    "'bg-brand-500/10 border-brand-500 text-brand-500 shadow-glow-sm'",
    "rounded-lg bg-brand-500/10 border border-brand-500/30 text-brand-500 text-xs font-medium",
    'text-sm font-display font-semibold text-brand-500 mb-4',
    '<span className="text-brand-500 text-xs flex items-center gap-0.5">',
  ]) assert.ok(!page.includes(old), old)
  const readable = 'text-amber-900 dark:text-brand-500'
  // Three were already there (price lines, selected business); the ten above join them. B5's service cards (name,
  // check and plus of the chosen card) add three more of the same class (booking-ui-parity.test.cjs).
  assert.equal(page.split(readable).length, 17, 'every readable gold text of the page uses the one class')
  // Step bar: current and past numbers are ink on yellow; pending numbers keep their colour on a faint overlay (no disabled opacity).
  assert.ok(page.includes("position <= index ? 'bg-mobile-brand-light text-mobile-ink' : 'bg-th-overlay/10 text-th-fg'"), 'step number colours')
  assert.ok(page.includes('className="flex min-w-0 flex-1 flex-col items-center gap-2 text-[11px] font-semibold disabled:cursor-default md:text-sm">'), 'step button keeps its text colour when disabled')
  assert.ok(!page.includes('disabled:opacity-60 md:text-sm'))
})

// WCAG 2.x relative luminance and contrast ratio of two sRGB colours, and an alpha blend over a background.
const hex = colour => colour.replace('#', '').match(/../g).map(part => parseInt(part, 16))
const luminance = colour => {
  const [r, g, b] = hex(colour).map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (first, second) => {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}
const blend = (foreground, background, alpha) => '#' + hex(foreground).map((value, i) => Math.round(value * alpha + hex(background)[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')

test('P19-2 measured contrast: the panel-light values before (under 4.5:1) and after (4.5:1 or more)', () => {
  // Panel light: --brand-500 = #FFC507, --th-fg = #5A5A5A, card = white (globals.css .light [data-panel], .light --glass-bg).
  const card = blend('#FBC300', '#FFFFFF', 0.1) // bg-brand-500/10 on the white card
  assert.equal(card, '#fff9e6')
  assert.ok(contrast('#FFC507', card) < 1.6, 'before: selected vehicle name, brand-500 on the tinted card')
  assert.ok(contrast('#FFC507', '#FFFFFF') < 1.7, 'before: "Randevu Özeti" and the rating, brand-500 on white')
  assert.ok(contrast('#5A5A5A', '#FFC507') < 4.5, 'before: step number #5A5A5A on yellow')
  const pendingBefore = blend('#5A5A5A', '#FFFFFF', 0.6) // disabled:opacity-60
  assert.equal(pendingBefore, '#9c9c9c')
  assert.ok(contrast(pendingBefore, '#FFFFFF') < 3, 'before: pending step number and label at 60% opacity')
  assert.ok(contrast('#78350F', card) >= 4.5, 'after: amber-900 on the tinted card')
  assert.ok(contrast('#78350F', '#FFFFFF') >= 4.5, 'after: amber-900 on white')
  assert.ok(contrast('#78350F', blend('#000000', '#FFFFFF', 0.03)) >= 4.5, 'after: amber-900 on the summary box (bg-th-overlay/[0.03])')
  assert.ok(contrast('#5A5A5A', '#FFD32E') >= 4.5, 'after: step number ink on yellow')
  assert.ok(contrast('#5A5A5A', blend('#000000', '#FFFFFF', 0.1)) >= 4.5, 'after: pending number, th-fg on bg-th-overlay/10')
  assert.ok(contrast('#5A5A5A', '#FFFFFF') >= 4.5, 'after: pending label, th-fg on white')
  // "Geri" (btn-ghost): the component class colours its text with var(--brand) (#FFC507), 1,59:1 on the white card (measured);
  // in the light panel the text takes th-fg, the yellow outline stays.
  const css = read(srcFile('src/app/globals.css'))
  assert.ok(css.includes('.light [data-panel] .btn-ghost {\n    color: rgb(var(--th-fg));\n  }'), 'the panel ghost button reads in ink')
  assert.ok(contrast('#FFC507', '#FFFFFF') < 1.7, 'before: "Geri" btn-ghost, brand on white')
  assert.ok(contrast('#5A5A5A', '#FFFFFF') >= 4.5, 'after: "Geri" btn-ghost, th-fg on white')
})

test('P19-3 /profilim/randevular: customer "Randevularım" / "Oto Yıkama" as on mobile (whatever the stored type), owner unchanged, tab label unchanged', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  // Mobile CarWashMyAppointments.tsx:8023 is unconditional: the customer line is "Oto Yıkama" whatever the stored type
  // (a customer without a stored choice used to read "Randevularınızı buradan yönetin").
  assert.ok(list.includes("<AccountPage title={owner ? 'Randevular' : 'Randevularım'} subtitle={owner ? 'İşletmenizin randevuları' : 'Oto Yıkama'}"), 'customer and owner titles')
  assert.ok(!list.includes('useStoredServiceType'), 'the list no longer reads the stored business type (its only use was the subline)')
  assert.ok(!list.includes('Randevularınızı buradan yönetin'), 'the old customer subline is gone')
  for (const line of read(srcFile('src/lib/panelTabs.ts')).split('\n').filter(line => line.includes("id: 'appointments'"))) assert.match(line, /title: 'Randevular'/)
})

test('P19-4 /servis-ara/[id]: panel header "Servis Detayı" / "Hizmet bilgileri ve randevu"; the business name stays visible as an h2, one h1', () => {
  const page = read(appPath('servis-ara/[id]/page.tsx'))
  // 2026-12-28 phone view (mobile service-detail.tsx): the cover starts under the header on the phone (pt-0, the md/lg
  // padding as before; bar-flush: below lg the cover meets the bar with no gap) and the name is one line of 26px there;
  // the panel header and the h2 keep their places.
  assert.ok(page.includes('<PanelPage variant="split" title="Servis Detayı" subtitle="Hizmet bilgileri ve randevu" className="pt-0 md:pt-6 bar-flush">'), 'panel header')
  assert.ok(page.includes('<h2 className="font-display text-2xl font-extrabold break-words md:text-3xl max-lg:truncate max-lg:text-[26px] max-lg:tracking-tight">{attrs.name}</h2>'), 'the business name is an h2')
  assert.equal((page.match(/<h1/g) || []).length, 1, 'only the error state draws its own h1')
})

test('P19-6 panel cards: no hover lift in [data-panel]; the public site keeps it', () => {
  // Measured on /randevu at 1366 (glass-hover.browser.cjs): a pointer resting 1 px above the step card's bottom edge
  // made the card rise 2 px from under it, fall back and rise again (top 202/204, hover true/false, for as long as the
  // pointer stayed); the discounts probe's "Devam Et" click timed out on it. childList mutations: 0 (not a remount).
  const css = read(srcFile('src/app/globals.css'))
  const lift = css.indexOf('.glass-card:hover { transform: translateY(-2px); }')
  assert.ok(lift > 0, 'the public lift stays as it was')
  const panel = css.indexOf('[data-panel] .glass-card:hover { transform: none; }')
  assert.ok(panel > lift, 'the panel rule follows the lift: same (unlayered) layer, higher specificity')
  // Big containers only: the buttons keep their 1–2 px lift (.btn-gold, .btn-ghost), no other card class lifts.
  const lifting = css.split('\n').filter(line => /^\s*transform: translateY\(-[\d.]+px\);?\s*$/.test(line) || /:hover[^{]*\{[^}]*translateY\(-/.test(line))
  assert.ok(lifting.length >= 3 && lifting.length <= 4, 'hover lifts: btn-gold x2, btn-ghost, glass-card (' + lifting.length + ')')
  // The probe is part of the whole package.
  assert.match(read(srcFile('scripts/run-probes.sh')), /^  echo "\$main glass-hover glass-hover"$/m)
})

test('P19-7 PanelPage subtitle reads like the AccountPage one: text-th-fg-sub, 4.5:1 or more in light and dark', () => {
  // Measured on /randevu "Adım 1/5" (p19-contrast, panel light): text-th-fg-muted = 156,163,175 on 250,251,252 → 2.45:1.
  const panel = read(srcFile('src/components/panel/PanelPage.tsx'))
  const account = read(srcFile('src/components/account/AccountPage.tsx'))
  const subtitle = 'text-sm lg:text-base text-th-fg-sub'
  // AccountPage keeps "!" on its run: the [data-account-panel] p rule of globals.css must stay under it.
  const accountSubtitle = 'text-sm lg:!text-base !text-th-fg-sub'
  assert.match(account, /\{subtitle && <p className=\{cn\('text-sm lg:!text-base !text-th-fg-sub', PHONE_SUB, 'max-lg:!text-\[#5A5A5A\]'\)\}>\{subtitle\}<\/p>\}/, 'AccountPage is the reference')
  assert.match(panel, /\{subtitle && <p className=\{cn\('text-sm lg:text-base text-th-fg-sub', titled && cn\(PHONE_SUB, PHONE_TITLE\)\)\}>\{subtitle\}<\/p>\}/, 'the PanelPage subtitle takes th-fg-sub; lg:text-base is the desktop step')
  const bar = read(srcFile('src/components/panel/phoneBar.ts'))
  assert.match(bar, /export const PHONE_TITLE = 'max-lg:text-\[#5A5A5A\]'/, 'the phone bar colour')
  assert.match(bar, /export const PHONE_SUB = '[^']*max-lg:line-clamp-2[^']*'/, 'on the bar the subtitle takes two lines: it is not cut with dots')
  assert.ok(panel.includes(subtitle), 'the class run starts the same in both')
  assert.ok(account.includes("cn('" + accountSubtitle + "', PHONE_SUB"), 'AccountPage: the run starts the p, the phone colour follows')
  // 2027-01-01: the phone bar is one flat brand yellow (the gradient went). #5A5A5A on #FBC300 measures 4.24:1: AA for large text
  // and UI parts, under AA for small text (the light end of the old gradient gave 4.79). The user fixed both colours, so the pair is pinned.
  assert.ok(contrast('#5A5A5A', '#FBC300') >= 3, 'phone bar: #5A5A5A on the flat #FBC300 keeps AA for large text and UI parts (4.24:1)')
  assert.ok(!panel.includes('text-th-fg-muted'), 'no muted subtitle left in PanelPage')
  // globals.css: panel light --th-fg-sub 107 114 128 on --th-bg 250 251 252; dark --th-fg-sub 148 163 184 on --th-bg 10 10 18.
  assert.ok(contrast('#6B7280', '#FAFBFC') >= 4.5, 'panel light: th-fg-sub on the page background')
  assert.ok(contrast('#94A3B8', '#0A0A12') >= 4.5, 'dark: th-fg-sub on the page background')
  assert.ok(contrast('#9CA3AF', '#FAFBFC') < 3, 'before: th-fg-muted on the panel light page background')
})

test('P19-8 /servis-ara/[id]: the favorite notice names the service as on mobile (service-detail.tsx:625/650); the API reply stays the fallback', () => {
  const page = read(appPath('servis-ara/[id]/page.tsx'))
  assert.ok(page.includes("const favoriteName = String((service?.attributes ?? service)?.name ?? '').trim()"), 'the name comes from the loaded service')
  assert.ok(page.includes('favoriteNotice(!favoriteName || data.alreadyExists ? data.message'), 'an unknown name or "Zaten favorilerde" keeps the API text')
  assert.ok(page.includes(": removeId ? favoriteName + ' favorilerden kaldırıldı' : favoriteName + ' favorilerinize eklendi 🎉')"), 'added / removed as on mobile')
  assert.ok(!page.includes('favoriteNotice(data.message)'), 'no nameless notice while the service is known')
})

test('P19-9 /profilim/randevular: the first customer date reads "Tercih" as on mobile DateSelectionModal.tsx:160 (the others stay "Alternatif N"); the expired delay sentence is drawn in capitals as buyukHarf (CarWashMyAppointments.tsx:4687)', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  assert.ok(list.includes("{i ? 'Alternatif '+i : 'Tercih'} · {slotLabel(slot)}"), 'DateChoices label')
  assert.ok(!list.includes("'Müşterinin tercihi'}"), 'the old first label is gone')
  assert.ok(list.includes('? <span className="uppercase">{delayLabel}</span>'), 'the delay sentence keeps its text and is drawn in capitals')
  assert.ok(list.includes(": owner ? a.delay + ' dk gecikme bildirildi' : a.delay + ' dakika gecikeceğinizi belirttiniz.'}</p>"), 'the attendance sentence (mobile 4665-4667, no buyukHarf) stays as it was')
})

test('P19-10 /profilim/randevular: the delay box of the mobile customer card (CarWashMyAppointments.tsx 4675-4708): "Gecikme bildiriminiz aktif" with the countdown while the reported delay runs, then the two titles of the list label, each with its mobile note; the title in capitals', () => {
  const rules = read(srcFile('src/lib/appointmentRules.ts'))
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  // 4687-4691: the three titles; 4703-4707: the note under each.
  const titles = ['Gecikme bildiriminiz aktif', 'Gecikme süreniz doldu', 'Ek süreniz doldu']
  const notes = [
    'Bildirdiğiniz gecikme süresi başladı. Bu süre dolmadan servise ulaşmanız bekleniyor.',
    'Bildirdiğiniz gecikme süreniz doldu. Platformun size tanıdığı ek 15 dakikalık süre başladı. Bu süre sonunda serviste olmazsanız servisin randevuyu iptal etme yetkisi açılacaktır.',
    'Şu an tanınan ek süre içindesiniz. Bu süre içinde servise ulaşmazsanız servis iptal hakkını kullanabilir.',
  ]
  for (const title of titles) assert.ok(rules.includes("title: '" + title + "'"), 'title from appointmentRules: ' + title)
  for (const note of notes) assert.ok(rules.includes("note: '" + note + "'"), 'note from appointmentRules: ' + note)
  // The thresholds are those of the list (carwashStatusHelpers.ts 226-255: the start or the report, + delay, + 15 min grace).
  assert.ok(rules.includes('const { minutes, noShow, delayEnd } = visitTiming(row, now)'), 'delayNotice reads visitTiming')
  assert.ok(rules.includes('return { minutes, noShow, delayEnd, delayLabel, approaching:'), 'visitTiming exposes delayEnd')
  // The customer card draws it with the box of CustomerStatusBox and the page clock; the badge counts in seconds
  // (AppointmentCountdowns.tsx 436-460, 555-575) while the list clock wakes every second (nextVisitChange): no new timer.
  assert.ok(list.includes("if (a.status === 'Onaylandı' && status === 'Gecikmeli') {"), 'the box hangs on the "Gecikmeli" status of the card')
  assert.ok(list.includes('const delay = delayNotice(a, now)'), 'the notice comes from appointmentRules with the page clock')
  assert.ok(list.includes('if (delay) return box(delay.title, delay.note, delayRemainingLabel(delay.remaining))'), 'title, note and the seconds badge in the card box')
  assert.ok(rules.includes('export function delayRemainingLabel(ms: number) {'), 'the "MM:SS" badge of the delay box')
  assert.ok(rules.includes('if (seconds && row.delay && !row.delivered && start <= now && now < noShow) include(Math.floor(now / 1000) * 1000 + 1000)'), 'nextVisitChange: the next whole second while the box counts')
  assert.ok(list.includes('const next = nextVisitChange(rows, current, !document.hidden)'), 'the seconds step runs on a visible page only')
  // The title reads in capitals, in the status tone of the card (TON_YAZI) and bolder on the phone.
  assert.ok(list.includes("<strong className={'block font-semibold uppercase max-lg:font-extrabold ' + TON_YAZI}>{title}</strong>"), 'the title reads in capitals (buyukHarf, trText.ts 5-6)')
  assert.ok(list.includes('{!owner && !pastView && <CustomerStatusBox a={a} status={String(displayStatus)} hasIssue={hasIssue} now={now} reveal={setRevealId} />}'), 'the box stays out of the business card and the history page')
  assert.equal((list.match(/setInterval\(/g) || []).length, 3, 'no new timer for the box: the setInterval calls of the file stay at three')
  // The live list no longer repeats the expired title as a line under the box; the history page, which has no box, keeps it.
  assert.ok(list.includes('{!owner && pastView && approved && !a.delivered && delayLabel ? <span className="uppercase">{delayLabel}</span>'), 'the expired title is a line on the history page only')
  assert.ok(!list.includes('{!owner && approved && !a.delivered && delayLabel ? <span'), 'not twice in the live list')
})

test('P19-11 /servis-ara/[id]: a favorite failure without a message reads "Favori işlemi başarısız oldu" as on mobile (service-detail.tsx:655)', () => {
  const page = read(appPath('servis-ara/[id]/page.tsx'))
  assert.ok(page.includes("favoriteNotice(err instanceof Error ? err.message : 'Favori işlemi başarısız oldu')"), 'the fallback is the mobile sentence')
  assert.ok(!page.includes('Favori işlemi tamamlanamadı.'), 'the old wording is gone from the page')
})

test('P19-12 /profilim/randevular: the "+N dk" of the mobile customer card (CarWashMyAppointments.tsx 3561-3562) follows the time of the date line (4153-4188) in the three statuses, on the customer card of the live list only; the "Yaklaşıyor" box keeps its own (4551-4564), the delay box has none (4675-4709)', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  // 3561: !isServiceOwner (the customer card only) && the status is one of the three && a delay was reported; the history page has no such line.
  assert.ok(list.includes("const dateDelayTag = !owner && !pastView && a.delay > 0 && ['Yaklaşıyor', 'Gecikmeli', 'İşlem Bekliyor'].includes(displayStatus) ? `+${a.delay} dk` : ''"), 'the condition and the "+N dk" text of 3562')
  assert.ok(list.includes('{a.timeSlot}{dateDelayTag && <> <strong>{dateDelayTag}</strong></>}'), 'the tag follows the time of the date line (4176-4188)')
  assert.ok(list.includes("const delayTag = a.delay > 0 ? `+${a.delay} dk` : ''"), 'the tag of the "Yaklaşıyor" box needs the report alone (4551)')
  assert.ok(list.includes('const withDelay = (time: string) => [time, delayTag].filter(Boolean).join(\' \')'), 'the tag follows the countdown of the "Yaklaşıyor" box')
  assert.ok(list.includes('    withDelay(left))'), 'the "Yaklaşıyor" box keeps its line')
  assert.ok(list.includes('if (delay) return box(delay.title, delay.note, delayRemainingLabel(delay.remaining))'), 'the delay box has the tag no longer: its badge alone, as on mobile')
  assert.ok(!list.includes("left + (a.delay > 0 ? ` +${a.delay} dk` : '')"), 'the old "Yaklaşıyor"-only expression is gone')
})

test('P19-13 favoriteApi: the default failure of the favorite routes reads "Favori işlemi başarısız oldu" as on mobile (service-detail.tsx:655)', () => {
  const api = read(srcFile('src/lib/favoriteApi'))
  assert.ok(api.includes("export const favoriteFailure = (status: number, error = 'Favori işlemi başarısız oldu') =>"), 'the default is the mobile sentence')
  assert.ok(!api.includes('Favori işlemi tamamlanamadı.'), 'the old wording is gone from the library')
  // The callers that rely on the default: the delete (favoriteApi) and the toggle (api/favorites/route.ts 26, 29, 32).
  const route = read(appPath('api/favorites/route'))
  for (const call of ['favoriteFailure(response.status)', 'favoriteFailure(502)']) {
    assert.ok(api.includes(call) && route.includes(call), 'a default call stays: ' + call)
  }
})

test('P20-6 /profilim/randevular from lg: the list column is 26rem beside the detail (visits and offers), the row is 16 px padded and its date and price share a line', () => {
  const list = read(appPath('profilim/randevular/AppointmentList.tsx'))
  // Both split grids, and only they: the phone and the tablet have no split (split and offerSplit need the lg query).
  const columns = 'lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]'
  assert.equal(list.split('<div className="grid items-start gap-4 ' + columns + '">').length - 1, 2, 'the visit list and the offer list take the same column')
  assert.ok(!list.includes('20rem'), 'the old narrow column is gone')
  assert.match(list, /const split = wide && !pastView && !embedded && !showingOffers\n/, 'the row list exists from lg only')
  assert.match(list, /const offerSplit = !!\(offers && wide && offers\.length\)\n/)
  // The width is read from the source, every split grid of the file: at 1024 px the page is 1024 - 80 (rail) - 48 (page
  // padding) = 896 px wide, and the detail keeps what the list column and the 16 px gap leave. It must stay at least as
  // wide as the card of the phone (358 px at 390), so a wider list column fails here.
  const widths = [...list.matchAll(/lg:grid-cols-\[minmax\(0,([\d.]+)rem\)_minmax\(0,1fr\)\]/g)].map(found => Number(found[1]))
  assert.deepEqual(widths, [26, 26], 'two split grids, both read')
  for (const rem of widths) assert.ok(1024 - 80 - 48 - rem * 16 - 16 >= 390 - 32, 'the detail keeps at least the width of the phone card at 1024')
  const row = list.slice(list.indexOf('const rowsColumn = split && ('), list.indexOf('const offerCards ='))
  assert.match(row, /dark:focus-visible:ring-offset-th-bg lg:p-4'\}>/, '16 px padding')
  // The offer row beside its detail has the same padding as the visit row; the cards themselves (the detail, the empty
  // state) keep 20 px.
  const rowButtons = [...list.matchAll(/<button type="button"[^>]*aria-current=[\s\S]*?className=\{panel \+ ' w-full text-left [^']*'\}>/g)].map(found => found[0])
  assert.equal(rowButtons.length, 2, 'the visit row and the offer row')
  for (const button of rowButtons) assert.match(button, / lg:p-4'\}>$/, 'both rows are 16 px padded from lg')
  assert.match(row, /<span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm lg:text-base">\s*<span className="min-w-0">\s*\{a\.appointmentDate\?\.slice\(0, 10\)\.split\('-'\)\.reverse\(\)\.join\('\.'\)\} · \{a\.timeSlot\} · \{a\.vehicleBrand\} \{a\.vehicleModel\}\s*<\/span>\s*<span className="ml-auto text-th-fg-muted">\s*\{owner \? a\.serviceName : a\.price > 0 \? a\.price\.toLocaleString\('tr-TR'\) \+ ' ₺' : labels\[a\.paid\]\}\s*<\/span>\s*<\/span>/,
    'the date line and the price (owner: the business) in one wrapping row, the same texts in the same order, the second on the right')
})
