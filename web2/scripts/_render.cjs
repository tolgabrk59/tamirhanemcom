// A small React for unit tests (no DOM in this project): real components with working state, refs, context and
// effects, plus typing, clicking and submitting. Host elements stay plain objects: { type, props, children }.
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const jsxRuntime = require('react/jsx-runtime')
const { srcFile } = require('./_paths.cjs')

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const compiled = new Map()
function compile(file) {
  if (!compiled.has(file)) compiled.set(file, ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText)
  return compiled.get(file)
}

/** stubs: module name → exports. globals: names visible to the loaded modules. strict: new effects run, stop and run again (StrictMode). */
function createRenderer({ stubs = {}, globals = {}, strict = false } = {}) {
  let instance = null, at = 0, dirty = true, root = null, tree = null
  let effects = []
  const instances = new Map(), typed = new Map(), modules = new Map()
  const own = make => { const i = at++; return instance.hooks[i] ??= make() }
  const changed = (a, b) => !a || !b || a.length !== b.length || a.some((value, i) => !Object.is(value, b[i]))
  const memo = (make, deps) => { const slot = own(() => ({})); if (changed(slot.deps, deps)) Object.assign(slot, { value: make(), deps }); return slot.value }
  const effect = layout => (run, deps) => { const slot = own(() => ({ effect: true, fresh: true })); if (changed(slot.deps, deps)) effects.push({ slot, run, layout }); slot.deps = deps }
  const react = {
    ...React,
    useState(initial) {
      const slot = own(() => ({ value: typeof initial === 'function' ? initial() : initial }))
      slot.set ??= next => { const value = typeof next === 'function' ? next(slot.value) : next; if (!Object.is(value, slot.value)) { slot.value = value; dirty = true } }
      return [slot.value, slot.set]
    },
    useRef: value => own(() => ({ current: value })),
    useCallback: (fn, deps) => memo(() => fn, deps),
    useMemo: memo,
    useEffect: effect(false),
    useLayoutEffect: effect(true),
    createContext(value) { const context = { value }; context.Provider = { context }; return context },
    useContext: context => instance.contexts.has(context) ? instance.contexts.get(context) : context.value,
  }
  const all = { react, 'react/jsx-runtime': jsxRuntime, ...stubs }
  function load(file) {
    if (modules.has(file)) return modules.get(file)
    const out = {}
    modules.set(file, out)
    const req = name => {
      if (name in all) return all[name]
      if (!/^(\.|@\/)/.test(name)) return require(name)
      return load(name.startsWith('@/') ? srcFile('src/' + name.slice(2)) : ['.ts', '.tsx'].map(ext => path.resolve(path.dirname(file), name) + ext).find(fs.existsSync))
    }
    new Function('exports', 'require', ...Object.keys(globals), compile(file))(out, req, ...Object.values(globals))
    return out
  }

  const ids = new Map()
  const typeId = type => { if (!ids.has(type)) ids.set(type, ids.size); return ids.get(type) }
  function walk(node, place, contexts, seen) {
    if (node == null || typeof node === 'boolean') return []
    if (Array.isArray(node)) return node.flatMap((child, i) => walk(child, place + '/' + (child?.key ?? i), contexts, seen))
    if (typeof node !== 'object') return [String(node)]
    const { type, props } = node
    const here = place + (node.key != null ? '~' + node.key : '') + ':' + typeId(type)
    if (type === React.Fragment || type === React.Suspense) return walk(props.children, here, contexts, seen)
    if (type.context) return walk(props.children, here, new Map(contexts).set(type.context, props.value), seen)
    if (typeof type === 'function') {
      const mine = instances.get(here) ?? { hooks: [] }
      instances.set(here, mine)
      seen.add(here)
      mine.contexts = contexts
      const before = [instance, at]
      instance = mine; at = 0
      const result = type(props)
      ;[instance, at] = before
      const pending = effects
      effects = []
      const out = walk(result, here, contexts, seen)
      effects = [...effects, ...pending] // children run before their parent
      return out
    }
    return [{ type, props, place: here, children: walk(props.children, here, contexts, seen) }]
  }
  function draw() {
    dirty = false
    effects = []
    const seen = new Set()
    tree = { type: 'root', props: {}, place: '', children: walk(root, '', new Map(), seen) }
    const queue = effects
    for (const [key, gone] of [...instances]) if (!seen.has(key)) { instances.delete(key); for (const slot of gone.hooks) if (slot.effect) slot.stop?.() }
    for (const { slot } of queue) { slot.stop?.(); slot.stop = undefined }
    const run = list => { for (const layout of [true, false]) for (const item of list) if (item.layout === layout) item.slot.stop = item.run() || undefined }
    run(queue)
    const fresh = queue.filter(item => item.slot.fresh)
    for (const { slot } of fresh) slot.fresh = false
    if (!strict) return
    for (const { slot } of fresh) { slot.stop?.(); slot.stop = undefined }
    run(fresh)
  }
  async function settle() {
    for (let turn = 0, quiet = 0; turn < 200; turn++) {
      if (dirty) { draw(); quiet = 0 } else if (++quiet > 3) return
      await new Promise(done => setImmediate(done))
    }
    throw Error('the page does not settle')
  }

  const walkTree = (node, fn, parents = []) => { if (typeof node === 'string') return; fn(node, parents); node.children.forEach(child => walkTree(child, fn, [...parents, node])) }
  const find = test => { const out = []; walkTree(tree, (node, parents) => { if (test(node, parents)) out.push(Object.assign(node, { parents })) }); return out }
  const text = (node = tree) => typeof node === 'string' ? node : node.children.map(text).join('')
  const isBox = node => /^(checkbox|radio)$/.test(node.props.type)
  function current(node) {
    if (typed.has(node.place)) return typed.get(node.place)
    if (isBox(node)) return node.props.checked ?? node.props.defaultChecked ?? false
    return node.props.value ?? node.props.defaultValue ?? ''
  }
  /** What the browser would put in FormData: enabled, named fields; checked boxes only. */
  function entries(form) {
    const out = []
    const visit = node => {
      if (typeof node === 'string' || (node.type === 'fieldset' && node.props.disabled)) return
      if (/^(input|select|textarea)$/.test(node.type) && node.props.name && !node.props.disabled) {
        const value = current(node)
        if (isBox(node)) { if (value) out.push([node.props.name, node.props.value ?? 'on']) }
        else out.push([node.props.name, node.props.type === 'file' ? value : String(value)])
      }
      node.children.forEach(visit)
    }
    visit(form)
    return out
  }
  const one = (test, what) => { const found = find(test); if (found.length !== 1) throw Error(what + ': ' + found.length + ' found'); return found[0] }
  const labelOf = node => node.props['aria-label'] ?? (node.type === 'label' ? text(node) : [...(node.parents ?? [])].reverse().filter(parent => parent.type === 'label').map(text)[0]) ?? ''
  return {
    load, react, settle, find, text, entries, labelOf,
    set(element) { root = element; dirty = true },
    touch() { dirty = true },
    get tree() { return tree },
    get instances() { return instances.size },
    button: label => one(node => node.type === 'button' && text(node).trim() === label, 'button ' + label),
    /** Without waiting: the caller decides when to settle. */
    press(label) { const node = this.button(label); if (node.props.disabled) throw Error('disabled button ' + label); node.props.onClick({ preventDefault() {}, currentTarget: node }) },
    /** By name or whole label; otherwise by a part of the label. */
    input(name) {
      const fields = find(node => /^(input|select|textarea)$/.test(node.type))
      const exact = fields.filter(node => node.props.name === name || labelOf(node).trim() === name)
      const found = exact.length ? exact : fields.filter(node => labelOf(node).includes(name))
      if (found.length !== 1) throw Error('input ' + name + ': ' + found.length + ' found')
      return found[0]
    },
    /** value: text, or true/false for a box; option picks one box of a group. Bubbles to the form like the browser. */
    type(name, value, option) {
      const node = option === undefined ? this.input(name) : one(n => n.type === 'input' && n.props.name === name && n.props.value === option, 'input ' + name + '=' + option)
      const controlled = (isBox(node) ? 'checked' : 'value') in node.props && !!node.props.onChange
      typed.set(node.place, value)
      const target = { name: node.props.name, files: node.props.type === 'file' ? value : undefined }
      Object.defineProperty(target, isBox(node) ? 'checked' : 'value', { get: () => current(node), set: next => { if (node.props.type !== 'file') typed.set(node.place, next) }, enumerable: true })
      const form = [...node.parents].reverse().find(parent => parent.type === 'form')
      node.props.onChange?.({ target })
      form?.props.onChange?.({ target, currentTarget: form })
      if (controlled || node.props.disabled) typed.delete(node.place) // React writes the state back
    },
    submit(form = one(node => node.type === 'form', 'form')) {
      form.reset = () => {}
      return form.props.onSubmit({ preventDefault() {}, currentTarget: form })
    },
    FormData: class { constructor(form) { this.list = form ? entries(form) : [] } append(...entry) { this.list.push(entry) } get(name) { return this.list.find(([key]) => key === name)?.[1] ?? null } getAll(name) { return this.list.filter(([key]) => key === name).map(([, value]) => value) } has(name) { return this.list.some(([key]) => key === name) } },
  }
}

module.exports = { createRenderer, read }
