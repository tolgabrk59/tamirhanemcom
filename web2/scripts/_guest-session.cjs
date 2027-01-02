'use strict'
// The panel makes one guest session on a visitor's first real interaction (src/lib/mobil.ts ensureGuest, user decision
// 2026-12-25): every browser probe that lets a guest click on a panel page sees POST /api/mobil?path=guest-auth/login.
// Answered here, for that one request only; the "unexpected write" checks of the probes stay as they are.
//   page.route handler, before its non-GET check:  if (guestLogin(r)) return
//   page.on('request') write recorder:               !isGuestLogin(request, url)
const GUEST = { jwt: 'fixture-guest', user: { id: 81 } }
const isGuestLogin = (request, url) =>
  request.method() === 'POST' && url.pathname === '/api/mobil' && url.searchParams.get('path') === 'guest-auth/login'
/** Fulfils the guest login of `route` and returns true; false when the request is something else. */
const guestLogin = route => {
  const request = route.request()
  if (!isGuestLogin(request, new URL(request.url()))) return false
  void route.fulfill({ status: 200, headers: { 'Cache-Control': 'private, no-store' }, json: GUEST })
  return true
}
module.exports = { GUEST, isGuestLogin, guestLogin }
