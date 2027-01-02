import { NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/+$/, '')
const headers = { 'Cache-Control': 'private, no-store' }
const root = '/service-discounts'
const populate = 'populate[service][fields][0]=id&populate[category][fields][0]=name'
type Row = Record<string, unknown>
type Call = (path: string, method?: string, data?: Row) => Promise<Row>

class Failure extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function requireInput(condition: unknown): asserts condition {
  if (!condition) throw new Failure(400, 'İndirim bilgilerini kontrol edin.')
}

function object(value: unknown): value is Row {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function idOf(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null
}

function flat(value: unknown): Row {
  const row = object(value) && 'data' in value ? value.data : value
  if (!object(row)) return {}
  return object(row.attributes) ? { ...row.attributes, id: row.id } : row
}

function upstream(jwt: string, signal: AbortSignal): Call {
  return async (path, method = 'GET', data) => {
    const response = await fetch(base + path, {
      method, signal, cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + jwt, ...(data && { 'Content-Type': 'application/json' }) },
      body: data ? JSON.stringify({ data }) : undefined,
    })
    if (!response.ok) {
      const status = [400, 401, 403, 404, 409, 422, 429].includes(response.status) ? response.status : 502
      throw new Failure(status, 'İndirim işlemi gerçekleştirilemedi.')
    }
    if (response.status === 204 && method === 'DELETE') return {}
    const result: unknown = await response.json()
    if (!object(result) || result.error || result.success === false) throw new Error()
    return result
  }
}

async function checkOwner(call: Call, serviceId: number) {
  const me = flat(await call('/users/me?populate=services'))
  const services = object(me.services) ? me.services.data : me.services
  const owned = [...(Array.isArray(services) ? services : []), me.service].map(flat)
  const service = owned.find(row => idOf(row.id) === serviceId)
  if (!idOf(me.id) || !service || service.service_type === 'car_wash') {
    throw new Failure(403, 'Bu işletmenin indirimlerine erişemezsiniz.')
  }
}

function belongs(row: Row, serviceId: number) {
  return idOf(flat(row.service).id) === serviceId
}

async function checkDiscount(call: Call, serviceId: number, id: number) {
  const row = flat(await call(root + '/' + id + '?populate[service][fields][0]=id'))
  if (idOf(row.id) !== id || !belongs(row, serviceId)) throw new Failure(404, 'İndirim bulunamadı.')
}

function category(value: unknown) {
  const row = flat(value)
  const id = idOf(row.id)
  const name = typeof row.name === 'string' ? row.name.trim() : ''
  return id && name ? { id, name } : null
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((s): s is string => typeof s === 'string').map(s => s.trim()).filter(Boolean))]
}

function normalize(row: Row) {
  const brands = strings(row.applicable_brands)
  const models = object(row.applicable_models) ? row.applicable_models : {}
  return {
    id: idOf(row.id), title: String(row.title ?? ''), description: String(row.description ?? ''),
    category: category(row.category), original_price: row.original_price == null ? null : Number(row.original_price),
    discount_type: row.discount_type === 'fixed_amount' ? 'fixed_amount' : 'percentage',
    discount_value: Number(row.discount_value),
    vehicle_filter_type: row.vehicle_filter_type === 'custom' || row.vehicle_filter_type === 'service_vehicles'
      ? row.vehicle_filter_type : 'all',
    applicable_brands: brands,
    applicable_models: Object.fromEntries(brands.filter(b => Object.hasOwn(models, b)).map(b => [b, strings(models[b])])),
    start_date: String(row.start_date ?? ''), end_date: String(row.end_date ?? ''),
    is_active: row.is_active === true, is_featured: row.is_featured === true,
    views: Number(row.views) || 0, clicks: Number(row.clicks) || 0,
  }
}

async function pages(call: Call, path: string) {
  const rows: unknown[] = []
  for (let page = 1; page <= 100; page++) {
    const result = await call(path + '&pagination[pageSize]=100&pagination[page]=' + page)
    if (!Array.isArray(result.data)) throw new Error()
    rows.push(...result.data)
    const meta = object(result.meta) ? result.meta.pagination : null
    if (!object(meta) || meta.pageCount == null) return rows
    if ((meta.page != null && Number(meta.page) !== page) || !Number.isSafeInteger(meta.pageCount)) throw new Error()
    if (Number(meta.pageCount) <= page) return rows
  }
  throw new Error()
}

function validBrand(name: string) {
  return name.length <= 60 && /^[\p{L}\p{N}][\p{L}\p{N} .&'()+_-]*$/u.test(name) &&
    !Object.hasOwn(Object.prototype, name) && name !== 'prototype'
}

async function list(call: Call, serviceId: number, params: URLSearchParams) {
  const catalog = params.get('catalog')
  if (catalog === 'categories') {
    const rows = await pages(call, '/categories?fields[0]=name')
    return rows.map(category).filter(Boolean)
  }
  if (catalog === 'brands' || catalog === 'models') {
    const brand = params.get('brand')?.trim() || ''
    if (catalog === 'models') requireInput(validBrand(brand))
    const url = catalog === 'brands' ? 'unique-brands' : 'models/' + encodeURIComponent(brand)
    const result = await call('/arac-dataveri/' + url)
    if (!Array.isArray(result.data)) throw new Error()
    return strings(result.data)
  }
  requireInput(catalog === null)
  const rows = await pages(call, root + '?filters[service][id][$eq]=' + serviceId + '&' + populate + '&sort=createdAt:desc')
  return rows.map(flat).filter(row => idOf(row.id) && belongs(row, serviceId)).map(normalize)
}

function filters(data: Row) {
  const type = data.vehicle_filter_type ?? 'all'
  requireInput(type === 'all' || type === 'service_vehicles' || type === 'custom')
  if (type !== 'custom') return { vehicle_filter_type: type, applicable_brands: null, applicable_models: null }
  const brands = strings(data.applicable_brands)
  requireInput(Array.isArray(data.applicable_brands) && brands.length === data.applicable_brands.length &&
    brands.length > 0 && brands.every(validBrand))
  const models = data.applicable_models ?? {}
  requireInput(object(models))
  const entries = Object.entries(models).map(([brand, names]) => {
    const clean = strings(names)
    requireInput(brands.includes(brand) && Array.isArray(names) && clean.length === names.length &&
      clean.every(name => name.length <= 150))
    return [brand, clean]
  })
  return { vehicle_filter_type: type, applicable_brands: brands, applicable_models: Object.fromEntries(entries) }
}

function date(value: unknown) {
  requireInput(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value))
  const time = Date.parse(value)
  requireInput(Number.isFinite(time) && new Date(value.slice(0, 10)).toISOString().slice(0, 10) === value.slice(0, 10))
  return new Date(time).toISOString()
}

async function payload(request: Request, serviceId: number) {
  const raw = await request.text()
  if (raw.length > 65536) throw new Failure(413, 'İndirim bilgisi çok uzun.')
  let body: unknown
  try { body = JSON.parse(raw) } catch { throw new Failure(400, 'Geçersiz istek.') }
  requireInput(object(body) && object(body.data))
  const data = body.data
  requireInput(!('service' in data) || idOf(data.service) === serviceId)
  const { title, description = '', discount_type: type, discount_value: value, original_price: price = null } = data
  requireInput(typeof title === 'string' && title.trim() && title.trim().length <= 100)
  requireInput(typeof description === 'string' && description.trim().length <= 200)
  requireInput(type === 'percentage' || type === 'fixed_amount')
  requireInput(typeof value === 'number' && Number.isFinite(value) && value > 0 && (type !== 'percentage' || value <= 100))
  requireInput(price === null || (typeof price === 'number' && Number.isFinite(price) && price > 0 && (type !== 'fixed_amount' || value <= price)))
  const category = idOf(data.category)
  const start = date(data.start_date), end = date(data.end_date)
  requireInput(category && end > start)
  return {
    title: title.trim(), description: description.trim(), category, original_price: price,
    discount_type: type, discount_value: value, start_date: start, end_date: end, ...filters(data),
  }
}

async function handle(request: Request) {
  try {
    const jwt = getJwtFromRequest(request)
    if (!jwt) throw new Failure(401, 'Giriş yapın.')
    const params = new URL(request.url).searchParams
    const { method } = request
    const edit = method === 'PUT' || method === 'DELETE'
    const serviceId = idOf(params.get('serviceId')), id = idOf(params.get('id'))
    const allowed = ['serviceId']
    if (edit) allowed.push('id')
    if (method === 'GET') allowed.push('catalog', ...(params.get('catalog') === 'models' ? ['brand'] : []))
    for (const key of params.keys()) requireInput(allowed.includes(key) && params.getAll(key).length === 1)
    requireInput(serviceId && (!edit || id))
    const timeout = AbortSignal.timeout(15000)
    const call = upstream(jwt, AbortSignal.any([request.signal, timeout]))
    await checkOwner(call, serviceId)
    if (method === 'GET') return NextResponse.json({ data: await list(call, serviceId, params) }, { headers })
    if (id) await checkDiscount(call, serviceId, id)
    const input = method === 'DELETE' ? undefined : await payload(request, serviceId)
    const result = await call(id ? root + '/' + id : root, method,
      method === 'POST' ? { ...input, service: serviceId } : input)
    const saved = method === 'DELETE' ? id : idOf(flat(result).id)
    if (!saved || (id && saved !== id)) throw new Error()
    return NextResponse.json({ data: { id: saved } }, { headers, status: method === 'POST' ? 201 : 200 })
  } catch (error) {
    const failure = error instanceof Failure ? error : new Failure(502, 'İşlem sonucu doğrulanamadı. Listeyi yenileyin.')
    return NextResponse.json({ message: failure.message }, { status: failure.status, headers })
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
