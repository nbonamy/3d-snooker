import { century } from '../src/century.js'
import { maximum } from '../src/maximum.js'
import { masters } from '../src/masters.js'
import { hurricane } from '../src/hurricane.js'
import { hendry } from '../src/hendry.js'
import { thorburn } from '../src/thorburn.js'
import { selby } from '../src/selby.js'
import { murphy } from '../src/murphy.js'
import { worldOpen } from '../src/worldOpen.js'
import { attempts } from './century-shots.js'
import { maximumAttempts } from './maximum-shots.js'
import { mastersAttempts } from './masters-shots.js'
import { hurricaneAttempts } from './hurricane-shots.js'
import { hendryAttempts } from './hendry-shots.js'
import { thorburnAttempts } from './thorburn-shots.js'
import { selbyAttempts } from './selby-shots.js'
import { murphyAttempts } from './murphy-shots.js'
import { worldOpenAttempts } from './worldOpen-shots.js'

// Each solution is exercised by both the fixed-step simulation and browser controls.
export const cases = new Map([
  [century, attempts],
  [maximum, maximumAttempts],
  [masters, mastersAttempts],
  [hurricane, hurricaneAttempts],
  [hendry, hendryAttempts],
  [thorburn, thorburnAttempts],
  [selby, selbyAttempts],
  [murphy, murphyAttempts],
  [worldOpen, worldOpenAttempts],
])
