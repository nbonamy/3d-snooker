import { century } from '../src/century.js'
import { maximum } from '../src/maximum.js'
import { masters } from '../src/masters.js'
import { attempts } from './century-shots.js'
import { maximumAttempts } from './maximum-shots.js'
import { mastersAttempts } from './masters-shots.js'

// Each solution is exercised by both the fixed-step simulation and browser controls.
export const cases = new Map([
  [century, attempts],
  [maximum, maximumAttempts],
  [masters, mastersAttempts],
])
