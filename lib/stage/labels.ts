import * as THREE from 'three'

/*
 * Names pinned to parts of the car, so nobody has to guess what they are
 * looking at. `at` is a point on the car in metres (same axes as car.ts),
 * `to` is how far the words sit from it, as a fraction of the window height.
 */
export interface Label { text: string; at: [number, number, number]; to: [number, number]; phone?: [number, number] | false }

export const LABELS: Record<string, Label[]> = {
  rods: [{ text: 'Bare steel tubes', at: [1.9, 0.06, -0.8], to: [0.06, -0.2], phone: [0.02, -0.1] }],
  frame: [
    { text: 'Roll bar', at: [1.19, 1.35, 0], to: [-0.16, -0.08], phone: [-0.1, -0.05] },
    { text: 'Windshield goes here', at: [1.95, 1.225, 0], to: [0.1, -0.13], phone: false },
    { text: 'Floor', at: [1.5, 0.28, 0.42], to: [-0.06, 0.2], phone: false },
    { text: 'Nose', at: [2.835, 0.6, 0.1], to: [0.05, -0.16], phone: [-0.02, -0.12] },
  ],
  paint: [
    { text: 'Metallic purple paint', at: [1.19, 1.33, -0.2], to: [0.1, -0.1], phone: [0.02, -0.06] },
    { text: 'Stands hold it off the floor', at: [1.88, 0.12, 0.5], to: [-0.1, 0.17], phone: false },
  ],
  motor: [
    { text: 'Electric motor', at: [0.49, 0.65, 0.05], to: [0.02, -0.34], phone: [0.06, -0.16] },
    { text: 'Back wheel', at: [-0.2, 0.45, 0.1], to: [-0.1, 0.24], phone: [-0.02, -0.15] },
    { text: 'Spring', at: [0.37, 0.75, 0], to: [-0.1, -0.22], phone: false },
  ],
  electrics: [
    { text: 'Battery', at: [2.6, 0.53, 0.2], to: [-0.2, 0.2], phone: [-0.09, -0.14] },
    { text: 'High-voltage cable', at: [1.5, 0.24, -0.48], to: [0.1, 0.16], phone: false },
    { text: 'Low-voltage wiring', at: [2.0, 0.63, 0.1], to: [-0.22, -0.16], phone: false },
    { text: 'Motor', at: [0.49, 0.66, 0], to: [0.12, -0.2], phone: [0.02, -0.12] },
  ],
  panels: [
    { text: 'Windshield', at: [2.1, 1.0, 0.1], to: [0.04, -0.26], phone: [-0.04, -0.13] },
    { text: 'Seat', at: [1.05, 1.02, 0], to: [-0.2, -0.16], phone: false },
    { text: 'Black body panels', at: [2.6, 0.67, 0.1], to: [0.12, -0.2], phone: false },
    { text: 'Headlight', at: [2.72, 0.475, 0.475], to: [-0.1, 0.2], phone: false },
  ],
  brake: [
    { text: 'Planned actuator', at: [1.75, 0.49, -0.02], to: [0.08, -0.2], phone: [0, 0.12] },
  ],
}

export function mountLabels(host: HTMLElement) {
  const NS = 'http://www.w3.org/2000/svg'
  const svg = host.appendChild(document.createElementNS(NS, 'svg'))
  const sets = Object.entries(LABELS).map(([shot, list]) => ({
    shot, on: 0,
    items: list.map((label) => {
      const line = svg.appendChild(document.createElementNS(NS, 'line')), dot = svg.appendChild(document.createElementNS(NS, 'circle'))
      dot.setAttribute('r', '4')
      const tag = host.appendChild(document.createElement('span'))
      tag.textContent = label.text
      return { label, line, dot, tag, w: 0, h: 0, at: new THREE.Vector3(label.at[0] - 1.2, label.at[1], label.at[2]) }
    }),
  }))
  const measure = () => { for (const s of sets) for (const i of s.items) { i.w = i.tag.offsetWidth; i.h = i.tag.offsetHeight } }
  const p = new THREE.Vector3()

  /** `weight` says how settled the camera is on `shot`, 0 to 1. `left` is where the copy ends. */
  const update = (shot: string, weight: number, camera: THREE.Camera, W: number, H: number, left: number, portrait: boolean) => {
    for (const s of sets) {
      const on = s.shot === shot ? weight : 0
      if (!on && !s.on) continue
      s.on = on
      for (const { label, line, dot, tag, w, h, at } of s.items) {
        const to = portrait ? label.phone : label.to
        p.copy(at).project(camera)
        const x = (p.x * 0.5 + 0.5) * W, y = (0.5 - p.y * 0.5) * H
        const seen = on > 0 && !!to && p.z < 1 && x > left && x < W && y > 0 && y < H
        const o = seen ? String(on) : '0'
        line.style.opacity = dot.style.opacity = tag.style.opacity = o
        if (!seen || !to) continue
        // Words sit centred on the end of the line and never leave the window or cover the copy
        const tx = Math.min(W - w / 2 - 16, Math.max(left + w / 2 + 8, x + to[0] * H))
        const ty = Math.min(H - h - 12, Math.max(to[1] < 0 ? 76 + h : 76, y + to[1] * H))
        tag.style.transform = `translate(${tx - w / 2}px, ${to[1] < 0 ? ty - h : ty}px)`
        line.setAttribute('x1', String(x)); line.setAttribute('y1', String(y))
        line.setAttribute('x2', String(tx)); line.setAttribute('y2', String(ty))
        dot.setAttribute('cx', String(x)); dot.setAttribute('cy', String(y))
      }
    }
  }
  return { measure, update, dispose: () => host.replaceChildren() }
}
