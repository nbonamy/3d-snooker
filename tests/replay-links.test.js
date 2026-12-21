import test from 'node:test'
import assert from 'node:assert/strict'
import { breaks, readReplayLink, replayUrl } from '../src/replay.js'
import { maximum } from '../src/maximum.js'

const root = 'https://www.bonamy.fr/3d-games/snooker/'

test('every break and every shot has a unique, one-based link', () => {
  for (const replay of breaks) {
    assert.match(replay.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/)
    const url = replayUrl(root, replay)
    assert.equal(url, root + '?replay=' + replay.slug)
    assert.equal(readReplayLink(url).replay, replay)
    assert.equal(readReplayLink(url).index, undefined)
    for (const index of replay.shots.keys()) {
      const link = replayUrl(url, replay, index)
      assert.equal(link, url + '&shot=' + (index + 1))
      const selected = readReplayLink(link)
      assert.equal(selected.replay, replay)
      assert.equal(selected.index, index)
    }
  }
})

test('switching or leaving a replay preserves the local path and unrelated URL settings', () => {
  const local = 'http://127.0.0.1:4298/?view=table#game'
  const shot = replayUrl(local, maximum, 3)
  assert.equal(shot, 'http://127.0.0.1:4298/?view=table&replay=fastest-147&shot=4#game')
  assert.equal(replayUrl(shot, maximum), replayUrl(local, maximum))
  assert.equal(replayUrl(shot), local)
  assert.equal(readReplayLink(local), null)
  assert.equal(readReplayLink(root + '?shot=4'), null)
})

test('unknown breaks return to the library and invalid shots to the correct picker', () => {
  const unknown = readReplayLink(root + '?replay=missing&shot=1')
  assert.equal(unknown.replay, undefined)
  assert.equal(unknown.index, undefined)
  for (const shot of ['', '0', '-1', '1.2', '1e1', '4th', '37', '9999999999999999999']) {
    const selected = readReplayLink(root + '?replay=fastest-147&shot=' + shot)
    assert.equal(selected.replay, maximum)
    assert.equal(selected.index, undefined)
  }
})
