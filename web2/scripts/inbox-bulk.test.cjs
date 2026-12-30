const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { createRenderer } = require('./_render.cjs')
const { srcPath } = require('./_paths.cjs')

for (const remove of [false, true]) {
  test((remove ? 'DELETE' : 'PUT') + ' applies confirmed rows before the last response and keeps failed rows', async () => {
    let inbox, finish
    const calls = []
    const pending = new Promise(resolve => { finish = resolve })
    const r = createRenderer({
      globals: { window: new EventTarget() },
      stubs: {
        'next/navigation': { useRouter: () => ({}) },
        './notification-badge': {
          refreshBadge() {},
          readNotifications: async () => [1, 2, 3].map(id => ({ id, read: false })),
        },
        './mobil': {
          token: () => 'mock',
          api: async (path, method, { id }) => {
            calls.push([path, method, id])
            if (id === 3) await pending
            return { success: true, id: id === 2 ? 99 : id }
          },
        },
      },
    })
    const { useInbox } = r.load(srcPath('src/lib/useInbox.ts'))
    function View() {
      inbox = useInbox(false)
      return React.createElement('div')
    }
    r.set(React.createElement(View))
    await r.settle()
    const batch = remove ? inbox.clearAll() : inbox.markAllRead()
    await r.settle()
    assert.deepEqual(calls, [1, 2, 3].map(id => ['/api/user/notifications-full', remove ? 'DELETE' : 'PUT', id]))
    assert.equal(inbox.busy, true)
    assert.equal(inbox.unreadCount, 2)
    finish()
    assert.equal(await batch, false)
    await r.settle()
    assert.deepEqual(inbox.notifications.filter(n => !n.read).map(n => n.id), [2])
    assert.equal(inbox.notifications.length, remove ? 1 : 3)
    assert.match(inbox.error, /^1 bildirim/)
  })
}
