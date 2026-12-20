import { makeView } from './view.js'
import { Simulation, preview, strike, R } from './physics.js'
import { Frame, names } from './frame.js'
import { Drill } from './drills.js'
import { Century, shots } from './century.js'
import { recordBreak, showLibrary, shotPicker, rememberShot, ballColours } from './practice.js'
import { sound, unlock } from './audio.js'

const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  dialog = $('settings')
const modalOpen = () => dialog.open || $('library').open || $('result').open
const rules = $('rules').textContent
let saved
let frame = new Frame()
const view = await makeView(canvas, frame.balls)
const state = { angle: -0.0492, zoom: 1, yaw: 0, pitch: 0, tip: { x: 0, y: 0 }, mode: 0 }
let sim,
  stroke,
  drag,
  dirty = true,
  muted = false,
  timeout,
  now = 0,
  last = 0,
  previousMode
const power = $('power')
const speed = () => 0.14 + 7.86 * (power.value / 100) ** 1.5
const ready = () => !sim && !stroke && frame.winner === null && !frame.complete && !frame.played && !modalOpen()
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
function toast(message, ms = 2200) {
  clearTimeout(timeout)
  $('toast').textContent = message
  $('toast').style.opacity = message ? 1 : 0
  timeout = setTimeout(() => ($('toast').style.opacity = 0), ms)
}
function update() {
  dirty = true
  const practice = !!frame.spec
  $('score').hidden = practice
  $('session').hidden = !practice
  $('best').hidden = !practice || !!frame.shot
  $('prevShot').hidden = $('nextShot').hidden = $('footage').hidden = !frame.shot
  $('progress').hidden = $('retry').hidden = !!frame.shot
  $('reviewShot').hidden = !frame.played
  document.querySelector('footer').hidden = !!frame.played
  $('practice').hidden = practice
  $('practice').disabled = $('menuPractice').disabled = $('choose').disabled = !!(sim || stroke)
  $('retry').disabled = !!(sim || stroke)
  $('metric').textContent = frame.spec?.reps ? 'Streak' : 'Break'
  if (frame instanceof Drill) {
    $('drillName').textContent = frame.spec.name
    $('progress').textContent = frame.progress + ' / ' + frame.goal
    $('best').textContent = 'Best ' + frame.best
  }
  $('s1').textContent = frame.score[0]
  $('s2').textContent = frame.score[1]
  $('one').classList.toggle('active', frame.player === 0)
  $('two').classList.toggle('active', frame.player === 1)
  $('run').textContent = frame.run
  $('target').textContent = names[frame.on] ?? 'Colour'
  $('ball').style.setProperty('--ball', ballColours[frame.on] ?? 'linear-gradient(120deg,#fbd340,#199950,#3976ef,#ff64ae)')
  if (frame.shot) {
    const { index, shot } = frame
    $('drillName').textContent = 'Shot ' + (index + 1) + ' / ' + shots.length
    $('prevShot').disabled = !!(sim || stroke || index === 0)
    $('nextShot').disabled = !!(sim || stroke || shot.final)
    $('choose').title = 'Choose a shot'
    $('metric').textContent = shot.before + ' →'
    $('run').textContent = shot.score
    $('footage').href = 'https://www.youtube.com/watch?v=TzASERHqG4Y&t=' + (shot.time - 4) + 's'
    $('advanceShot').textContent = shot.final ? 'All shots' : 'Next shot'
  } else $('choose').title = 'Choose a drill'
  $('percent').textContent = power.value + '%'
  power.style.setProperty('--progress', power.value + '%')
  $('shoot').disabled = power.disabled = !!(sim || stroke || frame.complete || frame.played || frame.winner !== null)
  const { x, y } = state.tip
  const dot = $('tip').firstElementChild
  dot.style.left = 50 + x * 78 + '%'
  dot.style.top = 50 - y * 78 + '%'
  $('resetTip').textContent =
    Math.hypot(x, y) < 0.015
      ? 'Centre'
      : Math.abs(x) > Math.abs(y)
        ? x < 0
          ? 'Left'
          : 'Right'
        : y > 0
          ? 'Follow'
          : 'Draw'
}
function aim(angle) {
  state.angle = angle
  dirty = true
}
function centre() {
  state.tip = { x: 0, y: 0 }
  update()
}
function tip(e) {
  if (!ready()) return
  const r = $('tip').getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width - 0.5,
    y = 0.5 - (e.clientY - r.top) / r.height
  const d = Math.hypot(x, y)
  const k = d < 0.04 ? 0 : Math.min(1.3, 0.48 / d)
  state.tip = { x: k * x, y: k * y }
  update()
}
$('tip').onpointerdown = (e) => {
  $('tip').setPointerCapture(e.pointerId)
  tip(e)
}
$('tip').onpointermove = (e) => {
  if ($('tip').hasPointerCapture(e.pointerId)) tip(e)
}
$('tip').ondblclick = $('resetTip').onclick = () => {
  if (ready()) centre()
}
power.oninput = update
function sounds(kind, v, b) {
  if (!muted) sound(kind, v, b.x)
}
function shoot() {
  if (!ready()) return
  unlock()
  drag = null
  stroke = { start: performance.now() / 1000 }
  update()
}
function release() {
  stroke = null
  if (frame instanceof Drill) frame.saveShot()
  const cue = frame.balls[0]
  strike(cue, state.angle, speed(), state.tip.x, state.tip.y)
  sounds('cue', speed(), cue)
  sim = new Simulation(frame.balls, (kind, v, b, p) => {
    if (kind === 'pot') {
      b.fall = now
      b.pocket = p
    }
    if (v > 0.08 || kind === 'pot') sounds(kind, v, b)
  })
  previousMode = state.mode
  if (state.mode === 1) state.mode = 0
  state.zoom = 1
  update()
}
function finish() {
  const result = frame.finish(sim)
  sim = null
  state.mode = previousMode
  if (frame.shot) {
    rememberShot(frame)
    $('verdict').textContent = result
    update()
    return
  }
  if (frame instanceof Drill) {
    recordBreak(frame)
    if (frame.retry) {
      update()
      toast(result)
      return
    }
    if (frame.complete) {
      update()
      const metric = frame.spec.reps ? 'Best streak' : 'Best break'
      $('summary').textContent = frame.spec.name + ' · ' + frame.shots + ' shots · ' + metric + ' ' + frame.best
      $('result').showModal()
      return
    }
    if (frame.spec.reps) {
      centre()
      drillAim()
      toast(result)
      return
    }
  }
  centre()
  if (frame.winner !== null) {
    dialog.querySelector('h2').textContent = 'Player ' + (frame.winner + 1) + ' wins'
    dialog.querySelector('section').hidden = true
    $('restart').textContent = 'Play again'
    dialog.showModal()
    return
  }
  toast(result + (frame.inHand ? ' · White in hand' : ''))
  aimAtTarget()
}
function aimAtTarget() {
  const [cue, ...objects] = frame.balls
  // Start the next visit facing a visible legal ball, if one is available.
  let fallback
  for (const b of objects.filter(
    (o) => !o.down && (frame.on === null ? o.value > 1 : o.value === frame.on),
  )) {
    const angle = Math.atan2(b.x - cue.x, cue.z - b.z)
    fallback ??= angle
    if (preview(frame, angle, speed(), state.tip).hit === b) {
      aim(angle)
      return
    }
  }
  aim(fallback ?? 0)
}
$('shoot').onclick = shoot
$('camera').onclick = () => {
  if (sim || stroke) return
  state.mode = (state.mode + 1) % 3
  state.zoom = 1
  state.yaw = state.pitch = 0
  toast(['Table view', 'Cue view · Drag to aim', 'Overhead view'][state.mode], 1200)
  dirty = true
}
$('sound').onclick = () => {
  muted = !muted
  if (!muted) unlock()
  $('waves').setAttribute('d', muted ? 'M16 9l6 6m0-6-6 6' : 'M16 9q2 3 0 6M19 6q5 6 0 12')
  $('sound').title = muted ? 'Enable sound (M)' : 'Mute sound (M)'
  $('sound').setAttribute('aria-label', $('sound').title)
}
function openShot(index, retry = false) {
  if (sim || stroke || !shots[index]) return
  $('library').close()
  const keepCamera = !!frame.shot
  if (!saved) saved = { frame, state: { ...state }, power: power.value }
  frame = new Century(index)
  drag = null
  if (!keepCamera) Object.assign(state, { mode: 2, zoom: 1, yaw: 0, pitch: 0 })
  if (!retry) {
    const [white] = frame.balls
    aim(Math.atan2(frame.target.x - white.x, white.z - frame.target.z))
    power.value = 42
    centre()
  }
  let hint = 'Pot in gold · Leave the white in mint'
  if (index === 26) hint = 'The left-handed red for 100'
  if (frame.shot.final) hint = 'Final in-off · Black in gold, white in mint'
  toast(retry ? '' : hint)
  update()
}
function chooseShot() {
  library()
  shotPicker(true, frame.index)
}
$('classic').onclick = () => shotPicker(true, frame.index)
$('allDrills').onclick = () => shotPicker(false)
$('historyPanel').onclick = e => {
  const button = e.target.closest('[data-shot]')
  if (button) openShot(Number(button.dataset.shot))
}
$('prevShot').onclick = () => openShot(frame.index - 1)
$('nextShot').onclick = () => openShot(frame.index + 1)
$('retryShot').onclick = () => openShot(frame.index, true)
$('advanceShot').onclick = () => frame.shot.final ? chooseShot() : openShot(frame.index + 1)
$('choose').onclick = () => frame.shot ? chooseShot() : library()
function drillAim() {
  if (frame.spec.id === 'long') aim(0)
  else aimAtTarget()
}
function startDrill(game) {
  if (!saved) saved = { frame, state: { ...state }, power: power.value }
  frame = game
  stroke = sim = drag = null
  Object.assign(state, { mode: 2, zoom: 1, yaw: 0, pitch: 0 })
  power.value = 42
  centre()
  drillAim()
  toast(game.spec.task, 3400)
}
function resume() {
  frame = saved.frame
  Object.assign(state, saved.state)
  power.value = saved.power
  saved = sim = stroke = drag = null
  update()
  toast('Frame resumed')
}
function library() {
  if (sim || stroke) return
  dialog.close()
  $('result').close()
  showLibrary(!!saved, startDrill)
}
$('library').onclose = () => {
  if (frame.complete && !$('result').open) $('result').showModal()
}
$('result').oncancel = (e) => {
  e.preventDefault()
  library()
}
$('practice').onclick = $('menuPractice').onclick = $('more').onclick = library
$('again').onclick = $('retry').onclick = () => {
  $('result').close()
  startDrill(new Drill(frame.spec, frame.best))
}
$('returnFrame').onclick = $('leave').onclick = () => {
  $('library').close()
  $('result').close()
  resume()
}
$('menu').onclick = () => {
  dialog.querySelector('section').hidden = false
  dialog.querySelector('h2').textContent = saved ? frame.spec.name : 'Game menu'
  $('rules').textContent = saved ? frame.spec.task : rules
  $('restart').textContent = saved ? 'Return to frame' : 'New frame'
  dialog.showModal()
}
$('guides').onchange = () => (dirty = true)
$('restart').onclick = () => {
  dialog.close()
  if (saved) return resume()
  frame = new Frame()
  stroke = sim = drag = null
  Object.assign(state, { angle: -0.0492, yaw: 0, pitch: 0, zoom: 1, mode: 0 })
  power.value = 60
  centre()
  dialog.querySelector('section').hidden = false
  toast('New frame · Player 1 to break')
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointerdown = (e) => {
  if (!ready()) return
  canvas.setPointerCapture(e.pointerId)
  const { clientX: x, clientY: y } = e
  const p = view.ground(x, y),
    cue = frame.balls[0]
  const orbit = e.button === 2 && state.mode === 0
  const place =
    !orbit && state.mode !== 1 && frame.inHand && p && Math.hypot(p.x - cue.x, p.z - cue.z) < R * 1.6
  drag = { x, y, orbit, place }
  if (p && !orbit && !place && !e.shiftKey && state.mode !== 1) aim(Math.atan2(p.x - cue.x, cue.z - p.z))
}
canvas.onpointermove = (e) => {
  if (!drag || !ready()) return
  const { clientX: x, clientY: y } = e
  const dx = x - drag.x,
    dy = y - drag.y
  drag.x = x
  drag.y = y
  if (drag.orbit) {
    state.yaw -= dx * 0.005
    state.pitch = clamp(state.pitch + dy * 0.008, -0.81, 2.4)
  } else if (drag.place) {
    const p = view.ground(x, y)
    if (p) frame.place(p.x, p.z)
  } else if (e.shiftKey || state.mode === 1) aim(state.angle + dx * (e.shiftKey ? 0.00012 : 0.0026))
  else {
    const p = view.ground(x, y),
      a = frame.balls[0]
    if (p) aim(Math.atan2(p.x - a.x, a.z - p.z))
  }
  dirty = true
}
canvas.onlostpointercapture = () => (drag = null)
canvas.onwheel = (e) => {
  e.preventDefault()
  state.zoom = clamp(state.zoom * Math.exp(-e.deltaY * 0.001), 0.82, 2.2)
  dirty = true
}
window.onkeydown = (e) => {
  if (modalOpen()) return
  const key = e.key.toLowerCase()
  if (key === 'escape') return $('menu').click()
  if (key === 'm' && !e.repeat) return $('sound').click()
  if (frame.shot && !sim && !stroke) {
    if (key === '[') return openShot(frame.index - 1)
    if (key === ']') return openShot(frame.index + 1)
    if (frame.played && key === 'r') return openShot(frame.index, true)
  }
  if (!ready()) return
  if (key === 'd' && !e.repeat) return library()
  if (key === 'c' && !e.repeat) return $('camera').click()
  if (key === 'r') centre()
  if (key === ' ') {
    e.preventDefault()
    if (!e.repeat) shoot()
  }
  if (key.startsWith('arrow')) {
    e.preventDefault()
    if (key === 'arrowleft' || key === 'arrowright')
      aim(state.angle + (key === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.00012 : 0.001))
    else {
      power.value = Number(power.value) + (key === 'arrowup' ? 1 : -1)
      update()
    }
  }
}
window.onresize = () => {
  view.resize()
  dirty = true
}
function animate(ms) {
  requestAnimationFrame(animate)
  now = ms / 1000
  const dt = Math.min(0.5, now - last)
  last = now
  if (modalOpen() || (!sim && !stroke && !dirty)) return view.idle(now)
  dirty = false
  state.pull = 0.023 + Number(power.value) * 0.00074
  if (stroke) {
    const phase = (now - stroke.start) / 0.31
    state.pull =
      phase < 0.66
        ? state.pull * (1 + 1.3 * Math.sin(phase * 2.38))
        : 2.3 * state.pull * Math.max(0, (1 - phase) / 0.34)
    if (phase >= 1) release()
  } else if (sim) {
    sim.advance(dt)
    if (sim.done && sim.pots.every((b) => now - b.fall > 0.24)) finish()
  }
  state.showCue = !sim && frame.winner === null && !frame.complete && !frame.played
  state.guide =
    state.showCue && !stroke && $('guides').checked ? preview(frame, state.angle, speed(), state.tip) : null
  if (frame.shot && state.guide?.hit) state.guide.legal = state.guide.hit === frame.target
  state.shot = frame.shot
  state.zone = frame.zone
  state.balls = frame.balls
  view.draw(state, now)
}
update()
toast('')
requestAnimationFrame(animate)
