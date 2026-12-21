import { breakShots } from './breakShots.js'

// WST vM3QucWQygg. The break starts after Day’s foul. The green
// is a free ball, followed by the black and all fifteen reds.
const shots = breakShots({
  openingFreeBall: true,
  reds: [
    [88,-1429], [-338,-1675], [-71,-1281], [261,-1248], [342,-1705],
    [21,-1183], [-16,-1117], [76,-1183], [-5,-973], [159,-1006],
    [107,-1302], [99,-994], [61,-1117], [78,-869], [-28,-925],
  ],
  moves: {
    4: { 11: [280,-1095] },
    13: {
      6: [13,-1183], 7: [-185,-693], 8: [-16,-1117], 9: [-16,-994], 10: [170,-983],
      11: [423,-1205], 12: [357,-983], 13: [133,-937], 14: [85,-869], 15: [40,-915],
    },
    23: { 12: [405,-880] },
    25: { 12: [466,-869] },
    30: { 15: [49,-1492] },
  },
  colours(shot, value) {
    if (value === 3 && shot === 1) return [-320,1526]
    if (value === 4) return [-131,1230]
    if (value === 6) {
      if (shot <= 12) return [6,-869]
      if (shot <= 29) return [-9,-845]
      if (shot === 30) return [154,-1608]
    }
    if (value === 7) {
      if (shot <= 2) return [-781,-1715]
      if (shot >= 30) return [-12,-1756]
    }
  },
  rows: [
    [294,1526,3,'RG',41], [-493,-1594,7,'R',55],
    [-446,-1345,1,'L',75], [183,-1345,7,'R',88],
    [192,-1665,1,'R',101], [-303,-1291,7,'L',113],
    [-426,-1028,1,'L',125], [-266,-1334,7,'L',133],
    [443,-1161,1,'R',146], [503,-1139,7,'R',158],
    [143,-1655,1,'L',174], [-452,-1420,7,'L',184],
    [289,-994,1,'R',202], [-253,-1408,7,'L',211],
    [-466,-764,1,'LM',223], [-208,-1345,7,'L',233],
    [-311,-869,1,'L',242], [288,-1471,7,'R',252],
    [-281,-681,1,'L',276], [-300,-1259,7,'L',283],
    [396,-705,1,'R',300], [241,-1355,7,'R',318],
    [341,-1017,1,'L',349], [-352,-1238,7,'L',367],
    [327,-573,1,'L',402], [670,-926,7,'R',416],
    [597,-512,1,'R',427], [481,-1238,7,'R',442],
    [-152,-299,1,'L',454], [685,-1355,6,'R',466],
    [298,-1492,1,'R',479], [-354,-560,6,'L',489],
    [-262,54,2,'LY',506], [169,674,3,'RG',515],
    [259,1134,4,'RG',525], [-508,0,5,'LM',535],
    [350,-325,6,'R',545], [459,-1734,7,'R',555],
  ],
  finish: [-222,-1725],
})

shots[0].hint = 'Free ball · The green counts as a red'
shots[1].hint = 'Black for eight · All 15 reds still in play'
shots[11].hint = 'Open the pack off the black'
shots[29].hint = 'Take pink and leave the last red'
shots[37].hint = 'Black for 153'

export const worldOpen = {
  slug: 'record-153',
  key: 'snooker.record.2026',
  title: 'O’Sullivan’s record 153',
  event: '2026 World Open',
  match: 'Ronnie O’Sullivan v Ryan Day',
  video: 'https://www.youtube.com/watch?v=vM3QucWQygg',
  milestones: [[0, 'Free ball'], [11, 'Split the pack'], [29, 'First pink'], [37, 'Final black']],
  shots,
}
