import { readOptions, setupMenu } from './menu.js'
import { makeView } from './view.js'
import { Simulation, preview, strike, launchSpeed, R, guideLengths } from './physics.js'
import { Frame, names } from './frame.js'
import { Drill } from './drills.js'
import { Replay, showReplays, rememberShot, readReplayLink, setReplayLink, copyReplayLink } from './replay.js'
import { recordBreak, showLibrary } from './practice.js'
import { ballColours } from './tablePreview.js'
import { rolling, setMuted, sound, unlock } from './audio.js'
import { Match } from './match.js'
import { setupLobby, playerName, updateMatch } from './lobby.js'
import { Opponent } from './opponent.js'
import { trackTable } from './analytics.js'

const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  dialog = $('settings')
// Standalone Vite serves only Snooker, without the shared selector.
if (location.pathname === '/' || location.pathname === '/index.html') $('backToMenu').href = 'http://127.0.0.1:8787/'
const dialogs = [...document.querySelectorAll('dialog')]
const modalOpen = () => dialogs.some(d => d.open)
let saved, match, opponent, offline
let play = trackTable()
// Offline dialogs pause the table. An online frame continues behind the menu.
const syncPause = () => play.setPaused(match?.current ? match.paused : modalOpen())
const menus = new MutationObserver(syncPause)
for (const d of dialogs) menus.observe(d, { attributeFilter: ['open'] })
let frame = new Frame()
const options = readOptions()
const view = await makeView(canvas, frame.balls, options.quality)
const home = { zoom: 1, yaw: 0, pitch: 0, panX: 0, panY: 0 }
const defaultCueHeight = 0.28
const state = { ...home, cueHeight: defaultCueHeight, angle: -0.0492, tip: { x: 0, y: 0 }, mode: 0 }
let sim,
  stroke,
  drag,
  dirty = true,
  muted = false,
  timeout,
  now = 0,
  last = 0,
  previousMode
let guides
const { openMenu, level, matchLevel } = setupMenu(options, (difficulty, colour, quality) => {
  guides = guideLengths[difficulty]
  view.setCloth(colour)
  view.setQuality(quality)
  dirty = true
}, view.resolution)
if (!guides) aim(neutralAim())
const power = $('power')
const speed = () => launchSpeed(power.value, state.tip)
const watching = () => !!opponent && frame.player === 1 && frame.winner === null
const canShoot = () => !sim && !stroke && frame.winner === null && !frame.complete && !frame.played &&
  !watching() && (!match || match.myTurn)
const ready = () => canShoot() && !modalOpen()
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
function toast(message, ms = 2200) {
  clearTimeout(timeout)
  $('toast').textContent = message
  $('toast').style.opacity = message ? 1 : 0
  timeout = setTimeout(() => ($('toast').style.opacity = 0), ms)
}
function update() {
  dirty = true
  $('score').hidden = !!saved
  $('session').hidden = !saved
  $('best').hidden = !(frame instanceof Drill)
  $('prevShot').hidden = $('nextShot').hidden = $('footage').hidden = $('copyShot').hidden = !frame.shot
  $('progress').hidden = $('retry').hidden = !!frame.shot
  $('reviewShot').hidden = !frame.played
  const online = !!match?.current
  const versus = online || !!opponent
  document.querySelector('footer').hidden = !!frame.played || (online && !match.myTurn) || watching()
  $('fastForward').hidden = !watching()
  canvas.classList.toggle('spectating', watching() && state.mode === 0)
  $('computer').hidden = $('online').hidden = $('practice').hidden = $('replay').hidden = !!saved || versus
  for (const id of ['computer', 'menuComputer', 'online', 'menuOnline', 'practice', 'menuPractice', 'replay', 'menuReplay', 'choose', 'retry'])
    $(id).disabled = !!(sim || stroke)
  $('score').classList.toggle('named', versus)
  $('hostName').hidden = $('guestName').hidden = $('turn').hidden = !versus
  $('leaveRoom').textContent = opponent ? 'Leave match' : 'Leave room'
  if (opponent) opponent.update(frame, sim || stroke)
  if (online) updateMatch(match)
  $('metric').textContent = frame.spec?.reps ? 'Streak' : 'Break'
  if (frame instanceof Drill) {
    $('drillName').textContent = frame.spec.reps?.[frame.progress]?.name ?? frame.spec.name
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
    $('drillName').textContent = 'Shot ' + (index + 1) + ' / ' + frame.replay.shots.length
    $('prevShot').disabled = !!(sim || stroke || index === 0)
    $('nextShot').disabled = !!(sim || stroke || shot.final)
    $('choose').title = 'Choose a shot'
    $('metric').textContent = shot.before + ' →'
    $('run').textContent = shot.score
    $('footage').href = frame.replay.video + '&t=' + Math.max(0, shot.time - 4) + 's'
    $('advanceShot').textContent = shot.final && frame.target.down ? 'All shots' : 'Continue'
  } else $('choose').title = 'Choose a drill'
  $('percent').textContent = power.value + '%'
  power.style.setProperty('--progress', power.value + '%')
  $('shoot').disabled = power.disabled = $('tipZoom').disabled = !canShoot()
  const { x, y } = state.tip
  for (const id of ['tip', 'tipPad']) {
    const dot = $(id).firstElementChild
    dot.style.left = 50 + x * 78 + '%'
    dot.style.top = 50 - y * 78 + '%'
  }
  const mm = n => (Math.abs(n) * R * 1000).toFixed(1) + ' mm'
  const offsets = []
  if (Math.abs(x) > 0.002) offsets.push((x < 0 ? 'Left ' : 'Right ') + mm(x))
  if (Math.abs(y) > 0.002) offsets.push((y < 0 ? 'Draw ' : 'Follow ') + mm(y))
  $('tipReadout').textContent = offsets.join(matchMedia('(max-height: 520px)').matches ? '\n' : ' · ') || 'Centre'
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
const picker = $('tipPicker')
function showPicker(open) {
  picker.hidden = !open
  $('tip').setAttribute('aria-expanded', String(open))
  $('tipZoom').setAttribute('aria-expanded', String(open))
  $('tipZoom').title = open ? 'Close cue ball zoom' : 'Enlarge cue ball'
}
$('tipZoom').onclick = () => {
  if (ready()) showPicker(picker.hidden)
}
function placeTip(e, pad) {
  if (!ready()) return
  const r = pad.getBoundingClientRect()
  let x = e.clientX - r.left - r.width / 2
  let y = r.top + r.height / 2 - e.clientY
  if (pad === $('tipPad')) {
    // Make pure side and straight follow/draw easy to select under a finger.
    if (Math.abs(x) < 3) x = 0
    if (Math.abs(y) < 3) y = 0
  } else if (Math.hypot(x, y) < r.width * 0.04) {
    return centre()
  }
  const k = Math.min(1.3 / r.width, 0.48 / Math.hypot(x, y))
  state.tip = { x: k * x, y: k * y }
  update()
}
let expandedDrag = false
for (const pad of [$('tip'), $('tipPad')]) {
  pad.onpointerdown = e => {
    if (!ready() || !e.isPrimary) return
    pad.setPointerCapture(e.pointerId)
    expandedDrag = pad === $('tip') && (e.pointerType === 'touch' || matchMedia('(max-width: 780px)').matches)
    if (expandedDrag) showPicker(picker.hidden)
    else placeTip(e, pad)
  }
  pad.onpointermove = e => {
    if (!e.isPrimary || !pad.hasPointerCapture(e.pointerId)) return
    if (!expandedDrag) return placeTip(e, pad)
    // Allow sliding straight from the small control onto the enlarged ball.
    if (picker.hidden) return
    const r = $('tipPad').getBoundingClientRect()
    if (Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) <= r.width / 2)
      placeTip(e, $('tipPad'))
  }
}
$('tip').ondblclick = () => {
  if (ready() && !expandedDrag) centre()
}
$('tip').onclick = e => {
  if (ready() && e.detail === 0) showPicker(picker.hidden)
}
$('tipCentre').onclick = $('resetTip').onclick = () => {
  if (ready()) centre()
}
$('tipDone').onclick = () => showPicker(false)
document.addEventListener('pointerdown', e => {
  if (!picker.hidden && !$('spin').contains(e.target)) showPicker(false)
}, true)
power.oninput = update
document.addEventListener('visibilitychange', () => {
  if (document.hidden) rolling(null)
})
function shoot() {
  if (!ready()) return
  if (!muted) unlock()
  drag = null
  if (match) return match.shoot(shotInput())
  // The initial rack and replay links can be viewed without ever playing.
  if (frame.shot) play.start('challenge')
  else if (!opponent && !saved) play.start('pass-and-play')
  if (opponent) opponent.power = power.value
  stroke = { start: performance.now() / 1000 }
  update()
}
function release() {
  stroke = null
  frame.saveShot?.()
  const cue = frame.balls[0]
  strike(cue, state.angle, speed(), state.tip.x, state.tip.y)
  if (!muted && !document.hidden) sound('cue', speed(), cue, view.scene.camera)
  sim = new Simulation(frame.balls, (kind, v, b, p, fullness) => {
    if (kind === 'pot') {
      b.fall = now
      b.pocket = p
    }
    // Space impacts within the frame according to the simulation time remaining.
    if (!muted && !document.hidden && (v > 0.04 || kind === 'pot'))
      sound(kind, v, b, view.scene.camera, fullness, Math.max(0, 0.018 - sim.acc))
  })
  previousMode = state.mode
  if (state.mode !== 0 && !opponent) state.zoom = 1
  if (state.mode === 1) state.mode = 0
  update()
}
function finish() {
  if (match) {
    const finished = sim
    sim = null
    state.mode = previousMode
    if (match.room.isHost) match.settle(frame, frame.finish(finished))
    else update() // Wait for the host's score and settled positions.
    return
  }
  let result = frame.finish(sim)
  sim = null
  state.mode = previousMode
  if (opponent) {
    result = result.replace(/Player ([12])/, (_, n) => n === '1' ? 'you' : opponent.name)
    if (frame.winner !== null) return endComputerFrame()
    if (watching()) {
      opponent.think(frame)
      update()
      toast(result, 1200)
      return
    }
    opponent.fast = false
    power.value = opponent.power
  }
  if (frame.shot) {
    if (frame.shot.final && frame.target.down) play.finish()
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
      play.finish()
      update()
      const metric = frame.spec.reps ? 'Best streak' : 'Best break'
      $('summary').textContent = frame.spec.name + ' · ' + frame.shots + ' shots · ' + metric + ' ' + frame.best
      $('result').showModal()
      return
    }
    if (frame.spec.reps) {
      centre()
      drillAim()
      toast(frame.zone ? 'Pot the red and stop the white inside the gold ring.' : result)
      return
    }
  }
  centre()
  if (frame.winner !== null) {
    play.finish()
    openMenu(null, frame.winner)
    return
  }
  toast(result + (frame.inHand ? ' · White in hand' : ''))
  aimAtTarget()
}
// Unassisted visits face the far end of the table without selecting a ball.
function neutralAim() {
  return frame.balls[0].z < 0 ? Math.PI : 0
}
function aimAtTarget() {
  if (!guides) return aim(neutralAim())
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
  if ((sim || stroke) && !watching()) return
  // The cue camera follows the shot line, so use a fixed view in motion.
  state.mode = sim ? (state.mode === 0 ? 2 : 0) : (state.mode + 1) % 3
  if (sim) previousMode = state.mode
  drag = null
  Object.assign(state, home)
  toast(['Table view', watching() ? 'Cue view' : 'Cue view · Drag ↔ to aim, ↕ for height', 'Overhead view'][state.mode], 1600)
  update()
}
$('sound').onclick = () => {
  muted = !muted
  setMuted(muted)
  $('waves').setAttribute('d', muted ? 'M16 9l6 6m0-6-6 6' : 'M16 9q2 3 0 6M19 6q5 6 0 12')
  $('sound').title = muted ? 'Enable sound (M)' : 'Mute sound (M)'
  $('sound').setAttribute('aria-label', $('sound').title)
}
function holdTable() {
  const held = { frame, state: { ...state }, power: power.value }
  // Reuse the page tracker unless a live attempt needs to stay on hold.
  if (play.active) {
    play.setPaused(true)
    held.play = play
    play = trackTable()
  }
  return held
}
function restoreTable(held) {
  if (held.play) {
    play.destroy()
    play = held.play
  } else play.quit()
  frame = held.frame
  Object.assign(state, held.state)
  power.value = held.power
  syncPause()
}

// A match can suspend a drill or replay that was already holding a frame.
function holdLocal() {
  showPicker(false)
  if (frame.shot) setReplayLink()
  offline = { ...holdTable(), saved }
  saved = null
}

function computerFrame(name, starter) {
  opponent?.stop()
  $('frameOver').close()
  try {
    opponent = new Opponent(name, starter, () => leaveMatch('computer-error'))
  } catch {
    return leaveMatch('computer-error')
  }
  frame = new Frame()
  frame.player = starter
  play.start('computer')
  drag = null
  power.value = opponent.power
  aim(guides ? -.0492 : neutralAim())
  if (starter) opponent.think(frame)
  centre()
  toast(starter ? name + ' breaks' : 'You break · White in hand', 1400)
}

function endComputerFrame() {
  play.finish()
  opponent.stop()
  if (sim) state.mode = previousMode
  rolling(null)
  toast('')
  stroke = sim = drag = null
  update()
  $('frameOver').showModal()
}

$('computer').onclick = () => {
  $('menu').click()
  $('menuComputer').click()
}
$('startComputer').onclick = () => {
  if (match || opponent || sim || stroke) return
  if (!muted) unlock()
  dialog.close()
  holdLocal()
  computerFrame($('opponents').querySelector(':checked').value, Number($('breaker').querySelector(':checked').value))
}
$('fastForward').onclick = () => {
  if (!watching()) return
  opponent.fast = !opponent.fast
  update()
}

let networkTimer, lastAim, ownPower
const lobby = setupLobby({
  unlock: () => { if (!muted) unlock() },
  cancel: () => match?.leave(),
  enter(room) {
    match = new Match(room, level(), {
      state: receivePosition,
      aim: applyInput,
      status() {
        if (match?.current) {
          syncPause()
          if (match.paused) drag = lastAim = null
          update()
        } else if (match) {
          lobby.status(!room.connected ? 'Reconnecting…' : room.isHost ? 'Waiting for your opponent…' : 'Waiting for the host…')
        }
      },
      close: leaveMatch,
    })
    match.start()
  },
})

function shotInput() {
  const { x, z } = frame.balls[0]
  return { x, z, angle: state.angle, power: Number(power.value), tip: state.tip }
}

function applyInput(input) {
  if (frame.inHand) frame.place(input.x, input.z)
  aim(input.angle)
  power.value = input.power
  state.tip = input.tip
}

function networkTick() {
  // Browsers suspend animation frames in background tabs. A guest still
  // needs the host to finish and score the shot when the host looks away.
  if (document.hidden && match?.room.isHost && !match.paused && (sim || stroke)) {
    advanceMotion(performance.now() / 1000)
    dirty = true
    return
  }
  if (!match?.myTurn || modalOpen()) return
  const input = shotInput()
  const key = JSON.stringify(input)
  if (key !== lastAim) {
    lastAim = key
    match.aim(input)
  }
}

function receivePosition(position, shot) {
  if (!offline) {
    lobby.close()
    holdLocal()
    matchLevel(match.current.level)
    networkTimer = setInterval(networkTick, 80)
  }
  showPicker(false)
  if (sim) state.mode = previousMode
  sim = stroke = drag = lastAim = null
  rolling(null)
  frame = position
  const { result } = match.current
  if (frame.winner !== null) {
    play.finish()
    dialog.close()
    update()
    if (!$('frameOver').open) $('frameOver').showModal()
    return
  }
  play.start('online')
  $('frameOver').close()
  if (shot) {
    applyInput(shot)
    if (frame.player === match.seat) ownPower = shot.power
    stroke = { start: performance.now() / 1000 }
    toast('')
  } else {
    state.tip = { x: 0, y: 0 }
    if (!result) ownPower = 60
    power.value = ownPower
    if (!result) {
      aim(guides ? -0.0492 : neutralAim())
      toast(match.myTurn ? 'You break · White in hand' : playerName(match, frame.player) + ' breaks')
    } else {
      aimAtTarget()
      const message = result.replace(/Player ([12])/, (_, n) => playerName(match, n - 1))
      toast(message + (frame.inHand ? ' · White in hand' : ''))
    }
  }
  update()
}

function leaveMatch(reason) {
  clearInterval(networkTimer)
  const online = !!match
  opponent?.stop()
  opponent = null
  match = null
  lobby.close()
  dialog.close()
  $('frameOver').close()
  if (offline) {
    rolling(null)
    restoreTable(offline)
    saved = offline.saved
    offline = sim = stroke = drag = null
    if (online) matchLevel(null)
    if (frame.shot) setReplayLink(frame.replay, frame.index)
  }
  update()
  if (reason === 'computer-error') return toast('Computer unavailable · Previous game restored')
  if (reason === 'computer') return toast('Previous game restored')
  toast(reason === 'left' ? 'Room closed' : reason === 'host-left' ? 'The host left the room' :
    reason === 'guest-left' ? 'Your opponent left the room' : 'Connection lost · Room closed')
}

$('online').onclick = $('menuOnline').onclick = () => {
  if (match || opponent || sim || stroke) return
  dialog.close()
  lobby.open()
}
$('concede').onclick = () => {
  if ($('concede').textContent === 'Concede frame') {
    $('concede').textContent = 'Confirm concession'
    return
  }
  dialog.close()
  if (opponent) {
    frame.winner = 1
    return endComputerFrame()
  }
  match.concede()
}
$('rematch').onclick = () => opponent ? computerFrame(opponent.name, 1 - opponent.starter) : match.again()
$('leaveRoom').onclick = () => opponent ? leaveMatch('computer') : match.leave()
$('frameOver').oncancel = e => e.preventDefault()
window.addEventListener('pagehide', () => match?.leave())

function beginPractice() {
  if (!saved) saved = holdTable()
  else play.quit()
}
function openShot(index, replay = frame.replay) {
  if (match || opponent || sim || stroke || !replay.shots[index]) return
  $('replays').close()
  if (frame.replay !== replay) beginPractice()
  playPosition(new Replay(replay, index))
}
function playPosition(position, retry = false) {
  frame = position
  drag = null
  if (!retry) {
    setReplayLink(frame.replay, frame.index)
    const [white] = frame.balls
    aim(guides ? Math.atan2(frame.target.x - white.x, white.z - frame.target.z) : neutralAim())
    power.value = 42
    centre()
  }
  toast(frame.inHand ? 'White in hand · Drag inside the D' :
    retry ? '' : frame.shot.hint ?? 'Pot in gold · Leave the white in mint')
  update()
}
function replayLibrary(selected) {
  if (match || opponent || sim || stroke) return
  dialog.close()
  showReplays(frame, !!saved, openShot, selected)
}
$('replay').onclick = $('menuReplay').onclick = () => replayLibrary()
$('replays').onclose = () => setReplayLink(frame.replay, frame.index)
$('copyShot').onclick = async () => {
  if (await copyReplayLink(frame.replay, frame.index)) toast('Shot link copied')
}
$('prevShot').onclick = () => openShot(frame.index - 1)
$('nextShot').onclick = () => openShot(frame.index + 1)
$('retryShot').onclick = () => playPosition(frame.retryShot(), true)
$('advanceShot').onclick = () => {
  const next = frame.continuePlay()
  if (next) playPosition(next)
  else replayLibrary(frame.replay)
}
$('choose').onclick = () => frame.shot ? replayLibrary(frame.replay) : library()
function drillAim() {
  if (!guides) aim(neutralAim())
  else if (frame.spec.id === 'mix' && !frame.zone) aim(0)
  else aimAtTarget()
}
function startDrill(game) {
  if (frame.shot) setReplayLink()
  beginPractice()
  play.start('drill')
  frame = game
  stroke = sim = drag = null
  Object.assign(state, home, { mode: 2 })
  power.value = 42
  centre()
  drillAim()
  toast(game.spec.task, 3400)
}
function resume() {
  if (frame.shot) setReplayLink()
  restoreTable(saved)
  saved = sim = stroke = drag = null
  update()
  toast('Frame resumed')
}
function library() {
  if (match || opponent || sim || stroke) return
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
$('exitReplay').onclick = $('returnFrame').onclick = $('leave').onclick = () => {
  $('replays').close()
  $('library').close()
  $('result').close()
  resume()
}
$('menu').onclick = () => {
  $('concede').textContent = 'Concede frame'
  if (opponent) $('concede').disabled = false
  openMenu(frame.spec, frame.winner, !!match, opponent?.name)
}
$('restart').onclick = () => {
  dialog.close()
  if (opponent) return leaveMatch('computer')
  if (match) return match.leave()
  if (saved) return resume()
  rolling(null)
  play.quit()
  play.start('pass-and-play')
  frame = new Frame()
  stroke = sim = drag = null
  Object.assign(state, home, { angle: guides ? -0.0492 : 0, mode: 0 })
  power.value = 60
  centre()
  toast('New frame · Player 1 to break')
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointerdown = (e) => {
  const camera = state.mode === 0 && (watching() || e.button === 2 || e.metaKey)
  const height = watching() && state.mode === 1
  if (!camera && !height && !ready()) return
  canvas.setPointerCapture(e.pointerId)
  const { clientX: x, clientY: y } = e
  if (camera || height) {
    e.preventDefault()
    drag = { x, y, camera: height ? 'height' : e.shiftKey ? 'pan' : 'orbit' }
    canvas.style.cursor = 'grabbing'
    return
  }
  const p = view.ground(x, y),
    cue = frame.balls[0]
  const place = state.mode !== 1 && frame.inHand && p && Math.hypot(p.x - cue.x, p.z - cue.z) < R * 1.6
  drag = { x, y, place }
  if (p && !place && !e.shiftKey && state.mode !== 1) aim(Math.atan2(p.x - cue.x, cue.z - p.z))
}
canvas.onpointermove = (e) => {
  if (!drag || (drag.camera ? state.mode !== (drag.camera === 'height' ? 1 : 0) : !ready())) return
  const { clientX: x, clientY: y } = e
  const dx = x - drag.x,
    dy = y - drag.y
  // Lock the gesture so lifting the camera cannot disturb a lined-up shot.
  if (state.mode === 1 && !drag.camera && !drag.axis) {
    if (!e.shiftKey && Math.hypot(dx, dy) < 3) return
    drag.axis = !e.shiftKey && Math.abs(dy) > Math.abs(dx) ? 'height' : 'aim'
  }
  drag.x = x
  drag.y = y
  if (drag.camera === 'pan') {
    state.panX = clamp(state.panX - dx / (innerWidth * state.zoom), -0.48, 0.48)
    state.panY = clamp(state.panY - dy / (innerHeight * state.zoom), -0.48, 0.48)
  } else if (drag.camera === 'orbit') {
    state.yaw -= dx * 0.005
    state.pitch = clamp(state.pitch + dy * 0.003, -1, 1)
  } else if (drag.place) {
    const p = view.ground(x, y)
    if (p) frame.place(p.x, p.z)
  } else if (drag.camera === 'height' || (state.mode === 1 && drag.axis === 'height')) {
    state.cueHeight = clamp(state.cueHeight * Math.exp(-4 * dy / innerHeight), 0.13, 1.65)
  } else if (e.shiftKey || state.mode === 1) aim(state.angle + dx * (e.shiftKey ? 0.00012 : 0.0026))
  else {
    const p = view.ground(x, y),
      a = frame.balls[0]
    if (p) aim(Math.atan2(p.x - a.x, a.z - p.z))
  }
  dirty = true
}
canvas.onlostpointercapture = () => {
  drag = null
  canvas.style.cursor = ''
}
canvas.onwheel = (e) => {
  e.preventDefault()
  state.zoom = clamp(state.zoom * Math.exp(-e.deltaY * 0.001), 0.82, state.mode === 0 ? 4 : 2.2)
  dirty = true
}
window.onkeydown = (e) => {
  if (modalOpen()) return
  const key = e.key.toLowerCase()
  if (!picker.hidden && key === 'escape') return showPicker(false)
  if ([' ', 'b', 'd'].includes(key)) showPicker(false)
  if (key === 'escape') {
    e.preventDefault() // Don't dismiss the newly opened dialog with the same key.
    return $('menu').click()
  }
  if (key === 'm' && !e.repeat) return $('sound').click()
  if (key === '0' && state.mode !== 2 && !e.metaKey && !e.ctrlKey) {
    if (state.mode === 1) state.cueHeight = defaultCueHeight
    Object.assign(state, home)
    dirty = true
    return
  }
  if (frame.shot && !sim && !stroke) {
    if (key === '[') return openShot(frame.index - 1)
    if (key === ']') return openShot(frame.index + 1)
    if (frame.played && key === 'r') return $('retryShot').click()
  }
  if (key === 'c' && !e.repeat && (match || opponent)) return $('camera').click()
  if (watching() && key === ' ') {
    e.preventDefault()
    if (!e.repeat) $('fastForward').click()
    return
  }
  if (!ready()) return
  if (key === 'd' && !e.repeat) return library()
  if (key === 'b' && !e.repeat) return replayLibrary()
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
function advanceMotion(time) {
  now = time
  const dt = clamp(now - last, 0, document.hidden ? 2 : 0.5) * (watching() && opponent.fast ? 6 : 1)
  last = now
  state.pull = 0.023 + Number(power.value) * 0.00074
  if (stroke) {
    if (watching()) stroke.elapsed += dt
    const phase = (stroke.elapsed ?? now - stroke.start) / 0.31
    state.pull =
      phase < 0.66
        ? state.pull * (1 + 1.3 * Math.sin(phase * 2.38))
        : 2.3 * state.pull * Math.max(0, (1 - phase) / 0.34)
    if (phase >= 1) release()
  } else if (sim) {
    sim.advance(dt)
    if (!muted && !document.hidden) rolling(frame.balls, view.scene.camera)
    if (sim.done && sim.pots.every((b) => now - b.fall > 0.24)) finish()
  } else if (opponent?.input && opponent.lineUp(dt, state, applyInput)) {
    stroke = { elapsed: 0 }
    update()
  }
}
function animate(ms) {
  requestAnimationFrame(animate)
  const menuOpen = modalOpen()
  if ((menuOpen && !match?.current && state.balls) || (match?.current && match.paused) || (opponent && document.hidden)) {
    last = ms / 1000
    rolling(null)
    return view.idle(last)
  }
  if (!sim && !stroke && !dirty && !opponent?.input) {
    last = ms / 1000
    return view.idle(last)
  }
  dirty = false
  advanceMotion(ms / 1000)
  state.showCue = !sim && frame.winner === null && !frame.complete && !frame.played &&
    (!match?.current?.shot || !!stroke) && (!watching() || !!opponent.input || !!stroke)
  state.guide =
    state.showCue && canShoot() ? preview(frame, state.angle, speed(), state.tip, guides) : null
  if (frame.shot && state.guide?.hit) state.guide.legal = state.guide.hit === frame.target
  state.shot = frame.shot
  state.target = frame.target
  state.zone = frame.zone
  state.balls = frame.balls
  view.draw(state, now, !menuOpen)
}
update()
toast('')
const startUrl = new URL(location.href)
const link = readReplayLink(startUrl.href)
if (startUrl.searchParams.has('room')) {
  const code = startUrl.searchParams.get('room')
  startUrl.searchParams.delete('room')
  history.replaceState(history.state, '', startUrl)
  lobby.open(code)
} else if (link?.index !== undefined) openShot(link.index, link.replay)
else if (link) replayLibrary(link.replay)
requestAnimationFrame(animate)
