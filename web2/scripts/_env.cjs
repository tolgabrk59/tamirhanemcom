'use strict'
// Blanks every live-service credential before a browser test starts Next (scripts/_env.test.cjs proves each claim).
// Next's loadEnvConfig (@next/env) only fills keys that are undefined in process.env, so an empty string set here is
// kept and .env.local cannot refill it; a --child started with `env: process.env` inherits the same blanks.
// Only the fake Strapi of a harness stays: the harness points STRAPI_API_URL at its own mock and sets its own
// STRAPI_API_TOKEN after this call. Call it at the top level of a *.browser.cjs, before require('next').
const fs = require('node:fs')
const path = require('node:path')

const LIVE_PREFIXES = ['UPSTASH_', 'NETGSM_', 'TELEGRAM_', 'SMTP_', 'STRAPI_ADMIN_', 'PAYTR_']
const LIVE_KEYS = [
  'STRAPI_API_TOKEN', 'WEB_FORM_TOKEN', 'OTP_FORM_TOKEN', 'GMAIL_APP_PASSWORD', 'VERCEL_OIDC_TOKEN',
  'AI_PROXY_KEY', 'GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GROK_API_KEY', 'OPENAI_API_KEY', 'ZAI_API_KEY',
]
const ENV_FILES = ['.env.local', '.env.production.local', '.env.production', '.env']
// A key that looks like a credential but is neither blanked here nor public stops the harness: the list above must
// learn it first. NEXT_PUBLIC_* values are inlined into the client bundle at build time and are not secrets here.
const CREDENTIAL = /(KEY|TOKEN|SECRET|PASSWORD|PASS)$/
const PUBLIC = /^NEXT_PUBLIC_/

const upper = name => name.toUpperCase()
const isLive = name => LIVE_PREFIXES.some(prefix => upper(name).startsWith(prefix)) || LIVE_KEYS.includes(upper(name))

/** Key names (never values) of the project's .env files, the same files Next loads in production. */
function envFileNames(dir) {
  const names = new Set()
  for (const file of ENV_FILES) {
    const full = path.join(dir, file)
    if (!fs.existsSync(full)) continue
    for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      const name = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1]
      if (name) names.add(name)
    }
  }
  return names
}

/**
 * Defines every live credential of `env` (default process.env) as an empty string: the ones already in the
 * environment, the fixed list, and every covered name found in the project's .env files. Throws when a .env file
 * holds a credential-looking key this helper does not cover, naming the key only. Only the .env files are checked
 * for unknown keys: a token of the shell itself (CI, another tool) is not the app's and is left alone.
 */
function isolateEnv({ dir = path.resolve(__dirname, '..'), env = process.env } = {}) {
  const fromFiles = envFileNames(dir)
  const names = new Set([...Object.keys(env), ...LIVE_KEYS, ...fromFiles])
  const uncovered = [...fromFiles].filter(name => !isLive(name) && !PUBLIC.test(name) && CREDENTIAL.test(upper(name))).sort()
  if (uncovered.length) {
    throw new Error('scripts/_env.cjs: a .env file or the environment holds a credential this helper does not blank yet: ' + uncovered.join(', '))
  }
  for (const name of names) if (isLive(name)) env[name] = ''
  return env
}

module.exports = { isolateEnv, isLive, LIVE_KEYS, LIVE_PREFIXES }
