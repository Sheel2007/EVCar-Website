import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { canvasTexture } from './car'

/** The MCP4725 breakout from the photo, 1 unit tall. */
export function makeBoard(font: string) {
  const g = new THREE.Group()
  const W = 0.92, H = 1, D = 0.06
  const face = canvasTexture(942, 1024, (c) => {
    c.fillStyle = '#a3121f'; c.fillRect(0, 0, 942, 1024)
    // Copper pour reads as slightly lighter runs under the mask
    c.strokeStyle = '#bb2430'; c.lineWidth = 16; c.lineJoin = 'round'
    const run = (...p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke() }
    run(120, 100, 330, 100, 430, 220, 430, 420); run(120, 265, 260, 265, 300, 620, 520, 820); run(120, 430, 380, 430, 430, 500)
    run(120, 595, 330, 595, 430, 560); run(120, 760, 560, 760, 640, 640, 640, 520); run(620, 170, 720, 300, 620, 420)
    c.fillStyle = '#f3e9e6'; c.font = `600 58px ${font}, sans-serif`; c.textBaseline = 'middle'
    ;['OUT', 'GND', 'SCL', 'SDA', 'VCC', 'GND'].forEach((t, i) => c.fillText(t, 176, 100 + i * 165))
    c.save(); c.translate(860, 560); c.rotate(Math.PI / 2); c.textAlign = 'center'; c.font = `600 62px ${font}, sans-serif`; c.fillText('MCP4725', 0, 0); c.restore()
    c.strokeStyle = '#f3e9e6'; c.lineWidth = 5
    c.strokeRect(545, 735, 140, 190); c.font = `600 40px ${font}, sans-serif`; c.fillText('ADDR', 552, 960)
  })
  const mask = new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 })
  const edge = new THREE.MeshStandardMaterial({ color: 0x7a1018, roughness: 0.6 })
  const solder = new THREE.MeshStandardMaterial({ color: 0xd9dce1, roughness: 0.22, metalness: 1 })
  const chip = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.5 })
  const tan = new THREE.MeshStandardMaterial({ color: 0xb08f62, roughness: 0.5 })
  const gold = new THREE.MeshStandardMaterial({ color: 0xd7a848, roughness: 0.25, metalness: 1 })
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, rx = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); return o
  }
  add(new THREE.BoxGeometry(W, H, D), [edge, edge, edge, edge, mask, edge], 0, 0, 0)
  const px = (x: number) => (x / 942 - 0.5) * W, py = (y: number) => (0.5 - y / 1024) * H
  const box = (w: number, h: number, d: number, r = 0.008) => new RoundedBoxGeometry(w, h, d, 3, r)
  // Mounting holes
  for (const y of [105, 915]) { add(new THREE.CylinderGeometry(0.062, 0.062, D + 0.004, 40), chip, px(835), py(y), 0, Math.PI / 2); add(new THREE.TorusGeometry(0.068, 0.011, 10, 40), gold, px(835), py(y), D / 2) }
  // SOT-23-6
  add(box(0.15, 0.24, 0.085, 0.014), chip, px(530), py(480), 0.075)
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) add(box(0.075, 0.036, 0.018, 0.005), solder, px(530) + s * 0.105, py(480) + (i - 1) * 0.078, 0.04)
  // Passives
  const smd = (x: number, y: number, body: THREE.Material) => {
    add(box(0.072, 0.07, 0.05, 0.006), body, px(x), py(y), 0.055)
    for (const s of [1, -1]) add(box(0.076, 0.026, 0.054, 0.006), solder, px(x), py(y) + s * 0.046, 0.055)
  }
  smd(420, 175, chip); smd(530, 175, tan); smd(650, 175, tan); smd(700, 720, chip)
  for (let i = 0; i < 3; i++) add(box(0.1, 0.034, 0.012, 0.004), solder, px(615), py(778 + i * 52), 0.034)
  // Header and jumper leads
  add(box(0.1, 0.98, 0.1, 0.006), chip, px(100), 0, -0.08)
  const leads = new THREE.Group()
  leads.name = 'leads'
  g.add(leads)
  const lead = [0xd8d8dc, 0x1b1b1e, 0x8d8f96, 0xff6a00, 0xb81c25, 0x1b1b1e]
  for (let i = 0; i < 6; i++) {
    const y = py(100 + i * 165)
    const blob = add(new THREE.SphereGeometry(0.05, 20, 14), solder, px(100), y, D / 2 + 0.006); blob.scale.set(1, 1, 0.75)
    add(box(0.022, 0.022, 0.09, 0.003), solder, px(100), y, D / 2 + 0.035)
    add(box(0.094, 0.14, 0.4, 0.008), chip, px(100), y, -0.36)
    const c = new THREE.CatmullRomCurve3([[0, 0, -0.52], [0, 0, -0.75], [0.12 + i * 0.05, -0.3, -1.15 + i * 0.05], [0.3 + i * 0.09, -1.5, -1.3 + i * 0.05], [0.5 + i * 0.08, -4, -1.2]].map(([a, b, d]) => new THREE.Vector3(px(100) + a, y + b, d)))
    leads.add(new THREE.Mesh(new THREE.TubeGeometry(c, 60, 0.033, 12), new THREE.MeshStandardMaterial({ color: lead[i], roughness: 0.55 })))
  }
  return g
}
