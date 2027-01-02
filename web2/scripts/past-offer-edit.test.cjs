// Geçmiş Teklifler: completion date and paid amount follow the mobile PastOffers.tsx (441, 728-790, 800-880,
// 1440-1510, 1935-2065) and the contract: one field per PUT on the note's path, the backend's own refusal kept
// (appointment.js 3383-3389 answers 400 FIELDS_NOT_ALLOWED), the shown value changed only after a confirmed save.
// `node --test scripts/past-offer-edit.test.cjs`
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const lib = {}
new Function('exports', ts.transpileModule(require('fs').readFileSync('src/lib/pastOffer.ts', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(lib)
const page = require('fs').readFileSync('src/app/(panel)/profilim/(hesap)/teklifler/page.tsx', 'utf8')
const card = require('fs').readFileSync('src/app/(panel)/profilim/(hesap)/teklifler/PastOfferCard.tsx', 'utf8')
const REFUSED = 'Bu alanlar bu uç üzerinden güncellenemez: CompletedDate'
const put = reply => {
  const calls = []
  const fn = async (path, method, body) => { calls.push({ path, method, body }); return reply() }
  return { calls, fn }
}
const TODAY = new Date(2026, 11, 25, 12)

test('the picker follows mobile 808-814: twelve Turkish months, the current year first, five years', () => {
  assert.equal(lib.OFFER_MONTHS.length, 12)
  assert.equal(lib.OFFER_MONTHS[0], 'Ocak')
  assert.equal(lib.OFFER_MONTHS[8], 'Eylül')
  assert.equal(lib.OFFER_MONTHS[11], 'Aralık')
  assert.deepEqual(lib.offerPickerYears(TODAY), [2026, 2025, 2024, 2023, 2022])
  assert.equal(lib.daysInMonth(2026, 1), 28)
  assert.equal(lib.daysInMonth(2024, 1), 29)
  assert.equal(lib.daysInMonth(2026, 11), 31)
  assert.equal(lib.daysInMonth(2026, 3), 30)
})
test('CompletedDate is one real calendar day written as YYYY-MM-DD (728-732)', () => {
  assert.equal(lib.completedDateInput(5, 0, 2026), '2026-01-05')
  assert.equal(lib.completedDateInput(31, 11, 2026), '2026-12-31')
  assert.equal(lib.completedDateInput(29, 1, 2024), '2024-02-29')
  for (const [day, month, year] of [[29, 1, 2026], [30, 1, 2024], [31, 3, 2026], [0, 0, 2026], [32, 0, 2026],
    [1, 12, 2026], [1, -1, 2026], [1.5, 0, 2026], ['1', 0, 2026], [1, 0, 999]])
    assert.equal(lib.completedDateInput(day, month, year), '', year + '-' + month + '-' + day)
})
test('the picker opens on the saved date, or on today (790-806)', () => {
  assert.deepEqual(lib.completedDateParts('2025-03-08', TODAY), { day: 8, month: 2, year: 2025 })
  assert.deepEqual(lib.completedDateParts('2026-11-03T10:00:00.000Z', TODAY), { day: 3, month: 10, year: 2026 })
  assert.deepEqual(lib.completedDateParts('', TODAY), { day: 25, month: 11, year: 2026 })
  assert.deepEqual(lib.completedDateParts(undefined, TODAY), { day: 25, month: 11, year: 2026 })
  assert.deepEqual(lib.completedDateParts('2026-02-31', TODAY), { day: 25, month: 11, year: 2026 }, 'an impossible day is no saved date')
})
test('PaymentHistory is a finite number of 0 or more (826-838): empty, negative, text and infinite are refused', () => {
  assert.equal(lib.paymentAmountInput(' 150 '), 150)
  assert.equal(lib.paymentAmountInput('12,5'), 12.5)
  assert.equal(lib.paymentAmountInput('12.5'), 12.5)
  assert.equal(lib.paymentAmountInput('0'), 0)
  for (const raw of ['', '   ', '-5', 'abc', 'Infinity', 'NaN', '1.234,56', '12,5,1'])
    assert.equal(lib.paymentAmountInput(raw), null, JSON.stringify(raw))
})
test('success: one PUT on the note path with the single field; the shown value changes afterwards (755-762, 853-860)', async () => {
  const { calls, fn } = put(() => ({ ok: true }))
  assert.deepEqual(await lib.saveOfferField(503, 'CompletedDate', '2026-12-20', fn), { id: 503, field: 'CompletedDate', value: '2026-12-20' })
  assert.deepEqual(await lib.saveOfferField(503, 'PaymentHistory', 125.5, fn), { id: 503, field: 'PaymentHistory', value: 125.5 })
  assert.deepEqual(calls, [
    { path: 'appointment-note/503', method: 'PUT', body: { data: { CompletedDate: '2026-12-20' } } },
    { path: 'appointment-note/503', method: 'PUT', body: { data: { PaymentHistory: 125.5 } } },
  ])
  assert.deepEqual(await lib.saveOfferField(7, 'PaymentHistory', 0, put(() => ({ ok: true, success: true })).fn), { id: 7, field: 'PaymentHistory', value: 0 })
  const rows = [{ id: 501, details: { completed: '', payment: null } }, { id: 503, details: { completed: '', payment: null } }]
  const next = lib.applyOfferField(rows, 503, 'CompletedDate', '2026-12-20')
  assert.equal(next[1].details.completed, '2026-12-20')
  assert.equal(rows[1].details.completed, '', 'the old list is not touched')
  assert.equal(next[0], rows[0], 'other rows are not touched')
  assert.equal(lib.applyOfferField(next, 503, 'PaymentHistory', 0)[1].details.payment, 0)
  assert.equal(lib.applyOfferField([{ id: 1, details: undefined }], 1, 'CompletedDate', '2026-12-20')[0].details, undefined)
})
test('a backend refusal (400 FIELDS_NOT_ALLOWED) keeps its status, code and text and rejects; a resolved non-ok body is no success', async () => {
  // mobil.ts api() turns the proxy's {message} 400 into an Error with the backend text, status and code.
  const { fn } = put(() => Promise.reject(Object.assign(new Error(REFUSED), { status: 400, code: 'FIELDS_NOT_ALLOWED' })))
  await assert.rejects(lib.saveOfferField(501, 'CompletedDate', '2026-12-20', fn),
    error => error.message === 'Güncelleme başarısız: ' + REFUSED && error.status === 400 && error.code === 'FIELDS_NOT_ALLOWED')
  await assert.rejects(lib.saveOfferField(501, 'PaymentHistory', 5, put(() => ({ ok: false })).fn), { message: 'Güncelleme başarısız: Bilinmeyen hata' })
  await assert.rejects(lib.saveOfferField(501, 'PaymentHistory', 5, put(() => null).fn), { message: 'Güncelleme başarısız: Bilinmeyen hata' })
  await assert.rejects(lib.saveOfferField(501, 'PaymentHistory', 5, put(() => ({ success: false })).fn), { message: 'Güncelleme başarısız: Bilinmeyen hata' })
})
test('a network failure shows the mobile text with the error message; a nameless failure says Bilinmeyen hata (779-781, 877-879)', async () => {
  await assert.rejects(lib.saveOfferField(501, 'PaymentHistory', 5, put(() => Promise.reject(new TypeError('Failed to fetch'))).fn),
    { message: 'Güncelleme başarısız: Failed to fetch' })
  await assert.rejects(lib.saveOfferField(501, 'CompletedDate', '2026-12-20', put(() => Promise.reject('bozuk')).fn),
    { message: 'Güncelleme başarısız: Bilinmeyen hata' })
  await assert.rejects(lib.saveOfferField(501, 'CompletedDate', '2026-12-20', put(() => Promise.reject(new Error(''))).fn),
    { message: 'Güncelleme başarısız: Bilinmeyen hata' })
})
test('texts are the mobile ones: labels, window titles, buttons, validation, success and error (441, 767, 773, 828, 865, 1461-1462, 1941, 2039, 2056)', () => {
  assert.deepEqual(lib.OFFER_FIELD_TEXT, {
    CompletedDate: { label: 'Tamamlanma', done: 'Tamamlanma tarihi güncellendi' },
    PaymentHistory: { label: 'Ödenecek Tutar', done: 'Ödenecek tutar güncellendi' },
  })
  // The dialogs carry the app's large icon above the title (phone only) between the title and the buttons.
  assert.match(page, /<OfferDialog title="Tamamlanma Tarihi" icon=\{[^\n]*?\} confirmLabel="Kaydet" cancelLabel="İptal"/)
  assert.match(page, /<OfferDialog title="Ödenecek Tutar" icon=\{[^\n]*?\} confirmLabel="Kaydet" cancelLabel="İptal"/)
  assert.match(page, />Gün<select/)
  assert.match(page, />Ay<select/)
  assert.match(page, />Yıl<select/)
  assert.match(page, /\{picker\.day\} \{OFFER_MONTHS\[picker\.month\]\} \{picker\.year\}/)
  assert.match(page, /placeholder="0\.00"/)
  assert.match(page, /setDateError\('Geçersiz Tarih'\)/)
  assert.match(page, /setAmountError\('Lütfen bir tutar girin\.'\)/)
  assert.match(page, /setToast\(OFFER_FIELD_TEXT\.CompletedDate\.done\)/)
  assert.match(page, /setToast\(OFFER_FIELD_TEXT\.PaymentHistory\.done\)/)
  assert.match(card, /info\?\.completed \? offerDay\(info\.completed\) : info\?\.completedAt \? completedTime\(info\.completedAt\) : 'Belirtilmemiş'/)
  assert.match(card, /info\.payment \? money\(info\.payment\) : 'Belirtilmemiş'/)
  assert.match(card, /aria-label="Tamamlanma Tarihi" disabled=\{busy\} onClick=\{onEditDate\}/)
  assert.match(card, /aria-label="Ödenecek Tutar" disabled=\{busy\} onClick=\{onEditPayment\}/)
})
test('the page changes the shown value only after the save resolved, sends nothing on invalid input and keeps the note PUT', () => {
  for (const field of ['CompletedDate', 'PaymentHistory'])
    assert.ok(new RegExp('const saved = await putField\\(target\\.id, \'' + field + '\', value\\)[\\s\\S]*?setTeklifler\\(rows => applyOfferField\\(rows, saved\\.id, saved\\.field, saved\\.value\\)\\)').test(page),
      field + ': the shown value follows the resolved save')
  assert.match(page, /if \(!value\) return setDateError\('Geçersiz Tarih'\)/)
  assert.match(page, /if \(value === null\) return setAmountError\('Lütfen bir tutar girin\.'\)/)
  assert.match(page, /saveOfferField\(id, field, value, \(path, method, body\) => api\(path, method, body, jwt, AbortSignal\.timeout\(15000\)\)\)/)
  assert.match(page, /api\('appointment-note\/' \+ noteTarget\.id, 'PUT', \{ data: \{ pastnote: value \} \}, jwt/)
  assert.match(page, /setPicker\(completedDateParts\(row\.details\?\.completed\)\)/)
  assert.doesNotMatch(page, /localStorage\.setItem|\balert\(|\bconfirm\(/)
})
