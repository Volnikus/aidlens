// The tour: one section per thing AidLens checks, each with its own small 3D object (models.js).
// Figures come from the README's samples.
export const CHAPTERS = [
  {
    id: 'entrance', topic: 'Upload', side: 'left',
    title: 'Come in with your letter',
    text: 'Upload a photo, screenshot or PDF, or try a sample. AidLens reads every line into a table you can fix.',
    facts: [['Formats', 'PDF, JPG, PNG'], ['Amounts, last test', '169 / 169'], ['Kept on a server', 'Nothing']],
  },
  {
    id: 'classroom', topic: 'Free money', side: 'right',
    title: 'Only free money lowers the price',
    text: 'Grants and scholarships are gifts. Loans come back with interest. Work-study is a job, paid over the year.',
    facts: [['Grants', 'Free'], ['Loans, Minnesota', '$11,500'], ['Work-study', '$2,500']],
  },
  {
    id: 'science', topic: 'Renewal', side: 'left',
    title: 'Will the grant come back next year?',
    text: 'Some awards last one year. When the letter does not say, AidLens plans it both ways so you can ask.',
    facts: [['Arizona grants', '$12,800'], ['Plans made', '2'], ['At stake', '$38,400']],
  },
  {
    id: 'cafeteria', topic: 'Real price', side: 'right',
    title: 'The real price of one year',
    text: 'The Minnesota letter says $9,900 is left to pay. Take off only grants and scholarships and the year costs $23,900.',
    facts: [['Letter says', '$9,900'], ['Real price', '$23,900'], ['Hidden gap', '$14,000']],
  },
  {
    id: 'assembly', topic: '4-year plan', side: 'left',
    title: 'Four years, side by side',
    text: 'GradBuddy estimates four years of borrowing and the monthly payment after. Compare up to four offers on the same footing.',
    facts: [['Minnesota, 4 years', '$92,471'], ['Per month after', '~$1,360'], ['Offers at once', 'Up to 4']],
  },
];

// Scroll maths. s runs 0..STEPS: the intro sits at 0, chapter i is centred at i + 1, the end card at STEPS.
export const STEPS = CHAPTERS.length + 1;
export const stepAt = (u) => Math.min(Math.max(u, 0), 1) * STEPS;
export const progressAt = (s) => s / STEPS;
