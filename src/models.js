// three.js models: seats, cabin interior and aircraft exterior.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PITCH, PITCH_OF, SEAT_W, AISLE, featureIcon } from './seats.js'

// Small procedural textures (no image assets to ship)
export function patternTex(base, dot, size, step) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size
  const x = cv.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, size, size)
  x.fillStyle = dot
  for (let i = 0; i < size; i += step) for (let j = 0; j < size; j += step) {
    x.globalAlpha = 0.25 + Math.random() * 0.35; x.fillRect(i + ((j / step) % 2) * step / 2, j, step / 3, step / 3)
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t
}

function drawText(cv, text, { fg = '#fff', bg = null }) {
  const x = cv.getContext('2d')
  x.clearRect(0, 0, cv.width, cv.height)
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, cv.width, cv.height) }
  x.fillStyle = fg; x.font = `bold ${cv.height * 0.7}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cv.width / 2, cv.height / 2 + 2)
}

export function textMesh(text, w, h, { fg = '#fff', bg = null, flat = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * h / w)
  drawText(cv, text, { fg, bg })
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: !bg, depthWrite: !!bg, toneMapped: false }))
  m.userData.text = { cv, fg, bg }
  if (flat) m.rotation.x = -Math.PI / 2 // lie on floor, text top toward the nose
  return m
}

export function setText(mesh, text) {
  const { cv, fg, bg } = mesh.userData.text
  drawText(cv, text, { fg, bg }); mesh.material.map.needsUpdate = true
}

// ---------- draw-call reduction ----------
const plain = (g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); n.clearGroups(); return n }
const matKey = (m) => [m.type, m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.map?.uuid, m.side, m.transparent].join('|')

// Merge `meshes` (already in `space`'s coordinates via their matrices) into one mesh per material.
function mergeByMaterial(meshes, toLocal) {
  const buckets = new Map(), out = []
  for (const m of meshes) {
    const k = matKey(m.material)
    if (!buckets.has(k)) buckets.set(k, { mat: m.material, geos: [], cast: false, recv: false })
    const b = buckets.get(k)
    b.geos.push(plain(m.geometry).applyMatrix4(toLocal(m)))
    b.cast ||= m.castShadow; b.recv ||= m.receiveShadow
    if (m.material !== b.mat) m.material.dispose()
    m.geometry.dispose(); m.removeFromParent()
  }
  for (const b of buckets.values()) {
    const geo = mergeGeometries(b.geos)
    for (const g of b.geos) if (g !== geo) g.dispose()
    if (!geo) continue
    const mesh = new THREE.Mesh(geo, b.mat); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; out.push(mesh)
  }
  return out
}

function boxer(g) {
  return (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx
    m.castShadow = m.receiveShadow = true; g.add(m); return m
  }
}

export function buildSeat(fabric) {
  const g = new THREE.Group(), box = boxer(g)
  const frame = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.3 })
  const plastic = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6 })
  box(new RoundedBoxGeometry(0.44, 0.1, 0.46, 3, 0.04), fabric, 0, 0.42, 0)            // cushion
  box(new RoundedBoxGeometry(0.44, 0.62, 0.1, 3, 0.04), fabric, 0, 0.78, 0.22, -0.18)  // backrest
  box(new RoundedBoxGeometry(0.3, 0.14, 0.06, 2, 0.03), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.9 }), 0, 1.03, 0.29, -0.18) // headrest cover
  box(new RoundedBoxGeometry(0.4, 0.5, 0.03, 2, 0.01), fabric, 0, 0.78, 0.29, -0.18) // seat-back shell, coloured by state
  for (const x of [-0.24, 0.24]) {
    box(new RoundedBoxGeometry(0.04, 0.05, 0.42, 2, 0.02), plastic, x, 0.58, 0.02)       // armrest
    box(new THREE.BoxGeometry(0.03, 0.4, 0.03), frame, x, 0.2, -0.12)                    // legs
    box(new THREE.BoxGeometry(0.03, 0.4, 0.03), frame, x, 0.2, 0.16)
  }
  return g
}

export function buildBusinessSeat(leather, w) {
  const g = new THREE.Group(), box = boxer(g)
  const sw = Math.min(w - 0.18, 0.62)
  const cream = new THREE.MeshStandardMaterial({ color: '#f5f0e6', roughness: 0.5 })
  const shellMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.35, metalness: 0.2 })
  const trim = new THREE.MeshStandardMaterial({ color: '#a8a29e', metalness: 0.7, roughness: 0.25 })
  box(new RoundedBoxGeometry(sw, 0.14, 0.62, 4, 0.06), leather, 0, 0.44, -0.02)               // cushion
  box(new RoundedBoxGeometry(sw, 0.86, 0.15, 4, 0.06), leather, 0, 0.9, 0.3, -0.22)           // backrest
  box(new RoundedBoxGeometry(sw * 0.75, 0.2, 0.09, 4, 0.04), cream, 0, 1.3, 0.38, -0.22)      // headrest
  box(new RoundedBoxGeometry(sw + 0.06, 0.98, 0.04, 3, 0.02), leather, 0, 0.88, 0.4, -0.22)   // back shell, coloured by state
  box(new RoundedBoxGeometry(sw * 0.9, 0.06, 0.32, 3, 0.03), leather, 0, 0.32, -0.44, 0.55)   // legrest
  box(new THREE.BoxGeometry(sw * 0.5, 0.36, 0.45), shellMat, 0, 0.18, 0)                       // pedestal
  for (const sx of [-1, 1]) {
    const cx = sx * (sw / 2 + 0.07)
    box(new RoundedBoxGeometry(0.12, 0.56, 0.78, 3, 0.04), shellMat, cx, 0.28, 0.04)          // side console
    box(new RoundedBoxGeometry(0.13, 0.03, 0.7, 2, 0.012), trim, cx, 0.57, 0.04)               // console trim
  }
  return g
}

// First-class suite: business seat inside a walled enclosure with screen, ottoman and side table
export function buildFirstSuite(leather, w) {
  const g = buildBusinessSeat(leather, 1), box = boxer(g)
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.4 })
  const cream = new THREE.MeshStandardMaterial({ color: '#efe8dc', roughness: 0.6 })
  const hw = w / 2 - 0.06
  for (const sx of [-1, 1]) {
    box(new RoundedBoxGeometry(0.05, 0.8, 1.75, 3, 0.02), cream, sx * hw, 0.4, -0.3)   // side walls
    box(new THREE.BoxGeometry(0.08, 0.03, 1.75), wood, sx * hw, 0.815, -0.3)             // wood cap
  }
  box(new RoundedBoxGeometry(w - 0.12, 0.8, 0.06, 3, 0.02), cream, 0, 0.4, -1.15)       // front wall
  box(new THREE.BoxGeometry(w - 0.12, 0.03, 0.09), wood, 0, 0.815, -1.15)
  box(new RoundedBoxGeometry(0.5, 0.32, 0.32, 3, 0.06), leather, 0, 0.16, -0.85)         // ottoman
  box(new RoundedBoxGeometry(0.22, 0.04, 0.42, 2, 0.015), wood, hw - 0.13, 0.62, -0.1)  // side table
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#1d4ed8', emissiveIntensity: 0.6 }))
  screen.position.set(0, 0.6, -1.115); g.add(screen)
  return g
}

// Aircraft outside the cabin: nose, upswept tail, fin, stabilisers, swept wings, engines
export function buildExterior(length, r, cy, wingZ) {
  const skin = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.35, roughness: 0.35, side: THREE.DoubleSide })
  const livery = new THREE.MeshStandardMaterial({ color: '#1e3a8a', metalness: 0.3, roughness: 0.4, side: THREE.DoubleSide })
  const dark = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.5, roughness: 0.2 })
  const g = new THREE.Group()

  // Nose: half-ellipse lathe, axis toward -Z
  const noseLen = r * 2.2
  const nosePts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; nosePts.push(new THREE.Vector2(Math.max(r * Math.cos(a), 0.001), noseLen * Math.sin(a))) }
  const nose = new THREE.Mesh(new THREE.LatheGeometry(nosePts, 64), skin)
  nose.rotation.x = -Math.PI / 2; nose.position.set(0, cy, -length / 2); g.add(nose)
  for (const sx of [-1, 0, 1]) { // cockpit windshield
    const ws = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.28, 0.08, 2, 0.03), dark)
    const a = 0.72, rad = r * Math.cos(a)
    ws.position.set(sx * 0.5, cy + rad * 0.82, -length / 2 - noseLen * Math.sin(a))
    ws.rotation.set(-0.85, sx * -0.5, 0); g.add(ws)
  }

  // Tail cone: tapers and sweeps up
  const tailLen = r * 3.2
  // Tail parts fade out in the top view (they'd cover the rear rows)
  const tailMat = skin.clone(); tailMat.transparent = true
  const finMat = livery.clone(); finMat.transparent = true
  g.userData.fadeMats = [tailMat, finMat]
  const tailGeo = new THREE.CylinderGeometry(0.15, r, tailLen, 64, 24, false)
  tailGeo.translate(0, tailLen / 2, 0)
  const pos = tailGeo.attributes.position
  for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) / tailLen; pos.setZ(i, pos.getZ(i) - r * 0.65 * t * t) }
  tailGeo.computeVertexNormals()
  const tail = new THREE.Mesh(tailGeo, tailMat)
  tail.rotation.x = Math.PI / 2; tail.position.set(0, cy, length / 2); g.add(tail)

  // Flat wing-like surface from a swept trapezoid
  const surface = (span, root, tip, sweep, thick, mat) => {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(span, sweep); sh.lineTo(span, sweep + tip); sh.lineTo(0, root); sh.closePath()
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick / 2, bevelSize: thick / 2, bevelSegments: 2 }), mat)
    m.castShadow = true; return m
  }

  const fin = surface(r * 1.9, tailLen * 0.6, tailLen * 0.22, tailLen * 0.42, 0.08, finMat)
  fin.rotation.set(0, -Math.PI / 2, Math.PI / 2) // span -> up, chord -> +Z
  fin.position.set(0.04, cy + r * 0.55, length / 2 + tailLen * 0.32); g.add(fin)

  for (const side of [-1, 1]) {
    const hs = new THREE.Group(); hs.scale.x = side // horizontal stabiliser
    const st = surface(r * 2.2, tailLen * 0.32, tailLen * 0.12, tailLen * 0.2, 0.06, tailMat)
    st.rotation.x = Math.PI / 2; hs.add(st)
    hs.position.set(0, cy + r * 0.45, length / 2 + tailLen * 0.58); hs.rotation.z = side * 0.1; g.add(hs)

    const wing = new THREE.Group(); wing.scale.x = side // main wing, low-mounted with dihedral
    const span = r * 5.5, root = r * 2.1, sweep = r * 2.3
    const wm = surface(span, root, r * 0.55, sweep, 0.12, skin); wm.rotation.x = Math.PI / 2; wm.position.x = r * 0.55; wing.add(wm)
    const wl = surface(r * 0.7, r * 0.55, r * 0.25, r * 0.35, 0.05, livery) // winglet
    wl.rotation.set(0, -Math.PI / 2, Math.PI / 2); wl.position.set(r * 0.55 + span, 0, sweep); wing.add(wl)
    const ex = r * 0.55 + span * 0.32, ez = sweep * 0.32 - 0.9 // engine
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.26, r * 0.21, r * 1.15, 40, 1, true), new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }))
    nac.rotation.x = Math.PI / 2; nac.position.set(ex, -r * 0.33, ez); nac.castShadow = true
    const fan = new THREE.Mesh(new THREE.CircleGeometry(r * 0.24, 40), dark)
    fan.position.set(ex, -r * 0.33, ez - r * 0.57); fan.rotation.y = Math.PI
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.06, r * 0.14, 20), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.2 }))
    spinner.rotation.x = -Math.PI / 2; spinner.position.set(ex, -r * 0.33, ez - r * 0.6)
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.1, r * 0.2, r * 0.8), skin); pylon.position.set(ex, -r * 0.13, ez + 0.2)
    wing.add(nac, fan, spinner, pylon)
    wing.position.set(0, cy - r * 0.62, wingZ); wing.rotation.z = side * 0.07; g.add(wing)
  }
  return g
}

// Whole aircraft from positioned seat records (see layoutSeats). Returns the group plus one entry per seat.
export function buildCabin({ records, layout, fabricTex, facilities = true }) {
  const rows = []
  for (const s of records) {
    let last = rows[rows.length - 1]
    if (!last || last.r !== s.row) rows.push((last = { r: s.row, tier: s.tier, exit: s.exitRow, seats: [] }))
    last.seats.push(s)
  }
  const width = layout.reduce((a, n) => a + n, 0) * SEAT_W + (layout.length - 1) * AISLE
  const FRONT = facilities ? 1.3 : 0, REAR = facilities ? 1.5 : 0 // galley up front, toilets + galley at the back
  const zs = new Map(); let acc = (rows[0].tier === 'first' ? 1.9 : 1) + FRONT
  for (const row of rows) { zs.set(row.r, acc + (row.exit ? 0.15 : 0)); acc += PITCH_OF[row.tier] }
  const length = acc + 1 + REAR
  const rowZ = (r) => -length / 2 + zs.get(r)
  const radius = width / 2 + 0.45
  const cabin = new THREE.Group()

  // Floor
  const carpet = patternTex('#334155', '#94a3b8', 128, 16); carpet.repeat.set(radius * 4, length * 2)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, length), new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; cabin.add(floor)

  // Fuselage shell: 270° of a cylinder along Z, open on top so we can look in
  const shellGeo = new THREE.CylinderGeometry(radius, radius, length, 64, 1, true, Math.PI * 1.25, Math.PI * 1.5)
  const shell = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5, side: THREE.DoubleSide }))
  shell.rotation.x = Math.PI / 2
  shell.position.y = radius * 0.35 // floor sits on a chord near the bottom
  shell.receiveShadow = true
  cabin.add(shell)
  const skin = new THREE.Mesh(shellGeo.clone().scale(1.03, 1, 1.03), new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.6, roughness: 0.35, side: THREE.BackSide }))
  skin.rotation.copy(shell.rotation); skin.position.copy(shell.position); cabin.add(skin)
  const firstExit = rows.find((row) => row.exit)
  const exterior = buildExterior(length, radius, radius * 0.35, firstExit ? rowZ(firstExit.r) - radius * 1.2 : -radius)
  cabin.add(exterior)

  // Windows and over-wing exits
  const winGeo = new RoundedBoxGeometry(0.06, 0.32, 0.22, 3, 0.08)
  const winMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#7dd3fc', emissiveIntensity: 0.6, roughness: 0.1 })
  const doorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.4, roughness: 0.4 })
  const frameMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#dc2626', emissiveIntensity: 0.4 })
  for (const row of rows) {
    for (const side of [-1, 1]) {
      const wx = side * (radius - 0.12)
      if (!row.exit) {
        const w = new THREE.Mesh(winGeo, winMat); w.position.set(wx, 1.0, rowZ(row.r)); cabin.add(w); continue
      }
      const z = rowZ(row.r) - PITCH * 0.45
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.05, 1.0, 0.62, 3, 0.1), frameMat); frame.position.set(wx, 0.85, z)
      const door = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.9, 0.52, 3, 0.1), doorMat); door.position.set(wx - side * 0.01, 0.85, z)
      const win = new THREE.Mesh(winGeo, winMat); win.position.set(wx - side * 0.03, 1.0, z)
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.2), frameMat); handle.position.set(wx - side * 0.05, 0.7, z)
      const sign = textMesh('EXIT', 0.5, 0.18, { bg: '#dc2626', flat: false })
      sign.position.set(wx - side * 0.06, 1.5, z); sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2
      cabin.add(frame, door, win, handle, sign)
    }
    if (row.exit) {
      const strip = textMesh('◀  EXIT  ▶', radius * 1.6, 0.22, { fg: '#fecaca', bg: '#7f1d1d' })
      strip.position.set(0, 0.006, rowZ(row.r) - PITCH * 0.45); cabin.add(strip)
    }
  }

  // Overhead bins + passenger service units (reading lights) along both walls
  const binMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, transparent: true })
  const latchMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.3, transparent: true })
  const psuMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5, transparent: true })
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#fde68a', emissiveIntensity: 1.2, transparent: true })
  const fadeMats = [binMat, latchMat, psuMat, lampMat, ...exterior.userData.fadeMats]
  const BIN_Y = 1.85
  const wallX = Math.sqrt(radius ** 2 - (BIN_Y - radius * 0.35) ** 2) // wall position at bin height
  const binLen = PITCH * 2 - 0.05
  const binGeo = new RoundedBoxGeometry(0.66, 0.44, binLen, 4, 0.09)
  for (let z0 = -length / 2 + 0.6 + FRONT; z0 + binLen < length / 2 - 0.2 - REAR; z0 += binLen + 0.05) {
    const z = z0 + binLen / 2
    for (const side of [-1, 1]) {
      const bx = side * (wallX - 0.35)
      const bin = new THREE.Mesh(binGeo, binMat); bin.position.set(bx, BIN_Y, z); bin.castShadow = true
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, binLen * 0.85), latchMat); latch.position.set(bx - side * 0.33, BIN_Y - 0.12, z)
      const psu = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, binLen), psuMat); psu.position.set(bx - side * 0.02, BIN_Y - 0.24, z)
      cabin.add(bin, latch, psu)
      for (const dz of [-PITCH / 2, PITCH / 2]) for (const dx of [-0.12, 0, 0.12]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 12), lampMat)
        lamp.position.set(bx - side * 0.02 + dx, BIN_Y - 0.265, z + dz); cabin.add(lamp)
      }
    }
  }

  // Front bulkhead with curtain
  const bulk = new THREE.Mesh(new RoundedBoxGeometry(wallX * 2, 2.1, 0.1, 3, 0.04), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 }))
  bulk.position.set(0, 1.05, -length / 2 + 0.05); bulk.receiveShadow = true
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.9), new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 1 }))
  curtain.position.set(0, 0.95, -length / 2 + 0.11)
  cabin.add(bulk, curtain)

  // Galleys and toilets (roof labels so they read from the top view)
  if (facilities) {
    const unit = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
    const steel = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.3 })
    const doorM = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45 })
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; cabin.add(m); return m }
    const label = (text, x, y, z, w = 0.8) => { const t = textMesh(text, w, w * 0.32, { fg: '#0f172a' }); t.position.set(x, y, z); cabin.add(t) }
    const galley = (z, w) => { // counter with carts and coffee machines along a wall
      add(new RoundedBoxGeometry(w, 1.0, 0.7, 2, 0.03), unit, 0, 0.5, z)
      for (let x = -w / 2 + 0.25; x < w / 2 - 0.1; x += 0.42) add(new THREE.BoxGeometry(0.34, 0.8, 0.04), steel, x, 0.45, z + (z < 0 ? 0.36 : -0.36))
      add(new THREE.BoxGeometry(0.25, 0.3, 0.3), steel, -w / 4, 1.15, z); add(new THREE.BoxGeometry(0.25, 0.3, 0.3), steel, w / 4, 1.15, z)
      label('Galley', 0, 1.01, z)
    }
    galley(-length / 2 + 0.5, Math.min(width, 2.6))
    const lz = length / 2 - REAR / 2 - 0.15, lw = Math.min(1.0, width / 2 - 0.35)
    for (const side of [-1, 1]) { // lavatory cubicles in the rear corners
      const x = side * (width / 2 - lw / 2)
      add(new RoundedBoxGeometry(lw, 1.9, 1.1, 3, 0.04), unit, x, 0.95, lz)
      add(new RoundedBoxGeometry(lw * 0.7, 1.6, 0.03, 2, 0.01), doorM, x, 0.85, lz - 0.56)
      const sign = textMesh('🚻', 0.18, 0.18, { bg: '#16a34a', flat: false }); sign.position.set(x, 1.75, lz - 0.575); cabin.add(sign)
      label('🚻 WC', x, 1.91, lz, Math.min(0.7, lw))
    }
    if (width - 2 * lw > 1.2) galley(lz + 0.2, width - 2 * lw - 0.7) // rear galley between the toilets (wide cabins)
  }

  // Seats
  const entries = [], hits = []
  const hitMat = new THREE.MeshBasicMaterial({ visible: false })
  rows.forEach((row, ri) => {
    const z = rowZ(row.r)
    for (const s of row.seats) {
      const lux = s.tier !== 'economy'
      const mat = lux ? new THREE.MeshStandardMaterial({ roughness: 0.45 }) : new THREE.MeshStandardMaterial({ map: fabricTex, roughness: 0.9 })
      mat.userData.seat = true // per-seat colour: never merged across seats
      const group = s.tier === 'first' ? buildFirstSuite(mat, s.w) : s.tier === 'business' ? buildBusinessSeat(mat, s.w) : buildSeat(mat)
      const coloured = group.children.filter((c) => c.material === mat)
      coloured.forEach((c) => c.updateMatrix())
      group.add(...mergeByMaterial(coloured, (c) => c.matrix))
      const wrap = new THREE.Group(); wrap.position.set(s.x, 0, z); wrap.add(group); cabin.add(wrap)
      const tag = textMesh(s.id, 0.36, 0.18, { flat: false }) // number on seat back, faces the tail camera
      if (lux) { tag.position.set(0, 0.95, 0.43); tag.rotation.x = -0.22 } else { tag.position.set(0, 0.8, 0.31); tag.rotation.x = -0.18 }
      group.add(tag)
      if (s.features?.length) { // feature icons above the seat back
        const badge = textMesh(s.features.map(featureIcon).join(''), 0.4, 0.13, { flat: false })
        badge.position.set(0, lux ? 1.47 : 1.17, lux ? 0.42 : 0.3); badge.rotation.x = -0.2; group.add(badge)
      }
      const entry = { seat: s, group, mat, tag, tagText: s.id, pos: new THREE.Vector3(s.x, 0.6, z) }
      // Invisible hit box over the whole seat footprint so clicks between/around seat parts still land.
      const d = PITCH_OF[s.tier] * 0.95
      const hit = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.98, 1.3, d), hitMat)
      hit.position.set(0, 0.65, 0.35 - d / 2); hit.userData.entry = entry; group.add(hit); hits.push(hit)
      entries.push(entry)
    }
    const next = rows[ri + 1] // class divider between cabins
    if (next && next.tier !== row.tier) {
      let bx = -width / 2
      for (const n of layout) {
        const wall = new THREE.Mesh(new RoundedBoxGeometry(n * SEAT_W, 1.25, 0.06, 3, 0.02), new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.5 }))
        wall.position.set(bx + (n * SEAT_W) / 2, 0.63, z + PITCH_OF[row.tier] - 0.6); wall.castShadow = wall.receiveShadow = true; cabin.add(wall)
        bx += n * SEAT_W + AISLE
      }
    }
  })

  // Aisle lights, row numbers, column letters
  const aisleXs = []
  let ax = -width / 2
  layout.slice(0, -1).forEach((n) => {
    ax += n * SEAT_W + AISLE / 2
    aisleXs.push(ax)
    for (const dx of [-AISLE / 2 + 0.04, AISLE / 2 - 0.04]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.01, length - 1), new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#fbbf24', emissiveIntensity: 0.5 }))
      strip.position.set(ax + dx, 0.005, 0.5); cabin.add(strip)
    }
    for (const row of rows) { const t = textMesh(String(row.r), 0.4, 0.2, { fg: '#facc15' }); t.position.set(ax, 0.005, rowZ(row.r)); cabin.add(t) }
    ax += AISLE / 2
  })
  for (const s of rows[0].seats) { const t = textMesh(s.letter, 0.3, 0.3, { fg: '#facc15' }); t.position.set(s.x, 0.005, rowZ(rows[0].r) - (s.tier === 'first' ? 1.35 : PITCH * 0.8)); cabin.add(t) }

  // Everything that never changes colour (frames, armrests, bins, lamps, windows…) -> one mesh per material.
  cabin.updateMatrixWorld(true)
  const statics = []
  const collect = (o) => {
    if (o === exterior) return // few meshes, mirrored groups; keep as is
    if (o.isMesh && !o.userData.text && !o.userData.entry && !o.material.userData.seat) statics.push(o)
    for (const c of o.children) collect(c)
  }
  collect(cabin)
  cabin.add(...mergeByMaterial(statics, (m) => m.matrixWorld))

  return { group: cabin, entries, hits, fadeMats, length, aisleXs, radius }
}
