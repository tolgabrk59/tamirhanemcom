/**
  Where a finished sign-in goes; null keeps the visitor on the page (th-auth opens it in place).
  Owner: the business panel, unless already on a panel account page (/isletmem*, /profilim*).
  Customer: only the landing page moves on (with or without a query or hash), to the service hub.
*/
export function loginDestination(pathname: string, search: string, hash: string, owner: boolean): string | null {
  if (owner) return /^\/(isletmem|profilim)(\/|$)/.test(pathname) ? null : '/isletmem'
  return pathname === '/' ? '/hizmet-sec' : null
}
