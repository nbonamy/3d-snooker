import { breakShots } from './breakShots.js'

// WST qbMDVPexQvc, final frame. The first black separates the pink
// from the red beside it. The final camera cuts away after
// the white comes off the black cushion, so its finish is approximate.
const shots = breakShots({
  reds: [[26,-1038], [676,1060], [-84,1395], [44,-977], [6,-924], [-807,-696]],
  moves: { 9: { 5: [226,-900] } },
  colours(shot, value) {
    if (value === 6) return shot < 9 ? [0,-862] : [-10,-592]
  },
  rows: [
    [184,-1497,1,'RM',151], [473,-131,5,'RM',175],
    [621,794,1,'LY',217], [500,883,2,'RG',241],
    [336,1326,1,'RG',255], [-488,89,5,'LM',272],
    [496,-486,1,'R',289], [-425,-1469,7,'L',306],
    [-462,-386,1,'L',324], [535,125,5,'RM',350],
    [-261,-704,1,'LM',373], [-184,-1305,7,'L',409],
    [-191,647,2,'LY',424], [436,599,3,'RG',442],
    [-369,715,4,'LY',454], [-441,252,5,'LM',471],
    [-440,-744,6,'LM',487], [419,-1224,7,'R',500],
  ],
  finish: [-130,-1510],
})

shots[0].hint = '60 points behind · Roll the red into the middle'
shots[7].hint = 'Pot the black and free the red by the pink'
shots[10].hint = 'Double the last red across the table to the middle'
shots[17].hint = 'Black for the Masters title'

export const masters = {
  slug: 'john-higgins-64',
  key: 'snooker.masters.2006',
  title: 'John Higgins’s 64 clearance',
  event: '2006 Masters final',
  match: 'John Higgins v Ronnie O’Sullivan',
  video: 'https://www.youtube.com/watch?v=qbMDVPexQvc',
  milestones: [[0, 'Opening red'], [10, 'Last red double'], [17, 'Title black']],
  shots,
}
