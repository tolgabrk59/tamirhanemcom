import { eligibilityInput, firstWashUsedFromStatus, type BusinessCampaign } from './campaignRules'
import { campaignEligibility, type Eligibility } from './discovery'
import { eligibleCampaign, type WashStatus } from './wash'

export type DiscountRights = {
  status?: WashStatus
  pending?: boolean
  loading: boolean
}

export function discountAccess(c: BusinessCampaign, serviceId: number, sample: boolean, signedIn: boolean,
  rights: DiscountRights, now = Date.now()): Eligibility {
  const deny = (reason:string) => ({eligible:false, reason})
  if (sample) return deny('Örnek işletmeler randevu kabul etmiyor.')
  if (!(Number.isSafeInteger(c.id) && c.id > 0 && Number(c.discountValue) > 0) ||
      !['first_wash','loyalty','happy_hours','vip_package'].includes(c.campaignType))
    return deny('Bu indirimle çevrimiçi randevu alınamıyor.')
  if (c.endDate && !(Date.parse(c.endDate) > now)) return deny('Kampanyanın süresi doldu.')
  if (!signedIn || (c.campaignType !== 'first_wash' && c.campaignType !== 'loyalty'))
    return campaignEligibility(eligibilityInput(c),serviceId,null,new Date(now))
  if (rights.loading) return deny('Kampanya hakkınız kontrol ediliyor…')
  const {status,pending} = rights
  const unknown = 'Kampanya hakkınız doğrulanamadı.'
  if (!status) return deny(unknown)
  if (c.campaignType === 'first_wash') {
    if (firstWashUsedFromStatus(status)) return deny('Bu serviste ilk yıkama hakkını kullandın')
    if (pending == null || !Array.isArray(status.firstWashCampaigns)) return deny(unknown)
    if (pending) return deny('Bu serviste bekleyen veya onaylanmış bir ilk yıkama randevunuz var.')
  } else {
    if (status.loyalty_rewards_earned == null || status.loyalty_rewards_used == null) return deny(unknown)
    if (status.loyaltyCampaign?.id === c.id && Number(status.loyalty_rewards_earned) <= Number(status.loyalty_rewards_used)) {
      const target = Number(c.loyaltyWashCount)
      const left = target > 0 ? target - Number(status.total_washes || 0) % target : 0
      return deny(left ? left+' yıkama sonra kullanabilirsin' : 'Kullanılabilir müdavim ödülün yok.')
    }
  }
  const offer = eligibleCampaign({id:c.id,title:c.title,campaign_type:c.campaignType,
    discount_type:c.discountType,discount_value:c.discountValue},status,pending)
  return offer ? {eligible:true,reason:null} : deny('Bu kampanya şu anda hesabınız için geçerli değil.')
}
