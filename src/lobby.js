const $ = id => document.getElementById(id)
const errors = {
  'not-found': 'No room found. Check the code with your host.',
  locked: 'That room is already in play.',
  full: 'That room is full.',
  busy: 'All rooms are busy. Try again shortly.',
}

export function setupLobby({ enter, cancel, unlock }) {
  const dialog = $('lobby')
  const initials = $('initials')
  const code = $('inviteCode')
  let attempt = 0
  let sessions, retry = 0

  function status(message, error = false) {
    $('roomStatus').hidden = !message
    $('roomStatus').textContent = message
    $('roomStatus').classList.toggle('error', error)
  }
  function busy(value) {
    for (const el of [initials, code, $('joinRoom'), $('createRoom')]) el.disabled = value
  }
  function open(invite = '') {
    $('lobbyTitle').textContent = 'Play online'
    $('roomSetup').hidden = false
    $('waitingRoom').hidden = $('cancelRoom').hidden = true
    code.value = invite.toUpperCase()
    $('roomSetup').classList.toggle('invited', !!invite)
    busy(false)
    status('')
    dialog.showModal()
    if (invite) $('joinRoom').focus()
  }
  function close() {
    attempt++
    dialog.close()
  }
  function dismiss() {
    close()
    cancel()
  }
  $('closeLobby').onclick = $('cancelRoom').onclick = dismiss
  dialog.oncancel = e => { e.preventDefault(); dismiss() }
  for (const input of [initials, code]) {
    input.oninput = () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
      status('')
    }
    input.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        if (input === code || code.value) $('joinRoom').click()
        else $('createRoom').click()
      }
    }
  }

  async function connect(join) {
    const name = initials.value.trim().toUpperCase()
    if (name && !/^[A-Z0-9]{3}$/.test(name)) {
      status('Use three letters or digits, or leave initials blank.', true)
      return initials.focus()
    }
    const invite = code.value.trim().toUpperCase()
    if (join && !/^[A-Z0-9]{6}$/.test(invite)) {
      status('Enter the six-character room code.', true)
      return code.focus()
    }
    unlock()
    const ticket = ++attempt
    busy(true)
    status(join ? 'Joining room…' : 'Creating room…')
    let room
    try {
      if (!sessions) {
        // A failed dynamic import can stay cached for the life of the tab.
        const url = '/api/multiplayer.js' + (retry ? '?retry=' + retry : '')
        retry++
        const { multiplayer } = await import(/* @vite-ignore */ url)
        sessions = multiplayer('snooker', { direct: false })
      }
      if (ticket !== attempt) return
      room = join ? await sessions.join(invite, { name }) : await sessions.create({ name, maxPlayers: 2 })
    } catch (error) {
      if (ticket !== attempt) return
      busy(false)
      status(errors[error.message] ?? 'Couldn’t connect. Check your connection and try again.', true)
      return
    }
    if (ticket !== attempt) return room.leave()
    if (room.maxPlayers !== 2) {
      room.leave()
      busy(false)
      return status('Choose a two-player room.', true)
    }
    if (room.isHost) {
      $('lobbyTitle').textContent = 'Invite a player'
      $('roomSetup').hidden = true
      $('waitingRoom').hidden = $('cancelRoom').hidden = false
      $('roomCode').textContent = room.code
      $('copyInvite').focus()
      status('Waiting for your opponent…')
    } else status('Waiting for the host…')
    enter(room)
  }
  $('createRoom').onclick = () => connect(false)
  $('joinRoom').onclick = () => connect(true)
  $('copyInvite').onclick = async () => {
    const invite = new URL(location.pathname, location.origin)
    invite.searchParams.set('room', $('roomCode').textContent)
    try {
      await navigator.clipboard.writeText(invite.href)
      status('Invite link copied')
    } catch {
      window.prompt('Copy invite link', invite.href)
    }
  }
  return { open, close, status }
}

export function playerName(match, index) {
  const local = index === match.seat
  const p = local ? match.room.players.find(p => p.id === match.room.id) : match.other
  if (local && p?.name === match.other?.name) return 'You'
  return p?.name || (local ? 'You' : index === 0 ? 'Host' : 'Guest')
}

export function updateMatch(match) {
  const { frame, shot, again, result } = match.current
  const host = playerName(match, 0), guest = playerName(match, 1)
  const opponent = playerName(match, 1 - match.seat)
  $('hostName').textContent = host
  $('guestName').textContent = guest
  const waiting = match.room.connected ? opponent + ' reconnecting…' : 'Reconnecting…'
  $('turn').textContent = match.paused ? waiting : shot ? '' : match.pending ? 'Sending…'
    : match.myTurn ? 'Your turn' : opponent + ' to play'
  $('concede').disabled = !!shot || match.paused || match.pending
  if (frame.winner === null) return
  const won = frame.winner === match.seat
  $('matchTitle').textContent = won ? 'You win' : opponent + ' wins'
  $('matchScore').textContent = host + '   ' + frame.score[0] + ' – ' + frame.score[1] + '   ' + guest
  $('matchStatus').textContent = match.paused ? waiting :
    again === match.seat ? 'Waiting for ' + opponent + '…' : again !== null ? opponent + ' wants to play again.' :
      result === 'Conceded' ? (won ? opponent : 'You') + ' conceded the frame.' : ''
  $('rematch').disabled = match.paused || match.pending || again === match.seat
}
