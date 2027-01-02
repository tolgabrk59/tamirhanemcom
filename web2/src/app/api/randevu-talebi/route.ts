import { getServiceBookingInfo, ornekIsletmeMi, ORNEK_ISLETME_ACIKLAMA } from '@/lib/serviceAvailability'
import { telafiPlan, telafiRoot } from '@/lib/telafi'
import { conflictsWithSelection, SERVICE_LABELS, vehicleKind } from '@/lib/washCatalog'
import { MAX_PENDING_APPOINTMENTS, PENDING_LIMIT_MESSAGE, pendingSummary, eligibleCampaign, campaignPricing, giftCampaign, isClosureList, overlapsClosure, preferences, discount, happyNotice, type Campaign, type Item } from '@/lib/wash'
import { NextRequest, NextResponse } from 'next/server'
import { resolveAppointmentCategories } from '@/lib/appointmentCategories'
import { rateLimit } from '@/lib/rate-limit'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

export async function POST(request: NextRequest) {
  try {
    // Rate limit: write preset for POST
    const rateLimitResponse = await rateLimit(request, 'write')
    if (rateLimitResponse) return rateLimitResponse

    const body = await request.json()
    const {
      phone,
      name,
      city,
      district,
      brand,
      model,
      year,
      fuelType,
      category,
      notes,
      service_id,
      appointment_date,
      appointment_time,
      jwt,
      userId,
    } = body

    const fail = (error: string, status = 400) =>
      NextResponse.json({ success: false, error }, { status })
    if (!jwt || !userId) return fail('Telefon doğrulaması gerekiyor.', 401)
    if (body.rebook && (!body.wash || !Number.isSafeInteger(Number(body.rebook)) || Number(body.rebook) < 1))
      return fail('Geçersiz telafi randevusu.')
    const me = await fetch(STRAPI_API + '/users/me', {
      headers: { Authorization: 'Bearer ' + jwt },
      cache: 'no-store',
    })
    if (!me.ok || Number((await me.json()).id) !== Number(userId)) return fail('Oturum geçersiz.', 401)
    const authHeader = { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }

    // Non-wash categories are validated and resolved BEFORE any Strapi write (vehicle, appointment).
    // Malformed, oversized or partially resolved selections are refused; the relation gets the first
    // real id and the note keeps every canonical name beside the location.
    let categoryId: number | null = null
    let categoryNames: string[] = []
    if (!body.wash) {
      const hasList = body.categories !== undefined
      if (hasList && !Array.isArray(body.categories)) return fail('Geçersiz kategori seçimi.')
      const resolved = await resolveAppointmentCategories(hasList ? body.categories : category, authHeader)
      if (resolved.error) return fail(resolved.error)
      if (resolved.names.length && resolved.resolved !== resolved.names.length)
        return fail('Kategori bilgisi doğrulanamadı. Lütfen kategorileri yeniden seçip tekrar deneyin.', 502)
      categoryId = resolved.primaryId
      categoryNames = resolved.canonicalNames
    }

    const keys: string[] = Array.isArray(body.keys) ? body.keys : []
    if (body.wash && (!keys.length || keys.some((key, i) => typeof key !== 'string' ||
      !Object.hasOwn(SERVICE_LABELS, key) || conflictsWithSelection(key, keys.slice(0, i)))))
      return fail('Aynı hizmet iki kez seçilemez.')
    if (body.wash && body.campaign === -1 && !keys.includes('dis_yikama'))
      return fail('Hediye yıkama için Dış Yıkama hizmetini seçin.')
    const sid = Number(service_id)
    if (body.wash && (!Number.isSafeInteger(sid) || sid < 1 || !body.contract))
      return fail('Servis seçin ve sözleşmeyi okuyup onaylayın.')
    const get = async (path: string) => {
      const r = await fetch(STRAPI_API + '/' + path, { headers: authHeader, cache: 'no-store' })
      if (!r.ok) throw new Error('Servis bilgisi alınamadı.')
      return r.json()
    }
    const [record, appointments] = body.wash ? await Promise.all([
      get('services/' + sid),
      get('appointments?populate[service][fields][0]=id&filters[$or][0][status][$eq]=Beklemede&filters[$or][1][status][$eq]=Onayland%C4%B1'),
    ]) : [null, null]
    const rows = Array.isArray(appointments) ? appointments : appointments?.data
    if (body.wash && !Array.isArray(rows)) return fail('Bekleyen randevular doğrulanamadı.', 502)
    const pending = pendingSummary(rows ?? [])
    if (pending.count >= MAX_PENDING_APPOINTMENTS) return fail(PENDING_LIMIT_MESSAGE)
    const service = record?.data?.attributes || record?.data || record
    if (body.wash) {
      if (ornekIsletmeMi(service)) return fail(ORNEK_ISLETME_ACIKLAMA)
      const booking = getServiceBookingInfo(service)
      if (!booking.bookable) return fail(booking.message || 'Randevu alınamıyor.')
      if (!service?.is_insured && !body.ack) return fail('Sigorta uyarısını okuyup onaylayın.')
    }

    // Araç oluştur veya mevcut olanı bul
    let vehicleId = null
    const plate = String(body.plate || '')
      .replace(/\s/g, '')
      .toUpperCase()
    if (!Number(body.vehicle_id) && (!plate || !brand || !model || !year || !fuelType))
      return fail('Araç bilgilerini tamamlayın.')

    try {
      const selected = Number(body.vehicle_id)
      const vehicleSearchRes = await fetch(
        `${STRAPI_API}/vehicles?filters[user][id][$eq]=${userId}${selected ? '&filters[id][$eq]=' + selected : '&filters[brand][$eq]=' + encodeURIComponent(brand) + '&filters[model][$eq]=' + encodeURIComponent(model)}`,
        { headers: authHeader },
      )
      const vehicleSearchData = await vehicleSearchRes.json()

      if (!vehicleSearchRes.ok) return fail('Araç bilgisi doğrulanamadı.')
      if (selected && !vehicleSearchData.data?.some((v: { id: number }) => v.id === selected))
        return fail('Seçilen araç bulunamadı.')
      const matched = vehicleSearchData.data?.find(
        (v: { id: number; attributes?: { plate?: string; brand: string; model: string } }) =>
          selected ? v.id === selected : v.attributes?.plate?.replace(/\s/g, '').toUpperCase() === plate,
      )
      if (matched) {
        const saved = matched.attributes || matched
        if (body.wash && (saved.vehicle_type || saved.model) &&
          vehicleKind(String(saved.model || ''), saved.vehicle_type) !== body.vehicle_body_type)
          return fail('Seçilen araç tipi kayıtlı aracın fiyat sınıfıyla eşleşmiyor. Aracı yeniden seçip fiyatları kontrol edin.')
        vehicleId = matched.id
      } else {
        // Strapi's create action stores model but does not persist vehicle_type.
        if (body.wash && vehicleKind(String(model)) !== body.vehicle_body_type)
          return fail('Seçilen araç tipi modelin fiyat sınıfıyla eşleşmiyor. Modeli yeniden seçip fiyatları kontrol edin.')
        const vehicleRes = await fetch(`${STRAPI_API}/vehicles`, {
          method: 'POST',
          headers: authHeader,
          body: JSON.stringify({
            data: {
              brand,
              model,
              plate,
              year: year ? parseInt(year) : 2020,
              fuelType: fuelType || 'Benzin',
              user: userId,
              publishedAt: new Date().toISOString(),
            },
          }),
        })
        const vehicleResult = await vehicleRes.json()
        if (!vehicleRes.ok) return fail(vehicleResult.error?.message || 'Araç kaydedilemedi.')
        if (vehicleRes.ok && vehicleResult.data) {
          vehicleId = vehicleResult.data.id
        }
      }
    } catch (e: unknown) {
      console.error('[randevu-talebi] Araç işlemi hatası:', e instanceof Error ? e.name : 'Hata')
    }

    if (!vehicleId) return fail('Araç kaydedilemedi. Bilgileri kontrol edin.')
    if (body.wash) {
      const [config, closed] = await Promise.all([
        get('app-config'),
        get('saat-kapatmalari/servis/' + sid),
      ])
      const items: Item[] = keys.map((serviceKey) => {
        const p = service.car_wash_pricing?.[serviceKey]?.[body.vehicle_body_type]
        return {
          serviceKey,
          serviceName: SERVICE_LABELS[serviceKey],
          price: p?.active ? Number(p.price) : 0,
          duration: Number(p?.duration),
        }
      })
      if (
        !items.length ||
        items.some((i) => !(i.price > 0) || !Number.isInteger(i.duration) || i.duration < 0)
      )
        return fail('Hizmet seçimi veya fiyat değişti.')
      const duration = items.reduce((n, i) => n + i.duration, 0)
      let c: Campaign | undefined
      if (body.campaign === -1) {
        const status = (await get('platform-loyalty/my-status')).data
        if (service.is_platform_loyalty_eligible && (status?.hasAvailableReward || status?.availableRewards > 0))
          c = giftCampaign(service.car_wash_pricing?.dis_yikama?.[body.vehicle_body_type])
      } else if (body.campaign) {
        const campaigns = await get('wash-home-campaigns/grouped')
        c = campaigns.data.flatMap((g: { campaigns: Campaign[] }) => g.campaigns)
          .find((x: Campaign) => x.id === body.campaign && x.service?.id === sid)
        if (c?.campaign_type === 'first_wash' || c?.campaign_type === 'loyalty') {
          const status = await get('service-user-wash-counts/my-status/' + sid)
          c = eligibleCampaign(c, status.data, pending.firstWashServices.has(sid))
          if (!c) return fail('Bu kampanyayı şu anda kullanamıyorsunuz.')
        }
      }
      let slots
      try {
        slots = preferences(
          [
            { date: appointment_date, time: appointment_time },
            ...(Array.isArray(body.alternatives) ? body.alternatives : []),
          ],
          duration,
          service,
          Date.now(),
          c,
        )
      } catch (e) {
        return fail((e as Error).message)
      }
      const times = slots[0]
      const periods = closed?.data
      if (!isClosureList(periods)) return fail('Kapalı saatler doğrulanamadı. Lütfen tekrar deneyin.', 502)
      if (slots.some(s => overlapsClosure(periods, s.date, s.time, duration)))
        return fail('Bu saat kapalı. Başka bir saat seçin.')
      const { savings, services } = campaignPricing(c, items, body.vehicle_body_type, appointment_date, appointment_time)
      if (
        c &&
        savings &&
        slots.some((s) => discount(c, items, body.vehicle_body_type, s.date, s.time) !== savings)
      )
        return fail(happyNotice(c))
      const gross = items.reduce((n, i) => n + i.price, 0),
        total = Math.round((gross - savings) * 100) / 100
      if (body.total_price !== total || (body.campaign && !savings))
        return fail('Fiyat veya kampanya değişti. Lütfen tekrar kontrol edin.')
      const mode = config.features?.paymentMode
      if (!['enabled', 'lead_gen'].includes(mode) || mode !== body.mode)
        return fail('Ödeme ayarları değişti. Sayfayı yenileyin.')
      const originId = Number(body.rebook)
      if (!originId && mode === 'enabled') {
        if (body.method !== 'card' && body.method !== 'wallet') return fail('Ödeme yöntemi seçin.')
        if (service.yalniz_cuzdan === true && body.method !== 'wallet')
          return fail('Bu işletmede yalnızca TamirHanem Cüzdanı ile ödeme yapılabilir.')
      }
      let rebook: Record<string, unknown> = {}
      let rebookMethod: 'card' | 'wallet' | null = null
      if (originId) {
        const entries = await get(
          'appointments?includeArchived=true&filters[id][$eq]=' +
            originId +
            '&populate[replacedByAppointment][fields][0]=id&populate[service][fields][0]=id&populate[vehicle][fields][0]=id&populate[user][fields][0]=id' +
            '&populate[createdFromAppointment][fields][0]=id&populate[createdFromAppointment][fields][1]=paymentMethod&populate[createdFromAppointment][fields][2]=total_price',
        )
        const rows = Array.isArray(entries) ? entries : entries.data
        const row = (Array.isArray(rows) ? rows : []).find(
          (a: { id: number }) => Number(a.id) === originId,
        )
        const origin = row ? { ...row, ...row.attributes } : null
        const owner = Number(origin?.user?.data?.id || origin?.user?.id) || 0
        if (!origin || owner !== Number(userId))
          return fail('Orijinal randevu bulunamadı veya size ait değil.')
        // Strapi's find ignores filters[id] and returns every row: the chain root is resolved from
        // the same actor-filtered rows (full, includeArchived), never from the partial parent.
        const ownedRows = (Array.isArray(rows) ? rows : []).map((row: any) => ({ ...row, ...row.attributes }))
          .filter((row: any) => Number(row.user?.data?.id ?? row.user?.id) === Number(userId))
        const root = telafiRoot(origin, ownedRows)
        const plan = telafiPlan(origin, {
          serviceId: sid,
          vehicleId,
          keys,
          net: total,
          campaign: !!body.campaign,
          paymentMode: mode,
        }, Date.now(), root, ownedRows)
        if ('error' in plan) return fail(plan.error)
        rebook = plan.payload
        if (plan.scenario === 'other' || plan.scenario === 'late_cancel') {
          if (mode === 'enabled' && plan.diff > 0.01 && body.priceDiffAction !== rebook.priceDiffAction)
            return fail('Fiyat farkı iadesini orijinal ödeme yöntemiyle onaylayın.')
        }
        rebookMethod = plan.paymentMethod
      }
      const paymentMethod = mode === 'lead_gen' ? null : originId ? rebookMethod : body.method
      // Expo preserves the selected method on free orders but skips card initialization.
      const card = !originId && paymentMethod === 'card' && total > 0
      const now = new Date().toISOString()
      const payload = {
        vehicle: vehicleId,
        service: sid,
        selected_services: services,
        total_price: total,
        total_duration: duration,
        matchedDate: slots.map((s) => ({ date: s.date, timeSlot: s.time + '-' + s.end })),
        availableDates: Array.from(new Set(slots.map((s) => s.date))),
        preferredDateTime: times.start,
        status: 'Beklemede',
        vehicleType: body.vehicle_body_type,
        paymentMethod,
        payment_status: mode === 'lead_gen' || paymentMethod === 'wallet' ? 'paid' : 'pending',
        wallet_discount: 0,
        original_price: gross,
        discount_amount: savings,
        platform_loyalty_reward_used: c?.campaign_type === 'platform_loyalty',
        campaign_type_applied: c?.campaign_type || 'none',
        distance_contract_accepted: true,
        distance_contract_version: 'v1.4',
        distance_contract_accepted_at: now,
        uninsured_acknowledged: body.ack === true,
        uninsured_acknowledged_at: body.ack ? now : null,
        service_is_insured_snapshot: service.is_insured === true,
        note: notes || '',
        ...rebook,
      }
      const r = await fetch(STRAPI_API + (card ? '/payment/initialize-card' : '/appointments'), {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify(
          card ? { appointment_payload: payload, chargeable_amount: total, client: 'web' } : { data: payload },
        ),
      })
      const result = await r.json()
      if (!r.ok || result.success === false)
        return fail(result.error?.message || result.message || 'Randevu oluşturulamadı.')
      if (card) {
        const link = result.paymentData?.redirectUrl
        if (!result.pendingPaymentId || !link || new URL(link).protocol !== 'https:')
          return fail('Ödeme bağlantısı alınamadı.')
        return NextResponse.json({ pending: result.pendingPaymentId, link })
      }
      const id = result.data?.id || result.id
      return id ? NextResponse.json({ success: true, id }) : fail('Kayıt doğrulanamadı.', 502)
    }
    let preferredDateTime = null
    let availableDates = null

    if (appointment_date && appointment_time) {
      preferredDateTime = `${appointment_date}T${appointment_time}:00+03:00`
      availableDates = [{ date: appointment_date, timeSlot: `${appointment_time}-${appointment_time}` }]
    } else {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)
      const dateStr = tomorrow.toISOString().split('T')[0]
      preferredDateTime = `${dateStr}T10:00:00+03:00`
      availableDates = [{ date: dateStr, timeSlot: '10:00-12:00' }]
    }

    // Randevu oluştur
    const response = await fetch(`${STRAPI_API}/appointments`, {
      method: 'POST',
      headers: authHeader,
      body: JSON.stringify({
        data: {
          user: userId,
          vehicle: vehicleId,
          service: service_id ? parseInt(service_id) : null,
          category: categoryId,
          status: 'Beklemede',
          note: [
            `${city}${district ? ' / ' + district : ''}`,
            categoryNames.length ? 'Kategoriler: ' + categoryNames.join(', ') : '',
          ].filter(Boolean).join(' | '),
          faultDescription: notes || null,
          preferredDateTime,
          availableDates,
          isQuickService: true,
        },
      }),
    })

    const result = await response.json()

    if (!response.ok || !(result.data?.id || result.id)) {
      console.error('[randevu-talebi] Strapi randevu oluşturulamadı:', response.status)
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'APPOINTMENT_CREATION_FAILED',
            message: 'Randevu oluşturulamadı. Lütfen tekrar deneyin.',
          },
        },
        { status: 500 },
      )
    }

    return NextResponse.json({
      success: true,
      id: result.data?.id || result.id,
      message: 'Randevu talebiniz alındı. En kısa sürede sizinle iletişime geçeceğiz.',
    })
  } catch (error: unknown) {
    console.error(
      '[randevu-talebi] Randevu talebi hatası:',
      error instanceof Error ? error.name : 'Hata',
    )
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Randevu talebi işlenirken bir hata oluştu.',
        },
      },
      { status: 500 },
    )
  }
}
