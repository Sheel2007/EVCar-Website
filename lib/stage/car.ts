import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/*
 * The Grace Hopper Center's Switch, measured off photos, in metres.
 * x = forward, y = up, z = car's right. Rear axle x = 0, front axle x = 2.3.
 *
 * `build` runs 0..6 and follows the order the real car went together:
 *   0 loose rods   1 rods laid out   2 welded frame   3 paint
 *   4 running gear 5 electrics       6 panels and trim
 */

type P3 = [number, number, number]
const TAU = Math.PI * 2
const V = (p: P3) => new THREE.Vector3(...p)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const rbox = (w: number, h: number, d: number, r = 0.01, s = 3) => new RoundedBoxGeometry(w, h, d, s, r)
const cyl = (r1: number, r2: number, h: number, s = 24, open = false) => new THREE.CylinderGeometry(r1, r2, h, s, 1, open)

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function between(geo: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3) {
  // Orient a y-axis geometry from a to b
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  geo.applyQuaternion(q)
  const m = a.clone().add(b).multiplyScalar(0.5)
  return geo.translate(m.x, m.y, m.z)
}

function sweep(pts: P3[], r: number, smooth = true, seg = 48, rad = 10) {
  const v = pts.map(V)
  const curve = smooth && v.length > 2
    ? new THREE.CatmullRomCurve3(v, false, 'centripetal')
    : v.length === 2
      ? new THREE.LineCurve3(v[0], v[1])
      : new THREE.CatmullRomCurve3(v, false, 'catmullrom', 0.05)
  return new THREE.TubeGeometry(curve as THREE.Curve<THREE.Vector3>, seg, r, rad)
}

function surface(nu: number, nv: number, f: (u: number, v: number) => P3) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      pos.push(...f(i / nu, j / nv))
      uv.push(i / nu, j / nv)
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
      idx.push(a, b, d, a, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const quad = (a: P3, b: P3, c: P3, d: P3) =>
  surface(1, 1, (u, v) => {
    const m = (i: number) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v
    return [m(0), m(1), m(2)]
  })

/** A group whose geometry is merged per material, plus how it flies in. */
class Part {
  group = new THREE.Group()
  private bins = new Map<THREE.Material, THREE.BufferGeometry[]>()
  constructor(public start: number, public dur: number, public from: P3, public spin: P3 = [0, 0, 0]) {}
  add(geo: THREE.BufferGeometry, mat: THREE.Material, pos: P3 = [0, 0, 0], rot: P3 = [0, 0, 0]) {
    geo.applyMatrix4(new THREE.Matrix4().compose(V(pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)))
    this.bins.set(mat, [...(this.bins.get(mat) ?? []), geo])
    return this
  }
  bake(into: THREE.Object3D = this.group) {
    for (const [mat, list] of this.bins) {
      const flat = list.map((g) => {
        const n = g.index ? g.toNonIndexed() : g
        for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k)
        n.morphAttributes = {}
        // Collapsed triangles leave zero normals, which shade as NaN
        const nn = n.attributes.normal
        for (let i = 0; i < nn.count; i++) if (!(Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)) > 0.5)) nn.setXYZ(i, 0, 1, 0)
        return n
      })
      const m = new THREE.Mesh(mergeGeometries(flat), mat)
      m.castShadow = !(mat as THREE.MeshPhysicalMaterial).transparent
      m.receiveShadow = true
      into.add(m)
    }
    this.bins.clear()
    return this
  }
}

export interface Car {
  group: THREE.Group
  set(s: CarState): void
  uniforms: { uPaint: { value: number } }
  lamps: THREE.MeshStandardMaterial
}
export interface CarState {
  build: number
  travel: number
  steer: number
  brake: number
  lights: number
  showActuator: boolean
}

export function makeCar(opts: { scriptFont: string; low: boolean }): Car {
  const root = new THREE.Group()
  const seg = opts.low ? 10 : 16

  /* ---------------------------------------------------------------- materials */
  const uniforms = { uPaint: { value: 1 } }
  const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x6f0d9e, metalness: 0.7, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 })
  frameMat.onBeforeCompile = (s) => {
    s.uniforms.uPaint = uniforms.uPaint
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCar;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCar = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCar; uniform float uPaint;
        float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // paint front sweeps nose to tail; a narrow wet band leads it
        float edge = mix(1.9, -2.1, uPaint) + sin(vCar.y * 9.0 + vCar.z * 5.0) * .03;
        float painted = smoothstep(edge - .05, edge + .05, vCar.x);
        float wet = painted * (1.0 - smoothstep(edge + .05, edge + .45, vCar.x));
        float fl = h3(floor(vCar * 900.0));
        float streak = h3(floor(vCar * vec3(260.0, 40.0, 260.0)));
        vec3 steel = vec3(.23, .235, .25) * (.95 + .1 * streak);
        diffuseColor.rgb = mix(steel, diffuseColor.rgb * (.8 + .9 * fl * fl), painted);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.40 + .06 * streak, mix(roughnessFactor, .08, wet), painted);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat *= painted;`)
  }
  const std = (color: number, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })

  const sheet = std(0x1b1b1f, 0.66, 0, { side: THREE.DoubleSide })
  const black = std(0x101012, 0.55, 0.2)
  const leather = std(0x161618, 0.56)
  const stitch = std(0x6c6c72, 0.7)
  const rubberBump = canvasTexture(1024, 256, (c) => {
    c.fillStyle = '#888'; c.fillRect(0, 0, 1024, 256)
    c.fillStyle = '#000'
    for (let i = 0; i < 128; i++) {
      c.save(); c.translate(i * 8, 0); c.transform(1, 0, 0.25, 1, 0, 0)
      c.fillRect(-14, 92, 2.5, 26); c.fillRect(-16, 138, 2.5, 26); c.restore()
    }
    c.fillRect(0, 108, 1024, 3); c.fillRect(0, 126, 1024, 4); c.fillRect(0, 146, 1024, 3)
    c.fillStyle = '#bbb'
    for (const y of [36, 48, 208, 220]) c.fillRect(0, y, 1024, 2)
  }, false)
  rubberBump.wrapS = THREE.RepeatWrapping
  rubberBump.repeat.x = 2
  const rubber = std(0x131315, 0.88, 0, { bumpMap: rubberBump, bumpScale: 2.2 })
  const polished = std(0xe9ebef, 0.16, 1)
  const polishedSide = std(0xe9ebef, 0.17, 1, { side: THREE.DoubleSide })
  const alu = std(0xc3c7cd, 0.38, 0.9)
  const castAlu = std(0x9a9ea6, 0.5, 0.8)
  const darkSteel = std(0x3b3d42, 0.45, 0.85)
  const hv = std(0xff6a00, 0.5)
  const conduitBump = canvasTexture(512, 4, (c) => {
    for (let i = 0; i < 64; i++) { c.fillStyle = '#fff'; c.fillRect(i * 8, 0, 4, 4); c.fillStyle = '#000'; c.fillRect(i * 8 + 4, 0, 4, 4) }
  }, false)
  conduitBump.wrapS = THREE.RepeatWrapping
  conduitBump.repeat.x = 3
  const conduit = std(0xff6a00, 0.55, 0, { bumpMap: conduitBump, bumpScale: 4 })
  const red = std(0xc01622, 0.5)
  const yellow = std(0xe2c21b, 0.6)
  const cellBlue = std(0x0b57d6, 0.42)
  const white = std(0xdfe2e6, 0.5)
  const gold = std(0xd08a1a, 0.35, 0.8)
  const amber = new THREE.MeshPhysicalMaterial({ color: 0xff8a12, roughness: 0.2, emissive: 0xff6a00, emissiveIntensity: 0.25, clearcoat: 1 })
  const lamps = std(0xf4f4f0, 0.2, 0, { emissive: 0xfff1d8, emissiveIntensity: 0.2 })
  const tail = std(0x8e0710, 0.25, 0, { emissive: 0xff1020, emissiveIntensity: 0.5 })
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xaebccb, transparent: true, opacity: 0.17, roughness: 0.03, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
  const mirrorMat = std(0xf6f7fa, 0.12, 1, { emissive: 0x8b93a6, emissiveIntensity: 0.25 })
  const meshAlpha = canvasTexture(256, 128, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 256, 128)
    c.strokeStyle = '#fff'; c.lineWidth = 8
    for (let x = -1; x < 5; x++) for (let y = -1; y < 5; y++) {
      const ox = x * 64, oy = y * 32
      c.beginPath(); c.moveTo(ox, oy + 16); c.lineTo(ox + 32, oy); c.lineTo(ox + 64, oy + 16); c.lineTo(ox + 32, oy + 32); c.closePath(); c.stroke()
    }
  }, false)
  meshAlpha.wrapS = meshAlpha.wrapT = THREE.RepeatWrapping
  meshAlpha.repeat.set(9, 10)
  const expanded = std(0x1a1a1d, 0.6, 0.6, { alphaMap: meshAlpha, alphaTest: 0.45, side: THREE.DoubleSide })
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTexture() })
  const decalMat = new THREE.MeshStandardMaterial({
    map: canvasTexture(1024, 320, (c) => {
      c.font = `250px ${opts.scriptFont}, cursive`; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillStyle = c.strokeStyle = '#b146ef'; c.lineWidth = 7; c.fillText('One Off', 512, 165); c.strokeText('One Off', 512, 165)
    }), transparent: true, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false,
  })

  /* -------------------------------------------------------------------- frame */
  interface Rod { mesh: THREE.Mesh; order: number }
  const rods: Rod[] = []
  const frame = new THREE.Group()
  root.add(frame)

  const rod = (pts: P3[], r: number, order: number, smooth = true) => {
    const bent = sweep(pts, r, smooth, 56, seg)
    const L = (smooth && pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal') : new THREE.CatmullRomCurve3(pts.map(V), false, 'catmullrom', 0.05)).getLength()
    // Lay the same tube out straight on the floor, side by side, as it arrived
    const i = rods.length
    const row = i % 21, layer = Math.floor(i / 21)
    const z = (row - 10) * 0.098 + layer * 0.049
    const flat = sweep([[1.22 - L / 2, 0.034 + layer * 0.05, z], [1.22 + L / 2, 0.034 + layer * 0.05, z]], r, false, 56, seg)
    bent.morphAttributes.position = [flat.attributes.position]
    bent.morphAttributes.normal = [flat.attributes.normal]
    const m = new THREE.Mesh(bent, frameMat)
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    frame.add(m)
    rods.push({ mesh: m, order })
  }
  const both = (pts: P3[], r: number, order: number, smooth = true) => {
    rod(pts, r, order, smooth)
    rod(pts.map(([x, y, z]) => [x, y, -z] as P3), r, order + 0.02, smooth)
  }

  // Floor rails first, sweeping up behind the motor
  both([[2.45, 0.33, 0.4], [1.9, 0.285, 0.42], [1.18, 0.28, 0.42], [0.66, 0.31, 0.38], [0.42, 0.4, 0.35], [0.31, 0.58, 0.335], [0.27, 0.885, 0.345]], 0.027, 0)
  // Upper rail: one sweep nose to tail
  both([[2.72, 0.605, 0.43], [2.35, 0.655, 0.455], [1.85, 0.695, 0.475], [1.18, 0.765, 0.475], [0.5, 0.865, 0.4], [0.1, 0.915, 0.32]], 0.028, 0.1)
  rod([[0.1, 0.915, 0.32], [-0.16, 0.935, 0.25], [-0.33, 0.945, 0.13], [-0.385, 0.947, 0], [-0.33, 0.945, -0.13], [-0.16, 0.935, -0.25], [0.1, 0.915, -0.32]], 0.028, 0.16)
  // Nose bows and their returns
  rod([[2.72, 0.605, 0.43], [2.8, 0.602, 0.26], [2.835, 0.6, 0], [2.8, 0.602, -0.26], [2.72, 0.605, -0.43]], 0.028, 0.2)
  rod([[2.75, 0.35, 0.47], [2.85, 0.35, 0.28], [2.885, 0.35, 0], [2.85, 0.35, -0.28], [2.75, 0.35, -0.47]], 0.026, 0.22)
  both([[2.75, 0.35, 0.47], [2.52, 0.36, 0.45], [2.42, 0.335, 0.4]], 0.024, 0.24)
  both([[2.73, 0.335, 0.4], [2.62, 0.27, 0.37], [2.4, 0.27, 0.35]], 0.016, 0.26)
  // Windscreen hoop, one piece
  rod([[2.36, 0.66, 0.45], [2.19, 0.9, 0.4], [2.03, 1.12, 0.345], [1.975, 1.185, 0.29], [1.955, 1.215, 0.17], [1.95, 1.225, 0], [1.955, 1.215, -0.17], [1.975, 1.185, -0.29], [2.03, 1.12, -0.345], [2.19, 0.9, -0.4], [2.36, 0.66, -0.45]], 0.028, 0.34)
  both([[1.975, 1.18, 0.3], [1.9, 0.94, 0.41], [1.83, 0.7, 0.475]], 0.027, 0.4)
  // Roll hoop
  rod([[1.18, 0.28, 0.42], [1.18, 0.5, 0.47], [1.18, 0.765, 0.475], [1.185, 1.1, 0.425], [1.19, 1.27, 0.365], [1.19, 1.33, 0.25], [1.19, 1.35, 0], [1.19, 1.33, -0.25], [1.19, 1.27, -0.365], [1.185, 1.1, -0.425], [1.18, 0.765, -0.475], [1.18, 0.5, -0.47], [1.18, 0.28, -0.42]], 0.029, 0.36)
  // Bowed side ribs and triangulation
  both([[1.83, 0.7, 0.475], [1.86, 0.5, 0.5], [1.88, 0.285, 0.42]], 0.026, 0.5)
  both([[1.86, 0.29, 0.42], [1.52, 0.53, 0.49], [1.2, 0.745, 0.472]], 0.022, 0.54)
  both([[1.15, 0.75, 0.47], [0.86, 0.52, 0.45], [0.55, 0.335, 0.37]], 0.022, 0.56)
  both([[0.95, 0.79, 0.45], [0.62, 0.68, 0.4], [0.32, 0.56, 0.335]], 0.018, 0.58)
  both([[2.33, 0.655, 0.455], [2.18, 0.5, 0.46], [1.92, 0.3, 0.42]], 0.02, 0.6)
  // Cross members
  const cross = (x: number, y: number, z: number, r: number, o: number) => rod([[x, y, z], [x, y, -z]], r, o, false)
  cross(1.88, 0.285, 0.42, 0.02, 0.28)
  cross(1.18, 0.28, 0.42, 0.02, 0.3)
  cross(0.66, 0.31, 0.38, 0.02, 0.31)
  cross(2.4, 0.335, 0.4, 0.018, 0.29)
  cross(0.5, 0.865, 0.4, 0.018, 0.62)
  cross(0.31, 0.58, 0.335, 0.026, 0.63)
  rod([[1.83, 0.7, 0.475], [1.8, 0.79, 0.28], [1.8, 0.81, 0], [1.8, 0.79, -0.28], [1.83, 0.7, -0.475]], 0.022, 0.64)
  rod([[2.36, 0.655, 0.45], [2.36, 0.655, -0.45]], 0.016, 0.65, false)

  /* --------------------------------------------------------------- parts list */
  const parts: Part[] = []
  const part = (start: number, dur: number, from: P3, spin?: P3) => {
    const p = new Part(start, dur, from, spin)
    parts.push(p)
    root.add(p.group)
    return p
  }
  const bolt = (p: Part, pos: P3, rot: P3 = [0, 0, 0], r = 0.0075) => p.add(cyl(r, r, 0.008, 8), alu, pos, rot)

  // Weld beads where tubes meet, once everything is in place
  const welds = part(1.97, 0.06, [0, 0, 0])
  const bead = (p: P3, r: number) => welds.add(new THREE.SphereGeometry(r, 20, 14), frameMat, p)
  for (const s of [1, -1]) {
    bead([0.1, 0.915, s * 0.32], 0.0298); bead([2.72, 0.605, s * 0.43], 0.031); bead([2.75, 0.35, s * 0.47], 0.029)
    bead([2.36, 0.66, s * 0.45], 0.031); bead([1.18, 0.28, s * 0.42], 0.031); bead([2.42, 0.335, s * 0.4], 0.026); bead([2.45, 0.33, s * 0.4], 0.029)
    bead([0.27, 0.885, s * 0.345], 0.029); bead([1.83, 0.7, s * 0.475], 0.03); bead([1.88, 0.285, s * 0.42], 0.03); bead([1.975, 1.18, s * 0.3], 0.03)
  }
  welds.bake()

  // Gussets and tabs on the frame arrive with the paint
  const tabs = part(3.0, 0.3, [0, 0.4, 0])
  for (const s of [1, -1]) {
    tabs.add(rbox(0.11, 0.13, 0.008, 0.003, 1), black, [2.28, 0.56, s * 0.43])
    tabs.add(rbox(0.08, 0.1, 0.008, 0.003, 1), black, [0.36, 0.47, s * 0.33])
  }
  tabs.bake()

  // Jack stands hold the bare frame until the wheels are on
  const stands = new THREE.Group()
  root.add(stands)
  {
    const b = new Part(0, 0, [0, 0, 0])
    for (const x of [0.66, 1.88]) for (const s of [1, -1]) {
      const z = s * (x > 1 ? 0.42 : 0.38), top = x > 1 ? 0.258 : 0.283
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add(between(rbox(0.026, 0.215, 0.026, 0.004, 1), V([x + dx * 0.095, 0.004, z + dz * 0.095]), V([x + dx * 0.022, 0.19, z + dz * 0.022])), castAlu)
      b.add(rbox(0.06, 0.03, 0.06, 0.006), castAlu, [x, 0.185, z])
      b.add(cyl(0.013, 0.013, top - 0.12, 14), darkSteel, [x, (top + 0.12) / 2, z])
      b.add(rbox(0.05, 0.014, 0.09, 0.004), darkSteel, [x, top - 0.006, z])
      b.add(rbox(0.15, 0.012, 0.018, 0.003), castAlu, [x, 0.07, z + 0.068]); b.add(rbox(0.15, 0.012, 0.018, 0.003), castAlu, [x, 0.07, z - 0.068])
    }
    b.bake(stands)
  }

  /* Wheels ----------------------------------------------------------------- */
  const R = 0.3
  const tyreGeo = () => {
    const p: [number, number][] = [[0.196, -0.09], [0.215, -0.1], [0.245, -0.108], [0.272, -0.104], [0.289, -0.09], [0.297, -0.074],
      [R, -0.04], [R, -0.032], [0.293, -0.03], [0.293, -0.024], [R, -0.022], [R, -0.004], [0.293, -0.003], [0.293, 0.003], [R, 0.004],
      [R, 0.022], [0.293, 0.024], [0.293, 0.03], [R, 0.032], [R, 0.04], [0.297, 0.074], [0.289, 0.09], [0.272, 0.104], [0.245, 0.108], [0.215, 0.1], [0.196, 0.09]]
    return new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), opts.low ? 48 : 80)
  }
  const spinners: THREE.Group[] = []
  const steerers: THREE.Group[] = []
  const wheel = (x: number, z: number, start: number, from: P3, faces: number[]) => {
    const p = part(start, 0.55, from)
    const steer = new THREE.Group(), spin = new THREE.Group()
    steer.position.set(x, R, z)
    steer.add(spin)
    p.group.add(steer)
    const w = new Part(0, 0, [0, 0, 0])
    const ax: P3 = [Math.PI / 2, 0, 0]
    w.add(tyreGeo(), rubber, [0, 0, 0], ax)
    w.add(cyl(0.199, 0.199, 0.18, 56, true), castAlu, [0, 0, 0], ax)
    for (const s of faces) {
      // Polished, dished drag-style rim: rolled lip, barrel step, riveted ring, domed centre
      const prof: [number, number][] = [[0.0, 0.052], [0.05, 0.052], [0.058, 0.044], [0.1, 0.04], [0.128, 0.034], [0.136, 0.026], [0.176, 0.026], [0.182, 0.036], [0.186, 0.076], [0.192, 0.094], [0.203, 0.098], [0.209, 0.092], [0.206, 0.084]]
      const face = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 72)
      if (s < 0) { face.rotateX(Math.PI) }
      w.add(face, polishedSide, [0, 0, 0], ax)
      w.add(cyl(0.031, 0.034, 0.05, 24), polished, [0, 0, s * 0.072], ax)
      w.add(cyl(0.022, 0.022, 0.012, 24), black, [0, 0, s * 0.1], ax)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU
        w.add(cyl(0.0125, 0.0125, 0.024, 6), polished, [Math.cos(a) * 0.076, Math.sin(a) * 0.076, s * 0.054], ax)
        w.add(cyl(0.02, 0.02, 0.006, 16), darkSteel, [Math.cos(a) * 0.076, Math.sin(a) * 0.076, s * 0.043], ax)
      }
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU
        w.add(cyl(0.0058, 0.0058, 0.008, 8), darkSteel, [Math.cos(a) * 0.157, Math.sin(a) * 0.157, s * 0.029], ax)
      }
      w.add(cyl(0.003, 0.004, 0.03, 8), black, [0.168, 0, s * 0.045], ax)
    }
    w.bake(spin)
    spinners.push(spin)
    if (x > 1) {
      steerers.push(steer)
      const hub = new Part(0, 0, [0, 0, 0]), s = Math.sign(z)
      hub.add(cyl(0.13, 0.13, 0.008, 48), alu, [0, 0, -s * 0.125], ax)
      hub.add(cyl(0.05, 0.05, 0.05, 24), castAlu, [0, 0, -s * 0.14], ax)
      hub.add(rbox(0.09, 0.07, 0.05, 0.012), darkSteel, [0.1, 0.05, -s * 0.125])
      hub.add(rbox(0.04, 0.24, 0.035, 0.01), castAlu, [0, 0, -s * 0.16])
      hub.bake(steer)
    }
  }
  wheel(2.3, 0.74, 3.42, [0.1, 0, 1.5], [1])
  wheel(2.3, -0.74, 3.36, [0.1, 0, -1.5], [-1])
  wheel(0, 0, 3.3, [-1.5, 0, 0], [1, -1])

  /* Suspension, steering rack, brakes --------------------------------------- */
  const rail = (p: Part, a: P3, b: P3, r: number, mat: THREE.Material) => p.add(between(cyl(r, r, V(a).distanceTo(V(b)), 12), V(a), V(b)), mat)
  const coilover = (p: Part, a: P3, b: P3, r = 0.036) => {
    const A = V(a), B = V(b), L = A.distanceTo(B)
    const at = (t: number) => A.clone().lerp(B, t)
    p.add(between(cyl(0.011, 0.011, L, 14), A, B), polished)
    p.add(between(cyl(0.024, 0.024, L * 0.42, 20), at(0.04), at(0.46)), gold)
    p.add(between(cyl(r + 0.007, r + 0.007, 0.012, 24), at(0.2), at(0.22)), gold)
    p.add(between(cyl(r + 0.005, r + 0.005, 0.012, 24), at(0.9), at(0.92)), castAlu)
    const pts: THREE.Vector3[] = [], turns = 7
    const dir = B.clone().sub(A).normalize()
    const n = new THREE.Vector3(0, 0, 1).cross(dir).normalize(), m = dir.clone().cross(n)
    for (let i = 0; i <= turns * 12; i++) {
      const u = i / (turns * 12), ang = u * turns * TAU
      pts.push(at(0.22 + u * 0.68).addScaledVector(n, Math.cos(ang) * r).addScaledVector(m, Math.sin(ang) * r))
    }
    p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 18, 0.0062, 8), white)
    for (const q of [A, B]) p.add(new THREE.SphereGeometry(0.019, 14, 10), darkSteel, q.toArray() as P3)
  }
  for (const s of [1, -1]) {
    const f = part(3.18, 0.5, [0, 0.5, s * 0.9])
    const up: P3 = [2.3, 0.415, s * 0.58], lo: P3 = [2.3, 0.205, s * 0.59]
    rail(f, [2.42, 0.45, s * 0.36], up, 0.011, black); rail(f, [2.14, 0.45, s * 0.36], up, 0.011, black)
    rail(f, [2.44, 0.28, s * 0.34], lo, 0.014, black); rail(f, [2.1, 0.28, s * 0.34], lo, 0.014, black)
    rail(f, [2.2, 0.34, s * 0.2], [2.2, 0.31, s * 0.59], 0.009, darkSteel)
    for (const q of [up, lo]) f.add(new THREE.SphereGeometry(0.02, 14, 10), darkSteel, q)
    coilover(f, [2.27, 0.24, s * 0.53], [2.22, 0.6, s * 0.42])
    f.bake()
  }
  const rack = part(3.15, 0.4, [0.3, 0.8, 0])
  rack.add(cyl(0.02, 0.02, 0.46, 18), darkSteel, [2.2, 0.34, 0], [Math.PI / 2, 0, 0])
  for (const s of [1, -1]) rack.add(new THREE.SphereGeometry(0.026, 14, 10), black, [2.2, 0.34, s * 0.21])
  rack.bake()

  const swing = part(3.1, 0.5, [-0.9, 0.3, 0])
  for (const s of [1, -1]) {
    swing.add(sweep([[0.48, 0.41, s * 0.26], [0.3, 0.37, s * 0.22], [0.12, 0.31, s * 0.165], [-0.02, 0.3, s * 0.155]], 0.024, true, 30, seg), black)
    swing.add(rbox(0.1, 0.07, 0.014, 0.004), darkSteel, [-0.02, 0.3, s * 0.15])
    swing.add(cyl(0.018, 0.018, 0.02, 6), alu, [0, 0.3, s * 0.166], [Math.PI / 2, 0, 0])
  }
  swing.add(cyl(0.024, 0.024, 0.52, 18), black, [0.48, 0.41, 0], [Math.PI / 2, 0, 0])
  swing.add(sweep([[0.36, 0.385, 0.235], [0.33, 0.52, 0.1], [0.33, 0.54, 0], [0.33, 0.52, -0.1], [0.36, 0.385, -0.235]], 0.018, true, 30, seg), black)
  swing.add(cyl(0.11, 0.11, 0.006, 40), alu, [0, 0.3, 0.128], [Math.PI / 2, 0, 0])
  // Chain drive: sprockets and two runs
  swing.add(cyl(0.105, 0.105, 0.007, 36), darkSteel, [0, 0.3, -0.135], [Math.PI / 2, 0, 0])
  rail(swing, [0.01, 0.405, -0.135], [0.5, 0.565, -0.135], 0.006, darkSteel)
  rail(swing, [0.01, 0.195, -0.135], [0.5, 0.495, -0.135], 0.006, darkSteel)
  coilover(swing, [0.31, 0.53, 0], [0.4, 0.86, 0], 0.046)
  swing.bake()

  /* Motor: aluminium can with lengthwise fins, lying across the car ---------- */
  const motor = part(3.5, 0.5, [-0.1, 1.5, 0], [0, 0.8, 0])
  const gear = new THREE.Shape(), NF = 54
  for (let i = 0; i < NF; i++) {
    const a = (i / NF) * TAU, d = TAU / NF
    for (const [f, r] of [[0, 0.112], [0.28, 0.112], [0.36, 0.131], [0.72, 0.131], [0.8, 0.112]] as const)
      gear[i === 0 && f === 0 ? 'moveTo' : 'lineTo'](Math.cos(a + d * f) * r, Math.sin(a + d * f) * r)
  }
  motor.add(new THREE.ExtrudeGeometry(gear, { depth: 0.27, bevelEnabled: false }), alu, [0.49, 0.525, -0.135])
  for (const s of [1, -1]) {
    motor.add(cyl(0.134, 0.134, 0.03, 48), castAlu, [0.49, 0.525, s * 0.15], [Math.PI / 2, 0, 0])
    motor.add(cyl(0.085, 0.1, 0.022, 40), darkSteel, [0.49, 0.525, s * 0.175], [Math.PI / 2, 0, 0])
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; bolt(motor, [0.49 + Math.cos(a) * 0.118, 0.525 + Math.sin(a) * 0.118, s * 0.167], [Math.PI / 2, 0, 0]) }
  }
  motor.add(cyl(0.035, 0.035, 0.03, 20), darkSteel, [0.49, 0.525, -0.2], [Math.PI / 2, 0, 0])
  motor.add(rbox(0.05, 0.02, 0.24, 0.005), black, [0.5, 0.385, 0])
  motor.bake()

  /* Floor ------------------------------------------------------------------ */
  const floor = part(3.05, 0.4, [0, -0.26, 0])
  floor.add(new THREE.PlaneGeometry(1.34, 0.8), expanded, [1.22, 0.275, 0], [-Math.PI / 2, 0, 0])
  for (const x of [0.62, 0.95, 1.5, 1.86]) floor.add(rbox(0.03, 0.02, 0.8, 0.003, 1), black, [x, 0.262, 0])
  // Pedals
  floor.add(rbox(0.012, 0.16, 0.016, 0.003), darkSteel, [2.06, 0.42, 0.13], [0, 0, 0.3])
  floor.add(rbox(0.014, 0.09, 0.05, 0.004), castAlu, [2.03, 0.37, 0.13], [0, 0, 0.4])
  floor.bake()

  const pedal = new THREE.Group()
  pedal.position.set(2.1, 0.52, -0.02)
  {
    const b = new Part(0, 0, [0, 0, 0])
    b.add(rbox(0.014, 0.17, 0.018, 0.003), darkSteel, [0, -0.08, 0])
    b.add(rbox(0.016, 0.06, 0.085, 0.006), castAlu, [-0.012, -0.165, 0])
    b.add(cyl(0.012, 0.012, 0.06, 14), darkSteel, [0, 0, 0], [Math.PI / 2, 0, 0])
    b.bake(pedal)
  }
  floor.group.add(pedal)
  // Planned linear actuator for phase 2: body fixed, rod follows the pedal
  const actuator = new THREE.Group()
  const actRod = new THREE.Group()
  {
    const b = new Part(0, 0, [0, 0, 0])
    b.add(cyl(0.02, 0.02, 0.15, 20), hv, [1.83, 0.425, -0.02], [0, 0, Math.PI / 2])
    b.add(rbox(0.06, 0.05, 0.05, 0.008), hv, [1.75, 0.425, -0.02])
    b.add(cyl(0.028, 0.028, 0.045, 20), darkSteel, [1.75, 0.46, -0.02])
    b.bake(actuator)
    const c = new Part(0, 0, [0, 0, 0])
    c.add(cyl(0.008, 0.008, 0.16, 12), polished, [1.965, 0.425, -0.02], [0, 0, Math.PI / 2])
    c.add(new THREE.SphereGeometry(0.013, 12, 10), darkSteel, [2.045, 0.425, -0.02])
    c.bake(actRod)
    actuator.add(actRod)
  }
  root.add(actuator)

  /* Electrics --------------------------------------------------------------- */
  const tray = part(4.0, 0.4, [1.1, 0.2, 0])
  tray.add(rbox(0.42, 0.01, 0.78, 0.003, 1), sheet, [2.6, 0.345, 0])
  for (const s of [1, -1]) tray.add(rbox(0.4, 0.2, 0.008, 0.003, 1), sheet, [2.6, 0.445, s * 0.385])
  tray.bake()

  const pack = part(4.12, 0.5, [0.5, 1.2, 0.25])
  // Two rows of blue prismatic cells with yellow tape over the bus bars
  for (const row of [0, 1]) for (let i = 0; i < 16; i++)
    pack.add(rbox(0.128, 0.165, 0.0255, 0.003, 1), cellBlue, [2.535 + row * 0.135, 0.44, 0.335 - i * 0.0268])
  for (const x of [2.478, 2.602, 2.728]) pack.add(rbox(0.014, 0.004, 0.43, 0.001, 1), yellow, [x, 0.5245, 0.134])
  pack.add(rbox(0.004, 0.03, 0.43, 0.001, 1), yellow, [2.738, 0.49, 0.134])
  for (let i = 0; i < 8; i++) bolt(pack, [2.602, 0.529, 0.32 - i * 0.053], [0, 0, 0], 0.006)
  pack.bake()

  const ctrl = part(4.26, 0.5, [0.6, 1.1, -0.3])
  ctrl.add(rbox(0.16, 0.12, 0.08, 0.006), white, [2.6, 0.43, -0.14])
  ctrl.add(rbox(0.28, 0.16, 0.06, 0.006), alu, [2.6, 0.44, -0.235])
  for (let i = 0; i < 18; i++) ctrl.add(new THREE.BoxGeometry(0.005, 0.155, 0.045), alu, [2.475 + i * 0.0148, 0.44, -0.285])
  const hvRun = (p: Part, pts: P3[], r = 0.0095) => p.add(sweep(pts, r, true, 40, 10), hv)
  hvRun(ctrl, [[2.5, 0.53, 0.32], [2.46, 0.57, 0.36], [2.5, 0.5, 0.375], [2.7, 0.38, 0.37], [2.76, 0.365, 0.1], [2.7, 0.37, -0.1], [2.62, 0.5, -0.17]])
  hvRun(ctrl, [[2.5, 0.53, -0.09], [2.47, 0.57, -0.12], [2.46, 0.54, -0.22], [2.44, 0.42, -0.34], [2.38, 0.33, -0.39]])
  hvRun(ctrl, [[2.72, 0.5, -0.27], [2.75, 0.44, -0.34], [2.6, 0.38, -0.36], [2.42, 0.33, -0.4]])
  for (const q of [[2.5, 0.54, 0.32], [2.5, 0.54, -0.085]] as P3[]) ctrl.add(rbox(0.05, 0.022, 0.026, 0.006), red, q)
  ctrl.bake()

  const ebox = part(4.2, 0.5, [0, 1.1, 0.6])
  ebox.add(rbox(0.36, 0.012, 0.62, 0.003, 1), castAlu, [0.86, 0.3, 0])
  for (const s of [1, -1]) {
    ebox.add(rbox(0.36, 0.1, 0.008, 0.002, 1), black, [0.86, 0.35, s * 0.31])
    ebox.add(rbox(0.008, 0.1, 0.62, 0.002, 1), black, [0.86 + s * 0.18, 0.35, 0])
  }
  ebox.add(rbox(0.1, 0.05, 0.09, 0.004), alu, [0.96, 0.335, -0.2])
  ebox.add(rbox(0.16, 0.07, 0.11, 0.006), black, [0.79, 0.345, -0.21])
  ebox.add(rbox(0.12, 0.05, 0.2, 0.01), black, [0.8, 0.335, 0.12])
  for (let i = 0; i < 14; i++) ebox.add(rbox(0.045, 0.03, 0.0125, 0.001, 1), i % 4 === 1 ? yellow : i % 5 === 3 ? darkSteel : white, [0.92, 0.33, -0.11 + i * 0.0135])
  const wires = [red, black, white, yellow]
  const rnd = mulberry(7)
  for (let i = 0; i < (opts.low ? 12 : 30); i++) {
    const z0 = -0.11 + rnd() * 0.19, z1 = -0.28 + rnd() * 0.56, x1 = 0.7 + rnd() * 0.32
    ebox.add(sweep([[0.92, 0.35, z0], [0.9 + rnd() * 0.06, 0.375 + rnd() * 0.015, (z0 + z1) / 2], [x1, 0.365, z1], [x1 + 0.02, 0.32, z1]], 0.0022, true, 14, 5), wires[i % 4])
  }
  for (let i = 0; i < 3; i++) {
    const z = 0.05 + i * 0.05
    hvRun(ebox, [[0.78, 0.365, 0.1 + i * 0.03], [0.7, 0.385, z + 0.06], [0.62, 0.42, 0.2 + i * 0.012], [0.56, 0.47, 0.25], [0.5 + (i - 1) * 0.045, 0.525, 0.2]])
    ebox.add(rbox(0.032, 0.05, 0.04, 0.006), black, [0.49 + (i - 1) * 0.045, 0.53, 0.19])
    ebox.add(rbox(0.05, 0.022, 0.026, 0.005), red, [0.76, 0.366, 0.1 + i * 0.03])
  }
  ebox.add(rbox(0.36, 0.006, 0.62, 0.002, 1), glass, [0.86, 0.403, 0])
  ebox.bake()

  const pipe = part(4.45, 0.4, [0, -0.15, -0.9])
  pipe.add(sweep([[2.3, 0.28, -0.4], [2.0, 0.222, -0.445], [1.6, 0.212, -0.455], [1.2, 0.214, -0.455], [0.82, 0.222, -0.45], [0.66, 0.235, -0.44], [0.6, 0.275, -0.425], [0.645, 0.315, -0.4], [0.76, 0.32, -0.34]], 0.028, true, 120, 14), conduit)
  for (const x of [1.95, 1.5, 1.05]) pipe.add(new THREE.TorusGeometry(0.031, 0.004, 6, 20), black, [x, 0.215, -0.453], [0, Math.PI / 2, 0])
  pipe.bake()

  // Dash wiring board ahead of the cockpit
  const loom = part(4.35, 0.4, [0.1, 0.9, 0])
  loom.add(rbox(0.24, 0.01, 0.5, 0.002, 1), black, [2.0, 0.6, 0], [0, 0, -0.25])
  for (let i = 0; i < 22; i++) loom.add(rbox(0.045, 0.024, 0.0145, 0.001, 1), i % 6 === 2 ? darkSteel : white, [2.02, 0.617, -0.17 + i * 0.0155], [0, 0, -0.25])
  for (let i = 0; i < (opts.low ? 10 : 26); i++) {
    const z = -0.2 + rnd() * 0.4
    loom.add(sweep([[2.02, 0.625, z], [1.97, 0.66 + rnd() * 0.03, z + rnd() * 0.06 - 0.03], [1.91, 0.64, z * 1.2], [1.88, 0.56, z * 1.3]], 0.002, true, 14, 5), wires[(i * 7) % 4])
  }
  loom.bake()

  /* Dash with the Pi touchscreen ------------------------------------------- */
  const dash = part(4.6, 0.4, [-0.6, 0.7, 0])
  const dShape = new THREE.Shape()
  dShape.moveTo(-0.43, 0); dShape.bezierCurveTo(-0.36, 0.13, -0.2, 0.2, 0, 0.2); dShape.bezierCurveTo(0.2, 0.2, 0.36, 0.13, 0.43, 0)
  dShape.lineTo(0.4, -0.05); dShape.lineTo(-0.4, -0.05); dShape.closePath()
  const dashRot: P3 = [0, -Math.PI / 2, 0]
  dash.add(new THREE.ExtrudeGeometry(dShape, { depth: 0.006, bevelEnabled: false }), sheet, [1.752, 0.735, 0], dashRot)
  const onDash = (y: number, z: number, x = 1.742): P3 => [x, y, z]
  dash.add(rbox(0.016, 0.125, 0.19, 0.005), black, onDash(0.8, 0.215))
  dash.add(new THREE.PlaneGeometry(0.163, 0.098), screenMat, onDash(0.803, 0.215, 1.7335), [0, -Math.PI / 2, 0])
  dash.add(rbox(0.016, 0.045, 0.15, 0.004), darkSteel, onDash(0.76, 0.035))
  dash.add(cyl(0.013, 0.013, 0.014, 20), black, onDash(0.765, -0.02, 1.73), [0, 0, Math.PI / 2])
  dash.add(rbox(0.02, 0.05, 0.1, 0.004), black, onDash(0.835, -0.12))
  for (const z of [-0.02, 0.03]) dash.add(cyl(0.008, 0.008, 0.02, 14), polished, onDash(0.89, z, 1.735), [0, 0, Math.PI / 2])
  dash.bake()

  const helm = new THREE.Group()
  const helmPart = part(5.3, 0.4, [-0.5, 0.8, 0])
  helm.position.set(1.6, 0.79, 0)
  helm.rotation.z = 0.28
  const helmSpin = new THREE.Group()
  helm.add(helmSpin)
  {
    const b = new Part(0, 0, [0, 0, 0])
    b.add(new THREE.TorusGeometry(0.155, 0.0145, 16, 56), leather, [0, 0, 0], [0, Math.PI / 2, 0])
    for (const a of [0, Math.PI, -Math.PI / 2]) b.add(rbox(0.006, 0.026, 0.13, 0.002), black, [0.018, Math.sin(a) * 0.085, Math.cos(a) * 0.085], [-a, 0.12 * (a === 0 ? 1 : 1), 0])
    b.add(cyl(0.034, 0.034, 0.03, 28), black, [0.014, 0, 0], [0, 0, Math.PI / 2])
    b.add(rbox(0.012, 0.012, 0.03, 0.003), hv, [0, 0.155, 0])
    b.bake(helmSpin)
    const c = new Part(0, 0, [0, 0, 0])
    c.add(cyl(0.017, 0.017, 0.42, 18), darkSteel, [0.22, 0, 0], [0, 0, Math.PI / 2])
    c.bake(helm)
  }
  helmPart.group.add(helm)

  /* Seat -------------------------------------------------------------------- */
  const seat = part(5.0, 0.5, [-0.2, 1.5, 0])
  const back = new THREE.Shape()
  back.moveTo(-0.2, 0); back.lineTo(0.2, 0); back.bezierCurveTo(0.235, 0.18, 0.25, 0.3, 0.235, 0.44)
  back.bezierCurveTo(0.225, 0.53, 0.14, 0.55, 0.125, 0.6); back.bezierCurveTo(0.125, 0.72, 0.1, 0.775, 0.05, 0.78)
  back.lineTo(-0.05, 0.78); back.bezierCurveTo(-0.1, 0.775, -0.125, 0.72, -0.125, 0.6)
  back.bezierCurveTo(-0.14, 0.55, -0.225, 0.53, -0.235, 0.44); back.bezierCurveTo(-0.25, 0.3, -0.235, 0.18, -0.2, 0)
  const lean = 0.27
  const onBack = (h: number, out: number, z: number): P3 => [1.2 - Math.sin(lean) * h + Math.cos(lean) * out, 0.42 + Math.cos(lean) * h + Math.sin(lean) * out, z]
  const shell = new THREE.ExtrudeGeometry(back, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 18 })
  shell.rotateY(Math.PI / 2).rotateZ(lean)
  seat.add(shell, leather, [1.16, 0.42, 0])
  const pillow = (w: number, h: number, d: number) => {
    const g = new THREE.SphereGeometry(0.5, 28, 20), p = g.attributes.position
    const f = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v) * 2, e) * 0.5
    for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i), 0.8) * w, f(p.getY(i), 0.45) * h, f(p.getZ(i), 0.45) * d)
    g.computeVertexNormals()
    return g
  }
  for (const s of [1, -1]) {
    seat.add(pillow(0.15, 0.4, 0.09), leather, onBack(0.23, 0.07, s * 0.19), [0, s * 0.35, lean])
    seat.add(pillow(0.11, 0.17, 0.1), leather, onBack(0.48, 0.055, s * 0.165), [0, s * 0.3, lean])
    seat.add(pillow(0.46, 0.1, 0.09), leather, [1.43, 0.405, s * 0.2], [s * 0.2, 0, 0.14])
    seat.add(rbox(0.004, 0.06, 0.035, 0.002), stitch, onBack(0.55, 0.062, s * 0.11), [0, 0, lean])
    rail(seat, [1.1, 0.295, s * 0.17], [1.62, 0.295, s * 0.17], 0.008, darkSteel)
  }
  for (let i = 0; i < 4; i++) seat.add(pillow(0.07, 0.105, 0.28), leather, onBack(0.08 + i * 0.098, 0.065, 0), [0, 0, lean])
  seat.add(pillow(0.07, 0.13, 0.19), leather, onBack(0.67, 0.06, 0), [0, 0, lean])
  for (let i = 0; i < 3; i++) seat.add(pillow(0.145, 0.07, 0.3), leather, [1.29 + i * 0.135, 0.395 + i * 0.018, 0], [0, 0, 0.14])
  seat.add(rbox(0.46, 0.07, 0.42, 0.03), leather, [1.41, 0.35, 0], [0, 0, 0.12])
  seat.add(sweep([onBack(0.02, 0.075, 0.235), onBack(0.2, 0.15, 0.17), onBack(0.4, 0.12, 0.02), onBack(0.53, 0.1, -0.15), onBack(0.56, -0.02, -0.2), [0.82, 0.8, -0.26], [0.56, 0.85, -0.32]], 0.008, true, 50, 6), black)
  seat.add(rbox(0.03, 0.09, 0.04, 0.005), black, [1.2, 0.38, 0.26])
  seat.bake()

  /* Panels ------------------------------------------------------------------ */
  const arch = (u: number) => Math.sqrt(Math.max(0, 1 - Math.pow(u * 2 - 1, 2) * 0.94))
  const cowl = part(5.2, 0.5, [0.1, 1.2, 0])
  cowl.add(surface(28, 10, (u, v) => {
    const z = (u * 2 - 1) * (0.4 + 0.035 * v)
    return [2.3 - 0.6 * v + 0.05 * Math.pow(u * 2 - 1, 2) * v, 0.655 + 0.06 * v + (0.05 + 0.175 * v) * arch(u), z]
  }), sheet)
  cowl.bake()

  const hood = part(5.42, 0.5, [0.8, 0.9, 0])
  hood.add(surface(14, 4, (u, v) => {
    const k = u * 2 - 1
    return [2.8 - 0.08 * k * k - v * (0.46 - 0.08 * k * k), 0.628 + v * 0.045 + 0.012 * Math.sin(v * Math.PI), k * 0.39]
  }), sheet)
  for (const k of [-0.82, -0.28, 0.28, 0.82]) { bolt(hood, [2.77 - 0.08 * k * k, 0.637, k * 0.39]); bolt(hood, [2.4, 0.676, k * 0.39]) }
  hood.bake()

  const nose = part(5.36, 0.5, [1.3, 0.1, 0])
  nose.add(surface(18, 2, (u, v) => {
    const k = u * 2 - 1
    return [2.795 - 0.08 * k * k + 0.045 * v, 0.585 - 0.215 * v, k * (0.385 + 0.02 * v)]
  }), sheet)
  for (const s of [1, -1]) {
    nose.add(quad([2.72, 0.585, s * 0.385], [2.36, 0.64, s * 0.405], [2.4, 0.35, s * 0.405], [2.765, 0.37, s * 0.405]), sheet)
    for (const h of [0.56, 0.4]) bolt(nose, [2.745, h, s * 0.36], [0, 0, Math.PI / 2])
  }
  for (const k of [-0.3, 0.3]) for (const h of [0.56, 0.4]) bolt(nose, [2.805 + (0.56 - h) * 0.2, h, k * 0.4], [0, 0, Math.PI / 2])
  nose.bake()

  const screen = part(5.5, 0.4, [0.5, 1.0, 0])
  const ws = (u: number, v: number): P3 => {
    const k = u * 2 - 1
    return [2.36 - 0.33 * v + 0.02 * (1 - k * k), 0.685 + 0.4 * v + 0.035 * (1 - k * k), k * (0.415 - 0.075 * v)]
  }
  screen.add(surface(20, 8, ws), glass)
  screen.add(surface(12, 4, (u, v) => { const p = ws(0.75 - u * 0.5, 0.06 + v * 0.34); return [p[0] + 0.004, p[1] + 0.003, p[2]] }), decalMat)
  for (const u of [0.04, 0.5, 0.96]) for (const v of [0.04]) { const p = ws(u, v); screen.add(cyl(0.013, 0.013, 0.01, 16), polished, p, [0, 0, -0.9]) }
  screen.bake()

  for (const s of [1, -1]) {
    const f = part(5.55 + (s > 0 ? 0.05 : 0), 0.4, [0, 0.35, s * 1.1])
    const fx = [2.66, 2.5, 2.32, 2.1, 1.88, 1.7, 1.62], fy = [0.645, 0.685, 0.7, 0.665, 0.585, 0.51, 0.49], fo = [0.46, 0.72, 0.86, 0.86, 0.76, 0.6, 0.5], fi = [0.43, 0.46, 0.475, 0.485, 0.49, 0.49, 0.485]
    const at = (arr: number[], t: number) => { const q = t * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(q)), k = q - i, e = k * k * (3 - 2 * k); return arr[i] * (1 - e) + arr[i + 1] * e }
    const fy2 = new THREE.CatmullRomCurve3(fx.map((x, i) => new THREE.Vector3(x, fy[i], fo[i])))
    for (const dy of [0, -0.004]) f.add(surface(6, 30, (u, v) => { const c = fy2.getPoint(v); return [c.x, c.y + dy, s * (at(fi, v) * (1 - u) + c.z * u)] }), sheet)
    bolt(f, [1.7, 0.516, s * 0.52])
    bolt(f, [2.5, 0.69, s * 0.5])
    // Amber marker on the rail
    const mk = new THREE.SphereGeometry(0.03, 22, 14)
    mk.scale(1.75, 0.75, 0.8)
    f.add(mk, amber, [2.6, 0.672, s * 0.44])
    f.add(rbox(0.1, 0.008, 0.05, 0.004), polished, [2.6, 0.654, s * 0.44])
    // Headlamp: LED puck
    f.add(cyl(0.062, 0.05, 0.06, 32), black, [2.69, 0.475, s * 0.475], [0, 0, -Math.PI / 2])
    f.add(new THREE.TorusGeometry(0.06, 0.006, 8, 36), black, [2.72, 0.475, s * 0.475], [0, Math.PI / 2, 0])
    f.add(cyl(0.056, 0.056, 0.004, 32), darkSteel, [2.718, 0.475, s * 0.475], [0, 0, Math.PI / 2])
    for (let r = 0; r < 3; r++) { const n = [1, 6, 11][r]; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = r * 0.0195; f.add(new THREE.SphereGeometry(0.0085, 10, 8), lamps, [2.722, 0.475 + Math.sin(a) * q, s * 0.475 + Math.cos(a) * q]) } }
    rail(f, [2.66, 0.47, s * 0.46], [2.64, 0.6, s * 0.43], 0.008, black)
    // Round mirror under the hoop
    const mz = s * 0.35
    const dish = new THREE.SphereGeometry(0.066, 32, 16, 0, TAU, 0, Math.PI / 2)
    dish.scale(1, 0.5, 1)
    f.add(dish, polished, [1.905, 1.1, mz], [0, 0, -Math.PI / 2])
    f.add(cyl(0.063, 0.063, 0.003, 32), mirrorMat, [1.903, 1.1, mz], [0, 0, Math.PI / 2])
    rail(f, [1.93, 1.11, mz], [1.97, 1.17, s * 0.3], 0.007, polished)
    f.bake()

    const t = part(5.6, 0.35, [-0.7, 0.3, s * 0.6])
    const fin = new THREE.Shape()
    fin.moveTo(0.27, 0.83); fin.lineTo(-0.1, 0.88); fin.bezierCurveTo(-0.34, 0.9, -0.36, 0.7, -0.16, 0.61); fin.lineTo(0.28, 0.585); fin.closePath()
    t.add(new THREE.ExtrudeGeometry(fin, { depth: 0.005, bevelEnabled: false }), sheet, [0, 0, s * 0.262])
    for (const [x, y] of [[0.22, 0.8], [0.22, 0.63], [-0.2, 0.83], [-0.17, 0.67]]) bolt(t, [x, y, s * 0.27], [Math.PI / 2, 0, 0])
    t.add(rbox(0.03, 0.055, 0.075, 0.008), tail, [-0.37, 0.865, s * 0.13])
    t.add(rbox(0.018, 0.065, 0.085, 0.006), black, [-0.35, 0.865, s * 0.13])
    t.bake()
  }
  const plate = part(5.6, 0.35, [-0.7, 0, 0])
  plate.add(rbox(0.006, 0.1, 0.2, 0.003), sheet, [-0.39, 0.76, 0], [0, 0, -0.15])
  rail(plate, [-0.36, 0.92, 0], [-0.385, 0.8, 0], 0.008, black)
  plate.bake()

  // Centre the wheelbase on the world origin
  root.position.x = -1.2
  const out = new THREE.Group()
  out.add(root)

  return {
    group: out,
    uniforms,
    lamps,
    set({ build, travel, steer, brake, lights, showActuator }) {
      for (const r of rods) {
        const t = easeInOut(clamp01((build - 1 - r.order * 0.75) / 0.5))
        r.mesh.morphTargetInfluences![0] = 1 - t
        // Rods arc over the pile instead of dragging through it
        r.mesh.position.y = Math.sin(t * Math.PI) * 0.28
      }
      uniforms.uPaint.value = clamp01(build - 2)
      for (const p of parts) {
        const raw = clamp01((build - p.start) / p.dur), t = easeOut(raw), k = 1 - t
        p.group.visible = raw > 0.001
        p.group.position.set(p.from[0] * k, p.from[1] * k, p.from[2] * k)
        p.group.rotation.set(p.spin[0] * k, p.spin[1] * k, p.spin[2] * k)
        p.group.scale.setScalar(Math.min(1, 0.02 + raw * 5))
      }
      const up = clamp01((build - 1.05) / 0.35) * (1 - clamp01((build - 3.75) / 0.2))
      stands.visible = up > 0.001
      stands.position.y = (easeOut(up) - 1) * 0.35
      for (const w of spinners) w.rotation.z = -travel / R
      for (const s of steerers) s.rotation.y = -steer * 0.5
      helmSpin.rotation.x = steer * 2.1
      pedal.rotation.z = brake * 0.3
      actRod.position.x = brake * 0.05 - 0.02
      actuator.visible = showActuator
      lamps.emissiveIntensity = 0.2 + lights * 5
      tail.emissiveIntensity = 0.5 + lights * 1.2 + Math.max(0, brake) * 5
    },
  }
}

export function mulberry(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The tkinter panel that runs on the car's touchscreen. */
function screenTexture() {
  return canvasTexture(800, 480, (c) => {
    c.fillStyle = '#d9d9d9'; c.fillRect(0, 0, 800, 480)
    c.fillStyle = '#4a5a78'; c.fillRect(0, 0, 800, 30)
    c.fillStyle = '#fff'; c.font = '18px sans-serif'; c.fillText('Electric Car Controller', 14, 21)
    c.strokeStyle = '#8a8a8a'; c.lineWidth = 2
    c.textAlign = 'center'
    for (const [y, t, v] of [[50, 'Speed', '20  %'], [230, 'Time', '5  s']] as const) {
      c.strokeRect(14, y, 772, 165)
      c.fillStyle = '#222'; c.font = '20px sans-serif'; c.fillText(t, 400, y + 30); c.fillText(v, 400, y + 145)
      c.fillStyle = '#efefef'
      for (const x of [34, 646]) { c.fillRect(x, y + 60, 120, 44); c.strokeRect(x, y + 60, 120, 44) }
      c.fillStyle = '#222'; c.fillText('Decrease', 94, y + 89); c.fillText('Increase', 706, y + 89)
      c.fillStyle = '#b4b4b4'; c.fillRect(190, y + 66, 420, 32)
      c.fillStyle = '#f2f2f2'; c.fillRect(v.startsWith('2') ? 270 : 320, y + 66, 56, 32)
    }
    c.fillStyle = '#efefef'; c.fillRect(34, 412, 240, 48); c.strokeRect(34, 412, 240, 48)
    c.fillStyle = '#222'; c.fillText('Start Car', 154, 443)
  })
}
