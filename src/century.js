import { breakShots } from './breakShots.js'

// Approximate ball centres in millimetres, reconstructed from WST's full
// frame (TzASERHqG4Y). Positive x is left in the broadcast, +z is baulk.
// Reds are indexed in potting order. Only moves between shots are listed.
const reds = [
  [-265,-839], [81,-1502], [3,-1360], [-48,-1221], [77,-931],
  [218,-1181], [-415,-906], [71,-1021], [-104,-1005], [19,-1102],
  [0,-922], [-58,-947], [79,-1086], [-3,-1021], [-65,-1102],
]
const moves = {
  5: { 3: [-40,-1329] },
  7: { 5: [101,-846], 8: [39,-972], 13: [73,-1073] },
  15: { 8: [311,-597], 9: [-344,-881], 11: [3,-914], 12: [-59,-839],
    13: [84,-1078], 14: [107,-1021], 15: [-30,-964] },
  21: { 12: [-34,-762], 15: [-414,-650] },
  26: { 14: [206,-997] },
}

// Cue centre, ball value, pocket, and approximate cue strike time in seconds.
// Pocket codes follow the TV view. L/R are black-end corners, M is middle.
const rows = [
  [-758,-1655,1,'LM',89], [-552,398,5,'LM',113],
  [628,-1229,1,'R',129], [292,-1420,7,'R',139],
  [148,-1221,1,'R',150], [-153,-1428,7,'L',162],
  [420,-935,1,'R',178], [-395,-1413,7,'L',200],
  [452,-1134,1,'RM',220], [497,-1314,7,'R',230],
  [444,-1070,1,'R',239], [-408,-1352,7,'L',256],
  [-168,-427,1,'R',269], [-509,-972,7,'L',287],
  [49,-980,1,'LM',314], [305,20,5,'RM',324],
  [235,-269,1,'R',333], [-431,-1062,7,'L',345],
  [-351,-754,1,'L',355], [225,-1480,7,'R',364],
  [432,-499,1,'R',374], [284,-544,6,'R',380],
  [-285,-897,1,'LM',394], [-295,-1405,7,'L',401],
  [-152,-897,1,'L',409], [333,-1298,7,'R',423],
  [-176,-650,1,'L',443], [314,-1298,7,'R',456],
  [-245,-964,1,'RM',468], [-215,-695,6,'L',475],
  [-267,335,2,'LY',484], [85,974,3,'RG',494],
  [497,283,4,'RG',503], [291,-165,5,'RM',513],
  [390,-936,6,'RM',525], [-618,-1473,7,'L',534],
]
export const shots = breakShots({
  rows, reds, moves, inOff: 'LM',
  colours: (shot, value) => value === 6 && shot <= 22 ? [0, -840] : null,
})

shots[26].hint = 'The left-handed red for 100'
const last = shots.at(-1)
last.hint = 'Final in-off · Black in gold, white in mint'
last.task = 'Recreate the final in-off. Pot the black in gold and send the white into the marked middle pocket.'

export const century = {
  slug: '1000th-century',
  key: 'snooker.century.2019',
  title: 'O’Sullivan’s 1,000th century',
  event: '2019 Players Championship final',
  match: 'Ronnie O’Sullivan v Neil Robertson',
  video: 'https://www.youtube.com/watch?v=TzASERHqG4Y',
  milestones: [[0, 'Opening red'], [26, 'Left-handed 100'], [35, 'Final in-off']],
  shots,
}
