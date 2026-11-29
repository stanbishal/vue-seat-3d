<template>
  <div
    ref="root" class="vs3d" :class="{ 'vs3d-flat': !webgl, 'vs3d-light': isLight }" :style="{ background }" tabindex="0" role="application"
    :aria-label="L.ariaMap"
    @keydown="onKey" @pointerdown="down = [$event.clientX, $event.clientY]" @pointermove="onMove" @click="onClick" @pointerleave="setHover(null)" @dblclick="onDbl"
  >
    <!-- top-left: passengers, together, filters -->
    <div class="vs3d-bar vs3d-tl" @click.stop @pointerdown.stop @pointermove.stop>
      <div class="vs3d-row">
        <template v-if="hasPassengers">
          <button
            v-for="(p, i) in passengers" :key="p.id" class="vs3d-chip vs3d-pax" :class="{ on: i === active }"
            :title="`${L.pickingFor} ${p.name}`" :aria-pressed="i === active" @click="active = i"
          ><i class="vs3d-av">{{ initials(p.name) }}</i>{{ p.name.split(' ')[0] }} <b>{{ assigned[p.id] || '—' }}</b></button>
          <span class="vs3d-sep" />
        </template>
        <button v-if="groupSize > 1" class="vs3d-chip vs3d-cta" @click="selectTogether()">👥 {{ L.together }}</button>
        <template v-if="filters">
          <button v-for="f in filterList" :key="f.key" class="vs3d-chip" :class="{ on: filter === f.key }" @click="filter = filter === f.key ? null : f.key">{{ f.label }}</button>
        </template>
        <button v-if="hasPrices" class="vs3d-chip" :class="{ on: labelMode === 'price' }" :title="L.pricesTitle" @click="labelMode = labelMode === 'price' ? 'id' : 'price'">$ {{ L.prices }}</button>
      </div>
      <div v-if="notice" class="vs3d-notice" role="status">{{ notice }}</div>
    </div>

    <!-- top-right: camera views, summary -->
    <div class="vs3d-bar vs3d-tr" @click.stop @pointerdown.stop @pointermove.stop>
      <div v-if="views && webgl" class="vs3d-row">
        <button v-for="v in ['top', 'cabin', 'outside']" :key="v" class="vs3d-chip" @click="setView(v)">{{ L[v] }}</button>
      </div>
      <slot name="summary" v-bind="summary">
        <div v-if="showSummary" class="vs3d-summary">
          <div v-for="l in summary.lines" :key="l.id" class="vs3d-line">
            <span>{{ l.who }}</span><b>{{ l.id }}</b><span>{{ l.priceText }}</span>
            <span class="vs3d-acts">
              <button v-if="webgl" class="vs3d-x" :title="L.seeView" :aria-label="`${L.seeView} ${l.id}`" @click="viewFromSeat(l.id)">👁</button>
              <button class="vs3d-x vs3d-del" :aria-label="`${L.remove} ${l.id}`" @click="removeSeat(l.id)">×</button>
            </span>
          </div>
          <div v-if="summary.lines.length < groupSize" class="vs3d-muted">{{ summary.lines.length ? L.pickMore(groupSize - summary.lines.length) : L.noneSelected }}</div>
          <div class="vs3d-line vs3d-total"><span>{{ L.total }}</span><b>{{ summary.totalText }}</b></div>
          <button v-if="summary.lines.length" class="vs3d-continue" @click="emit('continue', summary)">{{ continueLabel || L.continue }} →</button>
        </div>
      </slot>
    </div>

    <div v-if="hover && webgl" class="vs3d-tip" :style="{ left: tip.x + 'px', top: tip.y + 'px', '--c': C()[isSelected(hover.id) ? 'selected' : cabinKey(hover)] }">
      <slot name="tooltip" :seat="hover" :status="status(hover)" :price="hover.priceText">
        <div class="vs3d-tip-head">
          <b class="vs3d-tip-id">{{ hover.id }}</b>
          <b v-if="status(hover)" class="vs3d-na">{{ status(hover) }}</b>
          <b v-else-if="hover.priceText" class="vs3d-tip-price">{{ hover.priceText }}</b>
        </div>
        <div class="vs3d-muted">{{ hover.label }}</div>
        <div v-if="ownerOf(hover.id)" class="vs3d-tip-owner">✓ {{ ownerOf(hover.id).name }}</div>
        <div v-else-if="!status(hover)" class="vs3d-tip-act">{{ isSelected(hover.id) ? L.clickRemove : L.clickSelect }}</div>
        <div v-if="hover.features?.length" class="vs3d-feats"><span v-for="f in hover.features" :key="f">{{ featureIcon(f) }} {{ featureName(f) }}</span></div>
      </slot>
    </div>

    <div class="vs3d-legend">
      <span v-for="[k, name] in legend" :key="k"><i :style="{ background: C()[k] }" />{{ name }}</span>
      <span v-if="webgl" class="vs3d-hint">{{ L.hint }}</span>
    </div>

    <label v-if="webgl && rowMarks.length > 1" class="vs3d-rows" @click.stop @pointerdown.stop @pointermove.stop @wheel.stop>
      <span>{{ L.row }} {{ rowMarks[rowIdx]?.r }}</span>
      <input type="range" min="0" :max="rowMarks.length - 1" :value="rowIdx" :style="{ background: rowTrack }" :aria-label="L.jumpRow" @input="goRow(+$event.target.value)">
    </label>

    <div v-if="loading || !records.length" class="vs3d-state" role="status">
      <slot v-if="loading" name="loading"><span><span class="vs3d-spin" />{{ L.loading }}</span></slot>
      <slot v-else name="empty"><span>✈️ {{ L.empty }}</span></slot>
    </div>
    <button v-if="seatView" class="vs3d-chip vs3d-back" @click.stop="setView('top')" @pointerdown.stop @dblclick.stop>← {{ L.backToMap }} · {{ seatView }}</button>

    <!-- Seat list: hidden list for screen readers, or the visible 2D map when WebGL isn't available -->
    <div class="vs3d-list" :class="{ 'vs3d-sr': webgl }" @click.stop @pointerdown.stop @pointermove.stop>
      <div v-for="row in listRows" :key="row.r" class="vs3d-lrow">
        <span class="vs3d-rn">{{ row.r }}</span>
        <template v-for="(s, k) in row.seats" :key="s.id">
          <span v-if="k && s.bi !== row.seats[k - 1].bi" class="vs3d-gap" />
          <button
            class="vs3d-seat" :disabled="unavailable(s)" :aria-pressed="isSelected(s.id)" :aria-label="describe(s)" :title="describe(s)"
            :style="{ background: colorOf(s), flexGrow: s.tier === 'economy' ? 0 : 1 }" @click="toggle(s)"
          >{{ ownerOf(s.id) ? initials(ownerOf(s.id).name) : s.letter }}</button>
        </template>
      </div>
    </div>
    <div class="vs3d-sr" aria-live="polite">{{ announce }}</div>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, triggerRef, watch } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { generateSeats, normalizeSeats, layoutSeats, findTogether, priceText as fmtPrice, featureIcon, featureName } from './seats.js'
import { buildCabin, patternTex, setText } from './models.js'

const props = defineProps({
  // Data
  seats: { type: Array, default: null }, // full list from your API, see README
  layout: { type: Array, default: () => [3, 3] }, // seat columns per block; aisles between blocks
  currency: { type: String, default: 'USD' },
  occupied: { type: Array, default: () => [] },
  blocked: { type: [Array, Object], default: () => [] }, // ['3C'] or { '3C': 'Crew rest' }
  exitRows: { type: Array, default: () => [] },
  skipRows: { type: Array, default: () => [] },
  // Sample cabin when no `seats` list is given
  rows: { type: Number, default: 20 },
  firstRows: { type: Array, default: () => [] },
  firstLayout: { type: Array, default: () => [1, 1] },
  businessRows: { type: Array, default: () => [] },
  businessLayout: { type: Array, default: () => [2, 2] },
  premiumRows: { type: Array, default: () => [] },
  // Selection
  modelValue: { type: Array, default: () => [] },
  maxSelect: { type: Number, default: 1 },
  passengers: { type: Array, default: null }, // [{ id, name }] -> per-passenger assignment
  assignments: { type: Object, default: () => ({}) }, // v-model:assignments  { passengerId: '12A' }
  // Display
  highlight: { type: [Function, Array], default: null }, // seats not matching are dimmed
  filters: { type: Boolean, default: true },
  showSummary: { type: Boolean, default: false },
  continueLabel: { type: String, default: '' }, // summary button text (default labels.continue); emits `continue`
  labels: { type: Object, default: () => ({}) }, // translate any UI text, see DEFAULT_LABELS
  theme: { type: String, default: 'auto' }, // overlay panels: auto (from background) | dark | light
  loading: { type: Boolean, default: false }, // show a loading state while you fetch seats
  facilities: { type: Boolean, default: true }, // draw galleys and toilets
  seatLabels: { type: String, default: 'id' }, // what seats show: 'id' (12A) | 'price' ($15)
  views: { type: Boolean, default: true },
  view: { type: String, default: 'top' }, // starting camera: top | cabin | outside
  focusOnSelect: { type: Boolean, default: false },
  quality: { type: String, default: 'auto' }, // auto | high | low
  background: { type: String, default: '#0b1220' },
  colors: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:modelValue', 'update:assignments', 'select', 'conflict', 'continue'])

const DEFAULT_LABELS = {
  together: 'Together', prices: 'Prices', pricesTitle: 'Show prices on seats', pickingFor: 'Picking for',
  window: 'Window', aisle: 'Aisle', middle: 'Middle', exitRow: 'Exit row', legroom: 'Legroom', free: 'Free',
  first: 'First', business: 'Business', premium: 'Premium', economy: 'Economy',
  available: 'Available', selected: 'Selected', taken: 'Taken', blocked: 'Blocked', notAvailable: 'Not available',
  top: 'Top', cabin: 'Cabin', outside: 'Outside', row: 'Row', jumpRow: 'Jump to row',
  total: 'Total', continue: 'Continue', remove: 'Remove', seeView: 'View from seat', backToMap: 'Back to map',
  noneSelected: 'No seats selected', pickMore: (n) => `Pick ${n} more`,
  clickSelect: 'Click to select · double-click for the view', clickRemove: 'Click to remove',
  loading: 'Loading seats…', empty: 'No seats available on this flight',
  hint: 'Scroll or drag to move · pinch / ctrl+scroll to zoom · right-drag to rotate',
  ariaMap: 'Seat map. Arrow keys move between seats, Enter selects.',
  removed: 'removed', for: 'for', noTogether: (n) => `No ${n} seats together are free`,
  noLonger: (ids) => `${ids.join(', ')} ${ids.length > 1 ? 'are' : 'is'} no longer available`,
}
const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const isLight = computed(() => {
  if (props.theme !== 'auto') return props.theme === 'light'
  const c = new THREE.Color(props.background); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.45
})
const C = () => ({ available: '#3b82f6', premium: '#a855f7', business: '#d97706', first: '#e11d48', selected: '#22c55e', occupied: '#6b7280', blocked: '#1e293b', hover: '#f59e0b', ...props.colors })

const root = ref(null)
const hover = shallowRef(null) // seat record under the pointer / keyboard cursor
const seatView = ref('') // seat id while looking from a seat
const rowMarks = shallowRef([]), rowIdx = ref(0) // [{ r, z, cabin }] front to back, for the row slider
const labelMode = ref(props.seatLabels)
const cabinKey = (s) => (['first', 'business', 'premium'].includes(s.cabin) ? s.cabin : 'available')
const shortPrice = (s) => (+s.price === 0 ? L.value.free : new Intl.NumberFormat(undefined, { style: 'currency', currency: s.currency || props.currency, maximumFractionDigits: 0 }).format(s.price))
const ringGeo = new THREE.RingGeometry(0.3, 0.38, 40).rotateX(-Math.PI / 2) // glow ring under selected seats
let ringMat = null, selEntries = []
let needsRender = true, pulseUntil = 0 // render on demand: only when something changed
const invalidate = () => { needsRender = true }
const tip = ref({ x: 0, y: 0 })
const webgl = ref(true)
const active = ref(0) // passenger currently picking
const filter = ref(null)
const notice = ref('')
const announce = ref('')
const records = shallowRef([]) // positioned seats (plain data)
let down = [0, 0] // pointerdown position, to tell a click from an orbit drag
let renderer, scene, camera, controls, sun, raf, ro, fabricTex, built = null, fly = null, structureSig = '', noticeTimer
const entryById = new Map()
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2()

// ---------- selection model ----------
const hasPassengers = computed(() => !!props.passengers?.length)
const assigned = computed(() => props.assignments || {})
const selectedIds = computed(() => (hasPassengers.value ? Object.values(assigned.value).filter(Boolean) : props.modelValue))
const groupSize = computed(() => (hasPassengers.value ? props.passengers.length : props.maxSelect))
const byId = computed(() => new Map(records.value.map((s) => [s.id, s])))
const isSelected = (id) => selectedIds.value.includes(id)
const ownerOf = (id) => (hasPassengers.value ? props.passengers.find((p) => assigned.value[p.id] === id) : null)
const initials = (name) => String(name).split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase()

function blockedReason(s) {
  const b = props.blocked
  const v = s.blocked || (Array.isArray(b) ? b.includes(s.id) : b[s.id])
  return v ? (typeof v === 'string' ? v : L.value.notAvailable) : ''
}
function seatState(s) {
  if (blockedReason(s)) return 'blocked'
  if (s.available === false || props.occupied.includes(s.id)) return 'occupied'
  if (isSelected(s.id)) return 'selected'
  return cabinKey(s)
}
const unavailable = (s) => ['occupied', 'blocked'].includes(seatState(s))
const status = (s) => (seatState(s) === 'blocked' ? `${L.value.blocked} · ${blockedReason(s)}` : seatState(s) === 'occupied' ? L.value.taken : '')
const describe = (s) => [s.id, s.label, status(s) || s.priceText, isSelected(s.id) && L.value.selected, ownerOf(s.id)?.name].filter(Boolean).join(', ')

function emitSelection(ids, asg) {
  if (hasPassengers.value) emit('update:assignments', asg)
  emit('update:modelValue', ids)
}
function toggle(s) {
  if (!s || unavailable(s)) return
  let selected, passenger
  if (hasPassengers.value) {
    const asg = { ...assigned.value }
    const owner = ownerOf(s.id)
    if (owner) { // clicking an assigned seat frees it and hands the turn back to its passenger
      delete asg[owner.id]; active.value = props.passengers.indexOf(owner); selected = false; passenger = owner
    } else {
      passenger = props.passengers[active.value] ?? props.passengers[0]
      asg[passenger.id] = s.id; selected = true
      const nextFree = props.passengers.findIndex((p) => !asg[p.id])
      if (nextFree >= 0) active.value = nextFree
    }
    emitSelection(Object.values(asg).filter(Boolean), asg)
  } else {
    selected = !isSelected(s.id)
    let next = selected ? [...props.modelValue, s.id] : props.modelValue.filter((id) => id !== s.id)
    if (next.length > props.maxSelect) next = next.slice(-props.maxSelect) // drop oldest
    emitSelection(next)
  }
  emit('select', { ...s, selected, passenger })
  announce.value = `${s.id} ${selected ? L.value.selected : L.value.removed}${passenger ? ` ${L.value.for} ${passenger.name}` : ''}`
  if (selected && props.focusOnSelect) focusSeat(s.id)
}
function selectIds(ids) {
  if (hasPassengers.value) {
    const asg = {}; props.passengers.forEach((p, i) => { if (ids[i]) asg[p.id] = ids[i] })
    emitSelection(ids, asg)
  } else emitSelection(ids.slice(0, props.maxSelect))
}
function dropSeats(bad) {
  const asg = Object.fromEntries(Object.entries(assigned.value).filter(([, id]) => !bad.includes(id)))
  emitSelection(selectedIds.value.filter((id) => !bad.includes(id)), asg)
}
function clear() { selectIds([]) }
function removeSeat(id) {
  const owner = ownerOf(id); if (owner) active.value = props.passengers.indexOf(owner)
  dropSeats([id]); announce.value = `${id} ${L.value.removed}`
}

function flash(msg) {
  notice.value = msg; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => (notice.value = ''), 4000)
}
function selectTogether() {
  const n = groupSize.value
  const isFree = (s) => !unavailable(s)
  const cabin = byId.value.get(selectedIds.value[0])?.cabin // stay in the cabin they already picked
  const ids = (cabin && findTogether(records.value, n, isFree, { cabin })) || findTogether(records.value, n, isFree)
  if (!ids) return flash(L.value.noTogether(n))
  selectIds(ids); focusSeat(ids[0])
  announce.value = `Selected ${ids.join(', ')}`
}
// Selected seats that became taken/blocked (live data) are dropped and reported.
function checkConflicts() {
  if (props.loading || !records.value.length) return // seats are being (re)loaded: nothing to compare yet
  const bad = selectedIds.value.filter((id) => { const s = byId.value.get(id); return !s || unavailable(s) })
  if (!bad.length) return
  emit('conflict', bad)
  flash(L.value.noLonger(bad))
  dropSeats(bad)
}

// ---------- filters, colours, summary ----------
const FILTERS = { window: (s) => s.isWindow, aisle: (s) => s.isAisle, legroom: (s) => s.features?.includes('extra_legroom'), free: (s) => +s.price === 0 }
const filterList = computed(() => {
  const rs = records.value, l = L.value, list = [{ key: 'window', label: l.window }, { key: 'aisle', label: l.aisle }]
  if (rs.some(FILTERS.legroom)) list.push({ key: 'legroom', label: '🦵 ' + l.legroom })
  if (rs.some((s) => s.price != null && FILTERS.free(s))) list.push({ key: 'free', label: l.free })
  return list
})
function matches(s) {
  const h = props.highlight
  if (h && !(typeof h === 'function' ? h(s) : h.includes(s.id))) return false
  return !filter.value || FILTERS[filter.value](s)
}
const DIM = new THREE.Color('#111827'), tmp = new THREE.Color()
function colorOf(s, hovered = false) {
  const st = hovered && !unavailable(s) ? 'hover' : seatState(s)
  tmp.set(C()[st])
  if (st !== 'selected' && !matches(s)) tmp.lerp(DIM, 0.7)
  return '#' + tmp.getHexString()
}
const legend = computed(() => {
  const cabins = new Set(records.value.map((s) => s.cabin))
  const l = L.value
  return [['available', l.available], cabins.has('first') && ['first', l.first], cabins.has('business') && ['business', l.business], cabins.has('premium') && ['premium', l.premium], ['selected', l.selected], ['occupied', l.taken], ['blocked', l.blocked]].filter(Boolean)
})
const summary = computed(() => {
  const lines = (hasPassengers.value
    ? props.passengers.map((p) => ({ who: p.name, id: assigned.value[p.id], passenger: p })).filter((l) => l.id)
    : selectedIds.value.map((id, i) => ({ who: `Seat ${i + 1}`, id }))
  ).map((l) => { const s = byId.value.get(l.id); return { ...l, seat: s, price: +s?.price || 0, priceText: s?.priceText || '' } })
  const total = lines.reduce((a, l) => a + l.price, 0)
  const currency = lines[0]?.seat?.currency || props.currency
  return { lines, total, currency, totalText: new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(total) }
})
const hasPrices = computed(() => records.value.some((s) => s.price != null && s.price !== ''))
const rowTrack = computed(() => {
  const ms = rowMarks.value, n = ms.length, c = C()
  return `linear-gradient(to bottom, ${ms.map((m, i) => `${c[cabinKey(m)]} ${(i / n) * 100}% ${((i + 1) / n) * 100}%`).join(', ')})`
})
const listRows = computed(() => {
  const rows = []
  for (const s of records.value) { const last = rows[rows.length - 1]; if (last?.r === s.row) last.seats.push(s); else rows.push({ r: s.row, seats: [s] }) }
  return rows
})

// ---------- data -> scene ----------
const sourceSeats = () => props.seats ?? generateSeats(props)
const sigOf = (list) => JSON.stringify([list.map((s) => `${s.id}|${s.cabin}|${s.exit ? 1 : 0}`), props.layout, props.exitRows, props.skipRows])

const priceOf = (s) => (+s.price === 0 && s.price !== '' && s.price != null ? L.value.free : fmtPrice(s, props.currency))
function seatLabel(s) {
  const l = L.value, cab = { first: l.first, business: l.business, premium: l.premium }[s.cabin]
  return [cab, s.exitRow && l.exitRow, s.isWindow ? l.window : s.isAisle ? l.aisle : l.middle].filter(Boolean).join(' · ')
}
function load() {
  const src = sourceSeats()
  const { byRow, rowList } = normalizeSeats(src, props.skipRows)
  records.value = layoutSeats({ byRow, rowList, layout: props.layout, exitRows: props.exitRows }).map((s) => ({ ...s, label: seatLabel(s), priceText: priceOf(s) }))
  structureSig = sigOf(src)
}

function disposeCabin() {
  if (!built) return
  scene.remove(built.group)
  built.group.traverse((o) => {
    if (o.geometry === ringGeo) return // shared, reused across rebuilds
    o.geometry?.dispose()
    for (const m of [].concat(o.material || [])) { if (m.map && m.map !== fabricTex) m.map.dispose(); m.dispose() }
  })
  built = null; entryById.clear(); selEntries = []; rowMarks.value = []; seatView.value = ''; invalidate()
}

function rebuild() {
  load()
  hover.value = null
  if (!webgl.value || !scene) return
  disposeCabin()
  if (!records.value.length) return
  built = buildCabin({ records: records.value, layout: props.layout, fabricTex, facilities: props.facilities })
  for (const e of built.entries) entryById.set(e.seat.id, e)
  rowMarks.value = [...new Map(built.entries.map((e) => [e.seat.row, e])).values()].map((e) => ({ r: e.seat.row, z: e.pos.z, cabin: e.seat.cabin })).sort((a, b) => a.z - b.z)
  scene.add(built.group)
  const L = built.length
  controls.maxDistance = L * 2.5
  scene.fog.near = L * 2; scene.fog.far = L * 5
  Object.assign(sun.shadow.camera, { left: -L, right: L, top: L, bottom: -L }); sun.shadow.camera.updateProjectionMatrix()
  setView(props.view, true)
  paint()
}

// Live data: same seats/cabins -> just refresh prices & availability; otherwise rebuild.
function onSeatsChange() {
  const src = sourceSeats()
  if (sigOf(src) !== structureSig) { rebuild(); return checkConflicts() }
  const fresh = new Map(src.map((s) => [String(s.id).trim().toUpperCase(), s]))
  for (const s of records.value) {
    const f = fresh.get(s.id)
    if (f) { Object.assign(s, f, { id: s.id, cabin: s.cabin }); s.priceText = priceOf(s) }
  }
  triggerRef(records); paint(); checkConflicts()
}

function paint() {
  if (!built) return
  ringMat ??= new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
  ringMat.color.set(C().selected)
  selEntries = []
  for (const e of built.entries) {
    const s = e.seat, hovered = hover.value?.id === s.id, sel = isSelected(s.id)
    const st = hovered && !unavailable(s) ? 'hover' : seatState(s)
    e.mat.color.set(colorOf(s, hovered))
    e.mat.emissive.set(st === 'selected' || st === 'hover' ? C()[st] : '#000').multiplyScalar(0.25)
    if (sel) selEntries.push(e)
    if (sel && !e.ring) { // ring sits on the floor (parent wrap), seat lifts above it
      e.ring = new THREE.Mesh(ringGeo, ringMat); e.ring.position.y = 0.012; e.ring.scale.setScalar(Math.max(1, s.w / 0.5))
      e.group.parent.add(e.ring)
    }
    if (e.ring) e.ring.visible = sel
    const owner = ownerOf(s.id)
    const text = owner ? initials(owner.name) : labelMode.value === 'price' && !unavailable(s) && s.price != null && s.price !== '' ? shortPrice(s) : s.id
    if (e.tagText !== text) { setText(e.tag, text); e.tagText = text }
  }
  if (selEntries.length) pulseUntil = performance.now() + 4000 // breathe for a few seconds, then rest
  invalidate()
}

// ---------- camera ----------
function flyTo(pos, target, instant, seat = '') {
  seatView.value = seat
  if (!instant) { fly = { pos, target }; return }
  camera.position.copy(pos); controls.target.copy(target); fly = null; controls.update(); invalidate()
}
function setView(v, instant = false) {
  if (!built) return
  const L = built.length, ax = built.aisleXs[0] ?? 0, V = THREE.Vector3
  const views = {
    top: [new V(0, 8, -L / 2 + 11), new V(0, 0, -L / 2 + 5.5)], // close enough to read and tap seats; drag to scroll
    cabin: [new V(ax, 1.55, L / 2 - 0.8), new V(ax, 1.0, -L / 2)],
    outside: [new V(L * 0.85, L * 0.4, L * 0.65), new V(0, 0, 0)],
  }
  flyTo(...(views[v] ?? views.top), instant)
}
// Move camera + target together along the floor (keeps the current angle and zoom).
function shift(dx, dz) { controls.target.x += dx; controls.target.z += dz; camera.position.x += dx; camera.position.z += dz; invalidate() }
function goRow(i) {
  const m = rowMarks.value[i]; if (!m) return
  fly = null; rowIdx.value = i; shift(0, m.z - controls.target.z)
}
// Wheel / two-finger scroll moves along the cabin like scrolling a page; pinch (ctrlKey) or ctrl+wheel zooms.
function onWheel(e) {
  e.preventDefault(); fly = null
  const off = camera.position.clone().sub(controls.target), dist = off.length()
  if (e.ctrlKey || e.metaKey) {
    const d = THREE.MathUtils.clamp(dist * Math.exp(e.deltaY * 0.01), controls.minDistance, controls.maxDistance)
    camera.position.copy(controls.target).addScaledVector(off.normalize(), d)
    return invalidate()
  }
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1 // lines/pages -> px
  const k = 0.01 * Math.max(dist, 4) / 10 * unit
  const fwd = new THREE.Vector3(-off.x, 0, -off.z); if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize()
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x) // screen-right on the floor
  shift(-fwd.x * e.deltaY * k + side.x * e.deltaX * k, -fwd.z * e.deltaY * k + side.z * e.deltaX * k)
}
// Sit in the seat: eye height, looking out of the window (window seats) or forward down the cabin.
function viewFromSeat(id) {
  const e = entryById.get(id); if (!e) return
  const s = e.seat, z = e.pos.z, eye = s.tier === 'economy' ? 1.32 : 1.4, V = THREE.Vector3 // a bit above the seat in front
  const target = s.isWindow ? new V(Math.sign(s.x) * built.radius, 1.0, z - 2.2) : new V(s.x, 1.0, z - 5)
  flyTo(new V(s.x, eye, z - 0.05), target, false, id)
}
function focusSeat(id) {
  const e = entryById.get(id)
  if (e) flyTo(new THREE.Vector3(e.pos.x * 0.3, 7.5, e.pos.z + 5.2), new THREE.Vector3(e.pos.x * 0.3, 0, e.pos.z)) // same angle as the top view
}

// ---------- pointer & keyboard ----------
function pick(e) {
  if (!built) return null
  const r = root.value.getBoundingClientRect()
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  ray.setFromCamera(ptr, camera)
  return ray.intersectObjects(built.hits, false)[0]?.object.userData.entry.seat ?? null
}
function tipAt(x, y) { // keep the card inside the map
  const r = root.value.getBoundingClientRect(); let px = x - r.left + 16, py = y - r.top + 16
  if (px + 250 > r.width) px -= 280
  if (py + 130 > r.height) py -= 150
  tip.value = { x: Math.max(8, px), y: Math.max(8, py) }
}
function onMove(e) {
  if (!built || e.pointerType === 'touch') return
  tipAt(e.clientX, e.clientY); setHover(pick(e))
}
function setHover(s) {
  if (hover.value === s) return
  hover.value = s
  root.value.style.cursor = s && !unavailable(s) ? 'pointer' : s ? 'not-allowed' : 'grab'
  paint()
}
function onClick(e) {
  if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return // was a drag
  const s = pick(e)
  tipAt(e.clientX, e.clientY); setHover(s) // touch has no hover: show the tooltip on tap
  toggle(s)
}
function onDbl(e) { const s = pick(e); if (s) viewFromSeat(s.id) }
function onKey(e) {
  const rs = records.value
  if (!rs.length || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key) || e.target !== root.value) return
  e.preventDefault()
  let cur = hover.value
  if (cur && (e.key === 'Enter' || e.key === ' ')) return toggle(cur)
  if (!cur) cur = byId.value.get(selectedIds.value[0]) ?? rs[0]
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const row = rs.filter((s) => s.row === cur.row)
    cur = row[row.indexOf(cur) + (e.key === 'ArrowRight' ? 1 : -1)] ?? cur
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const rowNums = listRows.value.map((r) => r.r)
    const row = listRows.value[rowNums.indexOf(cur.row) + (e.key === 'ArrowDown' ? 1 : -1)]?.seats
    if (row) { const x = cur.x; cur = row.reduce((a, s) => (Math.abs(s.x - x) < Math.abs(a.x - x) ? s : a)) }
  }
  setHover(cur)
  const en = entryById.get(cur.id)
  if (en) { // place tooltip over the seat
    const v = en.pos.clone().project(camera), r = root.value.getBoundingClientRect()
    tipAt(r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height)
  }
  announce.value = describe(cur)
}

// ---------- lifecycle ----------
onMounted(() => {
  const el = root.value
  const low = props.quality === 'low' || (props.quality === 'auto' && (matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4))
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !low })
  } catch {
    webgl.value = false // 2D fallback list takes over
    return load()
  }
  renderer.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = !low
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  el.prepend(renderer.domElement)

  scene = new THREE.Scene()
  scene.background = new THREE.Color(props.background)
  scene.fog = new THREE.Fog(props.background, 20, 60)
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400)
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.enableZoom = false // wheel handled by onWheel (scroll moves, pinch zooms)
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false })
  controls.maxPolarAngle = Math.PI * 0.495
  // Map-style: drag scrolls along the cabin, right-drag / two fingers rotate.
  controls.screenSpacePanning = false
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
  controls.minDistance = 1.5
  controls.addEventListener('start', () => (fly = null)) // user takes over
  controls.addEventListener('change', invalidate)

  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture // soft reflections
  scene.environmentIntensity = 0.25
  fabricTex = patternTex('#ffffff', '#64748b', 64, 6); fabricTex.repeat.set(3, 3)
  scene.add(new THREE.HemisphereLight('#dbeafe', '#1e293b', 0.6))
  sun = new THREE.DirectionalLight('#ffffff', 2)
  sun.position.set(8, 30, 6); sun.castShadow = !low
  sun.shadow.mapSize.set(4096, 4096)
  scene.add(sun)

  rebuild()

  ro = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = el
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); invalidate()
  })
  ro.observe(el)
  const clock = new THREE.Clock()
  let wasPulsing = false
  const loop = () => {
    raf = requestAnimationFrame(loop)
    const k = 1 - Math.exp(-clock.getDelta() * 4) // frame-rate independent easing
    if (fly) {
      camera.position.lerp(fly.pos, k); controls.target.lerp(fly.target, k)
      if (camera.position.distanceTo(fly.pos) < 0.02) fly = null
      needsRender = true
    }
    if (controls.update()) needsRender = true
    if (built) { // keep the view over the plane while panning
      const t = controls.target, L = built.length / 2 + 4
      const dx = THREE.MathUtils.clamp(t.x, -6, 6) - t.x, dz = THREE.MathUtils.clamp(t.z, -L, L) - t.z
      if (dx || dz) { t.x += dx; t.z += dz; camera.position.x += dx; camera.position.z += dz; needsRender = true }
    }
    const pulsing = selEntries.length > 0 && performance.now() < pulseUntil
    if (!needsRender && !pulsing && !wasPulsing) return // nothing changed: skip the frame (saves battery)
    if (built) {
      const ms = rowMarks.value
      if (ms.length) { // slider follows the view
        const t = controls.target
        let i = 0; while (i < ms.length - 1 && Math.abs(ms[i + 1].z - t.z) < Math.abs(ms[i].z - t.z)) i++
        if (i !== rowIdx.value) rowIdx.value = i
      }
      const o = THREE.MathUtils.clamp((controls.getPolarAngle() - 0.75) / 0.35, 0, 1) // bins fade when looking straight down
      for (const m of built.fadeMats) { m.opacity = o; m.depthWrite = o > 0.95; m.visible = o > 0.02 }
    }
    if (selEntries.length) { // selected seats breathe, then settle
      const p = pulsing ? 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.5) : 0.5
      for (const e of selEntries) e.mat.emissive.copy(ringMat.color).multiplyScalar(0.15 + 0.25 * p)
      ringMat.opacity = 0.45 + 0.45 * p
    }
    wasPulsing = pulsing
    renderer.render(scene, camera)
    needsRender = false
  }
  loop()
})

onBeforeUnmount(() => {
  clearTimeout(noticeTimer)
  if (!renderer) return
  renderer?.domElement.removeEventListener('wheel', onWheel)
  cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); disposeCabin(); fabricTex.dispose(); ringGeo.dispose(); ringMat?.dispose(); renderer.dispose()
})

watch(() => props.seats, onSeatsChange, { deep: true })
watch(() => [props.rows, props.layout, props.exitRows, props.firstRows, props.firstLayout, props.businessRows, props.businessLayout, props.premiumRows, props.skipRows, props.currency], rebuild, { deep: true })
watch(() => [props.modelValue, props.assignments, props.occupied, props.blocked, props.colors, props.highlight, filter.value, labelMode.value], paint, { deep: true })
watch(() => [props.occupied, props.blocked], checkConflicts, { deep: true })
watch(() => props.background, (bg) => { if (scene) { scene.background.set(bg); scene.fog.color.set(bg); invalidate() } })
watch(() => [props.facilities, props.labels], rebuild, { deep: true })
watch(() => props.seatLabels, (v) => (labelMode.value = v))
watch(() => props.passengers?.length, (n) => { if (active.value >= (n || 0)) active.value = 0 })

const getStats = () => ({ drawCalls: renderer?.info.render.calls ?? 0, triangles: renderer?.info.render.triangles ?? 0, seats: records.value.length })
defineExpose({ focusSeat, setView, viewFromSeat, selectTogether, clear, getStats })
</script>

<style scoped>
.vs3d { --vs-panel: rgba(15,23,42,.8); --vs-fg: #e2e8f0; --vs-muted: #94a3b8; --vs-line: rgba(148,163,184,.28); --vs-chip: rgba(148,163,184,.15); }
.vs3d-light { --vs-panel: rgba(255,255,255,.88); --vs-fg: #0f172a; --vs-muted: #475569; --vs-line: rgba(15,23,42,.14); --vs-chip: rgba(15,23,42,.07); }
.vs3d-light .vs3d-tip { box-shadow: 0 10px 30px rgba(15,23,42,.18); }
.vs3d-light .vs3d-av { background: #cbd5e1; color: #0f172a; }
.vs3d-light .vs3d-tip-price, .vs3d-light .vs3d-tip-owner { color: #15803d; }
.vs3d { container-type: inline-size; position: relative; width: 100%; height: 520px; cursor: grab; user-select: none; overflow: hidden; font: 13px system-ui, sans-serif; color: var(--vs-fg); outline: none; }
.vs3d:focus-visible { box-shadow: inset 0 0 0 2px #60a5fa; }
.vs3d :deep(canvas) { display: block; }
.vs3d-bar { position: absolute; top: 10px; display: flex; flex-direction: column; gap: 6px; z-index: 2; max-width: 60%; }
.vs3d-tl { left: 10px; background: var(--vs-panel); border: 1px solid var(--vs-line); border-radius: 14px; padding: 6px; backdrop-filter: blur(8px); }
.vs3d-tl .vs3d-chip { background: transparent; border-color: transparent; }
.vs3d-tl .vs3d-chip:hover { background: var(--vs-chip); }
.vs3d-tl .vs3d-chip.on { background: #2563eb; color: #fff; }
.vs3d-tl .vs3d-cta { background: #16a34a; color: #fff; }
.vs3d-sep { width: 1px; align-self: stretch; background: var(--vs-line); margin: 2px 2px; }
.vs3d-pax { display: inline-flex; align-items: center; gap: 6px; padding-left: 4px !important; }
.vs3d-av { font-style: normal; font-size: 10px; font-weight: 700; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: #334155; color: #fff; }
.vs3d-pax.on .vs3d-av { background: #fff; color: #2563eb; }
.vs3d-tr { right: 10px; align-items: flex-end; }
.vs3d-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.vs3d-chip { font: inherit; color: var(--vs-fg); background: var(--vs-panel); border: 1px solid var(--vs-line); padding: 5px 10px; border-radius: 999px; cursor: pointer; backdrop-filter: blur(6px); }
.vs3d-chip:hover { border-color: #94a3b8; }
.vs3d-chip.on { background: #2563eb; border-color: #60a5fa; color: #fff; }
.vs3d-cta { background: #16a34a; border-color: #4ade80; color: #fff; }
.vs3d-notice { background: #7f1d1d; color: #fee2e2; padding: 6px 10px; border-radius: 8px; }
.vs3d-muted { color: var(--vs-muted); }
.vs3d-summary { background: var(--vs-panel); border: 1px solid var(--vs-line); border-radius: 12px; padding: 8px 12px; min-width: 200px; backdrop-filter: blur(6px); }
.vs3d-line { display: grid; grid-template-columns: 1fr auto auto auto; gap: 10px; padding: 3px 0; align-items: center; }
.vs3d-total { border-top: 1px solid var(--vs-line); margin-top: 4px; padding-top: 6px; grid-template-columns: 1fr auto; }
.vs3d-x { font: inherit; width: 18px; height: 18px; line-height: 1; padding: 0; border: 0; border-radius: 50%; background: var(--vs-chip); color: var(--vs-fg); cursor: pointer; font-size: 11px; }
.vs3d-x:hover { background: #2563eb; color: #fff; }
.vs3d-del:hover { background: #dc2626; }
.vs3d-acts { display: inline-flex; gap: 4px; }
.vs3d-continue { font: 600 13px system-ui, sans-serif; width: 100%; margin-top: 8px; padding: 8px; border: 0; border-radius: 9px; background: #22c55e; color: #052e16; cursor: pointer; }
.vs3d-continue:hover { background: #4ade80; }
.vs3d-tip { position: absolute; z-index: 3; pointer-events: none; background: var(--vs-panel); color: var(--vs-fg); padding: 10px 12px; border-radius: 12px; min-width: 190px; max-width: 260px; border-top: 4px solid var(--c); box-shadow: 0 10px 30px rgba(0,0,0,.4); }
.vs3d-tip-head { display: flex; justify-content: space-between; align-items: baseline; gap: 14px; }
.vs3d-tip-id { font-size: 20px; }
.vs3d-tip-price { font-size: 17px; color: #4ade80; }
.vs3d-tip-owner { margin-top: 6px; color: #4ade80; font-weight: 600; }
.vs3d-tip-act { margin-top: 6px; font-size: 11px; color: var(--vs-muted); }
.vs3d-feats { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--vs-line); color: var(--vs-fg); font-size: 12px; }
.vs3d-na { color: #fca5a5; }
.vs3d-legend { position: absolute; left: 12px; bottom: 12px; max-width: calc(100% - 90px); display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; background: var(--vs-panel); padding: 6px 10px; border-radius: 8px; z-index: 2; }
.vs3d-rows { position: absolute; right: 12px; bottom: 12px; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; background: var(--vs-panel); padding: 8px 6px; border-radius: 10px; }
.vs3d-rows input { writing-mode: vertical-lr; appearance: none; -webkit-appearance: none; height: 220px; width: 8px; margin: 4px 0; border-radius: 4px; cursor: ns-resize; }
.vs3d-rows input::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 18px; border-radius: 50%; background: #fff; border: 3px solid #0f172a; box-shadow: 0 0 0 2px #fff, 0 2px 6px rgba(0,0,0,.5); }
.vs3d-rows input::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 3px solid #0f172a; }
.vs3d-hint { color: var(--vs-muted); }
.vs3d-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; outline: 1px solid rgba(148,163,184,.4); }
.vs3d-sr { position: absolute !important; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
/* 2D fallback map */
.vs3d-flat { cursor: default; min-height: 320px; padding: 110px 12px 56px; display: flex; flex-direction: column; }
.vs3d-flat .vs3d-list { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 4px; align-items: center; overflow: auto; }
.vs3d-lrow { display: flex; gap: 4px; align-items: center; width: 100%; max-width: 360px; }
.vs3d-rn { width: 22px; text-align: right; color: #facc15; font-size: 11px; }
.vs3d-gap { width: 18px; }
.vs3d-seat { width: 32px; height: 30px; border: 0; border-radius: 6px 6px 3px 3px; color: #fff; font: 600 11px system-ui; cursor: pointer; }
.vs3d-seat:disabled { cursor: not-allowed; opacity: .8; }
.vs3d-seat[aria-pressed='true'] { box-shadow: 0 0 0 2px #fff; }
.vs3d-state { position: absolute; inset: 0; display: grid; place-items: center; z-index: 1; color: var(--vs-fg); font-size: 15px; pointer-events: none; }
.vs3d-state > span { background: var(--vs-panel); border: 1px solid var(--vs-line); padding: 12px 18px; border-radius: 12px; backdrop-filter: blur(6px); }
.vs3d-spin { display: inline-block; width: 18px; height: 18px; margin-right: 10px; vertical-align: -4px; border: 2px solid var(--vs-line); border-top-color: #3b82f6; border-radius: 50%; animation: vs3d-spin .8s linear infinite; }
@keyframes vs3d-spin { to { transform: rotate(360deg); } }
.vs3d-back { position: absolute; left: 50%; bottom: 56px; transform: translateX(-50%); z-index: 2; background: #2563eb !important; color: #fff !important; border-color: #60a5fa !important; }
/* Phones / narrow containers: one scrolling chip row on top, summary as a bottom sheet, tooltip pinned under the bar */
@container (max-width: 640px) {
  .vs3d-tl { right: 8px; left: 8px; max-width: none; }
  .vs3d-tl .vs3d-row { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
  .vs3d-tl .vs3d-row::-webkit-scrollbar { display: none; }
  .vs3d-chip { white-space: nowrap; font-size: 12px; padding: 4px 9px; }
  .vs3d-tr { top: auto; bottom: 8px; left: 8px; right: 8px; max-width: none; align-items: stretch; }
  .vs3d-tr .vs3d-row { justify-content: center; }
  .vs3d-summary { min-width: 0; }
  .vs3d-legend { display: none; }
  .vs3d-rows { top: 64px; bottom: auto; right: 8px; padding: 6px 4px; }
  .vs3d-rows input { height: 130px; }
  .vs3d-tip { left: 8px !important; right: 56px; top: 60px !important; max-width: none; }
  .vs3d-back { bottom: auto; top: 60px; }
  .vs3d-flat { padding-top: 70px; }
}
</style>
