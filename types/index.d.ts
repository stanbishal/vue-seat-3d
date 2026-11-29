import type { DefineComponent, Plugin } from 'vue'

export type Cabin = 'economy' | 'premium' | 'premium_economy' | 'business' | 'first'
export type Feature = 'extra_legroom' | 'power' | 'usb' | 'wifi' | 'bassinet' | 'near_toilet' | 'restricted_recline' | 'no_window' | (string & {})

/** One seat as you pass it in (e.g. mapped from your API). */
export interface SeatInput {
  /** Row number + letter, e.g. "12A" */
  id: string
  cabin?: Cabin
  price?: number
  currency?: string
  /** false = taken */
  available?: boolean
  /** true or a reason ("Crew rest"): shown dark, can't be picked */
  blocked?: boolean | string
  /** Marks this seat's row as an exit row */
  exit?: boolean
  features?: Feature[]
  [extra: string]: unknown
}

/** A seat as the component hands it back (input + computed fields). */
export interface Seat extends SeatInput {
  row: number
  letter: string
  cabin: 'economy' | 'premium' | 'business' | 'first'
  label: string
  priceText: string
  isWindow: boolean
  isAisle: boolean
  exitRow: boolean
}

export interface Passenger { id: string; name: string; [extra: string]: unknown }

export interface SeatMap3DProps {
  seats?: SeatInput[] | null
  layout?: number[]
  currency?: string
  occupied?: string[]
  blocked?: string[] | Record<string, string>
  exitRows?: number[]
  skipRows?: number[]
  rows?: number
  firstRows?: number[]
  firstLayout?: number[]
  businessRows?: number[]
  businessLayout?: number[]
  premiumRows?: number[]
  modelValue?: string[]
  maxSelect?: number
  passengers?: Passenger[] | null
  assignments?: Record<string, string>
  highlight?: ((seat: Seat) => boolean) | string[] | null
  filters?: boolean
  showSummary?: boolean
  /** Summary panel button text; clicking emits `continue` with the summary. */
  continueLabel?: string
  /** What seats show on their tag: seat number or price. Users can also toggle with the "$ Prices" chip. */
  seatLabels?: 'id' | 'price'
  onContinue?: (summary: { lines: { who: string; id: string; price: number; priceText: string }[]; total: number; currency: string; totalText: string }) => void
  /** Translate any UI text; unspecified keys fall back to English. */
  labels?: Partial<SeatMap3DLabels>
  /** Overlay panels. `auto` picks light/dark from `background`. */
  theme?: 'auto' | 'dark' | 'light'
  /** Show a loading state (e.g. while fetching seats). Selections are kept. */
  loading?: boolean
  /** Draw galleys and toilets at the front and back. */
  facilities?: boolean
  views?: boolean
  view?: 'top' | 'cabin' | 'outside'
  focusOnSelect?: boolean
  quality?: 'auto' | 'high' | 'low'
  background?: string
  colors?: Partial<Record<'available' | 'premium' | 'business' | 'first' | 'selected' | 'occupied' | 'blocked' | 'hover', string>>
}

export interface SeatMap3DLabels {
  together: string; prices: string; pricesTitle: string; pickingFor: string
  window: string; aisle: string; middle: string; exitRow: string; legroom: string; free: string
  first: string; business: string; premium: string; economy: string
  available: string; selected: string; taken: string; blocked: string; notAvailable: string
  top: string; cabin: string; outside: string; row: string; jumpRow: string
  total: string; continue: string; remove: string; seeView: string; backToMap: string
  noneSelected: string; pickMore: (n: number) => string; clickSelect: string; clickRemove: string
  loading: string; empty: string; hint: string; ariaMap: string; removed: string; for: string
  noTogether: (n: number) => string; noLonger: (ids: string[]) => string
}

export interface SeatMap3DExposed {
  focusSeat(id: string): void
  /** Camera at eye height in the seat, looking out of the window or forward. */
  viewFromSeat(id: string): void
  /** Last frame's draw calls and triangles (performance check). */
  getStats(): { drawCalls: number; triangles: number; seats: number }
  setView(view: 'top' | 'cabin' | 'outside'): void
  selectTogether(): void
  clear(): void
}

export declare const SeatMap3D: DefineComponent<SeatMap3DProps>

export declare function fromDuffel(
  input: unknown,
  options?: { segment?: number; passengerId?: string },
): { seats: (SeatInput & { services: Record<string, string>; notes: string[] })[]; layout: number[] }

export declare function findTogether(seats: Seat[], n: number, isFree: (s: Seat) => boolean, options?: { cabin?: string }): string[] | null
export declare const FEATURES: Record<string, [icon: string, name: string]>

declare const plugin: Plugin
export default plugin
