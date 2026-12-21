// Camera keyframes: [px, py, pz, tx, ty, tz, weight, chapter]. Weight = scroll length of the
// segment that ends at this keyframe. Positions are in school space (rotation 0).
export const KEYS = [
  [0, 13, 62, 0, 4, 0, 0, 'outside'],
  [-28, 8, 44, 0, 4, 0, 1.6, 'outside'],
  [0, 3.2, 32, 0, 3.5, 15, 1.1, 'entrance'],
  [0, 1.75, 19.5, 0, 1.9, 12, 1.0, 'entrance'],
  [0, 1.75, 13.6, 0, 4.4, 7, 0.9, 'entrance'],
  [0.8, 1.7, 8.6, -6, 1.6, 5, 0.7, 'corridors'],
  [-3, 1.7, 5, -15, 1.55, 5, 0.7, 'corridors'],
  [-8.5, 1.7, 5.1, -8.5, 1.5, 10, 0.7, 'computer'],
  [-8.5, 1.7, 8.3, -12, 1.0, 11, 0.5, 'computer'],
  [-7.0, 2.3, 9.6, -13, 0.8, 12, 0.6, 'computer'],
  [-16.3, 2.1, 14.3, -9, 0.9, 10, 1.1, 'computer'],
  [-16.6, 1.7, 11.1, -21, 1.4, 11.1, 0.6, 'computer'],
  [-18.9, 1.7, 11.1, -26, 1.3, 11, 0.5, 'classroom'],
  [-18.2, 2.4, 14.3, -27, 1.1, 10, 0.6, 'classroom'],
  [-27.3, 2.0, 8.2, -21, 1.0, 12.5, 1.1, 'classroom'],
  [-19.4, 1.7, 8.3, -19.4, 1.6, 3, 0.8, 'classroom'],
  [-19.6, 1.7, 5.0, -20, 1.6, 0, 0.5, 'library'],
  [-20, 1.75, 1.8, -22, 1.2, -6, 0.5, 'library'],
  [-13, 2.7, -2.5, -24, 1.0, -9, 0.7, 'library'],
  [-21.4, 1.7, -8.9, -28, 1.4, -8.9, 1.0, 'library'],
  [-20, 1.7, 1.6, -20, 1.6, 6, 1.0, 'library'],
  [-19.6, 1.7, 5.0, -5, 1.6, 5, 0.5, 'library'],
  [-14, 1.7, 5, 0, 1.6, 5, 0.6, 'gym'],
  [-0.5, 1.7, 5.2, -0.5, 1.8, 0, 0.7, 'gym'],
  [-0.5, 1.9, 1.4, -0.5, 3, -8, 0.5, 'gym'],
  [-9.5, 4.2, 1.6, 2, 1.4, -8, 0.8, 'gym'],
  [7, 2.2, -12.5, -5, 3.2, -5, 1.2, 'gym'],
  [-0.5, 1.8, 1.6, -0.5, 1.7, 6, 1.1, 'gym'],
  [0.5, 1.7, 5.0, 9, 1.6, 5.5, 0.5, 'gym'],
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
    id: 'outside', name: 'Outside', topic: 'The offer', side: 'right',
    title: 'Every offer looks good from outside',
    text: 'About 9 in 10 colleges leave out or understate the net price in their aid letters. AidLens takes you inside.',
    facts: [['Letters that hide it', '9 in 10'], ['Source', 'GAO, 2022'], ['Sign-up', 'None']],
    lights: [[0, 7, 11], [0, 2.8, 11]], power: 60,
  },
  {
    id: 'entrance', name: 'Entrance', topic: 'Upload', side: 'left',
    title: 'Come in with your letter',
    text: 'Upload a photo, screenshot or PDF, try a sample, or type the numbers in. You can cover your name first.',
    facts: [['Formats', 'PDF, JPG, PNG'], ['Pages', 'Up to 3'], ['Time', 'About 3 min']],
    lights: [[0, 6, 11], [0, 3.2, 5]], power: 26,
  },
  {
    id: 'corridors', name: 'Corridors', topic: 'Sorting', side: 'right',
    title: 'Every line gets its own door',
    text: 'Each cost and each award is read off the page and sent to the right room: free money, a loan or a job.',
    facts: [['Kinds of aid', '3'], ['Lines you can edit', 'All'], ['Kept on a server', 'Nothing']],
    lights: [[-6, 3.6, 5], [-14, 3.6, 5]], power: 22,
  },
  {
    id: 'computer', name: 'Computer lab', topic: 'Reading', side: 'left',
    title: 'A reader first, then your check',
    text: 'The pages go to the reader once and come back as a table. Fix any number; editing never sends the letter again.',
    facts: [['Amounts, last test', '169 / 169'], ['Test letters', '24'], ['Re-sent on edit', 'Never']],
    lights: [[-14, 3.7, 11], [-9, 3.7, 11]], power: 22,
  },
  {
    id: 'classroom', name: 'Classroom', topic: 'Free money', side: 'right',
    title: 'Lesson one: only gifts lower the price',
    text: 'Grants and scholarships are free money. Everything else on the letter you pay back or have to earn.',
    facts: [['Lowers the price', 'Grants'], ['Paid back', 'Loans'], ['Earned', 'Work-study']],
    lights: [[-25.5, 3.7, 11], [-20.5, 3.7, 11]], power: 22,
  },
  {
    id: 'library', name: 'Library', topic: 'Loans', side: 'left',
    title: 'Loans dressed up as aid',
    text: 'In the Minnesota sample, $11,500 of the “aid” is loans. They pay the bill now and come back with interest.',
    facts: [['Loans in the sample', '$11,500'], ['Parent PLUS', '$6,000'], ['Paid back', 'With interest']],
    lights: [[-24, 3.7, -7], [-16, 3.7, -6]], power: 26,
  },
  {
    id: 'gym', name: 'Gymnasium', topic: 'Work-study', side: 'right',
    title: 'Work-study is a job, not a discount',
    text: 'The $2,500 arrives as paychecks over the year, only if you find the job and work the hours.',
    facts: [['Work-study', '$2,500'], ['Paid', 'Over the year'], ['Pays the first bill', 'No']],
    lights: [[-6, 8, -6], [5, 8, -6]], power: 140,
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
