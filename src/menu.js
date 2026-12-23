const $ = id => document.getElementById(id)
const levels = {
  easy: 'Full paths. Amber dots mark where balls stop.',
  club: 'Full aim line and shorter paths after contact.',
  hard: 'Short guides for close shots only.',
  pro: 'No guides or automatic aim.',
}
const graphics = {
  low: 'Simple lighting, no fire.',
  medium: 'Full lighting, no flames.',
  high: 'Full detail with animated fire.',
}

// Linear RGB for the lit bed, sRGB for the small menu samples.
const cloths = {
  green: [[0.008, 0.313, 0.105], '#078454'],
  blue: [[0.018, 0.191, 0.42], '#216ca4'],
  wine: [[0.32, 0.036, 0.073], '#9c3549'],
  slate: [[0.115, 0.142, 0.168], '#626e7a'],
}
const label = key => key[0].toUpperCase() + key.slice(1)

const key = 'snooker.options'
export function readOptions() {
  let settings
  try { settings = JSON.parse(localStorage.getItem(key)) } catch { /* Session only. */ }
  const pick = (id, items, fallback) =>
    typeof settings?.[id] === 'string' && Object.hasOwn(items, settings[id]) ? settings[id] : fallback
  return {
    difficulty: pick('difficulty', levels, 'club'),
    cloth: pick('cloth', cloths, 'green'),
    quality: pick('quality', graphics, 'high'),
  }
}

export function setupMenu(settings, onChange, resolution) {
  const dialog = $('settings')
  const rules = $('rules').textContent
  let title = 'Game menu'
  function section(id, heading) {
    for (const page of ['menuHome', 'options', 'controls', 'computerSetup']) $(page).hidden = page !== id
    $('backToMenu').hidden = id !== 'menuHome'
    $('backToGameMenu').hidden = id === 'menuHome'
    $('menuTitle').textContent = heading
    dialog.scrollTop = 0
  }
  $('menuControls').onclick = () => {
    section('controls', 'Controls')
    $('backToGameMenu').focus()
  }
  $('menuOptions').onclick = () => {
    section('options', 'Options')
    $('options').querySelector(':checked:enabled').focus({ preventScroll: true })
  }
  $('menuComputer').onclick = () => {
    section('computerSetup', 'Play vs Computer')
    $('opponents').querySelector(':checked').focus({ preventScroll: true })
  }
  $('backToGameMenu').onclick = () => {
    const button = !$('computerSetup').hidden ? 'menuComputer' : $('controls').hidden ? 'menuOptions' : 'menuControls'
    section('menuHome', title)
    $(button).focus({ preventScroll: true })
  }
  $('doneOptions').onclick = () => dialog.close()
  dialog.oncancel = e => {
    if ($('menuHome').hidden) {
      e.preventDefault()
      $('backToGameMenu').click()
    }
  }

  function choices(id, names, selected = settings[id]) {
    for (const name of names) {
      const row = document.createElement('label')
      const radio = document.createElement('input')
      radio.type = 'radio'
      radio.name = id
      radio.value = name
      radio.checked = name === selected
      if (id === 'cloth') row.style.setProperty('--swatch', cloths[name][1])
      row.append(radio, typeof name === 'number' ? name * 100 + '%' : label(name))
      $(id).append(row)
    }
  }
  choices('difficulty', Object.keys(levels))
  choices('cloth', Object.keys(cloths))
  choices('quality', Object.keys(graphics))
  if (resolution) {
    choices('resolution', ['auto', 1, 0.85, 0.7, 0.5], resolution.mode)
    $('resolutionSetting').hidden = false
  }
  const difficultyField = $('difficulty').closest('fieldset')
  const level = () => $('difficulty').querySelector(':checked').value
  let personalLevel = level()
  function apply() {
    const difficulty = level()
    const cloth = $('cloth').querySelector(':checked').value
    const quality = $('quality').querySelector(':checked').value
    $('effects').textContent = graphics[quality]
    $('currentOptions').textContent = label(difficulty) + ' · ' + label(cloth)
    $('assistance').textContent = levels[difficulty] + (difficultyField.disabled ? ' Set by the host.' : '')
    $('shotPreview').style.backgroundColor = cloths[cloth][1]
    $('sampleGuides').style.display = difficulty === 'pro' ? 'none' : ''
    const length = { easy: 100, club: 45, hard: 18 }[difficulty] ?? 0
    for (const path of ['sampleTarget', 'sampleWhite'])
      $(path).setAttribute('stroke-dasharray', length + ' 100')
    onChange(difficulty, cloths[cloth][0], quality)
    return { difficulty, cloth, quality }
  }
  apply()
  $('options').onchange = ({ target }) => {
    if (target.name === 'resolution') {
      resolution.set(target.value === 'auto' ? 'auto' : Number(target.value))
      return
    }
    const prefs = apply()
    if (!difficultyField.disabled) personalLevel = prefs.difficulty
    else prefs.difficulty = personalLevel
    try { localStorage.setItem(key, JSON.stringify(prefs)) } catch { /* Session only. */ }
  }

  function matchLevel(value) {
    difficultyField.disabled = !!value
    $('difficulty').querySelector('[value="' + (value || personalLevel) + '"]').checked = true
    apply()
  }
  function openMenu(spec, winner, online = false, opponent) {
    title = opponent ? 'You vs ' + opponent : online ? 'Online frame' :
      winner !== null ? 'Player ' + (winner + 1) + ' wins' : spec?.name ?? 'Game menu'
    section('menuHome', title)
    $('menuComputer').hidden = $('menuOnline').hidden = $('modes').hidden = online || !!opponent
    $('concede').hidden = !online && !opponent
    $('rules').hidden = !!opponent || winner !== null
    $('rules').textContent = online ? 'The frame continues while this menu is open.' : spec?.task ?? rules
    $('restart').textContent = opponent ? 'Leave match' : online ? 'Leave room' :
      spec ? 'Return to frame' : winner !== null ? 'Play again' : 'New frame'
    dialog.showModal()
  }
  return { openMenu, level, matchLevel }
}
