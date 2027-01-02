const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/+$/, '')

type InboxResource = 'appointments' | 'notifications' | 'users/me' | 'notifications/preferences'

export async function readInbox(resource: InboxResource, jwt: string) {
  const signal = AbortSignal.timeout(resource === 'notifications/preferences' ? 8000 : 10000)
  const options = { cache: 'no-store', redirect: 'error', headers: { Authorization: 'Bearer ' + jwt }, signal } as const
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(STRAPI_API + '/' + resource, options)
      if (response.ok) return { status: response.status, body: await response.json() }
      await response.body?.cancel().catch(() => {})
      if (attempt || ![500, 502, 503, 504].includes(response.status) || response.headers.has('retry-after')) {
        if (response.status >= 500) console.warn('Inbox GET failed', resource, response.status, 'http')
        return { status: response.status, body: null }
      }
    } catch (error) {
      if (signal.aborted || attempt || !(error instanceof TypeError)) {
        const status = signal.aborted ? 504 : 502
        console.warn('Inbox GET failed', resource, status, error instanceof SyntaxError ? 'json' : 'network')
        return { status, body: null }
      }
    }
    await new Promise(resolve => setTimeout(resolve, 150))
    if (signal.aborted) return { status: 504, body: null }
  }
}
