'use strict'
// scripts/_env.cjs blanks every live credential before a browser test starts Next. Run: node --test scripts/_env.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const helper = path.join(__dirname, '_env.cjs')
const LIVE = [
  'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_IDS',
  'NETGSM_USERNAME', 'NETGSM_PASSWORD', 'NETGSM_HEADER', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_PORT',
  'STRAPI_ADMIN_EMAIL', 'STRAPI_ADMIN_PASSWORD', 'STRAPI_API_TOKEN', 'PAYTR_MERCHANT_KEY', 'PAYTR_MERCHANT_SALT',
  'AI_PROXY_KEY', 'GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GROK_API_KEY', 'OPENAI_API_KEY', 'ZAI_API_KEY',
  'WEB_FORM_TOKEN', 'OTP_FORM_TOKEN', 'GMAIL_APP_PASSWORD', 'VERCEL_OIDC_TOKEN',
]
const KEPT = ['STRAPI_API_URL', 'STRAPI_URL', 'NODE_ENV', 'PATH', 'NEXT_PUBLIC_MAPBOX_TOKEN', 'NEXT_PUBLIC_SITE_URL', 'ZAI_MODEL', 'ZAI_URL']

// A project dir whose .env.local holds every live credential next to plain config, like the real one.
function project(extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-'))
  const lines = [
    '# fixture', ...LIVE.map(name => `${name}=from-env-local`),
    'STRAPI_API_URL=https://from-env-local.invalid/api', 'ZAI_MODEL=from-env-local', 'PROBE_UNBLANKED=from-env-local', ...extra,
  ]
  fs.writeFileSync(path.join(dir, '.env.local'), lines.join('\n') + '\n')
  return dir
}
const gone = dir => fs.rmSync(dir, { recursive: true, force: true })

// The real @next/env of the project runs in a child process, so the test runner's own environment stays untouched.
// `env` is what a --child started with `env: process.env` would receive.
function inChild(dir, body, env = process.env) {
  const script = path.join(dir, 'child.cjs')
  fs.writeFileSync(script, [
    `const { isolateEnv } = require(${JSON.stringify(helper)})`,
    `const { loadEnvConfig } = require(${JSON.stringify(path.join(root, 'node_modules', '@next', 'env'))})`,
    body,
    '',
  ].join('\n'))
  const run = spawnSync(process.execPath, [script], { encoding: 'utf8', env })
  assert.equal(run.status, 0, run.stderr)
  return run.stdout.trim()
}
// Prints [value, isOwnProperty] of each name as one JSON line.
const print = (label, names) => `console.log(${JSON.stringify(label)} + ' ' + JSON.stringify({ ${names.map(name => `${name}: [process.env[${JSON.stringify(name)}], Object.prototype.hasOwnProperty.call(process.env, ${JSON.stringify(name)})]`).join(', ')} }))`
const loadEnv = (dir, reload) => `loadEnvConfig(${JSON.stringify(dir)}, false, { info() {}, error() {} }${reload ? ', true' : ''})`

test('isolateEnv: every live credential becomes an empty string, plain config is kept', () => {
  const dir = project()
  const env = Object.fromEntries([...LIVE, ...KEPT].map(name => [name, 'live-value']))
  const out = require(helper).isolateEnv({ dir, env })
  assert.equal(out, env)
  for (const name of LIVE) assert.equal(env[name], '', name)
  for (const name of KEPT) assert.equal(env[name], 'live-value', name)
  gone(dir)
})

test('isolateEnv: a credential that is only in .env.local (not in the process yet) is defined empty too', () => {
  const dir = project()
  const env = {}
  require(helper).isolateEnv({ dir, env })
  for (const name of LIVE) assert.equal(env[name], '', name)
  for (const name of [...KEPT, 'PROBE_UNBLANKED']) assert.equal(name in env, false, name + ' is not ours to define')
  gone(dir)
})

test('real @next/env loadEnvConfig: blanked keys stay empty (also after a forced reload), an unblanked one is filled', () => {
  const dir = project()
  const names = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'TELEGRAM_BOT_TOKEN', 'NETGSM_PASSWORD', 'STRAPI_API_TOKEN', 'STRAPI_API_URL', 'PROBE_UNBLANKED']
  const out = inChild(dir, [
    `isolateEnv({ dir: ${JSON.stringify(dir)} })`,
    loadEnv(dir),
    print('first', names),
    loadEnv(dir, true),
    print('reloaded', names),
  ].join('\n'))
  const [first, reloaded] = out.split('\n').map(line => JSON.parse(line.slice(line.indexOf(' '))))
  for (const result of [first, reloaded]) {
    for (const name of names.slice(0, 5)) assert.deepEqual(result[name], ['', true], name)
    assert.deepEqual(result.STRAPI_API_URL, ['https://from-env-local.invalid/api', true])
    assert.deepEqual(result.PROBE_UNBLANKED, ['from-env-local', true], 'control: loadEnvConfig really read .env.local')
  }
  gone(dir)
})

test('a --child started with env: process.env inherits the blanks before it runs a single line', () => {
  const dir = project()
  const names = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'TELEGRAM_BOT_TOKEN', 'STRAPI_API_TOKEN', 'PROBE_UNBLANKED']
  // The grandchild is a --child process of a harness: no isolateEnv call of its own, only the inherited environment.
  const grandchild = [`const { loadEnvConfig } = require(${JSON.stringify(path.join(root, 'node_modules', '@next', 'env'))})`, loadEnv(dir), print('grandchild', names)].join('; ')
  const out = inChild(dir, [
    `isolateEnv({ dir: ${JSON.stringify(dir)} })`,
    `const run = require('node:child_process').spawnSync(process.execPath, ['-e', ${JSON.stringify(grandchild)}], { env: process.env, encoding: 'utf8' })`,
    `if (run.status !== 0) throw run.stderr`,
    `process.stdout.write(run.stdout)`,
  ].join('\n'))
  const result = JSON.parse(out.slice(out.indexOf(' ')))
  for (const name of names.slice(0, 4)) assert.deepEqual(result[name], ['', true], name)
  assert.deepEqual(result.PROBE_UNBLANKED, ['from-env-local', true])
  gone(dir)
})

test('fail closed: a credential in .env.local the helper does not cover stops the harness, naming only the key', () => {
  const dir = project(['NEW_PROVIDER_SECRET=s3cret-value'])
  assert.throws(() => require(helper).isolateEnv({ dir, env: {} }), error => {
    assert.match(error.message, /NEW_PROVIDER_SECRET/)
    assert.doesNotMatch(error.message, /s3cret-value/)
    return true
  })
  gone(dir)
})

test('every browser entry point that starts Next blanks the credentials through ./_env.cjs first', () => {
  const scripts = path.join(root, 'scripts')
  const starting = fs.readdirSync(scripts).filter(name => name.endsWith('.browser.cjs')).filter(name => {
    const lines = fs.readFileSync(path.join(scripts, name), 'utf8').split(/\r?\n/).filter(line => !line.trim().startsWith('//'))
    return lines.some(line => /require\(\s*['"]next['"]\s*\)/.test(line))
  })
  assert.ok(starting.length >= 15, 'found the harnesses: ' + starting.join(', '))
  for (const name of starting) {
    const lines = fs.readFileSync(path.join(scripts, name), 'utf8').split(/\r?\n/)
    const code = lines.map((line, index) => [index, line]).filter(([, line]) => !line.trim().startsWith('//'))
    const at = pattern => code.find(([, line]) => pattern.test(line))?.[0] ?? -1
    const next = at(/require\(\s*['"]next['"]\s*\)/)
    const main = at(/require\.main === module/)
    const helperLine = at(/require\(\s*['"]\.\/_env\.cjs['"]\s*\)/)
    const call = at(/^(?=\S).*isolateEnv\(\)/)
    assert.ok(helperLine >= 0, `${name}: require('./_env.cjs') is missing`)
    assert.ok(call >= 0, `${name}: isolateEnv() is never called at the top level`)
    assert.ok(call < next, `${name}: isolateEnv() (line ${call + 1}) must run before require('next') (line ${next + 1})`)
    assert.ok(main < 0 || call < main, `${name}: isolateEnv() (line ${call + 1}) must run before the first require.main branch (line ${main + 1}), so a --child runs it too`)
    assert.doesNotMatch(lines.join('\n'), /['"]TELEGRAM_BOT_TOKEN['"],\s*['"]TELEGRAM_CHAT_IDS['"]/, `${name}: scattered credential list; use isolateEnv()`)
  }
})
