import { breakShots } from './breakShots.js'

// WST i7dO3A--1kI, deciding frame. The first black disturbs the reds
// by its spot. The fourth black sends a red up to the right middle.
const shots = breakShots({
  reds: [
    [851,-1476], [-145,-1381], [107,-1584], [-4,-1276], [-54,-1373],
    [199,-412], [6,-990], [32,-1088], [58,-1015], [85,-1080],
    [-126,-873], [-333,-911], [-21,-1038], [-278,-879], [-76,-1091],
  ],
  moves: {
    3: { 4: [11,-1263], 5: [-263,-1269] },
    9: { 7: [3,-919], 8: [46,-1085], 9: [148,-1085], 10: [389,-847],
      13: [4,-1022], 14: [-282,-875], 15: [-781,216] },
    15: { 13: [90,-871] },
    17: { 11: [-144,-847] },
  },
  colours(shot, value) {
    if (value === 6) return [5,-757]
  },
  rows: [
    [-397,1724,1,'L',127], [386,-1373,7,'R',143],
    [-25,-1306,1,'R',156], [-120,-1373,7,'L',169],
    [-147,-1505,1,'L',180], [-529,-1395,7,'L',190],
    [531,-871,1,'R',216], [314,-1454,7,'R',228],
    [-9,-1085,1,'R',240], [-490,-1261,7,'L',255],
    [-110,-429,1,'LM',267], [495,-1238,7,'R',285],
    [-237,-1154,1,'LM',299], [-301,-1139,7,'L',312],
    [-126,-927,1,'L',322], [452,-1381,7,'R',336],
    [-91,-911,1,'L',349], [566,-1046,7,'R',363],
    [644,-498,1,'R',378], [450,-1314,7,'R',389],
    [192,-1321,1,'RM',401], [535,-1069,7,'R',413],
    [-701,-438,1,'L',429], [-383,-1193,7,'L',438],
    [430,-489,1,'R',450], [317,-1306,7,'R',464],
    [-744,-1147,1,'LM',477], [-322,-999,7,'L',488],
    [-222,1058,1,'RM',504], [-439,-1483,7,'L',518],
    [91,548,2,'LY',534], [-220,908,3,'RG',553],
    [466,528,4,'RG',564], [-267,-18,5,'LM',576],
    [-391,235,6,'L',587], [-401,-1512,7,'L',599],
  ],
  finish: [777,-280],
})

shots[0].hint = 'Eight frames each · Long red from the baulk cushion'
shots[7].hint = 'Screw into the reds off the black'
shots[28].hint = 'Pot the last red into the middle · Go down for the black'
shots[35].hint = 'Final black for the title and 147'

export const hendry = {
  slug: 'hendry-147',
  key: 'snooker.hendry.1997',
  title: 'Hendry’s deciding-frame 147',
  event: '1997 Charity Challenge final',
  match: 'Stephen Hendry v Ronnie O’Sullivan',
  video: 'https://www.youtube.com/watch?v=i7dO3A--1kI',
  milestones: [[0, 'Opening red'], [7, 'Split the reds'], [28, 'Last red'], [35, 'Title black']],
  shots,
}
