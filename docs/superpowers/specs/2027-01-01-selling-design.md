# Pianoverse — Λογαριασμοί και πληρωμές (Design)

Ημερομηνία: 2027-01-01
Βασίζεται στο: [2026-11-09-backend-design.md](2026-11-09-backend-design.md)

Στόχος: το Pianoverse να μπορεί να βγει online και να πουληθεί, χωρίς να αλλάξει ο πυρήνας του: **ηχογραφώ ένα τραγούδι και μαθαίνω να το παίζω βλέποντας τις νότες να έρχονται.**

## 1. Αποφάσεις

| Θέμα | Απόφαση |
|---|---|
| Πάροχος πληρωμών (χρήστης) | **Paddle Billing** (merchant of record: ΦΠΑ, τιμολόγια, επιστροφές) |
| Τι πληρώνεται (χρήστης) | **Τα νέα τραγούδια.** Δωρεάν: demo, μαθήματα, τα 2 πρώτα τραγούδια. Ό,τι έχει φτιαχτεί παίζει για πάντα, σε όλα τα επίπεδα |
| Τι πουλάμε | **Πακέτο** μίας πληρωμής (10 τραγούδια, δεν λήγουν) και **συνδρομή** (30 τραγούδια τον μήνα, μηνιαία ή ετήσια χρέωση). Οι αριθμοί είναι ρυθμίσεις· οι τιμές ορίζονται στο Paddle |
| Μονάδα | 1 τραγούδι = 1 ανάλυση που πέτυχε. Αν η ανάλυση αποτύχει, η μονάδα επιστρέφεται |
| Σύνδεση | Supabase Auth: σύνδεσμος στο email και Google. Χωρίς κωδικούς |
| Τοπική χρήση | Μένει όπως είναι (`PIANOVERSE_AUTH=none`): ένας χρήστης, χωρίς όρια, χωρίς πληρωμές |
| Εξαρτήσεις | Καμία νέα στη Python (stdlib για HTTP και HMAC). Στο app μόνο `@supabase/supabase-js`, φορτωμένο lazy |

Προτεινόμενες τιμές (ορίζονται στο Paddle, όχι στον κώδικα): πακέτο 10 τραγουδιών 9 €, μηνιαία 7 €, ετήσια 59 €. Κόστος ανάλυσης περίπου 0,01–0,03 $ ανά τραγούδι.

## 2. Τρόποι λειτουργίας

| Server `PIANOVERSE_AUTH` | App `VITE_AUTH` | Τι σημαίνει |
|---|---|---|
| `none` (προεπιλογή) | κενό | Προσωπικό εργαλείο, όπως σήμερα. Bearer = `PIANOVERSE_API_KEY`. Χρήστης `local`, απεριόριστα |
| `dev` | `dev` | Όλη η ροή πώλησης τοπικά, χωρίς κανέναν λογαριασμό. Bearer = `dev:<email>`. Μόνο σε `127.0.0.1` |
| `supabase` | `supabase` | Παραγωγή. Bearer = access token του Supabase |

`PIANOVERSE_BILLING`: `none` (προεπιλογή με `auth=none`), `fake` (προεπιλογή με `auth=dev`, μόνο σε `127.0.0.1`), `paddle`.

## 3. Δεδομένα

- `jobs.user_id`, `songs.user_id` (προεπιλογή `local`). Οι υπάρχουσες βάσεις SQLite παίρνουν τη στήλη στην εκκίνηση.
- `accounts`: `user_id` (PK), `email`, `billing_customer_id`, `created_at`, `updated_at`.
- `credit_entries` (καθολικό): `id`, `user_id`, `amount` (+/−), `bucket` (`permanent` | `subscription`), `reason` (`free` | `pack` | `job` | `job_refund` | `pack_refund`), `ref` (μοναδικό: κάνει κάθε εγγραφή idempotent), `created_at`.
- `subscriptions`: `provider_id` (PK), `user_id`, `plan`, `status`, `period_start`, `period_end`, `next_billed_at`, `cancel_at`, `event_at`. Μία γραμμή ανά συνδρομή του Paddle· για τον χρήστη μετράει όποια δίνει τραγούδια τώρα, αλλιώς η πιο πρόσφατη.
- `gift_claims`: `claimant` (PK, SHA-256 του email), `claimed_at`. Μένει και μετά τη διαγραφή του λογαριασμού, ώστε τα δωρεάν τραγούδια να δίνονται μία φορά ανά email.

**Υπόλοιπο:**
- Μόνιμες μονάδες = άθροισμα του `permanent` (δώρο εγγραφής, πακέτα, ξοδέματα).
- Μονάδες συνδρομής = `allowance` − όσα ξοδεύτηκαν στο τρέχον μηνιαίο «παράθυρο». Το παράθυρο είναι ο μήνας της περιόδου χρέωσης που περιέχει το «τώρα» (με άγκυρα το `period_start`), ώστε η ετήσια να δίνει επίσης 30 τον μήνα. Δεν μεταφέρονται.
- Η συνδρομή μετράει μόνο με `status` `active` ή `trialing`.
- Σειρά ξοδέματος: πρώτα συνδρομή (λήγει), μετά μόνιμες.
- Η μονάδα δεσμεύεται στο `POST /api/jobs` (μέσα σε συναλλαγή που κλειδώνει τη γραμμή του λογαριασμού) και επιστρέφεται αν το job αποτύχει.

## 4. API

Όλα τα υπάρχοντα endpoints γίνονται ανά χρήστη· ξένο job/τραγούδι απαντά `404`.

| Endpoint | Auth | Απάντηση |
|---|---|---|
| `GET /api/billing/plans` | όχι | βλ. κάτω |
| `GET /api/me` | ναι | βλ. κάτω |
| `DELETE /api/me` | ναι | `204`. Σβήνει τραγούδια, αρχεία, μονάδες, λογαριασμό· ακυρώνει αμέσως τη συνδρομή στο Paddle· σβήνει τον χρήστη στο Supabase |
| `DELETE /api/songs/{id}` | ναι | `204`. Σβήνει το τραγούδι, τα αρχεία του και τον αρχικό ήχο |
| `POST /api/billing/portal` | ναι | `{ "url": "https://…" }` (πύλη πελάτη του Paddle: ακύρωση, κάρτα, τιμολόγια). `409 no_customer` αν δεν έχει αγοράσει ποτέ, `409 portal_unavailable` με `fake` |
| `POST /api/billing/webhook` | υπογραφή | `200 {"ok": true}` · `401 bad_signature` |
| `POST /api/billing/fake/checkout` | ναι | body `{"planId": "pack"}` → `204`. Μόνο με `billing=fake`: «πληρώνει» αμέσως, περνώντας ένα γεγονός σε μορφή Paddle από τον ίδιο κώδικα με το webhook |
| `POST /api/billing/fake/cancel` | ναι | `204`. Μόνο με `billing=fake`: ακυρώνει τη συνδρομή |

Νέα σφάλματα στο `POST /api/jobs`: `401 unauthorized`, `402 no_credits`, `411 length_required`, `429 too_many_jobs` (πάνω από 2 αναλύσεις ταυτόχρονα). Το κλειδί, το `Content-Length` (≤ 50 MB) και το υπόλοιπο ελέγχονται **πριν** διαβαστεί το αρχείο.

```jsonc
// GET /api/billing/plans
{
  "provider": "paddle",            // "paddle" | "fake" | "none"
  "environment": "sandbox",        // "sandbox" | "live" | null
  "clientToken": "test_…",         // public Paddle.js token, or null
  "freeSongs": 2,
  "plans": [
    { "id": "pack",    "kind": "pack",         "songs": 10, "interval": null,    "priceId": "pri_…" },
    { "id": "monthly", "kind": "subscription", "songs": 30, "interval": "month", "priceId": "pri_…" },
    { "id": "yearly",  "kind": "subscription", "songs": 30, "interval": "year",  "priceId": "pri_…" }
  ]
}
// With "fake" every plan also has "displayPrice": "€9" | "€7" | "€59". With "paddle" the app asks
// Paddle.PricePreview for the localized price. A plan without a configured price id is left out.

// GET /api/me
{
  "user": { "id": "…", "email": "me@example.com" },   // email is null in auth=none
  "accounts": true,                                     // false in auth=none
  "credits": {                                          // null = unlimited (auth=none)
    "total": 12,
    "permanent": 2,
    "subscription": { "remaining": 10, "allowance": 30, "resetsAt": "2027-02-01T10:00:00Z" }   // or null
  },
  "subscription": {                                     // or null
    "plan": "monthly",
    "status": "active",                                 // active | trialing | past_due | paused | canceled
    "renewsAt": "2027-02-01T10:00:00Z",                 // null when it will not renew
    "endsAt": null                                      // set when a cancellation is scheduled
  }
}
```

## 5. Paddle

- **Checkout:** Paddle.js overlay από το app: `Paddle.Checkout.open({ items: [{ priceId, quantity: 1 }], customer: { email }, customData: { user_id }, settings: { theme: "dark", locale } })`. Το Paddle δεν έχει ελληνικά στο checkout· στα ελληνικά περνάμε `en`.
- **Webhook:** `Paddle-Signature: ts=…;h1=…`, HMAC-SHA256 του `ts:raw_body` με το μυστικό του προορισμού. Κάθε χειρισμός είναι idempotent (το `ref` του καθολικού είναι μοναδικό), άρα ένα γεγονός που έρχεται δύο φορές δεν αλλάζει τίποτα· γεγονότα συνδρομής παλαιότερα από το αποθηκευμένο `occurred_at` αγνοούνται (η σειρά παράδοσης δεν είναι εγγυημένη).
  - `transaction.completed`: για κάθε γραμμή με την τιμή του πακέτου, `+songs × quantity` μόνιμες μονάδες (`ref = txn:<id>`). Ο χρήστης βρίσκεται από το `custom_data.user_id`, αλλιώς από το `customer_id`.
  - `subscription.*`: ενημερώνει τη γραμμή `subscriptions` (πλάνο από το price id, `status`, περίοδος, `next_billed_at`, προγραμματισμένη ακύρωση).
  - `adjustment.created|updated` με `action=refund` ή `chargeback` και `status=approved`: αφαιρεί, μία φορά ανά αγορά, όσες μονάδες **εκείνου** του πακέτου δεν έχουν ξοδευτεί (τα τραγούδια καταναλώνουν πρώτα την παλαιότερη χορήγηση).
  - Ο πελάτης του Paddle συνδέεται με τον λογαριασμό (για την πύλη) μόνο αν έχει το ίδιο email: το checkout τρέχει στον browser του αγοραστή, που μπορεί να γράψει email άλλου.
- **Πύλη πελάτη:** `POST /customers/{id}/portal-sessions` → `data.urls.general.overview`.
- Οι τιμές που ισχύουν είναι του server (price id → πλάνο)· ο client δεν στέλνει ποτέ ποσά ή μονάδες.

## 6. App

Με `VITE_AUTH` κενό τίποτα δεν αλλάζει. Με `dev` ή `supabase`:

| Διαδρομή | Οθόνη |
|---|---|
| `/` (χωρίς σύνδεση) | **Καλωσόρισμα:** τι κάνει το app (ηχογράφηση → διασκευή σε 3 επίπεδα → νότες που πέφτουν), «Δοκίμασε το demo» χωρίς λογαριασμό, τιμές, «Ξεκίνα δωρεάν» |
| `/` (με σύνδεση) | Βιβλιοθήκη όπως σήμερα, με ένδειξη «Ν τραγούδια» και κουμπί λογαριασμού· διαγραφή τραγουδιού |
| `/signin` | Google και σύνδεσμος στο email |
| `/new` | Όπως σήμερα· γράφει «Θα χρησιμοποιηθεί 1 τραγούδι · μένουν Ν». Με 0 μονάδες (ή `402`) δείχνει τα πλάνα αντί για την ηχογράφηση |
| `/plans` | Πακέτο, μηνιαία, ετήσια με τις τιμές του Paddle· αγορά· μετά την πληρωμή περιμένει να φανούν οι μονάδες |
| `/account` | Email, μονάδες, συνδρομή (ανανεώνεται / λήγει στις …), διαχείριση στο Paddle, γλώσσα, αποσύνδεση, διαγραφή λογαριασμού |
| `/terms`, `/privacy`, `/refunds` | Όροι, απόρρητο, επιστροφές (ελληνικά και αγγλικά). Το Paddle τα ζητά για να εγκρίνει το domain |

Τα μαθήματα και το demo μένουν ανοιχτά χωρίς σύνδεση. Ρυθμίσεις: `VITE_AUTH`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AUTH_GOOGLE=1`, `VITE_LEGAL_NAME`, `VITE_CONTACT_EMAIL`.

## 7. Ασφάλεια

- Κάθε ερώτημα φιλτράρει με `user_id`· τα αρχεία είναι προσβάσιμα μόνο μέσω του API.
- Το όριο των 2 ταυτόχρονων αναλύσεων ελέγχεται ξανά αφού μετρηθεί το νέο job, ώστε να ισχύει και σε παράλληλα uploads.
- Το token του Supabase ελέγχεται με `GET {SUPABASE_URL}/auth/v1/user` και κρατιέται 60″ στη μνήμη (δουλεύει με κάθε είδος κλειδιού υπογραφής, και ένας διαγραμμένος χρήστης κόβεται μέσα σε 1′).
- `dev` και `fake` αρνούνται να ξεκινήσουν αν ο server δεν ακούει στο `127.0.0.1`.
- `ffmpeg`/`ffprobe` με `-protocol_whitelist file,pipe`: ένα ανεβασμένο αρχείο δεν μπορεί να ζητήσει URL ή άλλα αρχεία.

## 8. Εκτός εύρους

- Το ανέβασμα στο cloud (Supabase Postgres/Storage, Modal, Cloudflare Pages) είναι τα tasks 10–11 του προηγούμενου πλάνου.
- Συγχρονισμός προόδου μαθημάτων μεταξύ συσκευών, μετονομασία τραγουδιών, κουπόνια, οικογενειακά πλάνα, αγορές μέσα από iOS/Android (θέλουν Apple/Google billing).
- Κατάχρηση των δωρεάν τραγουδιών με πολλά email: αποδεκτό ρίσκο προς το παρόν (2 αναλύσεις ≈ 0,05 $).
- Νομικά: τα κείμενα είναι πρότυπα και θέλουν έλεγχο από δικηγόρο. Οι όροι ζητούν από τον χρήστη να έχει δικαίωμα χρήσης του ήχου που ανεβάζει· οι διασκευές είναι για προσωπική μελέτη.
