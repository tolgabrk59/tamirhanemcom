// E11: result window after an appointment action, with the texts of the mobile showResultModal calls.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { appPath } = require('./_paths.cjs')

const lib = {}
new Function('exports', ts.transpileModule(fs.readFileSync('src/lib/appointmentResult.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(lib)
const { actionResult, actionError, cancelRefundNote } = lib
const shown = (key, facts) => { const r = actionResult(key, { owner: false, ...facts }); return r && [r.tone, r.title, r.message] }

test('business actions show the mobile title and message', () => {
  const o = { owner: true }
  assert.deepEqual(shown('accept', { ...o, status: 'Onaylandı' }), ['success', 'Başarılı', 'Randevu onaylandı! Müşteri bilgilendirildi.'])
  assert.deepEqual(shown('matchDate', { ...o, status: 'Onaylandı', slot: '10:00–10:30' }), ['success', 'Başarılı', 'Randevu onaylandı! Müşteri bilgilendirildi. 10:00–10:30 arası yeni randevulara kapatıldı.'])
  assert.deepEqual(shown('accept', { ...o, status: 'Onaylandı', slot: 'failed' }), ['success', 'Randevu onaylandı', 'Müşteri bilgilendirildi, ancak saat kapatılamadı. Kapalı Saatler ekranından yeniden deneyebilirsiniz.'])
  assert.deepEqual(shown('matchDate', { ...o, status: 'Tarih Belirlendi' }), ['success', 'Başarılı', 'Tarih önerisi müşteriye gönderildi!'])
  assert.deepEqual(shown('reject', o), ['success', 'Başarılı', 'Randevu reddedildi.'])
  assert.deepEqual(shown('service-cancel', o), ['success', 'İptal Edildi', 'Randevu iptal edildi. Müşteri bilgilendirildi.'])
  assert.deepEqual(shown('update-progress', { ...o, status: 'İşlem Başladı' }), ['success', 'Başarılı', 'İşlem başlatıldı, müşteri bilgilendirildi.'])
  assert.deepEqual(shown('update-progress', { ...o, status: 'Araç Hazır' }), ['success', 'Başarılı', 'Araç hazır olarak işaretlendi, müşteri bilgilendirildi.'])
  assert.deepEqual(shown('extend-duration', o), ['success', 'Süre uzatıldı', 'Müşteri yeni bitiş saatiyle bilgilendirildi.'])
  assert.deepEqual(shown('extend-duration', { ...o, serverMessage: 'Süre 15 dk uzatıldı.' }), ['success', 'Süre uzatıldı', 'Süre 15 dk uzatıldı.'])
  assert.deepEqual(shown('no-show', o), ['success', 'Kaydedildi', 'Müşteri gelmedi olarak işaretlendi. 24 saat içinde tekrar randevu alırsa ücretsiz.'])
  assert.deepEqual(shown('no-show', { ...o, pendingReview: true }), ['info', 'Platform Onayı Bekleniyor', 'Ekibimiz müşteriyle görüşüp teslim durumunu doğrulayacak. Karar size bildirilecek.'])
  assert.deepEqual(shown('send-reminder', o), ['success', 'Hatırlatma Gönderildi', 'Müşteriye uygulama bildirimi ve SMS gönderildi. Müşteri onay verirse süreç devam eder.'])
  assert.deepEqual(shown('send-reminder', { ...o, leadGen: true }), ['success', 'Hatırlatma Gönderildi', 'Müşteriye uygulama bildirimi ve SMS gönderildi. Müşteri onay verdiğinde randevu tamamlandı olarak kapanır.'])
  assert.deepEqual(shown('archive', o), ['success', 'Arşivlendi', 'Randevu aktif listenizden kaldırıldı. Geçmiş Randevularım bölümünden görüntüleyebilirsiniz.'])
  assert.deepEqual(shown('review', o), ['success', 'Teşekkürler!', 'Müşteri değerlendirmeniz başarıyla kaydedildi.'])
})

test('customer actions show the mobile title and message', () => {
  assert.deepEqual(shown('request-new-date', { remaining: 2 }), ['success', 'İletildi', 'Servise yeni tarih talebiniz iletildi. Servisin kalan öneri hakkı: 2.'])
  assert.deepEqual(shown('request-new-date', { remaining: NaN }), ['success', 'İletildi', 'Servise yeni tarih talebiniz iletildi.'])
  assert.deepEqual(shown('reject', {}), ['success', 'Başarılı', 'Randevu reddedildi.'])
  assert.deepEqual(shown('cancel', { refund: ' %70 kart iadeniz başlatıldı.' }), ['success', 'Başarılı', 'Randevu iptal edildi. %70 kart iadeniz başlatıldı.'])
  assert.deepEqual(shown('cancel', {}), ['success', 'Başarılı', 'Randevu iptal edildi.'])
  assert.deepEqual(shown('confirm-completion', { serverMessage: 'Randevu tamamlandı.' }), ['success', 'Başarılı', 'Randevu tamamlandı.'])
  assert.deepEqual(shown('confirm-completion', {}), ['success', 'Başarılı', 'Onayınız kaydedildi!'])
  assert.deepEqual(shown('confirm-completion', { bonus: '₺10', serverMessage: 'x' }), ['success', '🎁 Tebrikler!', 'Randevunuz tamamlandı! ₺10 bonus cüzdanınıza eklendi. Teşekkür ederiz!'])
  assert.deepEqual(shown('report-issue', {}), ['success', 'Sorun Bildirildi', 'Sorun bildiriminiz alındı. En kısa sürede incelenecektir. Ödeme sorun çözülene kadar bekletilecektir.'])
  assert.deepEqual(shown('report-issue', { leadGen: true }), ['success', 'Sorun Bildirildi', 'Sorun bildiriminiz alındı. En kısa sürede incelenecektir. Tamamlama süreci sorun çözülene kadar bekletilecektir.'])
  assert.deepEqual(shown('vehicle-delivered', {}), ['success', 'Bildirildi', 'Araç teslim beyanınız servise iletildi. Servis onayı bekleniyor.'])
  assert.deepEqual(shown('customer-no-show', {}), ['info', 'Bildirildi', 'Randevuya katılamayacağınız bildirildi. İade yapılmaz; 7 gün içinde aynı servisten ücretsiz telafi randevusu oluşturabilirsiniz.'])
  assert.deepEqual(shown('customer-no-show', { rebookDays: 3 })[2], 'Randevuya katılamayacağınız bildirildi. İade yapılmaz; 3 gün içinde aynı servisten ücretsiz telafi randevusu oluşturabilirsiniz.')
  assert.deepEqual(shown('customer-report-progress', {}), ['success', 'Bildirildi', 'Aracınızın işlemde olduğu servise bildirildi.'])
  assert.deepEqual(shown('report-delay', { minutes: 30 }), ['success', 'Bildirildi', '30 dakika gecikme bildirimi servise iletildi.'])
  assert.deepEqual(shown('review', {}), ['success', 'Teşekkürler!', 'Değerlendirmeniz başarıyla kaydedildi.'])
})

test('actions without a mobile result window keep the status line', () => {
  // The customer accepts the proposed date (mobile handleAcceptSuggestedDate only refreshes).
  assert.equal(shown('accept', { status: 'Onaylandı' }), null)
  assert.equal(shown('confirm-attendance', {}), null)
  assert.equal(shown('vehicle-received', {}), null)
  assert.equal(shown('unknown', {}), null)
})

test('a failed action shows the mobile error title above the server message', () => {
  assert.deepEqual(actionError('cancel', 'Randevu iptal edilemedi'), { tone: 'error', title: 'Hata', message: 'Randevu iptal edilemedi' })
  assert.equal(actionError('archive', 'x').title, 'Arşivlenemedi')
  assert.equal(actionError('send-reminder', 'x').title, 'Hatırlatma Gönderilemedi')
  assert.equal(actionError('extend-duration', 'x').title, 'Süre uzatılamadı')
  assert.equal(actionError('reject', '').message, 'İşlem başarısız')
})

test('the refund sentence of a cancellation follows mobile handleConfirmCancel', () => {
  assert.equal(cancelRefundNote('free_rebooking', 50, false), ' İade yerine 7 gün içinde aynı servisten ücretsiz randevu alabilirsiniz.')
  assert.equal(cancelRefundNote('wallet_refund', 70, false), ' %70 cüzdan iadeniz başlatıldı.')
  assert.equal(cancelRefundNote('card_refund', 50, false), ' %50 kart iadeniz başlatıldı.')
  assert.equal(cancelRefundNote('', 100, false), ' %100 iade işleminiz başlatıldı.')
  assert.equal(cancelRefundNote('', 0, true), ' 7 gün içinde aynı servisten ücretsiz randevu alabilirsiniz.')
  assert.equal(cancelRefundNote('', 0, false), '')
})

const list = fs.readFileSync(appPath('profilim/randevular/AppointmentList.tsx'), 'utf8').replace(/\r\n/g, '\n')
const alert = fs.readFileSync('src/components/shared/AppAlert.tsx', 'utf8').replace(/\r\n/g, '\n')

test('the list opens the window instead of repeating the message in the status line', () => {
  // One place decides: a result goes to the window and clears the line, anything else stays in the line.
  assert.match(list, /function showResult\(id: number, shown: ActionResult, origin: HTMLElement \| null = null\) \{\n\s+notice\(''\)\n\s+resultOrigin\.current = origin\n/)
  assert.match(list, /if \(outcome\) showResult\(a\.id, outcome, origin\)\n\s+else notice\(message\)/)
  assert.match(list, /showResult\(a\.id, actionError\(key, \(e as Error\)\.message\), origin\)/)
  // The button to return to belongs to one window: an action that only writes to the status line leaves none behind.
  assert.equal(list.split('resultOrigin.current = ').length, 3, 'set when a window opens, cleared when it closes')
  assert.match(list, /saved=\{value=>\{[^\n]*showResult\(a\.id, actionResult\('review', \{ owner: !!owner \}\)!\)/)
  assert.ok(!list.includes("notice('Değerlendirmeniz başarıyla kaydedildi.')"))
  // A single "Tamam": no buttons are passed, AppAlert draws its default.
  assert.match(list, /<AppAlert alert=\{result && \{ title: result\.title, message: result\.message, tone: result\.tone \}\} onClose=\{closeResult\} \/>/)
  assert.ok(alert.includes("[{ text: 'Tamam' } as AlertButton]"))
})

test('after Tamam the focus returns to the button, else to the card, else to the list', () => {
  assert.match(list, /const usable = origin\?\.isConnected && !\(origin as HTMLButtonElement\)\.disabled/)
  assert.match(list, /usable \? origin\n?\s*: document\.getElementById\('appointment-' \+ id\)\n?\s*\?\? document\.querySelector<HTMLElement>\('article\[id\^="appointment-"\]'\)\n?\s*\?\? statusRef\.current/)
  assert.match(list, /<p ref=\{statusRef\} tabIndex=\{-1\} role="status"/)
})

test('an open detail dialog holds the window, or it would sit behind the modal', () => {
  assert.match(list, /const resultInDetail = !!result && [^\n]*detailId === result\.id/)
  assert.match(list, /\{!resultInDetail && resultDialog\}/)
  assert.match(list, /\{resultInDetail && result\?\.id === a\.id && resultDialog\}/)
})

test('AppAlert has the info tone of the mobile result window', () => {
  assert.match(alert, /tone\?: 'success' \| 'warning' \| 'error' \| 'info'/)
  // Phone parity: the info icon is the app's (Ionicons information-circle).
  assert.match(alert, /info: \{ Icon: IonInformationCircle, /)
})

test('Escape in the window is the window\'s alone: a native dialog under it does not take it as its cancel', () => {
  assert.match(alert, /if \(e\.key === 'Escape'\) \{\n(\s*\/\/[^\n]*\n)*\s*e\.preventDefault\(\)\n\s*if \(cancellable\(shown\)\) onClose\(\)\n\s*return\n/)
})

test('the box takes the focus when the window opens or its text changes, not when the parent draws again', () => {
  assert.ok(!alert.includes('}, [alert, onClose])'), 'a new alert object or onClose on every draw must not run the focus again')
  assert.match(alert, /useEffect\(\(\) => \{\n\s*if \(open\) box\.current\?\.focus\(\)\n\s*\}, \[open, text\]\)/)
  // The key listener reads the latest props without being set up again.
  assert.match(alert, /useEffect\(\(\) => \{\n\s*latest\.current = \{ alert, onClose \}\n\s*\}\)/)
  assert.match(alert, /window\.addEventListener\('keydown', onKey\)\n\s*return \(\) => window\.removeEventListener\('keydown', onKey\)\n\s*\}, \[open\]\)/)
})

test('a long word without spaces wraps inside the window', () => {
  assert.match(alert, /role="alertdialog"[\s\S]*?className="[^"]*\[overflow-wrap:anywhere\]/)
})

test('focus that was returned to a card follows the list when a later read removes the card', () => {
  assert.match(list, /target\?\.focus\(\{ preventScroll: !!usable \}\)\n\s*restored\.current = target \?\? null/)
  assert.match(list, /if \(kept\.isConnected\) \{\n\s*if \(active !== kept\) restored\.current = null\n\s*return\n\s*\}\n\s*restored\.current = null\n(\s*\/\/[^\n]*\n)*\s*if \(active && active !== document\.body\) return\n\s*\(document\.querySelector<HTMLElement>\('article\[id\^="appointment-"\]'\) \?\? statusRef\.current\)\?\.focus\(\)/)
})

test('the confirmation of "Geçmişten kaldır" is drawn in the card while its detail is open', () => {
  assert.match(list, /const hideInDetail = !!hideTarget && !split && detailId === hideTarget\.id/)
  assert.match(list, /\{hideInDetail && hideTarget\?\.id === a\.id && hideDialog\}/)
  assert.match(list, /\{!hideInDetail && hideDialog\}/)
  assert.ok(list.indexOf('const hideDialog = ') < list.indexOf('const cards = ('), 'defined before the cards that draw it')
})
