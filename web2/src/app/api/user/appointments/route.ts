import { isOnlineAppointment, telafiNote, telafiRight } from '@/lib/telafi'
import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'
import { offerDetails } from '@/lib/pastOffer'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// Expo's panel reads the first matched slot even when a different date was proposed.
function panelSlot(raw: unknown) {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { return null }
  }
  if (raw && typeof raw === 'object' && 'data' in raw) raw = raw.data
  for (const slot of Array.isArray(raw) ? raw : [raw]) {
    if (typeof slot?.date === 'string' && slot.date) {
      return { date: slot.date.slice(0, 10), timeSlot: typeof slot.timeSlot === 'string' ? slot.timeSlot : '' }
    }
  }
  return null
}

// Expo appointmentDisplay and AppointmentDetailModals use the booking's payment mode.
function refundOption(a: Record<string, unknown>) {
  if (!isOnlineAppointment(a) || a.isNoShowReplacement || a.is_no_show_replacement || Number(a.noshow_rebook_generation) > 0 ||
      !['İptal', 'Reddedildi'].includes(String(a.status)) ||
      !['paid', 'refunded'].includes(String(a.payment_status)) || !(Number(a.total_price) > 0)) return null

  const status = a.refund_status || 'eligible'
  if (['expired', 'completed'].includes(String(status)) ||
      (status === 'requested' && a.refund_method === 'card') ||
      (a.cancelledBy === 'user' && (a.free_rebook_used || status === 'unavailable'))) return null

  const deadline = a.free_rebook_deadline || a.noShowPaymentDeadline
  const until = deadline ? Date.parse(String(deadline)) : Date.parse(String(a.cancelledAt || '')) + 86400000
  const protectRefund = status === 'eligible' &&
    (a.status === 'Reddedildi' || a.cancelledBy === 'service' || a.cancelledBy === 'system')
  return {
    method: a.paymentMethod === 'wallet' && a.payment_provider !== 'NOMUPAY_SGATE' ? 'wallet' : 'card',
    until: !a.free_rebook_used && !protectRefund && until > 0 ? until : null,
  }
}

// GET /api/user/appointments?jwt=X&status=PENDING
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const jwt = getJwtFromRequest(request)
    const status = searchParams.get('status')
    const isOffer = searchParams.get('isOffer')

    if (!jwt) return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })

    let endpoint =
      `${STRAPI_API}/appointments` +
      `?populate[service][populate]=ProfilePicture` +
      `&populate[vehicle][populate]=*` +
      `&populate[category][populate]=*` +
      `&populate[replacedByAppointment][fields][0]=id&sort=createdAt:desc`

    if (searchParams.get('history') === '1') endpoint += '&includeArchived=true'
    const serviceId = searchParams.get('serviceId')
    if (serviceId !== null) {
      if (!/^[1-9]\d{0,14}$/.test(serviceId)) return NextResponse.json({success:false},{status:400})
      endpoint += '&serviceId=' + serviceId
    }
    if (status) endpoint += `&filters[status][$eq]=${encodeURIComponent(status)}`
    if (isOffer === 'true') endpoint += `&filters[isOfferRequest][$eq]=true`

    const res = await fetch(endpoint, { cache:'no-store', headers: { Authorization: `Bearer ${jwt}` } })

    if (!res.ok)
      return NextResponse.json({ success: false, error: 'Randevular alınamadı' }, { status: res.status })

    const raw = await res.json()

    // Strapi v5: doğrudan array döner (data wrapper yok, attributes wrapper yok)
    const items: Array<Record<string, unknown>> = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.data)
        ? raw.data
        : []

    const data = items.map((row) => {
      const item = { ...row, ...((row.attributes as Record<string, unknown>) || {}) }
      function relation(v: unknown) {
        const r = v as Record<string, unknown> | null
        return (r?.data || r) as Record<string, unknown> | null
      }
      // Strapi v5: ilişkili veriler doğrudan obje (attributes wrapper yok)
      const service = relation(item.service)
      const customer = relation(item.user)
      const customerAttrs = (customer?.attributes as Record<string, unknown> | undefined) ?? customer
      const vehicle = relation(item.vehicle)
      const category = relation(item.category)

      // Strapi v4 uyumluluğu için attributes kontrolü
      const serviceAttrs =
        (service as { attributes?: Record<string, unknown> } | null)?.attributes || service
      const vehicleAttrs =
        (vehicle as { attributes?: Record<string, unknown> } | null)?.attributes || vehicle
      const categoryAttrs =
        (category as { attributes?: Record<string, unknown> } | null)?.attributes || category

      // matchedDate: [{ date, timeSlot }] formatından al
      const matchedDate = item.matchedDate as
        | Array<{ date?: string; timeSlot?: string }>
        | null
        | undefined
      const proposed = item.service_proposed_slot as {date?: string; timeSlot?: string} | null
      const primary = Array.isArray(matchedDate) ? matchedDate[0] : null
      const firstMatch = item.status === 'Tarih Belirlendi' && proposed?.date && proposed.timeSlot ? proposed : primary

      const appointmentDate =
        firstMatch?.date || String(item.appointmentDate || item.preferredDateTime || '')
      const timeSlot = firstMatch?.timeSlot || String(item.timeSlot || '')

      const status = String(item.status || 'Bilinmiyor')
      const serviceId = service
        ? (service as { id?: number }).id || (service as { data?: { id?: number } })?.data?.id || null
        : null
      const categories=serviceAttrs?.categories as {data?:unknown[]} | unknown[] | undefined
      const serviceCategories=Array.isArray(categories)?categories:categories?.data
      const carWash=serviceId
        ? ['car_wash','all'].includes(String(serviceAttrs?.service_type)) ||
          (Array.isArray(serviceCategories) && serviceCategories.some(c=>Number((c as {id?:number})?.id ?? c)===3142))
        : Number(category?.id)===3142 || ['car_wash','all'].includes(String(categoryAttrs?.category_type))

      const deadline = Date.parse(String(item.free_rebook_deadline || item.noShowPaymentDeadline || ''))
      const replaced = relation(item.replacedByAppointment)?.id || typeof item.replacedByAppointment === 'number'
      const rebookActionUntil = status === 'Ödeme Bekliyor' && item.noShowMarkedAt && !item.free_rebook_used && !replaced
        ? Number.isFinite(deadline) ? deadline : Date.parse(String(item.noShowMarkedAt)) + 86400000
        : null

      return {
        id: item.id,
        status,
        carWash,
        archivedByUser: item.archived_by_user === true,
        archivedByService: item.archived_by_service === true,
        hiddenByUser: item.hidden_by_user === true,
        hiddenByService: item.hidden_by_service === true,
        mine: Number(customer?.id || 0),
        customerName: searchParams.has('serviceId') ? String(customerAttrs?.name || customerAttrs?.username || 'Müşteri') : undefined,
        customerPhone: searchParams.has('serviceId') && customerAttrs?.phone ? String(customerAttrs.phone) : undefined,
        pastnote: item.pastnote ? String(item.pastnote) : '',
        commission: Number(item.commission_amount || 0),
        commission_rate: item.commission_rate != null ? Number(item.commission_rate) : null,
        commission_amount: item.commission_amount != null ? Number(item.commission_amount) : null,
        commissionRate: item.commission_rate != null ? Number(item.commission_rate) : null,
        commissionAmount: item.commission_amount != null ? Number(item.commission_amount) : null,
        guaranteed: item.is_guaranteed === true,
        deposit: Number(item.depozito_amount || 0),
        panelSlot: panelSlot(item.matchedDate),
        preferredDateTime: item.preferredDateTime || null,
        rebookActionUntil,
        leadGen: !isOnlineAppointment(item),
        ...(searchParams.has('serviceId') ? {
          originalPrice: item.original_price == null ? null : Number(item.original_price),
          campaignDiscount: Number(item.discount_amount || 0),
          walletDiscount: Number(item.wallet_discount || 0),
          claimedAt: item.customerClaimedDelivery && !item.vehicleDelivered ? item.customerClaimedDeliveryAt || null : null,
          sameServiceOnly: !!(item.noshow_service_only || item.noShowMarkedAt || item.noshow_refund_status),
          replacement: !!item.isNoShowReplacement,
          transferred: !!replaced,
          processStartedAt: item.processStartedAt || null,
          autoCompletedAt: item.autoCompletedAt || null,
        } : {}),
        readyAt: item.vehicleReadyAt || null,
        deliveredAt: item.vehicleDeliveredAt || null,
        completedAt: item.CompletedDate || item.autoCompletedAt || null,
        estimatedCompletion: item.estimatedCompletionTime || null,
        updatedAt: String(item.updatedAt || ''),
        attendance: item.katilim_durumu,
        delay: item.gecikme_suresi_dk,
        delayReportedAt: item.gecikme_bildirim_zamani || null,
        claimed: Boolean(item.customerClaimedDelivery) && !item.vehicleDelivered,
        slots: (Array.isArray(item.customer_preferred_slots) && item.customer_preferred_slots.length ? item.customer_preferred_slots : item.status !== 'Tarih Belirlendi' && Array.isArray(matchedDate) ? matchedDate : []).filter((m: { date?: string; timeSlot?: string }) => m?.date && m?.timeSlot).map((m: { date?: string; timeSlot?: string }) => ({ date: String(m.date).slice(0, 10), timeSlot: String(m.timeSlot) })),
        primary: primary?.date && primary.timeSlot ? {date:String(primary.date).slice(0,10),timeSlot:String(primary.timeSlot)} : null,
        proposals: Number(item.date_proposal_count || 0),
        campaign: String(item.campaign_type_applied || 'none'),
        creditServiceAmount: item.platform_kredi_servis_tutari != null ? Number(item.platform_kredi_servis_tutari) : null,
        isTelafi: Boolean(item.isNoShowReplacement || item.is_no_show_replacement) || Number(item.noshow_rebook_generation || 0) > 0,
        delivered: item.vehicleDelivered || item.customerClaimedDelivery,
        received: item.vehicleReceivedAt,
        paid: item.payment_status,
        price: Number(item.total_price || 0),
        paymentMethod: item.payment_provider === 'NOMUPAY_SGATE' ? 'card' : item.paymentMethod,
        refund: item.refund_status,
        refundOption: searchParams.has('serviceId') ? null : refundOption(item),
        completedByUser: item.userCompletionConfirmed,
        completedByService: item.serviceCompletionConfirmed,
        started: item.serviceStartedAt || item.processStartedAt,
        estimated: item.estimatedDuration,
        reported: item.customerReportedInProgress,
        noShowMarked: Boolean(item.noShowMarkedAt),
        review: item.noShowReviewPending,
        rebookUntil: item.free_rebook_used ? null : item.free_rebook_deadline, telafi: searchParams.has("serviceId") ? null : telafiRight(item),
        telafiNote: searchParams.has("serviceId") ? null : telafiNote(item),
        percent: item.refundPercentage,
        duration: item.total_duration,
        issue: item.issueReportedAt && (!item.issueStatus || item.issueStatus==='none') ? 'reported' : item.issueStatus,
        services: Array.isArray(item.selected_services)
          ? item.selected_services.map((h) => h.serviceName)
          : [],
        serviceItems: searchParams.has('serviceId') && Array.isArray(item.selected_services)
          ? item.selected_services.map(h => ({ name: String(h.serviceName || h.name || 'Hizmet'), price: Number(h.price || 0) }))
          : undefined,
        serviceKeys: Array.isArray(item.selected_services)
          ? item.selected_services.map((h) => String(h.serviceKey || '')).filter(Boolean)
          : [],
        offerStatus: String(item.offerStatus || ''),
        offerPrice: Number(item.offerPrice || 0),
        offerDetails: searchParams.has('serviceId') && item.offerPrice && status === 'Onaylandı' &&
          !item.hidden_by_service && !item.archived_by_service ? offerDetails(item) : undefined,
        offerMatchedAt: searchParams.has('serviceId') && item.offerPrice && typeof item.matchedDate === 'string' &&
          Number.isFinite(Date.parse(item.matchedDate)) ? item.matchedDate : undefined,
        isOfferRequest: Boolean(item.isOfferRequest),
        note: String(item.note || ''),
        createdAt: String(item.createdAt || ''),
        appointmentDate,
        timeSlot,
        servicePhone: !searchParams.has('serviceId') && status === 'Onaylandı' &&
          (item.vehicleDelivered || item.customerClaimedDelivery) && serviceAttrs?.phone
          ? String(serviceAttrs.phone) : undefined,
        serviceName: String(serviceAttrs?.name || ''),
        serviceAddress: String(
          serviceAttrs?.address || serviceAttrs?.adress || serviceAttrs?.location || '',
        ),
        serviceId,
        vehicleBrand: String(vehicleAttrs?.brand || ''),
        vehicleModel: String(vehicleAttrs?.model || ''),
        vehiclePlate: String(vehicleAttrs?.plate || ''),
        categoryName: String(categoryAttrs?.name || ''),
      }
    })

    return NextResponse.json({ success: true, data: serviceId ? data.filter(a=>Number(a.serviceId)===Number(serviceId)) : data }, {headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
