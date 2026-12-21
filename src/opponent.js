const $ = id => document.getElementById(id)

// One worker per frame. Leaving or conceding cancels any outstanding search.
export class Opponent {
  constructor(name, starter, failed) {
    this.name = name
    this.starter = starter
    this.power = 60
    this.fast = false
    this.worker = new Worker(new URL('./computer.worker.js', import.meta.url), { type: 'module' })
    this.worker.onerror = failed
    this.worker.onmessage = ({ data }) => { this.input = data }
  }

  stop() {
    this.worker.onmessage = this.worker.onerror = null
    this.worker.terminate()
    this.input = null
  }

  think(frame) {
    this.elapsed = 0
    this.worker.postMessage({ frame, level: this.name.toLowerCase() })
  }

  // Settle onto the chosen line, feather the cue, then hand over the exact
  // input for a normal stroke. The game clock stops while the menu is open.
  lineUp(dt, state, applyInput) {
    const { angle, power } = this.input
    if (!this.elapsed) {
      this.offset = Math.sign(Math.sin(state.angle - angle)) * .036
      applyInput(this.input)
      $('turn').textContent = 'Aiming…'
    }
    this.elapsed += dt
    const t = Math.min(1, this.elapsed / 1.15)
    state.angle = angle + this.offset * (1 - t) ** 3
    state.pull = .023 + power * .00074 + .024 * Math.sin(2 * Math.PI * t) ** 2
    if (t < 1) return false
    this.input = null
    return true
  }

  update(frame, moving) {
    $('hostName').textContent = 'You'
    $('guestName').textContent = this.name
    $('turn').textContent = moving || frame.winner !== null ? '' :
      frame.player === 0 ? 'Your turn' : this.elapsed ? 'Aiming…' : 'Thinking…'
    $('fastForward').setAttribute('aria-pressed', String(this.fast))
    $('fastForward').querySelector('span').textContent = this.fast ? 'Normal speed' : 'Fast forward'
    if (frame.winner === null) return
    $('matchTitle').textContent = frame.winner ? this.name + ' wins' : 'You win'
    $('matchScore').textContent = 'You   ' + frame.score[0] + ' – ' + frame.score[1] + '   ' + this.name
    $('matchStatus').textContent = this.starter ? 'You break next.' : this.name + ' breaks next.'
    $('rematch').disabled = false
  }
}
