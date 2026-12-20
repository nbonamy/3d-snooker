import { Drill, drills } from './drills.js'

const $ = (id) => document.getElementById(id)
const key = (spec) => 'snooker.best.' + spec.id
const records = new Map()
function record(spec) {
  if (!records.has(spec)) {
    try {
      records.set(spec, Number(localStorage.getItem(key(spec))) || 0)
    } catch { /* Storage is optional in private windows. */ }
  }
  return records.get(spec) ?? 0
}

export function recordBreak(game) {
  if (game.best <= record(game.spec)) return
  records.set(game.spec, game.best)
  try {
    localStorage.setItem(key(game.spec), String(game.best))
  } catch { /* Keep the in-memory score for this session. */ }
}

// Draw from the actual setups, with larger balls for the small previews.
function diagram(game) {
  const colours = ['#fff8ea','#ff3739','#ffcb13','#24a15d','#a45a2e','#4099ff','#fd9bbc','#161517']
  const circles = game.balls.filter((b) => !b.down).map((b) => {
    const x = 96 - 49 * b.z, y = 50 + 49 * b.x
    return `<g transform="translate(${x} ${y})">
      <circle cy="1" r="3.3" fill="#0006"/><circle r="3" fill="${colours[b.value]}"/>
      <circle cx="-.9" cy="-1" r=".95" fill="#fff9"/></g>`
  })
  return `<svg viewBox="0 0 192 100" aria-hidden="true">
    <rect x="1" y="1" width="190" height="98" rx="8" fill="#493127" stroke="#b48b56"/>
    <rect x="8" y="6" width="176" height="88" rx="4" fill="#106043" stroke="#257953" stroke-width="4"/>
    <path d="M45 6v88M45 36a14 14 0 0 0 0 28" stroke="#fffa" stroke-width=".6"/>
    <g fill="#0c1412">${[8,96,184].map(x => `<circle cx="${x}" cy="6" r="4"/><circle cx="${x}" cy="94" r="4"/>`).join('')}</g>
    ${game.zone ? `<circle cx="${96 - game.zone.z * 49}" cy="${50 + game.zone.x * 49}" r="6" fill="#edc48740" stroke="#edc487" stroke-width="1"/>` : ''}
    ${circles.join('')}</svg>`
}

export function showLibrary(active, start) {
  $('returnFrame').hidden = !active
  $('choices').replaceChildren(...drills.map((spec) => {
    const button = document.createElement('button')
    button.id = 'drill-' + spec.id
    const game = new Drill(spec, record(spec))
    const metric = spec.reps ? 'streak' : 'break'
    const score = game.best ? 'Best ' + metric + ' · ' + game.best
      : spec.reps ? game.goal + ' shots' : 'Up to ' + (27 + 8 * spec.reds.length) + ' points'
    button.innerHTML = diagram(game) + `<b>${spec.name}</b><span>${spec.task}</span><small>${score}</small>`
    button.onclick = () => {
      $('library').close()
      start(game)
    }
    return button
  }))
  $('library').showModal()
}
