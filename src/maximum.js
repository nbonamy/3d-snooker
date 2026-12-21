import { breakShots } from './breakShots.js'

// Estimated from WST's 1997 broadcast (EPPxPukvP74), cross-checked against
// their overhead reconstruction (NHsR6GMe7dA). Reds in potting order.
const reds = [
  [296,-1104], [69,-1241], [-60,-1255], [411,-545], [-87,-1347],
  [14,-1177], [227,-1663], [52,-1038], [26,-986], [25,-1090],
  [-29,-1090], [-2,-1033], [-85,-995], [-29,-985], [7,-933],
]
const moves = {
  2: { 2: [-51,-1198], 3: [-66,-1262] },
  12: { 8: [65,-966], 9: [52,-1030], 10: [25,-1082], 11: [-29,-1082],
    12: [-2,-1030], 13: [-85,-985], 14: [-29,-978], 15: [11,-932] },
  15: { 8: [184,-910], 9: [443,-1015], 10: [-26,-1111], 11: [57,-1104],
    12: [-160,-801], 13: [-89,-747], 14: [21,-963], 15: [34,-910] },
  23: { 13: [-274,-537] },
  25: { 13: [-269,-496], 14: [70,-970], 15: [165,-521] },
}

// Cue centre, object value, pocket and strike time in the broadcast.
const rows = [
  [-434,557,1,'L',1], [41,-1464,7,'R',10],
  [-307,-1008,1,'L',21], [-320,-1333,7,'L',27],
  [-399,-985,1,'L',35], [-339,-1477,7,'L',41],
  [769,-594,1,'RM',55], [222,-1284,7,'R',62],
  [258,-1104,1,'R',69], [256,-1450,7,'R',84],
  [-479,-985,1,'L',92], [504,-1277,7,'R',101],
  [-224,-1531,1,'L',109], [400,-1381,7,'R',117],
  [41,-1023,1,'LM',129], [290,-1326,7,'R',137],
  [227,-691,1,'L',146], [575,-1126,7,'R',157],
  [-280,-871,1,'L',166], [-255,-1227,7,'L',172],
  [-276,-887,1,'L',184], [453,-1436,7,'R',192],
  [101,-554,1,'R',201], [-523,-948,7,'L',211],
  [-392,-537,1,'LM',219], [-365,-948,7,'L',225],
  [-381,-404,1,'L',234], [-280,-1241,7,'L',241],
  [-477,-840,1,'LM',249], [278,-1060,7,'R',258],
  [-230,794,2,'LY',269], [23,407,3,'RG',280],
  [659,690,4,'RG',289], [-498,55,5,'LM',297],
  [-166,-370,6,'L',302], [-515,-1191,7,'L',308],
]

const shots = breakShots({
  rows, reds, moves, finish: [-63,-1721],
  colours(shot, value) {
    if (value === 7 && shot === 2) return [-588,-1727]
    if (value === 6) return shot < 15 ? [-5,-879] : [4,-801]
  },
})

shots[0].hint = 'Opening red · Nudge the black off its spot'
shots[1].hint = 'Black off its spot · Play along the cushion'
shots[13].hint = 'Pot the black and open the pack'
shots[25].hint = 'Black for the century · 97 to 104'
shots[29].hint = 'Last black before the colours · Get back to baulk'
shots[35].hint = 'Final black for 147'

export const maximum = {
  slug: 'fastest-147',
  key: 'snooker.maximum.1997',
  title: 'O’Sullivan’s fastest 147',
  event: '1997 World Championship · 5:08',
  match: 'Ronnie O’Sullivan v Mick Price',
  video: 'https://www.youtube.com/watch?v=EPPxPukvP74',
  milestones: [[0, 'Opening red'], [13, 'Split the pack'], [25, 'Century'], [35, 'Final black']],
  shots,
}
