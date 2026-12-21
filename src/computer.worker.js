import { chooseShot } from './computer.js'

self.onmessage = ({ data: { frame, level } }) => {
  self.postMessage(chooseShot(frame, level))
}
