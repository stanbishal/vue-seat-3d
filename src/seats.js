// Pure seat-map logic (no three.js) so it can be tested and reused for the 2D fallback.

export const LETTERS = 'ABCDEFGHJK' // airlines skip I
export const PITCH = 0.85, SEAT_W = 0.5, AISLE = 0.6
export const PITCH_OF = { first: 2.0, business: 1.4, economy: PITCH }
export const CABIN_ALIAS = { premium_economy: 'premium', premiumEconomy: 'premium' }
const CABIN_NAME = { first: 'First', business: 'Business', premium: 'Premium' }

export const FEATURES = {
  extra_legroom: ['🦵', 'Extra legroom'],
  power: ['🔌', 'Power outlet'],
  usb: ['🔋', 'USB charging'],
  wifi: ['📶', 'Wi-Fi'],
  bassinet: ['👶', 'Bassinet'],
  near_toilet: ['🚻', 'Near toilet'],
  restricted_recline: ['↩️', 'Limited recline'],
  no_window: ['🚫', 'No window'],
}
export const featureIcon = (f) => FEATURES[f]?.[0] ?? '•'
export const featureName = (f) => FEATURES[f]?.[1] ?? String(f).replace(/_/g, ' ')

export function priceText(seat, fallbackCurrency = 'USD') {
  if (seat.price == null || seat.price === '') return ''
  if (+seat.price === 0) return 'Free'
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: seat.currency || fallbackCurrency }).format(seat.price)
}

// Sample cabin from simple props (used when no `seats` list is given).
export function generateSeats({ rows, layout, skipRows = [], firstRows = [], firstLayout = [1, 1], businessRows = [], businessLayout = [2, 2], premiumRows = [] }) {
  const out = []
  for (let i = 0, row = 0; i < rows; i++) {
    do row++; while (skipRows.includes(row))
    let tier = firstRows.includes(row) ? 'first' : businessRows.includes(row) ? 'business' : 'economy'
    let lay = tier === 'first' ? firstLayout : tier === 'business' ? businessLayout : layout
    if (lay.length !== layout.length) { tier = 'economy'; lay = layout } // layout mismatch -> plain economy row
    let l0 = 0
    layout.forEach((n, bi) => {
      const m = lay[bi]
      // spread fewer seats over the block's letters like real cabins (2-2 = A C D F, 1-1 = A F)
      for (let k = 0; k < m; k++) {
        const li = l0 + (m > 1 ? Math.round((k * (n - 1)) / (m - 1)) : bi === 0 ? 0 : bi === layout.length - 1 ? n - 1 : Math.floor(n / 2))
        out.push({ id: row + LETTERS[li], cabin: tier === 'economy' && premiumRows.includes(row) ? 'premium' : tier })
      }
      l0 += n
    })
  }
  return out
}

// Group a raw seat list by row. Ids must look like "12A".
export function normalizeSeats(list, skipRows = []) {
  const byRow = new Map()
  for (const raw of list) {
    const m = /^(\d+)([A-Z])$/.exec(String(raw.id ?? '').trim().toUpperCase())
    if (!m || skipRows.includes(+m[1])) continue // ponytail: only "12A"-style ids; add a parser here if your API differs
    const seat = { ...raw, id: m[0], row: +m[1], letter: m[2], cabin: CABIN_ALIAS[raw.cabin] ?? raw.cabin ?? 'economy' }
    if (!byRow.has(seat.row)) byRow.set(seat.row, [])
    byRow.get(seat.row).push(seat)
  }
  return { byRow, rowList: [...byRow.keys()].sort((a, b) => a - b) }
}

// Position every seat. Economy seats sit on the fixed letter grid (a missing seat leaves a gap);
// first/business seats spread evenly across their block. Output is ordered by row, then left to right.
export function layoutSeats({ byRow, rowList, layout, exitRows = [] }) {
  const total = layout.reduce((a, b) => a + b, 0)
  const width = total * SEAT_W + (layout.length - 1) * AISLE
  const last = layout.length - 1
  const out = []
  for (const r of rowList) {
    const list = byRow.get(r)
    const c = list[0]?.cabin
    const tier = c === 'first' || c === 'business' ? c : 'economy'
    const eco = tier === 'economy'
    const exitRow = exitRows.includes(r) || list.some((s) => s.exit)
    let x0 = -width / 2, l0 = 0
    layout.forEach((n, bi) => {
      const inBlock = list.map((s) => ({ s, li: LETTERS.indexOf(s.letter) }))
        .filter(({ li }) => li >= l0 && li < l0 + n).sort((a, b) => a.li - b.li)
      const m = inBlock.length
      inBlock.forEach(({ s, li }, i) => {
        const w = eco ? SEAT_W : (n * SEAT_W) / m
        const isWindow = li === 0 || li === total - 1
        const isAisle = eco ? (li === l0 && bi > 0) || (li === l0 + n - 1 && bi < last) : (i === 0 && bi > 0) || (i === m - 1 && bi < last)
        out.push({
          ...s, tier, exitRow, li, bi, i, w, isWindow, isAisle,
          x: eco ? x0 + (li - l0 + 0.5) * SEAT_W : x0 + (i + 0.5) * w,
          label: [CABIN_NAME[s.cabin], exitRow && 'Exit row', isWindow ? 'Window' : isAisle ? 'Aisle' : 'Middle'].filter(Boolean).join(' · '),
        })
      })
      x0 += n * SEAT_W + AISLE; l0 += n
    })
  }
  return out
}

// Cheapest run of `n` side-by-side free seats (same row, same block, no aisle in between).
export function findTogether(records, n, isFree, { cabin } = {}) {
  const groups = new Map()
  for (const s of records) {
    if (!isFree(s) || (cabin && s.cabin !== cabin)) continue
    const k = `${s.row}|${s.bi}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(s)
  }
  let best = null
  for (const g of groups.values()) {
    g.sort((a, b) => a.li - b.li)
    for (let i = 0; i + n <= g.length; i++) {
      const win = g.slice(i, i + n)
      const eco = win[0].tier === 'economy'
      if (!win.every((s, k) => k === 0 || (eco ? s.li - win[k - 1].li === 1 : s.i - win[k - 1].i === 1))) continue
      const cost = win.reduce((a, s) => a + (+s.price || 0), 0)
      if (!best || cost < best.cost || (cost === best.cost && win[0].row < best.row)) best = { cost, row: win[0].row, ids: win.map((s) => s.id) }
    }
  }
  return best?.ids ?? null
}
