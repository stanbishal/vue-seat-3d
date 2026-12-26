// Run: npm test
import assert from 'node:assert/strict'
import { generateSeats, normalizeSeats, layoutSeats, findTogether } from '../src/seats.js'
import { fromDuffel } from '../src/duffel.js'

const lay = (list, layout = [3, 3]) => layoutSeats({ ...normalizeSeats(list), layout })

// Business 2-2 in a 3-3 cabin uses A C D F; first 1-1 uses A F; skipRows jumps 12 -> 14
const gen = generateSeats({ rows: 14, layout: [3, 3], firstRows: [1], businessRows: [2], skipRows: [13] })
assert.deepEqual(gen.filter((s) => s.id.startsWith('1') && s.id.length === 2).map((s) => s.id), ['1A', '1F'])
assert.deepEqual(gen.filter((s) => /^2[A-Z]$/.test(s.id)).map((s) => s.id), ['2A', '2C', '2D', '2F'])
assert.ok(!gen.some((s) => s.id.startsWith('13')) && gen.some((s) => s.id === '15A'))

// Window/aisle flags and missing seat leaves a gap (x stays on grid)
const r = lay([{ id: '9A' }, { id: '9C' }, { id: '9D' }, { id: '9F' }])
assert.equal(r.find((s) => s.id === '9A').isWindow, true)
assert.equal(r.find((s) => s.id === '9C').isAisle, true)
assert.equal(r.find((s) => s.id === '9C').x - r.find((s) => s.id === '9A').x, 1.0) // B missing -> gap

// Together: cheapest adjacent run, never across the aisle
const t = lay([
  { id: '10A', price: 20 }, { id: '10B', price: 0 }, { id: '10C', price: 12 }, { id: '10D', price: 12 },
  { id: '11A', price: 15 }, { id: '11B', price: 0, available: false }, { id: '11C', price: 12 },
])
const free = (s) => s.available !== false
assert.deepEqual(findTogether(t, 2, free), ['10B', '10C'])
assert.equal(findTogether(t, 4, free), null) // 10A-10D crosses the aisle

// Duffel adapter
const duffel = { data: [{ cabins: [{ cabin_class: 'economy', rows: [
  { sections: [{ elements: [{ type: 'seat', designator: '12A', available_services: [{ id: 'ase_1', passenger_id: 'p1', total_amount: '15.00', total_currency: 'GBP' }], disclosures: ['Extra legroom'] }, { type: 'seat', designator: '12B', available_services: [] }] },
                { elements: [{ type: 'seat', designator: '12C', available_services: [] }, { type: 'seat', designator: '12D', available_services: [] }] }] },
  { sections: [{ elements: [{ type: 'exit_row' }] }, { elements: [{ type: 'lavatory' }] }] },
  { sections: [{ elements: [{ type: 'seat', designator: '14A', available_services: [] }] }] },
] }] }] }
const d = fromDuffel(duffel)
assert.deepEqual(d.layout, [2, 2])
assert.deepEqual(d.seats.find((s) => s.id === '12A'), { id: '12A', cabin: 'economy', exit: false, available: true, price: 15, currency: 'GBP', features: ['extra_legroom'], notes: ['Extra legroom'], name: undefined, services: { p1: 'ase_1' } })
assert.equal(d.seats.find((s) => s.id === '12B').available, false)
assert.equal(d.seats.find((s) => s.id === '14A').exit, true) // exit markers in their own row -> next seat row

console.log('seats tests passed')
