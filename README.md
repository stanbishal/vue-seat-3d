# vue-seat-3d

[![npm](https://img.shields.io/npm/v/vue-seat-3d)](https://www.npmjs.com/package/vue-seat-3d)
[![CI](https://github.com/stanbishal/vue-seat-3d/actions/workflows/ci.yml/badge.svg)](https://github.com/stanbishal/vue-seat-3d/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/vue-seat-3d)](LICENSE)

**[Live demo →](https://stanbishal.github.io/vue-seat-3d/)**

[![vue-seat-3d demo](https://raw.githubusercontent.com/stanbishal/vue-seat-3d/main/docs/demo.png)](https://stanbishal.github.io/vue-seat-3d/)

Realistic 3D aircraft seat selector for Vue 3 (three.js). First / business / premium / economy cabins, prices,
per-passenger assignment, "seat us together", live availability, keyboard + screen-reader support and a 2D fallback.

Works with seat data from any API, and has a ready-made adapter for **[Duffel](https://duffel.com) seat maps** — see [Using Duffel](#using-duffel).

```bash
npm i vue-seat-3d three
```

## Quick start

```vue
<script setup>
import { ref, onMounted } from 'vue'
import { SeatMap3D } from 'vue-seat-3d'
import 'vue-seat-3d/style.css'

const seats = ref([])                            // see "Seat data"
const loading = ref(true)
onMounted(async () => {
  seats.value = await api.getSeats()
  loading.value = false
})
const passengers = [{ id: 'p1', name: 'Alex Kim' }, { id: 'p2', name: 'Sam Lee' }]
const assignments = ref({})                      // { p1: '12A', p2: '12B' }
</script>

<template>
  <SeatMap3D v-model:assignments="assignments" :seats="seats" :layout="[3, 3]"
             :passengers="passengers" :loading="loading" show-summary style="height: 640px" />
</template>
```

Or register globally: `app.use(VueSeat3D)` (default export) and use `<SeatMap3D>` anywhere.

## Using Duffel

Pass the response of Duffel's `GET /air/seat_maps?offer_id=…` (proxied through your backend) to `fromDuffel`:

```js
import { fromDuffel } from 'vue-seat-3d'
const res = await fetch(`/api/seat-maps?offer=${offerId}`).then((r) => r.json())   // your backend proxies Duffel
const { seats, layout } = fromDuffel(res.data, { passengerId })  // prices for that passenger
// each seat has seat.services[passengerId] -> the Duffel service id to add to the order
```

## Seat data

One array, usually mapped from your API. It drives rows, cabins, gaps (no row 13, galleys), prices and exits.

```js
[
  { id: '1A',  cabin: 'first',    price: 450, currency: 'USD', features: ['power', 'wifi'] },
  { id: '3C',  cabin: 'business', price: 180 },
  { id: '6B',  cabin: 'premium_economy', price: 55 },
  { id: '15A', cabin: 'economy',  price: 35, exit: true, features: ['extra_legroom'] },
  { id: '20B', cabin: 'economy',  price: 0, available: false },      // 0 shows "Free"
  { id: '5F',  cabin: 'business', blocked: 'Crew rest' },
]
```

| Field | |
|---|---|
| `id` | `"12A"` — row number + letter (required) |
| `cabin` | `economy` · `premium` / `premium_economy` · `business` · `first` |
| `price`, `currency` | tooltip, summary, `select` event (`currency` prop is the fallback) |
| `available` | `false` = taken |
| `blocked` | `true` or a reason — dark seat, reason in tooltip, can't be picked |
| `exit` | marks the row as an exit row (doors, signs, wings go there) |
| `features` | `extra_legroom` `power` `usb` `wifi` `bassinet` `near_toilet` `restricted_recline` `no_window` (or your own) — icons on the seat + tooltip |
| anything else | passed back to you in events |

`layout` sets the plane's seat columns per side of each aisle: `[3,3]` A320/737, `[2,3]` A220, `[3,3,3]` 787, `[3,4,3]` 777.
Economy seats sit on that grid (a missing seat leaves a gap); business/first seats spread evenly across their block.

### No API yet? Generate a sample cabin

```vue
<SeatMap3D :rows="28" :layout="[3,3]" :first-rows="[1,2]" :business-rows="[3,4,5]" :premium-rows="[6,7]"
           :exit-rows="[14,15]" :skip-rows="[13]" :occupied="['9A']" />
```

## Props

| Prop | Default | |
|---|---|---|
| `seats` | `null` | seat list (above). Updates live: price/availability changes only recolour, no rebuild |
| `layout` | `[3,3]` | seat columns per block |
| `currency` | `'USD'` | fallback currency |
| `occupied` | `[]` | extra taken ids |
| `blocked` | `[]` | `['3C']` or `{ '3C': 'Crew rest' }` |
| `exitRows` / `skipRows` | `[]` | row numbers |
| `rows`, `firstRows`, `firstLayout` (`[1,1]`), `businessRows`, `businessLayout` (`[2,2]`), `premiumRows` | | sample cabin when `seats` isn't given |
| `v-model` | `[]` | selected ids |
| `maxSelect` | `1` | without passengers; oldest pick drops past the limit |
| `passengers` | `null` | `[{ id, name }]` — turns on per-passenger picking (chips, initials on seats) |
| `v-model:assignments` | `{}` | `{ passengerId: seatId }` |
| `highlight` | `null` | `(seat) => bool` or id array; others are dimmed |
| `filters` | `true` | Window / Aisle / Legroom / Free chips |
| `showSummary` | `false` | panel with seats per passenger, × to remove, total and a Continue button |
| `continueLabel` | `labels.continue` | text of the summary button |
| `labels` | `{}` | translate any UI text, e.g. `{ together: 'Juntos', pickMore: (n) => \`Elige ${n} más\` }` — keys in `SeatMap3DLabels` (types) |
| `theme` | `'auto'` | overlay panels `dark` / `light`; `auto` follows `background` |
| `loading` | `false` | loading state while you fetch seats (selection is kept) |
| `facilities` | `true` | galleys and toilets at the front and back |
| `seatLabels` | `'id'` | `'price'` shows $15 / Free on seats instead of 12A (users can toggle with the **$ Prices** chip) |
| `views` | `true` | Top / Cabin / Outside camera buttons |
| `view` | `'top'` | starting camera |
| `focusOnSelect` | `false` | fly camera to a seat when picked |
| `quality` | `'auto'` | `low` = no shadows/AA (auto on phones & weak CPUs) |
| `background` | `'#0b1220'` | scene background |
| `colors` | | override `available first business premium selected occupied blocked hover` |

## Events

| Event | Payload |
|---|---|
| `update:modelValue` | `string[]` selected ids |
| `update:assignments` | `{ passengerId: seatId }` |
| `select` | seat object (`id row letter cabin price currency priceText label isWindow isAisle features …`) + `selected`, `passenger` |
| `continue` | summary `{ lines, total, currency, totalText }` — the summary panel's Continue button |
| `conflict` | `string[]` — selected seats that became taken/blocked via live data (already removed from the selection) |

## Slots

- `#loading`, `#empty` — replace the loading / no-seats message

```vue
<SeatMap3D ...>
  <template #tooltip="{ seat, status, price }">{{ seat.id }} — {{ status || price }}</template>
  <template #summary="{ lines, total, totalText, currency }">…your checkout box…</template>
</SeatMap3D>
```

## Methods (template ref)

```js
map.value.focusSeat('12A')     // fly to a seat
map.value.setView('cabin')     // 'top' | 'cabin' | 'outside'
map.value.viewFromSeat('12A')  // sit in the seat (also: double-click a seat, or 👁 in the summary)
map.value.getStats()           // { drawCalls, triangles, seats } of the last frame
map.value.selectTogether()     // cheapest side-by-side seats for all passengers
map.value.clear()
```

## Accessibility & devices

- Map-style controls: **scroll / two-finger swipe** or **drag** moves along the cabin, **pinch / ctrl+scroll** zooms, **right-drag / two fingers** rotate. A **row slider** on the right jumps to any row. Each seat has an invisible hit box covering its whole footprint, so clicks don't miss.
- Focus the map, then **arrow keys** move between seats, **Enter/Space** selects; changes are announced to screen readers.
- A hidden list of seat buttons mirrors the map for screen readers.
- Tap to select on touch screens (tooltip shows on tap).
- No WebGL → the same list renders as a visible 2D seat map automatically.

## Develop

```bash
npm run dev         # demo with controls (aircraft presets, cabins, passengers, live updates)
npm test            # seat logic + Duffel adapter
npm run build       # library -> dist/
npm run build:demo  # static demo site -> dist-demo/
```

## Performance

- Renders only when something changes (camera move, hover, data update, the short selection pulse) — idle maps use no GPU.
- Static parts (frames, armrests, bins, lamps, windows, galleys) are merged into one mesh per material; each seat is one coloured mesh plus its number tag. A 777 with 418 seats draws in roughly 70 draw calls in the default view.
- `quality="low"` (auto on phones / ≤4 cores) drops shadows and antialiasing.

TypeScript types ship in `types/index.d.ts`.
