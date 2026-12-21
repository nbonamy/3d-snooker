import { Frame, names } from './frame.js'
import { century } from './century.js'
import { maximum } from './maximum.js'
import { ballColours, diagram } from './tablePreview.js'

const breaks = [maximum, century]
const $ = id => document.getElementById(id)

export class Replay extends Frame {
  constructor(replay, index) {
    super()
    this.index = index
    this.replay = replay
    this.shot = replay.shots[index]
    const { balls, target, value, zone, task } = this.shot
    this.spec = {
      name: replay.title,
      task: task ?? 'Pot the marked ball in the gold pocket. Finish with the white inside the ring.',
    }
    this.inHand = false
    this.on = value
    this.zone = zone
    this.balls = structuredClone(balls)
    this.target = this.balls[target]
  }

  finish({ first, pots }) {
    const { cuePocket, pocket, score } = this.shot
    const cue = this.balls[0]
    this.played = true
    if (first !== this.target) return first ? 'Wrong ball first' : 'No contact'
    if (!this.target.down) return 'Missed pot'
    if (this.target.pocket !== pocket) return 'Wrong pocket'
    if (pots.some((b) => b !== cue && b !== this.target)) return 'Extra ball potted'
    if (!cuePocket && cue.down) return 'White went in'
    this.potted = true
    const distance = Math.hypot(cue.x - this.zone.x, cue.z - this.zone.z)
    this.matched = cuePocket ? cue.pocket === cuePocket : distance <= this.zone.radius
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
    $('breaks').hidden = !!replay
    $('historyPanel').hidden = !replay
    $('replayTitle').textContent = replay?.title ?? 'Replay famous breaks'
    dialog.scrollTop = 0
    if (!replay) return

    $('match').textContent = replay.match + ' · ' + replay.event
    $('broadcast').href = replay.video
    $('mastered').textContent = progress(replay)
    $('milestones').replaceChildren(...replay.milestones.map(([index, label]) => {
      const button = document.createElement('button')
      button.dataset.shot = index
      button.textContent = label
      return button
    }))
    const results = record(replay)
    $('timeline').replaceChildren(...replay.shots.map(({ value, before, score }, i) => {
      const button = document.createElement('button')
      button.dataset.shot = i
      button.style.setProperty('--ball', ballColours[value])
      const result = results[i] === '2' ? 'Matched' : results[i] === '1' ? 'Potted' : ''
      const label = 'Shot ' + (i + 1) + ' · ' + names[value] + ' · ' + before + ' → ' + score
      button.title = button.ariaLabel = result ? label + ' · ' + result : label
      button.classList.toggle('selected', frame.replay === replay && frame.index === i)
      button.innerHTML = '<i></i>' + (i + 1) + '<small>' + (result === 'Matched' ? '✓' : result ? '●' : '') + '</small>'
      return button
    }))
    $('historyPanel').onclick = e => {
      const button = e.target.closest('[data-shot]')
      if (button) start(Number(button.dataset.shot), false, replay)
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
