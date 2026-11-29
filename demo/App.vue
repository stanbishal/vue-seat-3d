<template>
  <div class="page" :class="theme">
    <header class="hero">
      <div class="brand"><span class="logo">✈</span> vue-seat-3d</div>
      <nav>
        <a href="#install">Install</a>
        <a href="#features">Features</a>
        <button class="theme" :aria-label="`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`" @click="theme = theme === 'dark' ? 'light' : 'dark'">{{ theme === 'dark' ? '☀️' : '🌙' }}</button>
      </nav>
    </header>
    <section class="intro">
      <h1>A 3D aircraft seat map<br><span>for Vue 3</span></h1>
      <p>Drop in one component, pass the seats from your API (or Duffel), get a real-looking cabin with prices, exits, multi-passenger picking and live availability.</p>
      <div class="cta"><a class="btn primary" href="#install">Get started</a><code class="pill">npm i vue-seat-3d three</code></div>
    </section>

    <section class="play">
      <aside class="card">
        <label>Aircraft
          <select v-model="presetKey">
            <option v-for="(p, k) in PRESETS" :key="k" :value="k">{{ k }}</option>
          </select>
        </label>
        <label>Language
          <select v-model="lang"><option value="en">English</option><option value="es">Español</option></select>
        </label>
        <label>Rows <b>{{ cfg.rows }}</b><input v-model.number="cfg.rows" type="range" min="10" max="45"></label>
        <label>First rows <b>{{ cfg.first }}</b><input v-model.number="cfg.first" type="range" min="0" max="3"></label>
        <label>Business rows <b>{{ cfg.business }}</b><input v-model.number="cfg.business" type="range" min="0" max="8"></label>
        <label>Premium rows <b>{{ cfg.premium }}</b><input v-model.number="cfg.premium" type="range" min="0" max="6"></label>
        <label>Passengers <b>{{ cfg.passengers }}</b><input v-model.number="cfg.passengers" type="range" min="1" max="4"></label>
        <label class="check"><input v-model="cfg.skip13" type="checkbox"> No row 13</label>
        <label class="check"><input v-model="cfg.summary" type="checkbox"> Summary panel</label>
        <label class="check"><input v-model="cfg.prices" type="checkbox"> Prices on seats</label>
        <label class="check"><input v-model="live" type="checkbox"> Simulate other travellers</label>
        <label class="check"><input v-model="cfg.facilities" type="checkbox"> Galleys &amp; toilets</label>
        <label>Background
          <div class="swatches"><button v-for="bg in BGS" :key="bg" :style="{ background: bg }" :class="{ on: cfg.bg === bg }" :aria-label="`Background ${bg}`" @click="cfg.bg = bg" /></div>
        </label>
        <div class="btns">
          <button @click="map.focusSeat(Object.values(assignments)[0] || '1A')">Fly to my seat</button>
          <button @click="map.clear()">Clear</button>
          <button @click="map.viewFromSeat(Object.values(assignments)[0] || '1A')">View from my seat</button>
          <button @click="seed++">New availability</button>
          <button @click="slowApi">Slow API</button>
        </div>
        <div class="stats">⚡ {{ stats.drawCalls }} draw calls · {{ (stats.triangles / 1000).toFixed(0) }}k triangles · {{ stats.seats }} seats</div>
        <div class="log"><div v-for="(l, i) in log" :key="i">{{ l }}</div></div>
      </aside>
      <div class="stage">
        <SeatMap3D
          ref="map"
          v-model:assignments="assignments"
          :seats="seats"
          :layout="preset.layout"
          :exit-rows="exitRows"
          :passengers="passengers"
          :show-summary="cfg.summary"
          :seat-labels="cfg.prices ? 'price' : 'id'"
          :background="cfg.bg"
          :loading="loading"
          :facilities="cfg.facilities"
          :labels="LANGS[lang]"
          class="map"
          @select="(s) => push(`select ${s.id} ${s.selected ? '✓' : '✗'}${s.passenger ? ' · ' + s.passenger.name : ''} ${s.priceText}`)"
          @conflict="(ids) => push(`conflict: ${ids.join(', ')} taken by someone else`)"
          @continue="(sum) => push(`continue → ${sum.lines.map((l) => l.id).join(', ')} · ${sum.totalText}`)"
        />
        <pre class="code"><code>{{ snippet }}</code></pre>
      </div>
    </section>

    <section id="install" class="steps">
      <h2>Integrate in 3 steps</h2>
      <div class="grid3">
        <div class="card"><span class="num">1</span><h3>Install</h3><pre><code>npm i vue-seat-3d three</code></pre></div>
        <div class="card"><span class="num">2</span><h3>Register</h3><pre><code>import SeatMap from 'vue-seat-3d'
app.use(SeatMap)</code></pre></div>
        <div class="card"><span class="num">3</span><h3>Use</h3><pre><code>&lt;SeatMap3D
  v-model="picked"
  :seats="seatsFromApi"
  :layout="[3, 3]"
  show-summary
  @continue="checkout" /&gt;</code></pre></div>
      </div>
    </section>

    <section id="features" class="feats">
      <h2>What you get</h2>
      <div class="grid3">
        <div v-for="f in FEATS" :key="f[1]" class="card feat"><span>{{ f[0] }}</span><b>{{ f[1] }}</b><p>{{ f[2] }}</p></div>
      </div>
    </section>
    <footer>MIT · built with Vue 3 + three.js</footer>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch, onBeforeUnmount } from 'vue'
import { SeatMap3D } from '../src/index.js'
import { generateSeats } from '../src/seats.js'

const PRESETS = {
  'A320 · 3-3': { layout: [3, 3], firstLayout: [1, 1], businessLayout: [2, 2] },
  'A220 · 2-3': { layout: [2, 3], firstLayout: [1, 1], businessLayout: [2, 2] },
  'Regional · 2-2': { layout: [2, 2], firstLayout: [1, 1], businessLayout: [1, 1] },
  '787 · 3-3-3': { layout: [3, 3, 3], firstLayout: [1, 1, 1], businessLayout: [1, 2, 1] },
  '777 · 3-4-3': { layout: [3, 4, 3], firstLayout: [1, 1, 1], businessLayout: [1, 2, 1] },
}
const BGS = ['#0b1220', '#1e1b4b', '#dbe4ee', '#f8fafc']
const FEATS = [
  ['🛫', 'Real cabin', 'First, business, premium and economy, exits, windows, bins, wings: built from your seat list.'],
  ['💳', 'Prices & API', 'Pass seats from any backend, or convert a Duffel seat map with fromDuffel().'],
  ['👨‍👩‍👧', 'Group booking', 'Per-passenger picking, initials on seats, and one-click "seat us together".'],
  ['⚡', 'Live availability', 'Seats taken elsewhere update instantly; conflicts are dropped and reported.'],
  ['♿', 'Accessible', 'Arrow keys, screen-reader list and announcements, and a 2D fallback without WebGL.'],
  ['🧩', 'Typed & slotted', 'TypeScript types, tooltip and summary slots, events for checkout.'],
]
const NAMES = ['Alex Kim', 'Sam Lee', 'Priya Shah', 'Diego Ruiz']

const presetKey = ref('A320 · 3-3')
const preset = computed(() => PRESETS[presetKey.value])
const cfg = reactive({ rows: 30, first: 2, business: 3, premium: 3, passengers: 2, skip13: true, summary: true, prices: false, facilities: true, bg: BGS[0] })
const LANGS = {
  en: {},
  es: {
    together: 'Juntos', prices: 'Precios', window: 'Ventana', aisle: 'Pasillo', middle: 'Centro', exitRow: 'Fila de salida', legroom: 'Espacio', free: 'Gratis',
    first: 'Primera', business: 'Business', premium: 'Premium', available: 'Disponible', selected: 'Elegido', taken: 'Ocupado', blocked: 'Bloqueado',
    top: 'Arriba', cabin: 'Cabina', outside: 'Exterior', row: 'Fila', total: 'Total', continue: 'Continuar', noneSelected: 'Ningún asiento elegido',
    pickMore: (n) => `Elige ${n} más`, clickSelect: 'Clic para elegir · doble clic para la vista', clickRemove: 'Clic para quitar', backToMap: 'Volver al mapa',
    loading: 'Cargando asientos…', empty: 'No hay asientos', hint: 'Desplaza o arrastra para moverte · pellizca para zoom · clic derecho para girar',
  },
}
const lang = ref('en')
const loading = ref(false)
const stats = ref({ drawCalls: 0, triangles: 0, seats: 0 })
const statTimer = setInterval(() => { if (map.value) stats.value = map.value.getStats() }, 1000)
function slowApi() { // show the loading state, then "receive" seats
  loading.value = true; seats.value = []
  setTimeout(() => { loading.value = false; seed.value++ }, 1800)
}
const theme = ref('dark')
watch(theme, (t) => (cfg.bg = t === 'dark' ? BGS[0] : BGS[2]))
const seed = ref(1)
const live = ref(false)
const map = ref(null)
const log = ref([])
const push = (l) => { log.value = [l, ...log.value].slice(0, 6) }

// Tiny seeded RNG so availability is stable until "New availability"
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const range = (from, n) => Array.from({ length: n }, (_, i) => from + i)

const rowNums = computed(() => { // actual row numbers in order (skip 13)
  const out = []; for (let r = 1; out.length < cfg.rows; r++) if (!(cfg.skip13 && r === 13)) out.push(r)
  return out
})
const exitRows = computed(() => { const i = Math.round(rowNums.value.length * 0.45); return rowNums.value.slice(i, i + 2) })

// Fake API response built from the controls; in a real app this comes from your backend / fromDuffel()
const seats = ref([])
function regenerate() {
  const rand = rng(seed.value)
  const R = rowNums.value, f = cfg.first, b = cfg.business, p = cfg.premium
  const base = generateSeats({
    rows: cfg.rows, layout: preset.value.layout, skipRows: cfg.skip13 ? [13] : [],
    firstRows: R.slice(0, f), firstLayout: preset.value.firstLayout,
    businessRows: R.slice(f, f + b), businessLayout: preset.value.businessLayout,
    premiumRows: R.slice(f + b, f + b + p),
  })
  const total = preset.value.layout.reduce((a, n) => a + n, 0)
  const firstEco = R[f + b + p], lastRow = R[R.length - 1]
  seats.value = base.map((s) => {
    const row = parseInt(s.id), li = 'ABCDEFGHJK'.indexOf(s.id.slice(-1)), win = li === 0 || li === total - 1
    const features = []
    if (exitRows.value.includes(row)) features.push('extra_legroom')
    if (s.cabin !== 'economy') features.push('power')
    if (s.cabin === 'first' || s.cabin === 'business') features.push('wifi')
    if (row === firstEco && !win) features.push('bassinet')
    if (row === lastRow) features.push('near_toilet', 'restricted_recline')
    const price = { first: 450, business: 180, premium: 55 }[s.cabin] ?? (exitRows.value.includes(row) ? 35 : win ? 15 : row === lastRow ? 0 : li % 2 ? 0 : 12)
    return { ...s, price, currency: 'USD', available: rand() > 0.22, features, ...(rand() < 0.02 ? { blocked: 'Crew rest' } : {}) }
  })
}
watch([presetKey, () => [cfg.rows, cfg.first, cfg.business, cfg.premium, cfg.skip13], seed], regenerate, { immediate: true })

const passengers = computed(() => NAMES.slice(0, cfg.passengers).map((name, i) => ({ id: `pas_${i + 1}`, name })))
const assignments = ref({})
watch(passengers, () => (assignments.value = {}))

// Live updates: another traveller grabs a seat every 2.5s (sometimes one you picked -> conflict)
let timer
watch(live, (on) => {
  clearInterval(timer)
  if (!on) return
  timer = setInterval(() => {
    const free = seats.value.filter((s) => s.available !== false && !s.blocked)
    const mine = free.filter((s) => Object.values(assignments.value).includes(s.id))
    const pick = mine.length && Math.random() < 0.25 ? mine[0] : free[Math.floor(Math.random() * free.length)]
    if (pick) pick.available = false
  }, 2500)
})
onBeforeUnmount(() => { clearInterval(timer); clearInterval(statTimer) })

const snippet = computed(() => `<SeatMap3D
  v-model:assignments="assignments"   // ${JSON.stringify(assignments.value)}
  :seats="seats"                      // ${seats.value.length} seats from your API (or fromDuffel())
  :layout="${JSON.stringify(preset.value.layout)}"
  :exit-rows="${JSON.stringify(exitRows.value)}"
  :passengers="${JSON.stringify(passengers.value.map((p) => p.name))}"${cfg.summary ? '\n  show-summary' : ''}${cfg.prices ? '\n  seat-labels="price"' : ''}
  background="${cfg.bg}"
  @select="onSelect" @conflict="onConflict" @continue="checkout"
/>`)
</script>

<style>
* { box-sizing: border-box; }
.page { --bg: #0b1220; --fg: #e2e8f0; --muted: #94a3b8; --card: #111a2e; --line: #1e293b; --accent: #60a5fa; --code: #a5f3fc;
  background: var(--bg); color: var(--fg); min-height: 100vh; padding: 0 24px 40px; transition: background .3s, color .3s; }
.page.light { --bg: #f1f5f9; --fg: #0f172a; --muted: #475569; --card: #ffffff; --line: #e2e8f0; --accent: #2563eb; --code: #0f766e; }
a { color: inherit; text-decoration: none; }
.hero { display: flex; justify-content: space-between; align-items: center; padding: 18px 0; max-width: 1400px; margin: 0 auto; }
.brand { font-weight: 800; font-size: 18px; display: flex; align-items: center; gap: 8px; }
.logo { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; background: linear-gradient(135deg, #3b82f6, #a855f7); color: #fff; }
nav { display: flex; gap: 18px; align-items: center; color: var(--muted); }
nav a:hover { color: var(--fg); }
.theme { font-size: 16px; background: var(--card); border: 1px solid var(--line); border-radius: 50%; width: 36px; height: 36px; cursor: pointer; }
.intro { max-width: 1400px; margin: 10px auto 26px; }
.intro h1 { font-size: clamp(30px, 5vw, 52px); line-height: 1.05; margin: 0 0 12px; letter-spacing: -0.02em; }
.intro h1 span { background: linear-gradient(90deg, #3b82f6, #a855f7, #f59e0b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.intro p { max-width: 640px; color: var(--muted); font-size: 17px; line-height: 1.5; margin: 0 0 18px; }
.cta { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.btn { padding: 10px 18px; border-radius: 10px; font-weight: 600; }
.btn.primary { background: #2563eb; color: #fff; }
.pill { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 9px 14px; font-size: 14px; color: var(--code); }
.play { display: grid; grid-template-columns: 270px 1fr; gap: 16px; max-width: 1400px; margin: 0 auto; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; }
aside { display: flex; flex-direction: column; gap: 12px; font-size: 14px; align-self: start; }
label { display: flex; flex-direction: column; gap: 4px; color: var(--muted); }
label b { color: var(--fg); }
label.check { flex-direction: row; align-items: center; gap: 8px; }
input[type=range] { accent-color: var(--accent); }
select, aside button { font: inherit; background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; cursor: pointer; }
.swatches { display: flex; gap: 6px; }
.swatches button { width: 28px; height: 28px; padding: 0; border-radius: 50%; }
.swatches button.on { outline: 2px solid var(--accent); outline-offset: 2px; }
.btns { display: flex; flex-wrap: wrap; gap: 6px; }
.stats { font: 12px ui-monospace, monospace; color: #22c55e; }
.log { font: 12px ui-monospace, monospace; color: var(--muted); min-height: 90px; }
.stage { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.map { height: 74vh !important; border-radius: 18px; box-shadow: 0 20px 60px rgba(0,0,0,.35); }
pre { margin: 0; overflow: auto; }
.code { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px; font-size: 12px; color: var(--code); }
.steps, .feats { max-width: 1400px; margin: 48px auto 0; }
h2 { font-size: 26px; margin: 0 0 16px; }
.grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
.steps .card { position: relative; }
.steps h3 { margin: 0 0 10px; font-size: 16px; }
.steps pre { background: var(--bg); border-radius: 10px; padding: 10px 12px; font-size: 13px; color: var(--code); }
.num { position: absolute; top: 14px; right: 16px; font-size: 28px; font-weight: 800; color: var(--line); }
.feat span { font-size: 26px; }
.feat b { display: block; margin: 8px 0 4px; }
.feat p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.45; }
footer { max-width: 1400px; margin: 40px auto 0; color: var(--muted); font-size: 13px; }
@media (max-width: 860px) { .play { grid-template-columns: 1fr; } .map { height: 64vh !important; } nav a { display: none; } }
</style>
