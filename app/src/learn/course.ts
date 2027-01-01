import { chordTasks, findTasks, line, naturalsBetween, readTasks, text, together, type NamedChord } from './generate'
import type { KeyMark, Lesson, LessonNote, Task, Unit } from './types'

const ONE_OCTAVE: [number, number] = [60, 72]
// Middle C belongs to the right hand here; on both keyboards it would light up twice.
const BOTH_HANDS: [number, number][] = [[48, 59], [60, 72]]
const marks = (pitches: number[], hand: 'L' | 'R' = 'R'): KeyMark[] => pitches.map((pitch) => ({ pitch, hand }))
const fingered = (pitches: number[], fingers: number[], hand: 'L' | 'R'): KeyMark[] =>
  pitches.map((pitch, i) => ({ pitch, hand, label: String(fingers[i]) }))
const song = (el: string, en: string, notes: LessonNote[]): Task => ({ prompt: text(el, en), notes, match: 'pitch' })

export const BASIC_CHORDS: NamedChord[] = [
  { symbol: 'C', pitches: [60, 64, 67] },
  { symbol: 'F', pitches: [60, 65, 69] },
  { symbol: 'G', pitches: [62, 67, 71] },
  { symbol: 'Am', pitches: [60, 64, 69] },
  { symbol: 'Dm', pitches: [62, 65, 69] },
  { symbol: 'Em', pitches: [64, 67, 71] },
]

const ODE = line([[64, 1, 3], [64, 1, 3], [65, 1, 4], [67, 1, 5], [67, 1, 5], [65, 1, 4], [64, 1, 3], [62, 1, 2], [60, 1, 1], [60, 1, 1], [62, 1, 2], [64, 1, 3], [64, 1.5, 3], [62, 0.5, 2], [62, 2, 2]])

const keyboardUnit: Unit = {
  id: 'keyboard',
  title: text('Το πιάνο και οι νότες', 'The piano and its notes'),
  lessons: [
    {
      id: 'find-c', minutes: 4,
      title: text('Βρες το Ντο', 'Find C'),
      summary: text('Πώς διαβάζεται το πληκτρολόγιο', 'How the keyboard is laid out'),
      steps: [
        {
          kind: 'read',
          title: text('Τα μαύρα πλήκτρα είναι ο χάρτης σου', 'The black keys are your map'),
          body: [
            text('Τα μαύρα πλήκτρα πάνε σε ομάδες: δύο, τρία, δύο, τρία. Το ίδιο σχέδιο επαναλαμβάνεται σε όλο το πιάνο.', 'Black keys come in groups: two, three, two, three. The same pattern repeats across the whole piano.'),
            text('Το Ντο είναι το άσπρο πλήκτρο ακριβώς αριστερά από κάθε ομάδα των δύο.', 'C is the white key just left of every group of two.'),
          ],
          figure: { type: 'keys', range: [60, 83], marks: marks([60, 72]) },
          listen: line([[60, 1], [72, 1]]),
        },
        {
          kind: 'play', ranges: [[60, 83]],
          title: text('Βρες όλα τα Ντο', 'Find every C'),
          intro: text('Χαμηλά αριστερά, ψηλά δεξιά.', 'Lower notes are on the left, higher on the right.'),
          tasks: [
            { prompt: text('Παίξε το χαμηλό Ντο', 'Play the lower C'), notes: line([[60, 1]]), match: 'pitch' },
            { prompt: text('Παίξε το ψηλό Ντο', 'Play the higher C'), notes: line([[72, 1]]), match: 'pitch' },
          ],
        },
        {
          kind: 'read',
          title: text('Επτά νότες, ξανά και ξανά', 'Seven notes, over and over'),
          body: [
            text('Από το Ντο προς τα δεξιά: Ντο, Ρε, Μι, Φα, Σολ, Λα, Σι. Μετά αρχίζει πάλι το Ντο, πιο ψηλό.', 'From C to the right: C, D, E, F, G, A, B. Then C comes round again, higher.'),
            text('Η απόσταση από ένα Ντο ως το επόμενο λέγεται οκτάβα.', 'The distance from one C to the next is called an octave.'),
          ],
          figure: { type: 'keys', range: ONE_OCTAVE, marks: marks([60, 62, 64, 65, 67, 69, 71, 72]), names: true },
          listen: line([[60, 0.5], [62, 0.5], [64, 0.5], [65, 0.5], [67, 0.5], [69, 0.5], [71, 0.5], [72, 1]]),
        },
        {
          kind: 'play', ranges: [ONE_OCTAVE],
          title: text('Βρες τις νότες', 'Find the notes'),
          intro: text('Ξεκίνα πάντα από το Ντο και μέτρα.', 'Start from C every time and count up.'),
          tasks: findTasks([60, 62, 64, 65, 67, 69, 71], 10),
        },
      ],
    },
    {
      id: 'sharps-flats', minutes: 4,
      title: text('Διέσεις και υφέσεις', 'Sharps and flats'),
      summary: text('Τα μαύρα πλήκτρα και το ημιτόνιο', 'The black keys and the semitone'),
      steps: [
        {
          kind: 'read',
          title: text('Ένα βήμα δεξιά ή αριστερά', 'One step right or left'),
          body: [
            text('Το πιο κοντινό πλήκτρο, άσπρο ή μαύρο, απέχει ένα ημιτόνιο.', 'The very next key, white or black, is one semitone away.'),
            text('Δίεση (♯) σημαίνει ένα ημιτόνιο πιο ψηλά. Ύφεση (♭) σημαίνει ένα ημιτόνιο πιο χαμηλά.', 'A sharp (♯) means one semitone higher. A flat (♭) means one semitone lower.'),
            text('Κάθε μαύρο πλήκτρο έχει δύο ονόματα: το Ντο♯ είναι και Ρε♭.', 'Every black key has two names: C♯ is also D♭.'),
          ],
          figure: { type: 'keys', range: ONE_OCTAVE, marks: [{ pitch: 60, hand: 'R', label: '1' }, { pitch: 61, hand: 'L', label: '2' }, { pitch: 62, hand: 'R', label: '3' }] },
          listen: line([[60, 1], [61, 1], [62, 1]]),
        },
        {
          kind: 'play', ranges: [ONE_OCTAVE],
          title: text('Βρες τα μαύρα πλήκτρα', 'Find the black keys'),
          intro: text('Βρες πρώτα την άσπρη νότα και μετά κουνήσου ένα πλήκτρο.', 'Find the white note first, then move one key.'),
          tasks: findTasks([61, 63, 66, 68, 70], 8),
        },
      ],
    },
    {
      id: 'hands', minutes: 5,
      title: text('Χέρια και δάχτυλα', 'Hands and fingers'),
      summary: text('Στάση, αρίθμηση, πρώτη θέση', 'Posture, numbers, first position'),
      steps: [
        {
          kind: 'read',
          title: text('Κάθισε σωστά', 'Sit well'),
          body: [
            text('Κάθισε στο μπροστινό μισό του καθίσματος, με τους αγκώνες περίπου στο ύψος των πλήκτρων.', 'Sit on the front half of the seat, elbows about level with the keys.'),
            text('Δάχτυλα στρογγυλεμένα, σαν να κρατάς μια μικρή μπάλα. Ώμοι χαλαροί.', 'Curve your fingers as if holding a small ball. Keep your shoulders loose.'),
            text('Αν κάτι πονάει, σταμάτα και ξεκουράσου. Το πιάνο δεν πρέπει να πονάει.', 'If anything hurts, stop and rest. Piano playing should not hurt.'),
          ],
        },
        {
          kind: 'read',
          title: text('Τα δάχτυλα έχουν αριθμούς', 'Fingers have numbers'),
          body: [
            text('Και στα δύο χέρια: 1 ο αντίχειρας, 2 ο δείκτης, 3 ο μέσος, 4 ο παράμεσος, 5 το μικρό.', 'In both hands: 1 thumb, 2 index, 3 middle, 4 ring, 5 little finger.'),
            text('Στη «θέση του Ντο» το δεξί χέρι βάζει τον αντίχειρα στο μεσαίο Ντο, ένα δάχτυλο σε κάθε άσπρο πλήκτρο.', 'In “C position” your right thumb rests on middle C, one finger on each white key.'),
          ],
          figure: { type: 'keys', range: ONE_OCTAVE, marks: fingered([60, 62, 64, 65, 67], [1, 2, 3, 4, 5], 'R') },
        },
        {
          kind: 'play', guided: true, ranges: [ONE_OCTAVE],
          title: text('Πέντε δάχτυλα, δεξί', 'Five fingers, right hand'),
          intro: text('Ένα δάχτυλο τη φορά. Άσε το προηγούμενο πλήκτρο μόλις πατήσεις το επόμενο.', 'One finger at a time. Release each key as you press the next.'),
          tasks: [song('Ανέβα και κατέβα', 'Go up and come back', line([[60, 1, 1], [62, 1, 2], [64, 1, 3], [65, 1, 4], [67, 1, 5], [65, 1, 4], [64, 1, 3], [62, 1, 2], [60, 2, 1]]))],
        },
        {
          kind: 'play', guided: true, ranges: [[48, 60]],
          title: text('Πέντε δάχτυλα, αριστερό', 'Five fingers, left hand'),
          intro: text('Στο αριστερό το μικρό δάχτυλο (5) είναι στο Ντο και ο αντίχειρας στο Σολ.', 'In the left hand the little finger (5) is on C and the thumb on G.'),
          tasks: [song('Ανέβα και κατέβα', 'Go up and come back', line([[48, 1, 5], [50, 1, 4], [52, 1, 3], [53, 1, 2], [55, 1, 1], [53, 1, 2], [52, 1, 3], [50, 1, 4], [48, 2, 5]], 'L'))],
        },
        {
          kind: 'play', guided: true, ranges: [ONE_OCTAVE],
          title: text('Το πρώτο σου τραγούδι', 'Your first tune'),
          intro: text('Η «Ωδή στη Χαρά» του Μπετόβεν, με τα ίδια πέντε πλήκτρα. Άκου την πρώτα.', 'Beethoven’s “Ode to Joy”, on the same five keys. Listen first.'),
          tasks: [song('Ωδή στη Χαρά', 'Ode to Joy', ODE)],
        },
      ],
    },
  ],
}

const readingUnit: Unit = {
  id: 'reading',
  title: text('Διαβάζω νότες', 'Reading notes'),
  lessons: [
    {
      id: 'treble-1', minutes: 5,
      title: text('Το κλειδί του Σολ', 'The treble clef'),
      summary: text('Οι πρώτες πέντε νότες στο πεντάγραμμο', 'Your first five notes on the staff'),
      steps: [
        {
          kind: 'read',
          title: text('Πέντε γραμμές', 'Five lines'),
          body: [
            text('Κάθε νότα κάθεται πάνω σε γραμμή ή ανάμεσα σε δύο γραμμές. Όσο πιο ψηλά στο χαρτί, τόσο πιο δεξιά στο πιάνο.', 'Each note sits on a line or in a space between lines. Higher on the page means further right on the piano.'),
            text('Το κλειδί του Σολ τυλίγεται γύρω από τη γραμμή του Σολ. Συνήθως το διαβάζει το δεξί χέρι.', 'The treble clef curls around the G line. The right hand usually reads it.'),
          ],
          figure: { type: 'staff', clef: 'treble', pitches: [67], names: true },
          listen: line([[67, 2]]),
        },
        {
          kind: 'read',
          title: text('Από το μεσαίο Ντο ως το Σολ', 'From middle C up to G'),
          body: [
            text('Το μεσαίο Ντο έχει δική του μικρή γραμμή, κάτω από το πεντάγραμμο.', 'Middle C has its own short line, below the staff.'),
            text('Μετά ανεβαίνεις βήμα-βήμα: γραμμή, διάστημα, γραμμή, διάστημα.', 'From there you climb step by step: line, space, line, space.'),
          ],
          figure: { type: 'staff', clef: 'treble', pitches: [60, 62, 64, 65, 67], names: true },
          listen: line([[60, 1], [62, 1], [64, 1], [65, 1], [67, 1]]),
        },
        {
          kind: 'play', ranges: [ONE_OCTAVE],
          title: text('Διάβασε και παίξε', 'Read and play'),
          intro: text('Δες τη νότα και πάτα το πλήκτρο της. Με την ησυχία σου.', 'Look at the note and press its key. Take your time.'),
          tasks: readTasks('treble', [60, 62, 64, 65, 67], 10),
        },
      ],
    },
    {
      id: 'treble-2', minutes: 6,
      title: text('Όλο το πεντάγραμμο', 'The whole staff'),
      summary: text('Γραμμές, διαστήματα και σημεία-οδηγοί', 'Lines, spaces and landmark notes'),
      steps: [
        {
          kind: 'read',
          title: text('Τα διαστήματα', 'The spaces'),
          body: [
            text('Από κάτω προς τα πάνω τα τέσσερα διαστήματα είναι Φα, Λα, Ντο, Μι.', 'From bottom to top the four spaces are F, A, C, E. They spell FACE.'),
          ],
          figure: { type: 'staff', clef: 'treble', pitches: [65, 69, 72, 76], names: true },
          listen: line([[65, 1], [69, 1], [72, 1], [76, 1]]),
        },
        {
          kind: 'read',
          title: text('Οι γραμμές', 'The lines'),
          body: [
            text('Από κάτω προς τα πάνω οι πέντε γραμμές είναι Μι, Σολ, Σι, Ρε, Φα.', 'From bottom to top the five lines are E, G, B, D, F.'),
            text('Μη μετράς πάντα από την αρχή. Μάθε απ’ έξω το μεσαίο Ντο, το Σολ και το ψηλό Ντο, και μέτρα από το πιο κοντινό.', 'Don’t count from the bottom every time. Memorise middle C, G and high C, and count from the nearest.'),
          ],
          figure: { type: 'staff', clef: 'treble', pitches: [64, 67, 71, 74, 77], names: true },
          listen: line([[64, 1], [67, 1], [71, 1], [74, 1], [77, 1]]),
        },
        {
          kind: 'play', ranges: [[60, 77]],
          title: text('Διάβασε και παίξε', 'Read and play'),
          intro: text('Τώρα σε όλο το πεντάγραμμο.', 'Now across the whole staff.'),
          tasks: readTasks('treble', naturalsBetween(60, 77), 12),
        },
      ],
    },
    {
      id: 'bass', minutes: 6,
      title: text('Το κλειδί του Φα', 'The bass clef'),
      summary: text('Οι νότες του αριστερού χεριού', 'The left hand’s notes'),
      steps: [
        {
          kind: 'read',
          title: text('Το αριστερό χέρι διαβάζει αλλιώς', 'The left hand reads differently'),
          body: [
            text('Το κλειδί του Φα έχει δύο τελείες γύρω από τη γραμμή του Φα.', 'The bass clef has two dots around the F line.'),
            text('Εδώ το μεσαίο Ντο είναι πάνω από το πεντάγραμμο, και κατεβαίνεις από εκεί.', 'Here middle C sits above the staff, and you step down from it.'),
          ],
          figure: { type: 'staff', clef: 'bass', pitches: [48, 50, 52, 53, 55, 57, 59, 60], names: true },
          listen: line([[48, 0.5], [50, 0.5], [52, 0.5], [53, 0.5], [55, 0.5], [57, 0.5], [59, 0.5], [60, 1]]),
        },
        {
          kind: 'play', ranges: [[48, 60]],
          title: text('Διάβασε και παίξε', 'Read and play'),
          intro: text('Σημεία-οδηγοί: Φα στη γραμμή με τις τελείες, μεσαίο Ντο από πάνω.', 'Landmarks: F on the line between the dots, middle C above.'),
          tasks: readTasks('bass', naturalsBetween(48, 60), 12),
        },
      ],
    },
    {
      id: 'rhythm', minutes: 6,
      title: text('Ρυθμός', 'Rhythm'),
      summary: text('Πόσο κρατάει κάθε νότα', 'How long each note lasts'),
      steps: [
        {
          kind: 'read',
          title: text('Το σχήμα δείχνει τη διάρκεια', 'The shape shows the length'),
          body: [
            text('Ολόκληρο: 4 χτύποι. Μισό: 2. Τέταρτο: 1. Όγδοο: μισός χτύπος.', 'Whole note: 4 beats. Half: 2. Quarter: 1. Eighth: half a beat.'),
            text('Στα 4/4 κάθε μέτρο έχει τέσσερις χτύπους. Μέτρα δυνατά: 1, 2, 3, 4.', 'In 4/4 every bar has four beats. Count out loud: 1, 2, 3, 4.'),
          ],
          figure: {
            type: 'rhythm',
            values: [
              { beats: 4, count: text('1-2-3-4', '1-2-3-4') },
              { beats: 2, count: text('1-2', '1-2') },
              { beats: 1, count: text('1', '1') },
              { beats: 0.5, count: text('1 και', '1 and') },
            ],
          },
        },
        {
          kind: 'tap', bpm: 76, beats: 8, onsets: [0, 1, 2, 3, 4, 5, 6, 7],
          title: text('Κράτα τον χτύπο', 'Keep the beat'),
          intro: text('Άκου τέσσερα κλικ και μετά χτύπα μαζί τους.', 'Hear four clicks, then tap along.'),
        },
        {
          kind: 'tap', bpm: 72, beats: 8, onsets: [0, 2, 3, 4, 6, 7],
          title: text('Μισά και τέταρτα', 'Halves and quarters'),
          intro: text('Μακρύ, κοντό, κοντό. Μέτρα «1-2, 3, 4».', 'Long, short, short. Count “1-2, 3, 4”.'),
        },
        {
          kind: 'tap', bpm: 66, beats: 8, onsets: [0, 1, 1.5, 2, 3, 4, 5, 5.5, 6, 7],
          title: text('Και όγδοα', 'Add eighths'),
          intro: text('Μέτρα «1, 2 και, 3, 4».', 'Count “1, 2 and, 3, 4”.'),
        },
      ],
    },
  ],
}

const chordsUnit: Unit = {
  id: 'chords',
  title: text('Συγχορδίες', 'Chords'),
  lessons: [
    {
      id: 'major', minutes: 5,
      title: text('Μείζονες συγχορδίες', 'Major chords'),
      summary: text('Ο κανόνας 4 + 3', 'The 4 + 3 rule'),
      steps: [
        {
          kind: 'read',
          title: text('Τρεις νότες μαζί', 'Three notes together'),
          body: [
            text('Διάλεξε μια νότα, τη ρίζα. Μέτρα 4 ημιτόνια δεξιά και άλλα 3. Αυτή είναι η μείζονα συγχορδία: ανοιχτή, φωτεινή.', 'Pick a note, the root. Count 4 semitones right, then 3 more. That is a major chord: open and bright.'),
            text('Το σύμβολό της είναι σκέτο το γράμμα: C = Ντο, F = Φα, G = Σολ.', 'Its symbol is just the letter: C, F, G.'),
            text('Με το δεξί χέρι παίζεται με τα δάχτυλα 1, 3, 5.', 'The right hand plays it with fingers 1, 3, 5.'),
          ],
          figure: { type: 'keys', range: ONE_OCTAVE, marks: fingered([60, 64, 67], [1, 3, 5], 'R') },
          listen: [...line([[60, 1], [64, 1], [67, 1]]), ...together([60, 64, 67], 3, 3)],
        },
        {
          kind: 'play', guided: true, ranges: [[60, 74]],
          title: text('Ντο, Φα, Σολ', 'C, F, G'),
          intro: text('Όλο το χέρι μετακινείται, το σχήμα μένει ίδιο.', 'The whole hand moves, the shape stays the same.'),
          tasks: [
            { prompt: text('C: Ντο, Μι, Σολ', 'C: C, E, G'), notes: together([60, 64, 67], 0, 2, 'R', [1, 3, 5]), match: 'pitch' },
            { prompt: text('F: Φα, Λα, Ντο', 'F: F, A, C'), notes: together([65, 69, 72], 0, 2, 'R', [1, 3, 5]), match: 'pitch' },
            { prompt: text('G: Σολ, Σι, Ρε', 'G: G, B, D'), notes: together([67, 71, 74], 0, 2, 'R', [1, 3, 5]), match: 'pitch' },
          ],
        },
        {
          kind: 'play', ranges: [ONE_OCTAVE],
          title: text('Από μνήμης', 'From memory'),
          intro: text('Οι νότες μπορούν να μπουν με όποια σειρά θέλεις.', 'The notes can go in any order.'),
          tasks: chordTasks(BASIC_CHORDS.slice(0, 3), 6),
        },
      ],
    },
    {
      id: 'minor', minutes: 5,
      title: text('Ελάσσονες συγχορδίες', 'Minor chords'),
      summary: text('Ένα ημιτόνιο αλλάζει το συναίσθημα', 'One semitone changes the mood'),
      steps: [
        {
          kind: 'read',
          title: text('Κατέβασε τη μεσαία νότα', 'Lower the middle note'),
          body: [
            text('Ανάποδα: 3 ημιτόνια και μετά 4. Ακούγεται πιο σκοτεινή, πιο μελαγχολική.', 'The other way round: 3 semitones, then 4. It sounds darker and sadder.'),
            text('Στο σύμβολο μπαίνει ένα μικρό m: Am = Λα ελάσσονα.', 'The symbol gets a small m: Am = A minor.'),
          ],
          figure: { type: 'keys', range: [57, 72], marks: marks([57, 60, 64]), names: true },
          listen: [...together([57, 61, 64], 0, 2), ...together([57, 60, 64], 2, 3)],
        },
        {
          kind: 'play', guided: true, ranges: [[57, 72]],
          title: text('Λα, Ρε, Μι ελάσσονα', 'A, D and E minor'),
          intro: text('Και οι τρεις έχουν μόνο άσπρα πλήκτρα.', 'All three use only white keys.'),
          tasks: [
            { prompt: text('Am: Λα, Ντο, Μι', 'Am: A, C, E'), notes: together([57, 60, 64], 0, 2, 'R', [1, 3, 5]), match: 'pitch' },
            { prompt: text('Dm: Ρε, Φα, Λα', 'Dm: D, F, A'), notes: together([62, 65, 69], 0, 2, 'R', [1, 3, 5]), match: 'pitch' },
            { prompt: text('Em: Μι, Σολ, Σι', 'Em: E, G, B'), notes: together([64, 67, 71], 0, 2, 'R', [1, 3, 5]), match: 'pitch' },
          ],
        },
        {
          kind: 'play', ranges: [ONE_OCTAVE],
          title: text('Μείζονα ή ελάσσονα;', 'Major or minor?'),
          intro: text('Κοίτα αν το σύμβολο έχει m.', 'Check the symbol for an m.'),
          tasks: chordTasks(BASIC_CHORDS, 8),
        },
      ],
    },
    {
      id: 'inversions', minutes: 6,
      title: text('Αναστροφές', 'Inversions'),
      summary: text('Άλλαζε συγχορδίες χωρίς άλματα', 'Change chords without jumping'),
      steps: [
        {
          kind: 'read',
          title: text('Ίδιες νότες, άλλη σειρά', 'Same notes, another order'),
          body: [
            text('Η συγχορδία C μένει C, όποια νότα κι αν είναι κάτω. Αυτό λέγεται αναστροφή.', 'A C chord is still C whichever note is at the bottom. That is an inversion.'),
            text('Διάλεξε την αναστροφή που είναι πιο κοντά στην προηγούμενη συγχορδία. Το χέρι σχεδόν δεν κουνιέται.', 'Choose the inversion closest to the chord before it. Your hand barely moves.'),
          ],
          figure: { type: 'keys', range: [60, 77], marks: marks([64, 67, 72]), names: true },
          listen: [...together([60, 64, 67], 0, 1.5), ...together([64, 67, 72], 1.5, 1.5), ...together([67, 72, 76], 3, 2)],
        },
        {
          kind: 'play', guided: true, ranges: [ONE_OCTAVE], bpm: 72,
          title: text('C, F, G χωρίς άλματα', 'C, F, G without jumps'),
          intro: text('Από το C στο F ο αντίχειρας μένει στο Ντο.', 'From C to F your thumb stays on C.'),
          tasks: [
            song('C · F · C · G · C', 'C · F · C · G · C', [
              ...together([60, 64, 67], 0, 2, 'R', [1, 3, 5]), ...together([60, 65, 69], 2, 2, 'R', [1, 3, 5]),
              ...together([60, 64, 67], 4, 2, 'R', [1, 3, 5]), ...together([62, 67, 71], 6, 2, 'R', [1, 3, 5]),
              ...together([60, 64, 67], 8, 3, 'R', [1, 3, 5]),
            ]),
          ],
        },
      ],
    },
    {
      id: 'four-chords', minutes: 6,
      title: text('Τέσσερις συγχορδίες, χίλια τραγούδια', 'Four chords, a thousand songs'),
      summary: text('Η πιο συχνή ακολουθία στην ποπ', 'The most common progression in pop'),
      steps: [
        {
          kind: 'read',
          title: text('C, G, Am, F', 'C, G, Am, F'),
          body: [
            text('Αυτή η σειρά, ή η ίδια σε άλλη τονικότητα, υπάρχει σε αμέτρητα τραγούδια.', 'This sequence, or the same one in another key, runs through countless songs.'),
            text('Το αριστερό παίζει μόνο τη ρίζα. Το δεξί παίζει τη συγχορδία.', 'The left hand plays just the root. The right hand plays the chord.'),
          ],
          figure: { type: 'keys', range: [48, 72], marks: [...marks([48], 'L'), ...marks([60, 64, 67])], names: true },
          listen: fourChords(),
          bpm: 84,
        },
        {
          kind: 'play', guided: true, ranges: BOTH_HANDS, bpm: 84,
          title: text('Και τα δύο χέρια', 'Both hands'),
          intro: text('Μπλε το αριστερό, πορτοκαλί το δεξί. Πάτα τα όλα πριν προχωρήσεις.', 'Blue is left, orange is right. Press them all before moving on.'),
          tasks: [song('C · G · Am · F', 'C · G · Am · F', fourChords())],
        },
      ],
    },
  ],
}

function fourChords(): LessonNote[] {
  const bars: [number, number[]][] = [[48, [60, 64, 67]], [55, [62, 67, 71]], [57, [60, 64, 69]], [53, [60, 65, 69]]]
  return bars.flatMap(([bass, chord], i) => [...together([bass], i * 4, 4, 'L'), ...together(chord, i * 4, 4)])
}

const bassAndChord = (beatsPerBar: number): LessonNote[] =>
  [[48, [60, 64, 67]], [55, [62, 67, 71]], [48, [60, 64, 67]]].flatMap(([bass, chord], bar) => [
    ...together([bass as number], bar * beatsPerBar, 1, 'L'),
    ...Array.from({ length: beatsPerBar - 1 }, (_, i) => together(chord as number[], bar * beatsPerBar + 1 + i, 1)).flat(),
  ])

const stylesUnit: Unit = {
  id: 'styles',
  title: text('Τρόποι παιξίματος', 'Ways of playing'),
  lessons: [
    {
      id: 'touch', minutes: 4,
      title: text('Δεμένα, κοφτά, δυνατά, απαλά', 'Smooth, short, loud, soft'),
      summary: text('Η ίδια μελωδία με άλλο άγγιγμα', 'One tune, different touch'),
      steps: [
        {
          kind: 'read',
          title: text('Λεγκάτο: δεμένα', 'Legato: smooth'),
          body: [text('Κράτα κάθε νότα μέχρι να ακουστεί η επόμενη, σαν να τραγουδάς με μια ανάσα.', 'Hold each note until the next one sounds, like singing in one breath.')],
          listen: line([[60, 1], [62, 1], [64, 1], [65, 1], [67, 2]]),
        },
        {
          kind: 'read',
          title: text('Στακάτο: κοφτά', 'Staccato: short'),
          body: [text('Άφησε το πλήκτρο αμέσως, σαν να καίει. Στις παρτιτούρες φαίνεται με μια τελεία πάνω ή κάτω από τη νότα.', 'Let go at once, as if the key were hot. Sheet music shows it as a dot above or below the note.')],
          listen: [60, 62, 64, 65, 67].map((pitch, at) => ({ pitch, at, beats: 0.15 })),
        },
        {
          kind: 'read',
          title: text('Δυναμική: p και f', 'Dynamics: p and f'),
          body: [
            text('p (piano) σημαίνει απαλά, f (forte) δυνατά. Η ένταση βγαίνει από το πόσο γρήγορα κατεβαίνει το πλήκτρο.', 'p (piano) means soft, f (forte) means loud. Volume comes from how fast the key goes down.'),
            text('Η μελωδία πρέπει να ακούγεται λίγο πιο δυνατά από τη συνοδεία. Δοκίμασέ το στο πιάνο σου.', 'The tune should sound a little louder than the accompaniment. Try it on your piano.'),
          ],
        },
        {
          kind: 'play', guided: true, ranges: [ONE_OCTAVE],
          title: text('Παίξ’ το με δύο τρόπους', 'Play it two ways'),
          intro: text('Ίδιες νότες, άλλο άγγιγμα.', 'Same notes, different touch.'),
          tasks: [
            song('Πρώτα δεμένα', 'Smooth first', line([[60, 1, 1], [62, 1, 2], [64, 1, 3], [65, 1, 4], [67, 2, 5]])),
            song('Τώρα κοφτά', 'Now short', [60, 62, 64, 65, 67].map((pitch, at) => ({ pitch, at, beats: 0.2, hand: 'R' as const, finger: at + 1 }))),
          ],
        },
      ],
    },
    {
      id: 'arpeggio', minutes: 5,
      title: text('Αρπέζ', 'Arpeggios'),
      summary: text('Η συγχορδία μία-μία νότα', 'A chord, one note at a time'),
      steps: [
        {
          kind: 'read',
          title: text('Σπασμένη συγχορδία', 'A broken chord'),
          body: [
            text('Αντί για όλες μαζί, παίξε τις νότες της συγχορδίας στη σειρά. Ιδανικό για μπαλάντες.', 'Instead of all together, play the chord’s notes in turn. Perfect for ballads.'),
            text('Το επίπεδο «Δύσκολο» στα τραγούδια σου κάνει ακριβώς αυτό: κρατάει το μπάσο και από πάνω τρέχει το αρπέζ.', 'The “Hard” level of your songs does exactly this: it holds the bass while the arpeggio runs above.'),
          ],
          figure: { type: 'keys', range: [48, 60], marks: fingered([48, 52, 55, 60], [5, 3, 2, 1], 'L') },
          listen: line([[48, 0.5], [55, 0.5], [60, 0.5], [55, 0.5], [48, 0.5], [55, 0.5], [60, 0.5], [55, 0.5]]),
          bpm: 80,
        },
        {
          kind: 'play', guided: true, ranges: [[48, 60]], bpm: 80,
          title: text('Αρπέζ με το αριστερό', 'Left-hand arpeggio'),
          intro: text('Ίσες νότες, χαλαρός καρπός.', 'Even notes, loose wrist.'),
          tasks: [
            song('C: 5, 3, 2, 1', 'C: 5, 3, 2, 1', line([[48, 0.5, 5], [52, 0.5, 3], [55, 0.5, 2], [60, 0.5, 1], [55, 0.5, 2], [52, 0.5, 3], [48, 1, 5]], 'L')),
            song('Am: ο αντίχειρας πάει στο Λα', 'Am: the thumb moves to A', line([[48, 0.5, 5], [52, 0.5, 3], [57, 0.5, 1], [52, 0.5, 3], [48, 1, 5]], 'L')),
          ],
        },
      ],
    },
    {
      id: 'bass-chord', minutes: 6,
      title: text('Μπάσο και συγχορδία', 'Bass and chord'),
      summary: text('Εμβατήριο και βαλς', 'March and waltz'),
      steps: [
        {
          kind: 'read',
          title: text('Ουμ-πα, ουμ-πα', 'Oom-pah, oom-pah'),
          body: [
            text('Το αριστερό παίζει το μπάσο στον δυνατό χτύπο, το δεξί τη συγχορδία στον αδύνατο.', 'The left hand plays the bass on the strong beat, the right hand plays the chord on the weak one.'),
            text('Στα 2/4 γίνεται εμβατήριο: μπάσο, συγχορδία. Στα 3/4 γίνεται βαλς: μπάσο, συγχορδία, συγχορδία.', 'In 2/4 it is a march: bass, chord. In 3/4 it is a waltz: bass, chord, chord.'),
          ],
          listen: bassAndChord(3), bpm: 132,
        },
        {
          kind: 'play', guided: true, ranges: BOTH_HANDS, bpm: 112,
          title: text('Εμβατήριο, 2/4', 'March, 2/4'),
          intro: text('Ένα χέρι τη φορά, σταθερά.', 'One hand at a time, steadily.'),
          tasks: [song('Μπάσο, συγχορδία', 'Bass, chord', bassAndChord(2))],
        },
        {
          kind: 'play', guided: true, ranges: BOTH_HANDS, bpm: 132,
          title: text('Βαλς, 3/4', 'Waltz, 3/4'),
          intro: text('ΕΝΑ, δύο, τρία. Το μπάσο λίγο πιο δυνατά.', 'ONE, two, three. Lean a little on the bass.'),
          tasks: [song('Μπάσο, συγχορδία, συγχορδία', 'Bass, chord, chord', bassAndChord(3))],
        },
      ],
    },
  ],
}

const practiceUnit: Unit = {
  id: 'practice',
  title: text('Πώς να εξασκείσαι', 'How to practise'),
  lessons: [
    {
      id: 'scale', minutes: 5,
      title: text('Η κλίμακα του Ντο', 'The C major scale'),
      summary: text('Ο αντίχειρας περνάει από κάτω', 'The thumb passes under'),
      steps: [
        {
          kind: 'read',
          title: text('Οκτώ νότες με πέντε δάχτυλα', 'Eight notes with five fingers'),
          body: [
            text('Παίξε 1, 2, 3 και μετά πέρασε τον αντίχειρα κάτω από το χέρι για το Φα. Συνέχισε 1, 2, 3, 4, 5.', 'Play 1, 2, 3, then pass your thumb under the hand to F. Carry on 1, 2, 3, 4, 5.'),
            text('Στην κατάβαση, το 3 περνάει πάνω από τον αντίχειρα.', 'Coming down, finger 3 crosses over the thumb.'),
          ],
          figure: { type: 'keys', range: ONE_OCTAVE, marks: fingered([60, 62, 64, 65, 67, 69, 71, 72], [1, 2, 3, 1, 2, 3, 4, 5], 'R') },
        },
        {
          kind: 'play', guided: true, ranges: [ONE_OCTAVE],
          title: text('Πάνω και κάτω', 'Up and down'),
          intro: text('Αργά και ίσα. Η ταχύτητα έρχεται μόνη της.', 'Slow and even. Speed comes by itself.'),
          tasks: [
            song('Ανέβα', 'Go up', line([[60, 1, 1], [62, 1, 2], [64, 1, 3], [65, 1, 1], [67, 1, 2], [69, 1, 3], [71, 1, 4], [72, 2, 5]])),
            song('Κατέβα', 'Come down', line([[72, 1, 5], [71, 1, 4], [69, 1, 3], [67, 1, 2], [65, 1, 1], [64, 1, 3], [62, 1, 2], [60, 2, 1]])),
          ],
        },
      ],
    },
    {
      id: 'together', minutes: 6,
      title: text('Τα χέρια μαζί', 'Hands together'),
      summary: text('Η Ωδή στη Χαρά με συνοδεία', 'Ode to Joy with accompaniment'),
      steps: [
        {
          kind: 'read',
          title: text('Πρώτα χωριστά, μετά μαζί', 'Separately first, then together'),
          body: [
            text('Μάθε κάθε χέρι μόνο του, μέχρι να μη χρειάζεται να σκέφτεσαι.', 'Learn each hand alone until you no longer have to think about it.'),
            text('Όταν τα ενώσεις, πήγαινε στη μισή ταχύτητα. Είναι φυσιολογικό να δυσκολευτείς.', 'When you join them, go at half speed. Finding it hard is normal.'),
          ],
        },
        {
          kind: 'play', guided: true, ranges: BOTH_HANDS, bpm: 92,
          title: text('Ωδή στη Χαρά, με τα δύο χέρια', 'Ode to Joy, both hands'),
          intro: text('Το αριστερό παίζει μία νότα σε κάθε μέτρο.', 'The left hand plays one note per bar.'),
          tasks: [
            song('Ωδή στη Χαρά', 'Ode to Joy', [
              ...line([[48, 4, 5], [55, 4, 1], [48, 4, 5], [55, 4, 1]], 'L'), ...ODE,
            ]),
          ],
        },
      ],
    },
    {
      id: 'routine', minutes: 4,
      title: text('Το πρόγραμμά σου', 'Your routine'),
      summary: text('20 λεπτά την ημέρα και πώς μαθαίνεις ένα τραγούδι', '20 minutes a day, and how to learn a song'),
      steps: [
        {
          kind: 'read',
          title: text('Λίγο κάθε μέρα', 'A little every day'),
          body: [
            text('Είκοσι λεπτά την ημέρα αξίζουν περισσότερο από δύο ώρες την Κυριακή.', 'Twenty minutes a day beat two hours on Sunday.'),
            text('3΄ ζέσταμα: πέντε δάχτυλα και κλίμακα, αργά.', '3 min warm-up: five fingers and a scale, slowly.'),
            text('5΄ ανάγνωση: η άσκηση «Διάβασε νότες».', '5 min reading: the “Read notes” drill.'),
            text('4΄ συγχορδίες: αλλαγές χωρίς να κοιτάς το χέρι σου.', '4 min chords: changes without looking at your hand.'),
            text('8΄ τραγούδι: ένα δύσκολο σημείο, όχι όλο από την αρχή.', '8 min song: one hard spot, not the whole thing from the top.'),
          ],
        },
        {
          kind: 'read',
          title: text('Πώς μαθαίνεις ένα τραγούδι εδώ', 'How to learn a song here'),
          body: [
            text('1. Άκουσέ το ολόκληρο στο «Εύκολο».', '1. Listen to all of it on “Easy”.'),
            text('2. Βάλε επανάληψη A–B σε τέσσερα μέτρα.', '2. Loop four bars with A–B.'),
            text('3. Ταχύτητα 50%, ένα χέρι. Το app παίζει το άλλο.', '3. Speed 50%, one hand. The app plays the other.'),
            text('4. Όταν το παίξεις σωστά τρεις φορές στη σειρά, ανέβασε 10%.', '4. After three correct runs in a row, go up 10%.'),
            text('5. Ένωσε τα χέρια και πέρασε στα επόμενα τέσσερα μέτρα.', '5. Join the hands, then move to the next four bars.'),
          ],
        },
      ],
    },
  ],
}

export const UNITS: Unit[] = [keyboardUnit, readingUnit, chordsUnit, stylesUnit, practiceUnit]
export const LESSONS: Lesson[] = UNITS.flatMap((unit) => unit.lessons)

const drill = (id: string, title: Lesson['title'], summary: Lesson['title'], minutes: number, steps: Lesson['steps']): Lesson => ({ id, title, summary, minutes, steps })

/** Short endless-variety exercises; a new random set every time. They do not count towards progress. */
export const DRILLS: Lesson[] = [
  drill('drill-notes', text('Διάβασε νότες', 'Read notes'), text('20 τυχαίες νότες και στα δύο κλειδιά', '20 random notes in both clefs'), 3, [
    { kind: 'play', ranges: [[60, 77]], title: text('Κλειδί του Σολ', 'Treble clef'), intro: text('Δέκα νότες για το δεξί χέρι.', 'Ten notes for the right hand.'), tasks: readTasks('treble', naturalsBetween(60, 77), 10) },
    { kind: 'play', ranges: [[43, 60]], title: text('Κλειδί του Φα', 'Bass clef'), intro: text('Δέκα νότες για το αριστερό χέρι.', 'Ten notes for the left hand.'), tasks: readTasks('bass', naturalsBetween(43, 60), 10) },
  ]),
  drill('drill-chords', text('Βρες συγχορδίες', 'Find chords'), text('10 συγχορδίες από μνήμης', '10 chords from memory'), 3, [
    { kind: 'play', ranges: [ONE_OCTAVE], title: text('Συγχορδίες', 'Chords'), intro: text('Οι νότες μπορούν να μπουν με όποια σειρά θέλεις.', 'The notes can go in any order.'), tasks: chordTasks(BASIC_CHORDS, 10) },
  ]),
]

export const SONG_CHORD_DRILL_ID = 'drill-song-chords'

export const songChordDrillCard: Lesson = drill(SONG_CHORD_DRILL_ID, text('Οι συγχορδίες σου', 'Your chords'), text('Από τα τραγούδια της βιβλιοθήκης σου', 'From the songs in your library'), 3, [])

export const songChordDrill = (chords: NamedChord[]): Lesson => ({
  ...songChordDrillCard,
  steps: [{
    kind: 'play', ranges: [ONE_OCTAVE], title: songChordDrillCard.title,
    intro: text('Αν κολλήσεις, μετά από δύο λάθη ανάβουν τα πλήκτρα.', 'If you get stuck, the keys light up after two mistakes.'),
    tasks: chordTasks(chords, 10),
  }],
})

export const findLesson = (id: string | undefined): Lesson | undefined => [...LESSONS, ...DRILLS].find((lesson) => lesson.id === id)
