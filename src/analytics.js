// Queue all tables on the same import so a slow load preserves event order.
const url = '/api/analytics.js'
const loaded = import(/* @vite-ignore */ url).catch(() => null)

// A suspended table keeps its own attempt while a drill or match is in play.
export function trackTable() {
  let tracker, active = false, paused = false
  loaded.then(api => { tracker = api?.analytics('snooker') }).catch(() => {})
  function send(method, ...args) {
    loaded.then(() => tracker?.[method](...args)).catch(() => {})
  }
  function end(method) {
    if (!active) return
    active = false
    send(method)
  }
  return {
    get active() { return active },
    start(mode) {
      if (active) return
      active = true
      paused = false
      send('start', { mode, multiplayer: mode === 'pass-and-play' || mode === 'online' })
    },
    setPaused(value) {
      if (!active || paused === value) return
      paused = value
      send(paused ? 'pause' : 'resume')
    },
    finish() { end('finish') },
    quit() { end('quit') },
    destroy() {
      end('quit')
      send('destroy')
    },
  }
}
