/** Parity route table for P18.
 *  Mobile screens were listed once from Z:\my-strapi-v4-frontend\app on 2026-12-24.
 *  E01 and E02 are listed as not-moved. Component-only screens are modal, tab-bar or
 *  gate adaptations of a mobile screen rather than a new route.
 */

export type MobileScreenState = 'route' | 'component' | 'not-moved'

export type MobileScreen = {
  id: string
  file: string
  routes: string[]
  state: MobileScreenState
  reason: string
  decision?: string
}

export type WebOnlyRoute = { route: string; reason: string; decision?: string }

export const MOBILE_INVENTORY_DATE = '2026-12-24'

export const mobileScreens: MobileScreen[] = [
  { id: 'E01', file: 'CreateCampaign.tsx', routes: [], state: 'not-moved', reason: 'Mobilde erişilemez; kampanya sahibi için bu sekme OdemeTakibi olur.', decision: 'P14: E01 taşınmaz' },
  { id: 'E02', file: 'Pattern.tsx, SetPattern.tsx', routes: [], state: 'not-moved', reason: 'Cihaza bağlı desen kilidi için gerçek bir web karşılığı yok.', decision: 'D8: taşınmaz' },
  { id: 'E03', file: '(user)/_layout.tsx', routes: ['/isletmem'], state: 'route', reason: 'İşletme yetki kapısı, tüm işletme alt rotalarını korur.' },
  { id: 'E04', file: 'AddVehiclePostRegister.tsx', routes: ['/profilim/araclar?ekle=1'], state: 'component', reason: 'Webde aynı araç ekleme akışı LoginModal/araclar modalinde açılır.' },
  { id: 'E05', file: 'AllDiscounts.tsx', routes: ['/firsatlar/indirimler'], state: 'route', reason: 'Mobil AllDiscounts ekranı kendi panel rotasına taşındı.' },
  { id: 'E06', file: 'Assistant.tsx', routes: ['/asistan'], state: 'route', reason: 'Asistan sekmesi aynı sohbet ekranını kullanır.' },
  { id: 'E07', file: 'Campaigns.tsx', routes: ['/firsatlar'], state: 'route', reason: 'Müşteri kampanya listesi; sahip sekmesi kazanç görünümüne değişir.' },
  { id: 'E08', file: 'CarWashAppointment.tsx', routes: ['/randevu'], state: 'route', reason: 'Rezervasyon sihirbazı tek rotada taşındı.' },
  { id: 'E09', file: 'CarWashDiscounts.tsx', routes: ['/isletmem/indirimler'], state: 'route', reason: 'Yıkama indirim listesi ve editörü rota içinde.' },
  { id: 'E10', file: 'CarWashHome.tsx', routes: ['/oto-yikama'], state: 'route', reason: 'Müşteri ana ekranı; sahip Panel görünümüne yönlendirilir.' },
  { id: 'E11', file: 'CarWashMyAppointments.tsx, MyAppointment.tsx', routes: ['/profilim/randevular'], state: 'route', reason: 'İki mobil randevu ekranı web rolüne göre aynı listede.' },
  { id: 'E12', file: 'CarWashServiceList.tsx', routes: ['/servis-ara?tip=car_wash&hizmet=<key>'], state: 'route', reason: 'Hizmet süzgeci sorgu ile taşınır.' },
  { id: 'E13', file: 'CompleteGoogleProfile.tsx', routes: [], state: 'component', reason: 'Sosyal kayıt profil adımı LoginModal içinde açılır.' },
  { id: 'E14', file: 'CreateCarWashCampaign.tsx', routes: ['/isletmem/indirimler/yeni', '/isletmem/indirimler/[id]'], state: 'route', reason: 'Oluşturma ve düzenleme aynı editörün iki adresidir.' },
  { id: 'E15', file: 'EditCarWashPricing.tsx', routes: ['/isletmem/fiyatlar'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E16', file: 'EditProfile.tsx', routes: ['/profilim/duzenle'], state: 'route', reason: 'Profil düzenleme ayrı rotada.' },
  { id: 'E17', file: 'EditServiceAmenities.tsx', routes: ['/isletmem/imkanlar'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E18', file: 'EditServiceProfile.tsx', routes: ['/isletmem/servis-bilgileri'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E19', file: 'EditWorkingHours.tsx', routes: ['/isletmem/calisma-saatleri'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E20', file: 'LegalPolicies.tsx', routes: ['/profilim/yasal'], state: 'route', reason: 'Yasal belge listesi ayrı rotada; belge içeriği public URL açılır.' },
  { id: 'E21', file: 'MyVehicles.tsx', routes: ['/profilim/araclar'], state: 'route', reason: 'Araç listesi ayrı rotada.' },
  { id: 'E22', file: 'nearbyservices.tsx', routes: ['/servis-ara?tip=car_wash&sirala=yakinlik'], state: 'route', reason: 'Yakınlığa göre servis listesi arama rotasının sıralamasıdır.' },
  { id: 'E23', file: 'OdemeTakibi.tsx', routes: ['/isletmem/kazanc'], state: 'route', reason: 'Sahip kazanç sekmesinin içeriği.' },
  { id: 'E24', file: 'Onboarding.tsx', routes: [], state: 'component', reason: 'Web karşılığı IntroModal; D3 kararında giriş kararları istemci tarafında kalır.', decision: 'D3' },
  { id: 'E25', file: 'PastAppointments.tsx', routes: ['/profilim/randevular/gecmis'], state: 'route', reason: 'Mobil ayrı geçmiş ekranı ayrı rotaya taşındı.' },
  { id: 'E26', file: 'PastOffers.tsx', routes: ['/profilim/teklifler?gecmis=1'], state: 'route', reason: 'Geçmiş teklifler sorgu ile açılır.' },
  { id: 'E27', file: 'PaymentHistory.tsx', routes: ['/profilim/odeme/gecmis'], state: 'route', reason: 'Ödeme geçmişi ayrı rotada.' },
  { id: 'E28', file: 'PaymentScreen.tsx, PaymentResult.tsx', routes: ['/randevu'], state: 'component', reason: 'Ödeme ve sonuç, randevu akışının iç pencereleridir.' },
  { id: 'E29', file: 'PrivacySettings.tsx', routes: ['/profilim/gizlilik'], state: 'route', reason: 'Engellenen kullanıcılar mobil PrivacySettings gibi Gizlilik sayfasının içindedir; eski adres yönlendirir.', decision: 'D7' },
  { id: 'E30', file: 'ProfileTab.tsx (müşteri)', routes: ['/profilim'], state: 'route', reason: 'Müşteri profil menüsü profil rotasında.' },
  { id: 'E31', file: 'ProfileTab.tsx (sahip)', routes: ['/profilim'], state: 'route', reason: 'Sahip İşletmem menüsü profil rotasında; alt sayfalar /isletmem altındadır.' },
  { id: 'E32', file: 'QuestionsAndAnswers.tsx', routes: ['/profilim/sorular', '/isletmem/sorular'], state: 'route', reason: 'Aynı soru-cevap ekranı müşteri ve sahip rolünde iki rotada kullanılır.' },
  { id: 'E33', file: '_layout.tsx, index.tsx', routes: ['/', '/hizmet-sec', '/isletmem'], state: 'route', reason: 'Başlangıç kararı müşteri/sahip hedefine yönlendirir; girişli / hedefi D3 kararına göre çalışır.', decision: 'D3' },
  { id: 'E34', file: 'SaatKapatma.tsx', routes: ['/isletmem/kapali-saatler'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E35', file: 'service-detail.tsx', routes: ['/servis-ara/[id]'], state: 'route', reason: 'Servis ayrıntısı dinamik rotada.' },
  { id: 'E36', file: 'ServiceDiscounts.tsx', routes: ['/isletmem/indirimler'], state: 'route', reason: 'Yıkama dışı indirim listesi aynı rotada role göre seçilir.' },
  { id: 'E37', file: 'ServiceRating.tsx', routes: ['/isletmem/yorumlar'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E38', file: 'ServiceTypeSelection.tsx', routes: ['/hizmet-sec'], state: 'route', reason: 'Hizmet türü seçimi kendi rotasında.' },
  { id: 'E39', file: 'ServisPaneli.tsx', routes: ['/isletmem'], state: 'route', reason: 'Sahip panel görünümü /isletmem ana rotasında.' },
  { id: 'E40', file: 'SignIn.tsx', routes: [], state: 'component', reason: 'Giriş, sayfadan çıkmayan LoginModal penceresidir.' },
  { id: 'E41', file: 'SignUp.tsx', routes: [], state: 'component', reason: 'Kayıt, LoginModalın kayıt sekmesidir.' },
  { id: 'E42', file: '(tabs)/_layout.tsx', routes: [], state: 'component', reason: 'Alt çubuk MobileTabs/panelTabs bileşenidir.' },
  { id: 'E43', file: 'TechnicianManagement.tsx', routes: ['/isletmem/personel'], state: 'route', reason: 'Mobil ayrı ekran web alt rotasına taşındı.' },
  { id: 'E44', file: 'TopRated.tsx', routes: ['/servis-ara?tip=car_wash&sirala=puan'], state: 'route', reason: 'En beğenilenler arama rotasının puan sıralamasıdır.' },
  { id: 'E45', file: 'UserRating.tsx', routes: ['/profilim/degerlendirmeler'], state: 'route', reason: 'Yorum ve beğeni listesi ayrı rotada.' },
  { id: 'E46', file: 'Wallet.tsx', routes: ['/profilim/cuzdanim'], state: 'route', reason: 'Cüzdan ayrı rotada.' },
  { id: 'E47', file: 'components/homePage/modal/NotificationModal.tsx', routes: ['/profilim/bildirimler'], state: 'route', reason: 'Mobil bildirim penceresi web bildirim rotasında; D7 kararına göre rota kalır.', decision: 'D7' },
  { id: 'E48', file: 'campaign-detail.tsx', routes: ['/firsatlar/kampanya/[id]'], state: 'route', reason: 'Kampanya ayrıntısı dinamik rotada.' },
  { id: 'E49', file: 'FavoriteServices.tsx', routes: ['/profilim/favoriler'], state: 'route', reason: 'Favori servisler ayrı rotada.' },
  { id: 'E50', file: 'ForgetPassword.tsx', routes: ['/sifremi-unuttum'], state: 'route', reason: 'Şifre sıfırlama akışı public rotada.' },
  { id: 'E51', file: 'HelpCenter.tsx', routes: ['/profilim/yardim'], state: 'route', reason: 'Panel menüsünden açılan yardım merkezi panel rotasında; public /yardım web-only içeriktir.' },
  { id: 'E52', file: 'Home.tsx', routes: ['/oto-yikama', '/isletmem'], state: 'route', reason: 'Yönlendirme ekranı role göre iki hedefe gider.' },
  { id: 'E53', file: 'NotificationSettings.tsx', routes: ['/profilim/tercihler'], state: 'route', reason: 'Bildirim tercihleri ayrı rotada.' },
  { id: 'E54', file: 'ref/[code].tsx', routes: ['/ref/[code]'], state: 'route', reason: 'Davet bağlantısı aynı dinamik public rotada.' },
  { id: 'E55', file: 'Support.tsx', routes: ['/profilim/destek'], state: 'route', reason: 'Destek merkezi panel rotasında.' },
]

export const webOnlyRoutes: WebOnlyRoute[] = [
  { route: '/yol-yardim', reason: 'Mobilde hizmet seçiminde pencere olarak açılan Yol Yardım için webde doğrudan bağlantı.' },
  { route: '/profilim/yasal/[slug]', reason: 'Mobilde belge pencere içinde açılır; webde kalıcı ve paylaşılabilir public adres kullanılır.', decision: 'D4' },
]
