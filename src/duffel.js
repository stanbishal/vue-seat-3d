// Convert a Duffel seat map (GET /air/seat_maps?offer_id=...) into { seats, layout } for <SeatMap3D>.
//
//   const res = await fetch(...)            // your backend proxies Duffel; never call it from the browser with your token
//   const { seats, layout } = fromDuffel(res.data, { passengerId })
//
// Accepts the `data` array (one seat map per flight segment), a single seat map, or the whole response.
// Each seat keeps `services` ({ [passenger_id]: service_id }) so you can add the chosen seat to the order.
export function fromDuffel(input, { segment = 0, passengerId } = {}) {
  const maps = Array.isArray(input) ? input : input?.data ? [].concat(input.data) : [input]
  const map = maps[segment]
  if (!map?.cabins) return { seats: [], layout: [3, 3] }

  const seats = []
  let layout = null, widest = 0
  for (const cabin of map.cabins) {
    let exitAhead = false
    for (const row of cabin.rows ?? []) {
      const els = (row.sections ?? []).flatMap((s) => s.elements ?? [])
      const seatEls = els.filter((e) => e.type === 'seat')
      // Exit markers often sit in a row of their own (no seats) just before the exit row:
      // carry them to the next row that has seats, the row behind the door.
      if (!seatEls.length) {
        exitAhead ||= els.some((e) => e.type === 'exit_row')
        continue
      }
      // Layout = section sizes of the widest row made only of seats (that's the economy grid).
      const sizes = (row.sections ?? []).map((s) => (s.elements ?? []).length)
      const tot = sizes.reduce((a, b) => a + b, 0)
      if (seatEls.length === tot && tot > widest) { widest = tot; layout = sizes }

      const exit = exitAhead || els.some((e) => e.type === 'exit_row')
      exitAhead = false
      const bassinet = els.some((e) => e.type === 'bassinet')
      for (const e of seatEls) {
        const all = e.available_services ?? []
        const mine = passengerId ? all.filter((s) => s.passenger_id === passengerId) : all
        const cheapest = mine.reduce((a, s) => (!a || +s.total_amount < +a.total_amount ? s : a), null)
        const notes = e.disclosures ?? []
        const features = []
        if (bassinet) features.push('bassinet')
        if (notes.some((d) => /legroom/i.test(d))) features.push('extra_legroom')
        if (notes.some((d) => /recline/i.test(d))) features.push('restricted_recline')
        seats.push({
          id: e.designator,
          cabin: cabin.cabin_class,
          exit,
          available: mine.length > 0,
          price: cheapest ? +cheapest.total_amount : undefined,
          currency: cheapest?.total_currency,
          features,
          notes,
          name: e.name,
          services: Object.fromEntries(all.map((s) => [s.passenger_id, s.id])),
        })
      }
    }
  }
  return { seats, layout: layout ?? [3, 3] }
}
