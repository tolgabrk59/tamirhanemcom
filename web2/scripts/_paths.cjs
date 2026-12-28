'use strict'
// Route-group-aware path resolver for tests and probes.
// appPath('profilim/randevular/AppointmentList.tsx') returns the real absolute
// path whether the page lives at src/app/profilim/... or under any number of
// "(group)" folders. srcPath('src/app/...') | srcPath('src/lib/x') does the
// same for the logical "src/..." keys the test loaders use.
const fs = require('node:fs')
const path = require('node:path')

const GROUP = /^\(.*\)$/
const cache = new Map()

function listDirs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() || entry.isSymbolicLink() || entry.isFile())
    .map(entry => entry.name)
}

function descend(dirs, segment) {
  const next = []
  const queue = dirs.slice()
  while (queue.length) {
    const dir = queue.shift()
    for (const name of listDirs(dir)) {
      const full = path.join(dir, name)
      if (name === segment) next.push(full)
      else if (GROUP.test(name)) queue.push(full)
    }
  }
  return next
}

function resolveApp(rel, root) {
  const segments = String(rel).replace(/\\/g, '/').replace(/\/+$/, '').split('/')
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || GROUP.test(segment))) {
    throw new Error(`appPath: unsupported app path "${rel}"`)
  }
  const appDir = path.join(root, 'src', 'app')
  let dirs = [appDir]
  for (const segment of segments) {
    if (!dirs.length) break
    const parents = dirs
    dirs = descend(parents, segment)
    // Extensionless keys ("api/mobil/route") resolve to .ts/.tsx/.js files.
    if (!dirs.length && segment === segments[segments.length - 1]) {
      for (const extension of ['.ts', '.tsx', '.js']) {
        dirs = descend(parents, segment + extension)
        if (dirs.length) break
      }
    }
  }
  const matches = dirs.filter(candidate => fs.existsSync(candidate)).map(candidate => path.resolve(candidate))
  if (matches.length === 1) return matches[0]
  const searched = segments.join('/')
  if (matches.length === 0) {
    throw new Error(`appPath: "${searched}" not found under ${appDir} (route groups searched transparently)`)
  }
  throw new Error(`appPath: "${searched}" is ambiguous (${matches.length} matches): ${matches.join(', ')}`)
}

function appPath(rel, root = process.cwd()) {
  const key = `${root}\0${rel}`
  if (!cache.has(key)) cache.set(key, resolveApp(rel, root))
  return cache.get(key)
}

// Logical "src/<rest>" key (with or without extension) -> real filesystem base.
function srcPath(file, root = process.cwd()) {
  const normalized = String(file).replace(/\\/g, '/')
  if (normalized === 'src/app' || normalized.startsWith('src/app/')) {
    return appPath(normalized.slice('src/app/'.length), root)
  }
  return path.resolve(root, normalized)
}

// Loader key (with or without extension) -> readable file; extensionless keys
// pick the existing .ts/.tsx/.js file.
function srcFile(file, root = process.cwd()) {
  const base = srcPath(file, root)
  if (/\.[a-z]+$/i.test(base)) return base
  for (const extension of ['.ts', '.tsx', '.js', '/index.tsx']) {
    if (fs.existsSync(base + extension)) return base + extension
  }
  return base + '.ts'
}

module.exports = { appPath, srcPath, srcFile }
