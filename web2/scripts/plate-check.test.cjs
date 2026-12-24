const { appPath } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')

const source = fs.readFileSync(appPath('api/user/vehicles/route.ts'), 'utf8')
const {outputText} = ts.transpileModule(source, {compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
}})

test('plate check forwards the session and encoded plate only to the vehicle lookup', async () => {
  const requests = []
  const modules = {
    'next/server': {NextResponse: Response},
    '@/lib/auth': {getJwtFromRequest: req => req.jwt},
    '@/lib/profileRules': {},
    '@/lib/vehicleRules': {isCountryCode: code => /^[A-Z]{2}$/.test(code)},
  }
  const route = {}
  const lookup = async (url, options) => {
    requests.push([url, options])
    return Response.json({valid:false, message:'format'})
  }
  new Function('exports','require','fetch','process',outputText)(
    route, name => modules[name], lookup, {env:{STRAPI_API_URL:'https://example.test/api'}})
  const url = 'https://example.test/api/user/vehicles?check=AB%20%26%2012&countryCode=DE'
  assert.equal((await route.GET({url})).status,400)
  assert.equal(requests.length,0)
  const response = await route.GET({url,jwt:'fixture'})
  assert.equal((await response.json()).valid,false)
  assert.deepEqual(requests, [[
    'https://example.test/api/vehicles/check-plate?plate=AB%20%26%2012&countryCode=DE',
    {headers:{Authorization:'Bearer fixture'},cache:'no-store'}
  ]])
})
