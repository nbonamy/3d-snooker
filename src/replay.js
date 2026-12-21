import { Frame, names } from './frame.js'
import { century } from './century.js'
import { masters } from './masters.js'
import { maximum } from './maximum.js'
import { hurricane } from './hurricane.js'
import { hendry } from './hendry.js'
import { thorburn } from './thorburn.js'
import { selby } from './selby.js'
import { murphy } from './murphy.js'
import { worldOpen } from './worldOpen.js'
import { ballColours, diagram } from './tablePreview.js'

export const breaks = [worldOpen, murphy, selby, thorburn, hendry, hurricane, masters, maximum, century]
const $ = id => document.getElementById(id)

export function readReplayLink(href) {
  const params = new URL(href).searchParams
  if (!params.has('replay')) return null
  const replay = breaks.find(b => b.slug === params.get('replay'))
  const shot = params.get('shot')
  // An old or mistyped shot link still takes the player to the break.
  const index = replay && /^[1-9]\d*$/.test(shot) && Number(shot) <= replay.shots.length
    ? Number(shot) - 1 : undefined
  return { replay, index }
}

export function replayUrl(href, replay, index) {
  const url = new URL(href)
  if (replay) url.searchParams.set('replay', replay.slug)
  else url.searchParams.delete('replay')
  if (index === undefined) url.searchParams.delete('shot')
  else url.searchParams.set('shot', index + 1)
  return url.href
}

// Changing shots should neither reload the table nor fill browser history.
export function setReplayLink(replay, index) {
  const href = replayUrl(location.href, replay, index)
  if (href !== location.href) history.replaceState(history.state, '', href)
  const shot = index === undefined ? '' : ' · Shot ' + (index + 1)
  document.title = replay ? replay.title + shot + ' · Snooker' : 'Snooker'
}

export async function copyReplayLink(replay, index) {
  // Share only the replay, without other query parameters or fragments.
  const href = replayUrl(location.origin + location.pathname, replay, index)
  try {
    await navigator.clipboard.writeText(href)
    return true
  } catch {
    window.prompt('Copy replay link', href)
    return false
  }
}

export class Replay extends Frame {
  constructor(replay, index, position) {
    super()
    this.index = index
    this.replay = replay
    this.shot = replay.shots[index]
    const { target, value, zone, task } = this.shot
    this.spec = {
      name: replay.title,
      task: task ?? 'Pot the marked ball in the gold pocket. Finish with the white inside the ring.',
    }
    this.inHand = position?.inHand ?? false
    this.on = value
    this.zone = zone
    this.balls = position?.balls ?? structuredClone(this.shot.balls)
    this.target = this.balls[target]
    // A different red may already have gone down on an earlier shot.
    if (value === 1 && this.target.down)
      this.target = this.balls.find(b => b.value === 1 && !b.down)
  }

  saveShot() {
    this.start = { balls: structuredClone(this.balls), inHand: this.inHand }
  }

  retryShot() {
    return new Replay(this.replay, this.index, this.start)
  }

  continuePlay() {
    if (this.shot.final && this.target.down) return null
    const { shots } = this.replay
    const { value, clearance, freeBall } = this.shot
    const made = this.target.down || this.pots.some(b =>
      value === 1 || freeBall ? b.value === 1 : !clearance && b.value > 1)
    let index = this.index + Number(made)
    // A cannon can remove several reds. Keep the colour after the last red.
    if (!this.balls.some(b => b.value === 1 && !b.down))
      while (shots[index]?.value === 1) index += 2
    if (!shots[index]) return null

    // Only the normal snooker re-spots may move balls between attempts.
    const next = new Replay(this.replay, index, { balls: this.balls })
    for (const b of this.pots.filter(b => b.value > 1).sort((a, b) => b.value - a.value))
      if (!clearance || b !== this.target) next.respot(b)
    if (next.balls[0].down) next.hand()
    return next
  }

  finish({ first, pots }) {
    const { cuePocket, pocket, score, plant } = this.shot
    const cue = this.balls[0]
    const object = plant == null ? this.target : this.balls[plant]
    this.played = true
    this.pots = pots
    if (first !== this.target) return first ? 'Wrong ball first' : 'No contact'
    if (!object.down) return plant == null ? 'Missed pot' : 'Missed plant'
    if (object.pocket !== pocket) return 'Wrong pocket'
    if (pots.some((b) => b !== cue && b !== object)) return 'Extra ball potted'
    if (!cuePocket && cue.down) return 'White went in'
    this.potted = true
    const distance = Math.hypot(cue.x - this.zone.x, cue.z - this.zone.z)
    this.matched = cuePocket ? cue.down && cue.pocket === cuePocket : distance <= this.zone.radius
    if (cuePocket) return this.matched ? 'In-off matched · ' + score : 'Potted · Missed the in-off'
    if (this.matched) return 'Shot matched · ' + Math.round(100 * distance) + ' cm from centre'
    return 'Potted · ' + Math.ceil(100 * (distance - this.zone.radius)) + ' cm outside'
  }
}

const records = new Map()
function record({ key }) {
  if (!records.has(key)) {
    let results = ''
    try { results = localStorage.getItem(key) || '' } catch { /* Session only. */ }
    records.set(key, results)
  }
  return records.get(key)
}

export function rememberShot({ replay, index, matched, potted }) {
  const results = record(replay)
  const rank = matched ? 2 : potted ? 1 : 0
  if (rank <= Number(results[index] || 0)) return
  const list = results.padEnd(replay.shots.length, '0').split('')
  list[index] = String(rank)
  const updated = list.join('')
  records.set(replay.key, updated)
  try { localStorage.setItem(replay.key, updated) } catch { /* Session only. */ }
}

function progress(replay) {
  const count = [...record(replay)].filter(r => r === '2').length
  return count + ' of ' + replay.shots.length + ' matched'
}

export function showReplays(frame, active, start, selected) {
  const dialog = $('replays')
  $('exitReplay').hidden = !active
  function select(replay) {
    setReplayLink(replay)
    $('breaks').hidden = !!replay
    $('historyPanel').hidden = !replay
    $('replayTitle').textContent = replay?.title ?? 'Replay famous breaks'
    dialog.scrollTop = 0
    if (!replay) return

    $('match').textContent = replay.match + ' · ' + replay.event
    const copy = $('copyBreak')
    copy.textContent = 'Copy link'
    copy.onclick = async () => {
      if (await copyReplayLink(replay)) {
        copy.textContent = 'Copied'
        setTimeout(() => { copy.textContent = 'Copy link' }, 1800)
      }
    }
    $('broadcast').href = replay.video + '&t=' + Math.max(0, replay.shots[0].time - 4) + 's'
    $('mastered').textContent = progress(replay)
    $('milestones').replaceChildren(...replay.milestones.map(([index, label]) => {
      const button = document.createElement('button')
      button.dataset.shot = index
      button.textContent = label
      return button
    }))
    const results = record(replay)
    $('timeline').replaceChildren(...replay.shots.map(({ value, before, score, freeBall }, i) => {
      const button = document.createElement('button')
      button.dataset.shot = i
      button.style.setProperty('--ball', ballColours[value])
      const result = results[i] === '2' ? 'Matched' : results[i] === '1' ? 'Potted' : ''
      const name = names[value] + (freeBall ? ' as a free ball' : '')
      const label = 'Shot ' + (i + 1) + ' · ' + name + ' · ' + before + ' → ' + score
      button.title = button.ariaLabel = result ? label + ' · ' + result : label
      button.classList.toggle('selected', frame.replay === replay && frame.index === i)
      button.innerHTML = '<i></i>' + (i + 1) + '<small>' + (result === 'Matched' ? '✓' : result ? '●' : '') + '</small>'
      return button
    }))
    $('historyPanel').onclick = e => {
      const button = e.target.closest('[data-shot]')
      if (button) start(Number(button.dataset.shot), replay)
    }
  }

  $('allBreaks').onclick = () => select()
  $('breaks').replaceChildren(...breaks.map(replay => {
    const button = document.createElement('button')
    button.innerHTML = diagram(replay.shots[0]) +
      `<span><small>${replay.event}</small><b>${replay.title}</b>${progress(replay)}</span><i>›</i>`
    button.onclick = () => select(replay)
    return button
  }))
  select(selected)
  dialog.showModal()
}
