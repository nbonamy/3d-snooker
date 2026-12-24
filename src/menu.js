const $ = id => document.getElementById(id)
const levels = {
  easy: 'Full paths. Amber dots mark where balls stop.',
  club: 'Full aim line. Shorter target line on long shots.',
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

function setupResolution(resolution) {
  const slider = $('resolution'), auto = $('autoResolution'), ticks = $('resolutionTicks')
  const size = $('renderSize'), dialog = $('settings'), options = $('options')
  const scales = resolution.modes.filter(n => typeof n === 'number').sort((a, b) => a - b)
  slider.max = scales.length - 1
  const position = index => index / slider.max * 100 + '%'
  scales.forEach((value, i) => {
    const tick = document.createElement('span')
    tick.textContent = value * 100 + '%'
    tick.style.left = position(i)
    ticks.append(tick)
  })

  function refresh() {
    if (!dialog.open || options.hidden) return
    const { mode, width, height, outputWidth, limited, testing } = resolution.info
    const automatic = mode === 'auto'
    const actual = width / (resolution.viewport ? innerWidth : outputWidth)
    const scale = automatic ? actual : mode
    const percent = Math.round(100 * scale) + '%'
    const value = automatic ? 'Auto, ' + percent : percent
    const prefix = limited ? 'Capped · ' : automatic ? percent + ' · ' : ''
    const text = testing ? 'Measuring…' : prefix + width + ' × ' + height
    if (size.textContent === text && slider.getAttribute('aria-valuetext') === value) return
    // Auto can settle between two fixed stops.
    const index = scales.reduce((best, n, i) => Math.abs(n - scale) < Math.abs(scales[best] - scale) ? i : best, 0)
    size.textContent = text
    auto.ariaPressed = String(automatic)
    slider.value = index
    slider.style.setProperty('--progress', position(index))
    slider.setAttribute('aria-valuetext', value)
    for (const tick of ticks.children) tick.classList.toggle('selected', !automatic && tick === ticks.children[index])
  }
  function select(mode) {
    resolution.set(mode)
    refresh()
  }
  const lock = () => select(scales[slider.valueAsNumber])
  auto.onclick = () => resolution.info.mode === 'auto' ? lock() : select('auto')
  slider.oninput = lock
  // Tapping the current stop can send neither an input nor a click on touch.
  slider.onpointerup = e => { if (e.button === 0 && resolution.info.mode === 'auto') lock() }
  resolution.onRender = refresh
  $('resolutionSetting').hidden = false
}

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
    resolution?.onRender()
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
      row.append(radio, label(name))
      $(id).append(row)
    }
  }
  choices('difficulty', Object.keys(levels))
  choices('cloth', Object.keys(cloths))
  choices('quality', Object.keys(graphics))
  if (resolution) setupResolution(resolution)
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
    const [white, target] = { easy: [100, 100], club: [45, 35], hard: [18, 18] }[difficulty] ?? [0, 0]
    $('sampleWhite').setAttribute('stroke-dasharray', white + ' 100')
    $('sampleTarget').setAttribute('stroke-dasharray', target + ' 100')
    onChange(difficulty, cloths[cloth][0], quality)
    return { difficulty, cloth, quality }
  }
  apply()
  $('options').onchange = ({ target }) => {
    if (target === $('resolution')) return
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
