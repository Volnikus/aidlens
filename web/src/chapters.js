// Camera keyframes: [px, py, pz, tx, ty, tz, weight, chapter]. Weight = scroll length of the
// segment that ends at this keyframe. Positions are in school space (rotation 0).
export const KEYS = [
  [0, 2.3, 25, 0, 2.1, 12, 0, 'entrance'],
  [0, 1.75, 19.5, 0, 1.9, 12, 1.0, 'entrance'],
  [0, 1.75, 13.6, 0, 4.4, 7, 0.9, 'entrance'],
  [0.8, 1.7, 8.6, -6, 1.6, 5, 0.7, 'entrance'],
  [-3, 1.7, 5, -15, 1.55, 5, 0.8, 'classroom'],
  [-19.4, 1.7, 5.0, -19.4, 1.6, 10, 0.9, 'classroom'],
  [-19.4, 1.8, 8.8, -25, 1.3, 12, 0.6, 'classroom'],
  [-18.2, 2.4, 14.3, -27, 1.1, 10, 0.7, 'classroom'],
  [-27.3, 2.0, 8.2, -21, 1.0, 12.5, 1.1, 'classroom'],
  [-19.4, 1.7, 8.3, -19.4, 1.6, 3, 0.8, 'classroom'],
  [-19.6, 1.7, 5.0, -5, 1.6, 5, 0.5, 'classroom'],
  [0.5, 1.7, 5.0, 9, 1.6, 5.5, 1.0, 'science'],
  [8.5, 1.7, 5.1, 8.5, 1.5, 10, 0.6, 'science'],
  [8.5, 1.7, 8.3, 12, 1.0, 11, 0.5, 'science'],
  [7.1, 2.3, 9.6, 13, 0.9, 12.5, 0.6, 'science'],
  [16.2, 2.0, 14.2, 10, 1.0, 10, 1.0, 'science'],
  [16.4, 1.7, 11.1, 21, 1.4, 11.1, 0.6, 'science'],
  [18.9, 1.7, 11.1, 25, 1.2, 11, 0.5, 'cafeteria'],
  [19.0, 2.5, 14.1, 26, 0.9, 9.5, 0.6, 'cafeteria'],
  [26.5, 1.9, 8.0, 21, 0.9, 12.5, 1.0, 'cafeteria'],
  [20.5, 1.7, 8.1, 20.5, 1.6, 3, 0.8, 'cafeteria'],
  [19.5, 1.7, 5.0, 19.5, 1.8, 0, 0.5, 'assembly'],
  [19.5, 1.8, 1.6, 24, 2, -6, 0.5, 'assembly'],
  [11.5, 4.0, -1.0, 27, 2, -6, 0.7, 'assembly'],
  [25.6, 2.4, -12.4, 13, 1.2, -4, 1.2, 'assembly'],
  [26.8, 2.2, -6.0, 12, 2.2, -6, 1.0, 'assembly'],
];

// Each chapter: one room of the school, one thing AidLens checks in an aid letter,
// plus where its two roaming lights sit and how bright they are. Figures come from the README's samples.
export const CHAPTERS = [
  {
    id: 'entrance', name: 'Entrance', topic: 'Upload', side: 'left',
    title: 'Come in with your letter',
    text: 'Upload a photo, screenshot or PDF, or try a sample. AidLens reads every line into a table you can fix.',
    facts: [['Formats', 'PDF, JPG, PNG'], ['Amounts, last test', '169 / 169'], ['Kept on a server', 'Nothing']],
    lights: [[0, 6, 11], [0, 3.2, 5]], power: 26,
  },
  {
    id: 'classroom', name: 'Classroom', topic: 'Free money', side: 'right',
    title: 'Only free money lowers the price',
    text: 'Grants and scholarships are gifts. Loans come back with interest. Work-study is a job, paid over the year.',
    facts: [['Grants', 'Free'], ['Loans, Minnesota', '$11,500'], ['Work-study', '$2,500']],
    lights: [[-25.5, 3.7, 11], [-20.5, 3.7, 11]], power: 22,
  },
  {
    id: 'science', name: 'Science lab', topic: 'Renewal', side: 'left',
    title: 'Will the grant come back next year?',
    text: 'Some awards last one year. When the letter does not say, AidLens plans it both ways so you can ask.',
    facts: [['Arizona grants', '$12,800'], ['Plans made', '2'], ['At stake', '$38,400']],
    lights: [[9, 3.7, 11], [14.5, 3.7, 11]], power: 22,
  },
  {
    id: 'cafeteria', name: 'Cafeteria', topic: 'Real price', side: 'right',
    title: 'The real price of one year',
    text: 'The Minnesota letter says $9,900 is left to pay. Take off only grants and scholarships and the year costs $23,900.',
    facts: [['Letter says', '$9,900'], ['Real price', '$23,900'], ['Hidden gap', '$14,000']],
    lights: [[20.5, 3.7, 11], [26, 3.7, 11]], power: 22,
  },
  {
    id: 'assembly', name: 'Assembly hall', topic: '4-year plan', side: 'left',
    title: 'Four years, side by side',
    text: 'GradBuddy estimates four years of borrowing and the monthly payment after. Compare up to four offers on the same footing.',
    facts: [['Minnesota, 4 years', '$92,471'], ['Per month after', '~$1,360'], ['Offers at once', 'Up to 4']],
    lights: [[26.5, 7, -6], [16, 8, -6]], power: 90,
  },
];

// Cumulative scroll weight at every keyframe, and chapter ranges in keyframe-index units.
export const CUM = KEYS.reduce((acc, k, i) => (acc.push(i ? acc[i - 1] + k[6] : 0), acc), []);
export const TOTAL = CUM[CUM.length - 1];
for (const ch of CHAPTERS) {
  ch.first = KEYS.findIndex((k) => k[7] === ch.id);
  ch.last = KEYS.length - 1 - [...KEYS].reverse().findIndex((k) => k[7] === ch.id);
}

// Fractional keyframe index for scroll progress u in [0,1].
export function indexAt(u) {
  const d = Math.min(Math.max(u, 0), 1) * TOTAL;
  let i = 0;
  while (i < CUM.length - 2 && CUM[i + 1] < d) i++;
  const f = (d - CUM[i]) / (CUM[i + 1] - CUM[i]);
  const eased = f * f * (3 - 2 * f);
  return i + f + (eased - f) * 0.4; // ease a little into each viewpoint
}

// Scroll progress (0..1) at which keyframe i is reached.
export const progressAt = (i) => CUM[i] / TOTAL;
