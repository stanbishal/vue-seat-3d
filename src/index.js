import SeatMap3D from './SeatMap3D.vue'
export { SeatMap3D }
export { fromDuffel } from './duffel.js'
export { findTogether, FEATURES } from './seats.js'
export default { install: (app) => app.component('SeatMap3D', SeatMap3D) }
