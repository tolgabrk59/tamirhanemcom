'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { appPath, srcPath, srcFile } = require('./_paths.cjs')

function tree(...files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'paths-'))
  for (const file of files) {
    const full = path.join(root, 'src', file)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, '')
  }
  return root
}

test('flat layout: appPath returns the direct path', () => {
  const root = tree('app/profilim/randevular/AppointmentList.tsx', 'app/api/user/route.ts')
  assert.equal(appPath('profilim/randevular/AppointmentList.tsx', root),
    path.join(root, 'src', 'app', 'profilim', 'randevular', 'AppointmentList.tsx'))
  assert.equal(srcPath('src/app/api/user/route.ts', root), path.join(root, 'src', 'app', 'api', 'user', 'route.ts'))
})

test('grouped layout: one and nested groups are transparent', () => {
  const root = tree(
    'app/(panel)/profilim/randevular/AppointmentList.tsx',
    'app/(panel)/profilim/(hesap)/favoriler/FavoritePanel.tsx',
    'app/api/user/route.ts',
    'app/(public)/firsatlar/page.tsx',
  )
  assert.equal(appPath('profilim/randevular/AppointmentList.tsx', root),
    path.join(root, 'src', 'app', '(panel)', 'profilim', 'randevular', 'AppointmentList.tsx'))
  assert.equal(appPath('profilim/favoriler/FavoritePanel.tsx', root),
    path.join(root, 'src', 'app', '(panel)', 'profilim', '(hesap)', 'favoriler', 'FavoritePanel.tsx'))
  assert.equal(appPath('firsatlar/page.tsx', root), path.join(root, 'src', 'app', '(public)', 'firsatlar', 'page.tsx'))
  assert.equal(appPath('api/user/route.ts', root), path.join(root, 'src', 'app', 'api', 'user', 'route.ts'))
  assert.equal(srcPath('src/app/profilim/favoriler/FavoritePanel', root),
    path.join(root, 'src', 'app', '(panel)', 'profilim', '(hesap)', 'favoriler', 'FavoritePanel.tsx'))
  assert.equal(srcFile('src/app/api/user/route', root), path.join(root, 'src', 'app', 'api', 'user', 'route.ts'))
  assert.equal(srcFile('src/app/profilim/favoriler/FavoritePanel.tsx', root),
    path.join(root, 'src', 'app', '(panel)', 'profilim', '(hesap)', 'favoriler', 'FavoritePanel.tsx'))
})

test('real checkout: known pages resolve', () => {
  const root = path.resolve(__dirname, '..')
  const relative = file => path.relative(path.join(root, 'src', 'app'), file)
    .split(path.sep).filter(segment => !/^\(.*\)$/.test(segment)).join('/')
  assert.equal(relative(appPath('profilim/randevular/AppointmentList.tsx', root)), 'profilim/randevular/AppointmentList.tsx')
  assert.equal(relative(appPath('api/mobil/route', root)), 'api/mobil/route.ts')
  assert.ok(fs.existsSync(appPath('randevu/page', root)))
})

test('not found: throws with the searched path', () => {
  const root = tree('app/(panel)/profilim/page.tsx')
  assert.throws(() => appPath('profilim/missing.tsx', root), /"profilim\/missing\.tsx" not found/)
})

test('duplicate match: throws and lists both', () => {
  const root = tree('app/randevu/page.tsx', 'app/(panel)/randevu/page.tsx')
  assert.throws(() => appPath('randevu/page.tsx', root), /ambiguous \(2 matches\)/)
})

test('srcPath outside app is resolved from root; group segments are rejected', () => {
  const root = tree('lib/x.ts')
  assert.equal(srcPath('src/lib/x.ts', root), path.join(root, 'src', 'lib', 'x.ts'))
  assert.throws(() => appPath('(panel)/randevu', root), /unsupported/)
})
