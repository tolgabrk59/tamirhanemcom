/**
  Where a finished sign-in goes; null keeps the visitor on the page (th-auth opens it in place).
  Owner: always the business panel, whatever page the sign-in happened on (mobile SignIn.tsx:556-560 replaces the
  sign-in with the (tabs) home, which is the Servis Paneli for an owner, CarWashHome.tsx:7997-8002; user decision
  2026-12-28). Only a finished sign-in asks: a restored session never calls this, so a reload keeps its address.
  Customer: only the landing page moves on (with or without a query or hash), to the service hub.
*/
export function loginDestination(pathname: string, search: string, hash: string, owner: boolean): string | null {
  if (owner) return '/isletmem'
  return pathname === '/' ? '/hizmet-sec' : null
}
