import { breakShots } from './breakShots.js'

// TNT Sports 4Xi7HZIPTLs, frame 30. The black is up the table until
// shot 4. On the green the white nudges the red near the left middle.
const shots = breakShots({
  reds: [[439,-1132], [-729,-1722], [846,404], [-106,-1162], [60,-1026], [-87,-900]],
  moves: { 3: { 3: [825,-175] } },
  colours(shot, value) {
    if (value === 7 && shot <= 4) return [106,618]
    if (value === 6) return [0,-778]
  },
  rows: [
    [71,-940,1,'L',452], [47,-628,3,'RG',483],
    [500,232,1,'R',505], [269,1187,7,'R',536],
    [154,-439,1,'LM',573], [40,-407,5,'RG',621],
    [-90,-1469,1,'RG',653], [282,-1385,7,'R',666],
    [165,-908,1,'R',685], [300,-1300,7,'R',700],
    [238,-1125,1,'RM',721], [-226,-1216,7,'L',736],
    [-299,246,2,'LY',750], [-14,787,3,'RG',758],
    [-350,841,4,'LY',773], [-537,157,5,'LM',784],
    [-221,-574,6,'L',793], [464,-1110,7,'R',805],
  ],
  finish: [650,-1540],
})

shots[0].hint = '59 behind · Six reds left'
shots[5].hint = 'Cut the blue into the green pocket · Screw back off two cushions'
shots[6].hint = 'Past the black · Long red into the same corner'
shots[16].hint = 'Pink to take the lead'

export const hurricane = {
  slug: 'alex-higgins-69',
  key: 'snooker.hurricane.1982',
  title: 'Alex Higgins’s 69',
  event: '1982 World Championship semi-final',
  match: 'Alex Higgins v Jimmy White',
  video: 'https://www.youtube.com/watch?v=4Xi7HZIPTLs',
  milestones: [[0, 'Opening red'], [5, 'The blue'], [6, 'Long red'], [12, 'Colours']],
  shots,
}
