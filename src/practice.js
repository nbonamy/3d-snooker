import { diagram } from './tablePreview.js'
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

export function showLibrary(active, start) {
  $('library').scrollTop = 0
  $('returnFrame').hidden = !active
  $('choices').replaceChildren(...drills.map((spec) => {
    const button = document.createElement('button')
    button.id = 'drill-' + spec.id
    const game = new Drill(spec, record(spec))
    const metric = spec.reps ? 'streak' : 'break'
    const maxBreak = spec.redsOnly ? game.goal : 27 + 8 * (spec.reds?.length ?? 0)
    const score = game.best ? 'Best ' + metric + ' · ' + game.best
      : spec.reps ? game.goal + ' shots' : 'Up to ' + maxBreak + ' points'
    button.innerHTML = diagram(game) + `<b>${spec.name}</b><span>${spec.task}</span><small>${score}</small>`
    button.onclick = () => {
      $('library').close()
      start(game)
    }
    return button
  }))
  $('library').showModal()
}
