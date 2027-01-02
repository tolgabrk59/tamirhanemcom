export type Service = { id: number; name: string; service_type?: string; location?: string; picture?: string }
export type Account = { id: number; services?: Service[]; service: Service | null }

const key = (id: number) => 'th-business-' + id
const choices = (account: Account) => account.services ?? (account.service ? [account.service] : [])

export function loginBusiness(account: Account): Service | null {
  const services = choices(account)
  if (services.length < 2) return services[0] ?? null
  // A fresh login uses the last choice, but never trusts an ID missing from the new account response.
  try {
    const latest = window.localStorage.getItem(key(account.id))
    if (latest !== null) return services.find(s => s.id === Number(latest)) ?? null
  } catch {}
  try {
    const previous = window.sessionStorage.getItem(key(account.id))
    return services.find(s => s.id === Number(previous)) ?? null
  } catch { return null }
}

export function selectBusiness(account: Account, requested?: number) {
  const services = choices(account)
  const storageKey = key(account.id)
  let id = requested
  if (id === undefined) {
    try { id = Number(window.sessionStorage.getItem(storageKey)) } catch {}
  }
  const match = services.find(service => service.id === id)
  if (match && requested !== undefined) {
    try { window.sessionStorage.setItem(storageKey, String(match.id)) } catch {}
    try { window.localStorage.setItem(storageKey, String(match.id)) } catch {}
  }
  return { ...account, service: match ?? loginBusiness(account) ?? services[0] ?? null }
}
