import { breakShots } from './breakShots.js'

// WST W1Al5c3iH3A and -okNura4JYg (wide view before the first shot).
// Reds are in potting order. The opening red to drop is not the one
// Thorburn strikes. That one comes back across the table and stays up.
const shots = breakShots({
  reds: [
    [517,-1731], [103,-1328], [-139,-1364], [282,-964], [155,-1622],
    [-479,-1089], [556,-1373], [-53,-1238], [-455,-1182], [-192,-1219],
    [17,-1098], [14,-1031], [25,-924], [541,-834], [424,-573],
  ],
  moves: {
    2: { 5: [509,-1724] },
    3: { 8: [-238,-691] },
    11: { 12: [131,-1018], 11: [7,-1026] },
    12: { 9: [-456,-1181] },
    13: { 14: [522,-779] },
  },
  colours(shot, value) {
    if (value === 6) return shot < 26 ? [-2,-814] : [-32,-797]
  },
  rows: [
    [525,-1520,1,'L',2], [219,-1443,7,'R',33],
    [-164,-1168,1,'L',49], [316,-1364,7,'R',65],
    [166,-1197,1,'R',94], [-300,-1369,7,'L',111],
    [495,-1068,1,'RM',141], [150,-1369,7,'R',162],
    [179,-1579,1,'L',181], [459,-1415,7,'R',209],
    [-463,-490,1,'R',248], [566,-1261,7,'R',277],
    [570,-857,1,'L',315], [-542,-1197,7,'L',351],
    [-131,-280,1,'R',394], [585,-1165,7,'R',416],
    [-378,-823,1,'R',479], [249,-1292,7,'R',503],
    [-565,-1026,1,'L',522], [-242,-1189,7,'L',539],
    [-306,-655,1,'L',555], [-270,-1205,7,'L',578],
    [546,-655,1,'R',598], [281,-1100,7,'R',624],
    [180,-831,1,'R',645], [-626,-1125,7,'L',669],
    [627,-708,1,'R',694], [-635,-1221,7,'L',770],
    [-12,-883,1,'LM',790], [612,-1018,7,'R',809],
    [-580,-310,2,'LY',836], [399,21,3,'RG',855],
    [620,802,4,'RG',872], [-503,62,5,'LM',887],
    [510,-329,6,'R',904], [-447,-1043,7,'L',922],
  ],
  finish: [115,-358],
})

shots[0].plant = shots[0].target
shots[0].target = shots[8].target
shots[0].hint = 'Double the marked red back to pot the other red'
shots[28].hint = 'Last red · Clear the pink and find the middle'
shots[35].hint = 'Black for the first 147 at the Crucible'

export const thorburn = {
  slug: 'thorburn-147',
  key: 'snooker.thorburn.1983',
  title: 'Thorburn’s first Crucible 147',
  event: '1983 World Championship',
  match: 'Cliff Thorburn v Terry Griffiths',
  video: 'https://www.youtube.com/watch?v=W1Al5c3iH3A',
  milestones: [[0, 'Opening fluke'], [28, 'Last red'], [35, 'Final black']],
  shots,
}
