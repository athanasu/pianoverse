import { expect, test, type Page, type Route } from '@playwright/test'

const API_ORIGIN = 'http://api.test'
const EMAIL = 'maria@example.com'
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, DELETE' }
const demoSummary = { id: 'abc123', title: 'Στο Πήλιο', key: { tonic: 'A', mode: 'minor' }, bpm: 94, durationSec: 201, sourceType: 'vocal', chords: ['Am', 'F', 'C', 'G'] }

const plans = {
  provider: 'fake',
  environment: null,
  clientToken: null,
  freeSongs: 2,
  plans: [
    { id: 'pack', kind: 'pack', songs: 10, interval: null, priceId: 'pri_pack', displayPrice: '€9' },
    { id: 'monthly', kind: 'subscription', songs: 30, interval: 'month', priceId: 'pri_monthly', displayPrice: '€7' },
    { id: 'yearly', kind: 'subscription', songs: 30, interval: 'year', priceId: 'pri_yearly', displayPrice: '€59' },
  ],
}

// Stands in for the server with PIANOVERSE_AUTH=dev and PIANOVERSE_BILLING=fake.
async function fakeServer(page: Page) {
  const state = { permanent: 2, songs: [demoSummary], bought: [] as string[] }
  await page.route((url) => url.origin === API_ORIGIN, async (route: Route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) })
    const path = new URL(req.url()).pathname
    if (path === '/api/billing/plans') return json(plans)
    if (req.headers()['authorization'] !== `Bearer dev:${EMAIL}`) return json({ error: { code: 'unauthorized', message: 'Sign in.' } }, 401)

    if (path === '/api/me') {
      return json({ user: { id: 'u1', email: EMAIL }, accounts: true, credits: { total: state.permanent, permanent: state.permanent, subscription: null }, subscription: null })
    }
    if (path === '/api/songs') return json(state.songs)
    if (path === '/api/jobs') return json([])
    if (path === '/api/billing/fake/checkout' && req.method() === 'POST') {
      const { planId } = req.postDataJSON() as { planId: string }
      state.bought.push(planId)
      if (planId === 'pack') state.permanent += 10
      return route.fulfill({ status: 204, headers: cors })
    }
    if (path === `/api/songs/${demoSummary.id}` && req.method() === 'DELETE') {
      state.songs = []
      return route.fulfill({ status: 204, headers: cors })
    }
    return json({ error: { code: 'not_found', message: 'Not found.' } }, 404)
  })
  return state
}

test.beforeEach(async ({ page }) => {
  await page.route('https://tonejs.github.io/**', (route) => route.abort())
  await page.addInitScript(() => localStorage.setItem('pianoverse.lang', 'el'))
})

test('welcome → sign in → library → out of songs → buy a pack → new song', async ({ page }) => {
  const server = await fakeServer(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ηχογράφησε ένα τραγούδι.')
  await expect(page.getByText('2 τραγούδια δωρεάν · χωρίς κάρτα').first()).toBeVisible()
  await expect(page.getByRole('article', { name: 'Πακέτο 10 τραγουδιών' })).toContainText('€9')

  await page.getByRole('link', { name: 'Ξεκίνα δωρεάν' }).first().click()
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByRole('button', { name: 'Συνέχεια με email' }).click()

  await expect(page.getByRole('link', { name: 'Σου μένουν 2 τραγούδια' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Στο Πήλιο/ })).toBeVisible()

  server.permanent = 0
  await page.getByRole('link', { name: 'Ηχογράφηση' }).click()
  await expect(page.getByRole('heading', { name: 'Τελείωσαν τα τραγούδια σου' })).toBeVisible()
  await page.getByRole('button', { name: 'Αγόρασε το πακέτο' }).click()

  await expect(page.getByRole('heading', { name: 'Νέο τραγούδι' })).toBeVisible()
  await expect(page.getByText('Θα χρησιμοποιηθεί 1 τραγούδι · μένουν 10')).toBeVisible()
  expect(server.bought).toEqual(['pack'])
})

test('the demo and the lessons open without an account; the rest asks to sign in', async ({ page }) => {
  await fakeServer(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Δοκίμασε το demo' }).click()
  await expect(page).toHaveURL(/\/song\/demo$/)
  await expect(page.getByRole('img', { name: 'Νότες που πέφτουν προς το πληκτρολόγιο' })).toBeVisible()

  await page.goto('/learn')
  await expect(page.getByRole('heading', { name: 'Μάθε πιάνο' })).toBeVisible()

  await page.goto('/new')
  await expect(page).toHaveURL(/\/signin$/)
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByRole('button', { name: 'Συνέχεια με email' }).click()
  await expect(page).toHaveURL(/\/new$/)
})

test('a song can be deleted from the library', async ({ page }) => {
  await fakeServer(page)
  await page.addInitScript((email) => localStorage.setItem('pianoverse.devEmail', email), EMAIL)
  await page.goto('/')
  await page.getByRole('button', { name: 'Διαγραφή: Στο Πήλιο' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Το «Στο Πήλιο» και η ηχογράφησή του θα σβηστούν οριστικά.')
  await page.getByRole('button', { name: 'Διαγραφή', exact: true }).click()
  await expect(page.getByText('Δεν υπάρχουν ακόμα κομμάτια.')).toBeVisible()
})
