import { breakShots } from './breakShots.js'

// WST QCN0U6LsZtc. The black starts off its spot. Selby drives
// the pink up the table on the fourth black and it stays above blue.
const shots = breakShots({
  reds: [
    [808,-1757], [-35,-1327], [68,-1659], [-283,-280], [-12,-922],
    [-50,-1040], [-37,-989], [10,-1129], [54,-952], [402,-862],
    [-24,-1087], [49,-1084], [295,-824], [60,-1031], [-77,-1090],
  ],
  moves: {
    9: {
      5: [-165,-974], 6: [-287,-966], 7: [-139,-877], 8: [73,-1161],
      11: [-16,-1076], 12: [36,-1018],
      14: [50,-1076], 15: [799,-907],
    },
    11: { 7: [-170,-644] },
    20: { 13: [-170,-715] },
    21: { 11: [119,-1018], 14: [-131,-416] },
  },
  colours(shot, value) {
    if (value === 7 && shot <= 2) return [-70,-1538]
    if (value === 6) return shot <= 8 ? [2,-847] : [101,239]
  },
  rows: [
    [294,-1583,1,'L',23], [422,-1428,7,'R',38],
    [345,-1147,1,'R',55], [-221,-1347,7,'L',66],
    [-146,-1627,1,'L',86], [-360,-1434,7,'L',102],
    [424,-331,1,'RM',122], [-264,-1238,7,'L',139],
    [-15,-1168,1,'RM',158], [223,-1487,7,'R',177],
    [-209,-877,1,'R',198], [-484,-1161,7,'L',225],
    [-515,-801,1,'LM',239], [-387,-1126,7,'L',256],
    [266,-952,1,'R',273], [344,-1334,7,'R',289],
    [346,-1280,1,'RM',322], [573,-1327,7,'R',347],
    [457,-263,1,'L',402], [-235,-1203,7,'L',421],
    [15,-1090,1,'LM',447], [294,-1334,7,'R',462],
    [291,-739,1,'R',481], [369,-1293,7,'R',498],
    [191,-1032,1,'RM',511], [370,-1487,7,'R',528],
    [-401,-424,1,'LM',545], [330,-1168,7,'R',559],
    [811,-629,1,'L',586], [549,-1347,7,'R',600],
    [-351,486,2,'LY',616], [197,446,3,'RG',629],
    [-200,897,4,'LY',645], [-441,-122,5,'LM',660],
    [-267,682,6,'LM',675], [258,-1307,7,'R',691],
  ],
  finish: [-785,-1380],
})

shots[7].hint = 'Open the pack off the black'
shots[28].hint = 'Last red · Down the cushion for the black'
shots[35].hint = 'Black for the first 147 in a world final'

export const selby = {
  slug: 'selby-147',
  key: 'snooker.selby.2023',
  title: 'Selby’s world final 147',
  event: '2023 World Championship final',
  match: 'Mark Selby v Luca Brecel',
  video: 'https://www.youtube.com/watch?v=QCN0U6LsZtc',
  milestones: [[0, 'First red'], [7, 'Split the pack'], [28, 'Last red'], [35, 'Final black']],
  shots,
}
