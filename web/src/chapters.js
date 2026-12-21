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

// Each chapter: overlay copy plus where its two roaming lights sit and how bright they are.
export const CHAPTERS = [
  {
    id: 'outside', name: 'Outside', side: 'right',
    title: 'Built around daylight',
    text: 'Three wings, one roof. The sports field sits out back, the front faces the morning sun.',
    facts: [['Students', '640'], ['Opened', '2019'], ['Field', '400 m track']],
    lights: [[0, 7, 11], [0, 2.8, 11]], power: 60,
  },
  {
    id: 'entrance', name: 'Entrance', side: 'left',
    title: 'A lobby two storeys tall',
    text: 'Glass on the front, a welcome desk on the right, and the trophy case for the long wait before a game.',
    facts: [['Height', '10 m'], ['Open', '7:00 – 18:00'], ['Visitors', 'Sign in here']],
    lights: [[0, 6, 11], [0, 3.2, 5]], power: 26,
  },
  {
    id: 'corridors', name: 'Corridors', side: 'right',
    title: 'One long, bright street',
    text: 'Every room opens onto this corridor. Lockers on both walls, notice boards above them.',
    facts: [['Length', '58 m'], ['Lockers', '220'], ['Width', '4 m']],
    lights: [[-6, 3.6, 5], [-14, 3.6, 5]], power: 22,
  },
  {
    id: 'computer', name: 'Computer lab', side: 'left',
    title: 'Twelve desks, one projector',
    text: 'Coding, design and research classes. Each seat has its own screen, and the class sees the teacher’s.',
    facts: [['Stations', '12'], ['Network', 'Wired + Wi-Fi'], ['Open after class', 'Mon – Thu']],
    lights: [[-14, 3.7, 11], [-9, 3.7, 11]], power: 22,
  },
  {
    id: 'classroom', name: 'Classroom', side: 'right',
    title: 'Room 104',
    text: 'Sixteen desks face the board. Big south windows, so the lights are often off before noon.',
    facts: [['Seats', '16'], ['Board', 'Whiteboard'], ['Class size', '≤ 20']],
    lights: [[-25.5, 3.7, 11], [-20.5, 3.7, 11]], power: 22,
  },
  {
    id: 'library', name: 'Library', side: 'left',
    title: 'Quiet, with a lot of books',
    text: 'Shelves on the left, reading tables in the middle, armchairs by the back windows.',
    facts: [['Books', '5,000+'], ['Seats', '40'], ['Loan', '3 weeks']],
    lights: [[-24, 3.7, -7], [-16, 3.7, -6]], power: 26,
  },
  {
    id: 'gym', name: 'Gymnasium', side: 'right',
    title: 'Full court, full height',
    text: 'Basketball and volleyball lines on maple. Bleachers fold out on both sides of the doors.',
    facts: [['Court', '20 × 12 m'], ['Bleachers', '150 seats'], ['Ceiling', '10 m']],
    lights: [[-6, 8, -6], [5, 8, -6]], power: 140,
  },
  {
    id: 'science', name: 'Science lab', side: 'left',
    title: 'Benches, sinks and a fume hood',
    text: 'Four island benches with gas and water. Goggles stay on, the periodic table stays on the wall.',
    facts: [['Benches', '4'], ['Fume hood', '1'], ['Max per class', '24']],
    lights: [[9, 3.7, 11], [14.5, 3.7, 11]], power: 22,
  },
  {
    id: 'cafeteria', name: 'Cafeteria', side: 'right',
    title: 'Lunch for everyone',
    text: 'Hot food at the counter, long tables to share. Breakfast is served from 7:30.',
    facts: [['Seats', '48'], ['Lunch', '3 sittings'], ['Menu', 'Changes daily']],
    lights: [[20.5, 3.7, 11], [26, 3.7, 11]], power: 22,
  },
  {
    id: 'assembly', name: 'Assembly hall', side: 'left',
    title: 'Where the whole school meets',
    text: 'Morning assemblies, plays and graduation. You end the tour on the stage.',
    facts: [['Seats', '250'], ['Stage', '14 m wide'], ['Lights', '8 spots']],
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
