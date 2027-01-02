/** "0532 123 45 67", "+90 532 ...", "90532..." → "5321234567". Geçersizse null. */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const digits = input.replace(/\D/g, '').replace(/^90/, '').replace(/^0/, '')
  return /^5\d{9}$/.test(digits) ? digits : null
}
