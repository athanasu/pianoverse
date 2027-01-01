import type { Lang } from '../i18n/messages'

export type LegalPage = 'terms' | 'privacy' | 'refunds'

export interface LegalDoc {
  updated: string
  intro: string
  sections: { heading: string; paragraphs: string[] }[]
}

export interface Publisher {
  name: string
  email: string
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function publisher(env: Record<string, unknown> = import.meta.env): Publisher {
  return { name: text(env.VITE_LEGAL_NAME) || 'Pianoverse', email: text(env.VITE_CONTACT_EMAIL) || 'hello@pianoverse.app' }
}

const el = ({ name, email }: Publisher): Record<LegalPage, LegalDoc> => ({
  terms: {
    updated: '1 Ιανουαρίου 2027',
    intro: `Αυτοί οι όροι ισχύουν όταν χρησιμοποιείς το Pianoverse, την υπηρεσία που παρέχει ο/η ${name} («εμείς»). Χρησιμοποιώντας την υπηρεσία τους αποδέχεσαι.`,
    sections: [
      {
        heading: 'Τι κάνει η υπηρεσία',
        paragraphs: [
          'Το Pianoverse αναλύει ήχο που ηχογραφείς ή ανεβάζεις και φτιάχνει αυτόματα μια διασκευή για πιάνο σε διάφορα επίπεδα δυσκολίας, που τη βλέπεις ως νότες που πέφτουν πάνω σε ένα πληκτρολόγιο. Προσφέρει επίσης μαθήματα πιάνου.',
          'Η μεταγραφή γίνεται από λογισμικό και είναι κατά προσέγγιση. Νότες, συγχορδίες και ρυθμός μπορεί να διαφέρουν από το πρωτότυπο. Δεν εγγυόμαστε ότι το αποτέλεσμα είναι ακριβές ή κατάλληλο για οποιονδήποτε συγκεκριμένο σκοπό.',
        ],
      },
      {
        heading: 'Ο λογαριασμός σου',
        paragraphs: [
          'Για να προσθέσεις δικά σου τραγούδια χρειάζεσαι λογαριασμό. Είσαι υπεύθυνος για ό,τι γίνεται μέσα από αυτόν και για την ασφάλεια του email με το οποίο συνδέεσαι.',
          'Μπορείς να διαγράψεις τον λογαριασμό σου οποιαδήποτε στιγμή από την οθόνη «Λογαριασμός».',
        ],
      },
      {
        heading: 'Ο ήχος που ανεβάζεις',
        paragraphs: [
          'Ανεβάζεις μόνο ήχο που έχεις το δικαίωμα να χρησιμοποιήσεις με αυτόν τον τρόπο. Η ευθύνη για το περιεχόμενο που ανεβάζεις είναι δική σου.',
          'Οι διασκευές που παράγονται προορίζονται για προσωπική μελέτη και εξάσκηση. Δεν σου δίνουν δικαιώματα πάνω στο πρωτότυπο έργο· για δημόσια εκτέλεση, διανομή ή εμπορική χρήση χρειάζεσαι την άδεια των δικαιούχων.',
          'Μας δίνεις την άδεια να αποθηκεύουμε και να επεξεργαζόμαστε τον ήχο σου αποκλειστικά για να σου παρέχουμε την υπηρεσία. Δεν τον μοιραζόμαστε με άλλους χρήστες και δεν τον χρησιμοποιούμε για εκπαίδευση μοντέλων.',
          `Αν πιστεύεις ότι περιεχόμενο στην υπηρεσία προσβάλλει δικαιώματά σου, γράψε μας στο ${email} και θα το εξετάσουμε άμεσα.`,
        ],
      },
      {
        heading: 'Πληρωμές',
        paragraphs: [
          'Οι παραγγελίες μας διεκπεραιώνονται από την Paddle.com, τον διαδικτυακό μας μεταπωλητή. Η Paddle.com είναι ο έμπορος (Merchant of Record) για όλες τις παραγγελίες μας· χειρίζεται τις πληρωμές, τον ΦΠΑ, τις αποδείξεις και τις επιστροφές.',
          'Πουλάμε πακέτα τραγουδιών, που πληρώνονται μία φορά και δεν λήγουν, και συνδρομές, που δίνουν έναν αριθμό τραγουδιών κάθε μήνα. Τα τραγούδια της συνδρομής που δεν χρησιμοποιήθηκαν δεν μεταφέρονται στον επόμενο μήνα.',
          'Η συνδρομή ανανεώνεται αυτόματα μέχρι να την ακυρώσεις. Ακυρώνεις όποτε θέλεις από την οθόνη «Λογαριασμός»· η συνδρομή μένει ενεργή ως το τέλος της περιόδου που έχεις πληρώσει.',
          'Μια ανάλυση που αποτυγχάνει δεν μετράει ως τραγούδι. Οι επιστροφές χρημάτων περιγράφονται στη σελίδα «Επιστροφές».',
        ],
      },
      {
        heading: 'Αποδεκτή χρήση',
        paragraphs: [
          'Δεν επιτρέπεται να χρησιμοποιείς την υπηρεσία με αυτοματοποιημένο τρόπο, να παρακάμπτεις τα όριά της, να τη μεταπωλείς ή να τη χρησιμοποιείς για παράνομους σκοπούς. Μπορούμε να αναστείλουμε λογαριασμούς που το κάνουν.',
        ],
      },
      {
        heading: 'Διαθεσιμότητα και ευθύνη',
        paragraphs: [
          'Η υπηρεσία παρέχεται «ως έχει». Προσπαθούμε να είναι διαθέσιμη, αλλά μπορεί να διακοπεί για συντήρηση ή για λόγους που δεν ελέγχουμε.',
          'Στον βαθμό που το επιτρέπει ο νόμος, η ευθύνη μας περιορίζεται στο ποσό που πλήρωσες για την υπηρεσία τους τελευταίους δώδεκα μήνες. Τίποτα εδώ δεν περιορίζει τα δικαιώματα που έχεις ως καταναλωτής.',
        ],
      },
      {
        heading: 'Αλλαγές και επικοινωνία',
        paragraphs: [
          'Αν αλλάξουμε ουσιαστικά αυτούς τους όρους, θα σε ενημερώσουμε με email ή μέσα στην εφαρμογή πριν ισχύσουν οι αλλαγές.',
          `Για οτιδήποτε, γράψε μας στο ${email}.`,
        ],
      },
    ],
  },
  privacy: {
    updated: '1 Ιανουαρίου 2027',
    intro: `Εδώ εξηγούμε ποια δεδομένα σου κρατάει το Pianoverse, γιατί, και πώς τα σβήνεις. Υπεύθυνος επεξεργασίας είναι ο/η ${name}.`,
    sections: [
      {
        heading: 'Τι αποθηκεύουμε',
        paragraphs: [
          'Το email σου, για να συνδέεσαι.',
          'Τον ήχο που ηχογραφείς ή ανεβάζεις, και τις διασκευές που φτιάχνονται από αυτόν (νότες, συγχορδίες, τίτλος).',
          'Στοιχεία χρήσης: πόσα τραγούδια έχεις φτιάξει και πόσα σου απομένουν, και η κατάσταση της συνδρομής σου.',
          'Η πρόοδός σου στα μαθήματα και η γλώσσα που διάλεξες μένουν μόνο στον browser σου.',
          'Δεν αποθηκεύουμε στοιχεία κάρτας. Τα βλέπει μόνο η Paddle.',
        ],
      },
      {
        heading: 'Γιατί τα χρειαζόμαστε',
        paragraphs: [
          'Για να σου παρέχουμε την υπηρεσία που ζήτησες (εκτέλεση της σύμβασης): να φτιάχνουμε και να σου δείχνουμε τις διασκευές σου, να μετράμε τα τραγούδια σου και να εξυπηρετούμε τις αγορές σου.',
          'Δεν πουλάμε δεδομένα, δεν προβάλλουμε διαφημίσεις και δεν χρησιμοποιούμε τον ήχο σου για εκπαίδευση μοντέλων.',
        ],
      },
      {
        heading: 'Ποιοι μας βοηθούν',
        paragraphs: [
          'Supabase: σύνδεση, βάση δεδομένων και αποθήκευση αρχείων.',
          'Modal: οι υπολογιστές που αναλύουν τον ήχο σου.',
          'Cloudflare: φιλοξενία της εφαρμογής.',
          'Paddle: πληρωμές, ως ανεξάρτητος έμπορος· ισχύει και η δική της πολιτική απορρήτου.',
          'Κάποιοι από αυτούς επεξεργάζονται δεδομένα και εκτός ΕΕ, με τις εγγυήσεις που προβλέπει ο GDPR.',
        ],
      },
      {
        heading: 'Πόσο τα κρατάμε και πώς τα σβήνεις',
        paragraphs: [
          'Κρατάμε τα δεδομένα σου όσο έχεις λογαριασμό. Σβήνεις ένα τραγούδι (μαζί με την ηχογράφησή του) από τη βιβλιοθήκη, ή ολόκληρο τον λογαριασμό από την οθόνη «Λογαριασμός». Η διαγραφή είναι άμεση και οριστική. Μετά τη διαγραφή του λογαριασμού κρατάμε μόνο ένα μη αναστρέψιμο αποτύπωμα του email σου, ώστε τα δωρεάν τραγούδια να δίνονται μία φορά.',
          'Τα στοιχεία των πληρωμών τα διατηρεί η Paddle για όσο απαιτεί η φορολογική νομοθεσία.',
        ],
      },
      {
        heading: 'Cookies',
        paragraphs: [
          'Δεν χρησιμοποιούμε cookies διαφήμισης ή παρακολούθησης. Ο browser κρατάει μόνο ό,τι χρειάζεται για να μένεις συνδεδεμένος και τις προτιμήσεις σου. Το παράθυρο πληρωμής της Paddle μπορεί να χρησιμοποιεί δικά του cookies, απαραίτητα για την πληρωμή.',
        ],
      },
      {
        heading: 'Τα δικαιώματά σου',
        paragraphs: [
          `Έχεις δικαίωμα πρόσβασης, διόρθωσης, διαγραφής, περιορισμού, φορητότητας και εναντίωσης. Γράψε μας στο ${email} και θα απαντήσουμε μέσα σε έναν μήνα. Μπορείς επίσης να απευθυνθείς στην Αρχή Προστασίας Δεδομένων Προσωπικού Χαρακτήρα.`,
        ],
      },
    ],
  },
  refunds: {
    updated: '1 Ιανουαρίου 2027',
    intro: 'Θέλουμε να πληρώνεις μόνο για κάτι που σου χρησίμευσε.',
    sections: [
      {
        heading: 'Αναλύσεις που αποτυγχάνουν',
        paragraphs: ['Αν η ανάλυση ενός τραγουδιού αποτύχει, το τραγούδι επιστρέφει αυτόματα στο υπόλοιπό σου. Δεν χρειάζεται να κάνεις κάτι.'],
      },
      {
        heading: 'Πακέτα τραγουδιών',
        paragraphs: ['Μέσα σε 14 ημέρες από την αγορά, επιστρέφουμε ολόκληρο το ποσό για ένα πακέτο από το οποίο δεν έχεις χρησιμοποιήσει κανένα τραγούδι.'],
      },
      {
        heading: 'Συνδρομές',
        paragraphs: [
          'Μέσα σε 14 ημέρες από την πρώτη πληρωμή μιας συνδρομής, επιστρέφουμε ολόκληρο το ποσό.',
          'Οι ανανεώσεις δεν επιστρέφονται, αλλά μπορείς να ακυρώσεις όποτε θέλεις και η συνδρομή μένει ενεργή ως το τέλος της περιόδου που έχεις πληρώσει.',
        ],
      },
      {
        heading: 'Πώς ζητάς επιστροφή',
        paragraphs: [
          `Γράψε μας στο ${email} από το email του λογαριασμού σου, ή χρησιμοποίησε τον σύνδεσμο στην απόδειξη που σου έστειλε η Paddle. Οι επιστροφές γίνονται από την Paddle, στον τρόπο πληρωμής που χρησιμοποίησες, συνήθως μέσα σε λίγες εργάσιμες ημέρες.`,
          'Τίποτα εδώ δεν περιορίζει τα δικαιώματα που σου δίνει ο νόμος ως καταναλωτή.',
        ],
      },
    ],
  },
})

const en = ({ name, email }: Publisher): Record<LegalPage, LegalDoc> => ({
  terms: {
    updated: '1 January 2027',
    intro: `These terms apply when you use Pianoverse, the service provided by ${name} (“we”). By using the service you accept them.`,
    sections: [
      {
        heading: 'What the service does',
        paragraphs: [
          'Pianoverse analyses audio that you record or upload and automatically creates a piano arrangement at several difficulty levels, which you see as notes falling onto a keyboard. It also offers piano lessons.',
          'The transcription is made by software and is approximate. Notes, chords and rhythm may differ from the original. We do not guarantee that the result is accurate or fit for any particular purpose.',
        ],
      },
      {
        heading: 'Your account',
        paragraphs: [
          'You need an account to add your own songs. You are responsible for what happens through it and for keeping the email you sign in with secure.',
          'You can delete your account at any time from the Account screen.',
        ],
      },
      {
        heading: 'The audio you upload',
        paragraphs: [
          'Only upload audio that you have the right to use in this way. You are responsible for the content you upload.',
          'The arrangements are meant for personal study and practice. They give you no rights in the original work; public performance, distribution or commercial use needs the permission of the rights holders.',
          'You give us permission to store and process your audio only to provide the service to you. We do not share it with other users and we do not use it to train models.',
          `If you believe content on the service infringes your rights, write to ${email} and we will look into it promptly.`,
        ],
      },
      {
        heading: 'Payments',
        paragraphs: [
          'Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders; it handles payments, VAT, receipts and refunds.',
          'We sell song packs, which are paid once and never expire, and subscriptions, which give a number of songs every month. Subscription songs that were not used do not carry over to the next month.',
          'A subscription renews automatically until you cancel it. You can cancel whenever you like from the Account screen; the subscription stays active until the end of the period you have paid for.',
          'An analysis that fails does not count as a song. Refunds are described on the Refunds page.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: [
          'You may not use the service in an automated way, work around its limits, resell it or use it for unlawful purposes. We may suspend accounts that do.',
        ],
      },
      {
        heading: 'Availability and liability',
        paragraphs: [
          'The service is provided “as is”. We work to keep it available, but it may be interrupted for maintenance or for reasons outside our control.',
          'To the extent the law allows, our liability is limited to the amount you paid for the service in the last twelve months. Nothing here limits the rights you have as a consumer.',
        ],
      },
      {
        heading: 'Changes and contact',
        paragraphs: [
          'If we change these terms in a material way, we will tell you by email or in the app before the changes apply.',
          `For anything at all, write to ${email}.`,
        ],
      },
    ],
  },
  privacy: {
    updated: '1 January 2027',
    intro: `This explains what data Pianoverse keeps about you, why, and how you delete it. The data controller is ${name}.`,
    sections: [
      {
        heading: 'What we store',
        paragraphs: [
          'Your email, so you can sign in.',
          'The audio you record or upload, and the arrangements made from it (notes, chords, title).',
          'Usage: how many songs you have made and how many you have left, and the state of your subscription.',
          'Your lesson progress and the language you chose stay in your browser only.',
          'We do not store card details. Only Paddle sees them.',
        ],
      },
      {
        heading: 'Why we need it',
        paragraphs: [
          'To provide the service you asked for (performance of the contract): to create and show you your arrangements, count your songs and serve your purchases.',
          'We do not sell data, show ads or use your audio to train models.',
        ],
      },
      {
        heading: 'Who helps us',
        paragraphs: [
          'Supabase: sign-in, database and file storage.',
          'Modal: the computers that analyse your audio.',
          'Cloudflare: hosting of the app.',
          'Paddle: payments, as an independent merchant; its own privacy policy applies as well.',
          'Some of them process data outside the EU, with the safeguards the GDPR requires.',
        ],
      },
      {
        heading: 'How long we keep it and how you delete it',
        paragraphs: [
          'We keep your data for as long as you have an account. You delete a song (with its recording) from the library, or the whole account from the Account screen. Deletion is immediate and permanent. After an account is deleted we keep only a one-way fingerprint of your email, so that the free songs are given once.',
          'Payment records are kept by Paddle for as long as tax law requires.',
        ],
      },
      {
        heading: 'Cookies',
        paragraphs: [
          'We use no advertising or tracking cookies. Your browser only keeps what is needed to stay signed in, and your preferences. Paddle’s checkout window may use its own cookies, which are needed for the payment.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          `You have the right to access, correct, delete, restrict, move and object to the use of your data. Write to ${email} and we will answer within a month. You can also contact your data protection authority.`,
        ],
      },
    ],
  },
  refunds: {
    updated: '1 January 2027',
    intro: 'We want you to pay only for something that was useful to you.',
    sections: [
      {
        heading: 'Analyses that fail',
        paragraphs: ['If the analysis of a song fails, the song goes back to your balance automatically. You do not need to do anything.'],
      },
      {
        heading: 'Song packs',
        paragraphs: ['Within 14 days of the purchase, we refund the full amount for a pack from which you have not used any song.'],
      },
      {
        heading: 'Subscriptions',
        paragraphs: [
          'Within 14 days of the first payment of a subscription, we refund the full amount.',
          'Renewals are not refunded, but you can cancel whenever you like and the subscription stays active until the end of the period you have paid for.',
        ],
      },
      {
        heading: 'How to ask for a refund',
        paragraphs: [
          `Write to ${email} from your account’s email, or use the link on the receipt Paddle sent you. Refunds are made by Paddle to the payment method you used, usually within a few working days.`,
          'Nothing here limits the rights the law gives you as a consumer.',
        ],
      },
    ],
  },
})

export function legalDoc(page: LegalPage, lang: Lang, who: Publisher = publisher()): LegalDoc {
  return (lang === 'el' ? el(who) : en(who))[page]
}
