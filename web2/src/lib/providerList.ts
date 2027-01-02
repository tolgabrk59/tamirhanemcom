import { bestWashOffer, washListPrice, type Campaign, type Item } from './wash'

export type ProviderSort = 'price' | 'distance' | 'rating'
type Provider = {
  srv: {id: number; rating: number | null}
  displayedPrice?: number
  originalPrice?: number
  distance?: number
}

// CarWashAppointment.sortedServices compares the displayed offer, then the list
// price, then the distance. Ties retain Strapi order. Zero is a valid price.
export function sortProviders<T extends Provider>(cards: T[], sort: ProviderSort, campaignId?: number | null, rightId?: number | null) {
  const priority = campaignId ?? rightId
  const amount = (value?: number) => value != null && Number.isFinite(value) ? value : Infinity
  return [...cards].sort((a, b) => {
    if (priority && a.srv.id !== b.srv.id) {
      if (a.srv.id === priority) return -1
      if (b.srv.id === priority) return 1
    }
    if (sort === 'rating') return (Number(b.srv.rating) || 0) - (Number(a.srv.rating) || 0)
    if (sort === 'price') {
      const diff = amount(a.displayedPrice) - amount(b.displayedPrice) ||
        amount(a.originalPrice) - amount(b.originalPrice)
      if (diff) return diff
    }
    return amount(a.distance) - amount(b.distance)
  })
}

// Compare lira-rounded card prices while retaining the authoritative line
// discounts, vehicle restrictions, minimum orders and caps for the net line.
export function providerOffer(offers: Campaign[], items: Item[], type: string) {
  const gross = items.reduce((sum,item) => sum + item.price, 0)
  let best: Campaign | undefined
  let savings = 0
  let displayed = gross
  for (const offer of offers) {
    const candidate = bestWashOffer([offer],items,type)
    if (!candidate.best) continue
    const price = washListPrice(gross,offer,candidate.savings)
    if (price < displayed || (price === displayed && Number(offer.discount_value) > Number(best?.discount_value ?? 0))) {
      displayed = price
      savings = candidate.savings
      best = offer
    }
  }
  return {best,savings,displayed}
}
