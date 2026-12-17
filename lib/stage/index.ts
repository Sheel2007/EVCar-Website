import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { canvasTexture, makeCar } from './car'
import { makeWorld } from './world'
import { makeBoard } from './board'
import { mountLabels } from './labels'
import { live } from '../throttle'
import { mountSteps } from '../steps'

/*
 * One scene, driven by scroll. Every element with [data-shot] names a shot
 * below. When that element is centred in the window its shot is fully on, and
 * in between the two neighbouring shots are blended. lib/steps.ts plays the
 * scroll from one to the next.
 */
interface Shot {
  az: number; el: number; r: number // camera orbit in degrees, metres
  tx: number; ty: number; tz: number // orbit target
  sx: number; sy: number // shift the subject across the frame, fraction of width / height
  build: number; booth: number; night: number; cruise: number
  steer: number; brake: number; scan: number; title: number; board: number; fov: number
  up: number // extra lift on phones, where a tall panel covers the lower half
}
const base: Shot = { az: 35, el: 9, r: 5, tx: 0, ty: 0.6, tz: 0, sx: 0, sy: 0, build: 6, booth: 0, night: 0, cruise: 0, steer: 0, brake: 0, scan: 0, title: 0, board: 0, fov: 32, up: 0 }
const shop: Shot = { ...base, booth: 1, sx: 0.2, el: 16, r: 6.6, ty: 0.45 }

const SHOTS: Record<string, Shot> = {
  hero: { ...base, az: 44, el: 4.5, r: 5.1, ty: 0.68, sx: 0.03, sy: -0.04, up: -0.1, title: 1 },
  intro: { ...base, az: -122, el: 12, r: 5.9, ty: 0.6, sx: 0.18 },
  rods: { ...shop, az: 64, el: 33, r: 7.4, ty: 0.1, build: 0.9 },
  frame: { ...shop, az: 52, el: 15, build: 2 },
  paint: { ...shop, az: 22, el: 12, r: 6, build: 3 },
  motor: { ...shop, az: 146, el: 20, r: 4.1, tx: -0.65, ty: 0.5, build: 4 },
  electrics: { ...shop, az: -30, el: 29, r: 5.3, tx: 0.55, ty: 0.5, build: 5, sx: 0.2 },
  panels: { ...shop, az: 27, el: 11, r: 5.7, build: 6 },
  board: { ...shop, az: 128, el: 17, r: 8.2, tx: 0, ty: 0.75, board: 1, sx: 0.21 },
  drive: { ...base, az: 152, el: 9, r: 5.4, tx: 0.3, ty: 0.75, sx: 0.17, night: 0.35, up: 0.11 },
  roadmap: { ...base, az: 60, el: 12, r: 6, sx: 0.16, night: 0.75, cruise: 0.25 },
  brake: { ...base, az: -128, el: 33, r: 2.3, tx: 0.72, ty: 0.42, tz: 0, sx: 0.2, build: 5, night: 0.62, cruise: 0.12, brake: 1 },
  steer: { ...base, az: 28, el: 24, r: 5, tx: 0.5, ty: 0.5, sx: 0.17, night: 0.78, cruise: 0.3, steer: 1 },
  auto: { ...base, az: 171, el: 17, r: 7.6, tx: 1.2, ty: 0.7, sx: 0.12, night: 1, cruise: 0.7, scan: 1 },
  end: { ...base, az: 197, el: 5, r: 7.2, ty: 1.0, sx: 0, sy: -0.1, night: 0.12, cruise: 0.55 },
}
const KEYS = Object.keys(base) as (keyof Shot)[]

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))

export interface StageHandle { dispose(): void }

export function mountStage(canvas: HTMLCanvasElement, labelHost: HTMLElement, fonts: { display: string; text: string; script: string }, onReady: () => void): StageHandle {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const low = matchMedia('(pointer: coarse)').matches || innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: low, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  let dpr = Math.min(devicePixelRatio || 1, low ? 1.6 : 1.75)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.08, 120)
  scene.add(camera)

  /* Reflections: a few soft boxes, warm low on one side, so candy paint has something to show */
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x2b2733)
  const lampBox = (w: number, h: number, pos: [number, number, number], col: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }))
    m.position.set(...pos); m.lookAt(0, 0, 0); studio.add(m)
  }
  lampBox(9, 2.2, [0, 7, 1.5], 0xffffff, 7); lampBox(9, 0.7, [0, 5, -5], 0xffffff, 8)
  lampBox(3, 5, [8, 2, 4], 0xe8e6ff, 3); lampBox(12, 1.6, [-4, 1.1, -8], 0xff8f5a, 4.5)
  lampBox(5, 2.4, [-8, 2.5, 2], 0xd8c4ff, 2.6); lampBox(8, 1.5, [2, 2.2, 8], 0xffffff, 3.2)
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(20, 32), new THREE.MeshBasicMaterial({ color: 0x2c2829 }))
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -1.5; studio.add(gnd)
  const pm = new THREE.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(studio, 0.015).texture
  pm.dispose()

  const key = new THREE.DirectionalLight(0xffffff, 3)
  key.castShadow = true
  key.shadow.mapSize.setScalar(low ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.4, bottom: -2.4, near: 1, far: 16 })
  key.shadow.bias = -0.0012
  key.shadow.normalBias = 0.03
  key.shadow.radius = 5
  scene.add(key, key.target)
  const fill = new THREE.HemisphereLight(0xbfb4ff, 0x4a3a34, 0.6)
  scene.add(fill)

  const world = makeWorld(low)
  scene.add(world.group)
  const car = makeCar({ scriptFont: fonts.script, low })
  scene.add(car.group)

  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(9, 6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }))
  catcher.position.y = 0.002
  catcher.receiveShadow = true
  // Soft occlusion under the car
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, opacity: 0.6,
    map: canvasTexture(256, 128, (c) => {
      c.filter = 'blur(11px)'; c.fillStyle = 'rgba(0,0,0,.75)'
      c.beginPath(); c.roundRect(60, 38, 160, 52, 20); c.fill()
      c.fillStyle = '#000'; c.fillRect(186, 14, 30, 22); c.fillRect(186, 92, 30, 22); c.fillRect(44, 54, 32, 20)
    }),
  }))
  ao.position.y = 0.003
  scene.add(catcher, ao)

  /* Title set in the scene, so the car and the flowers stand in front of it */
  const title = new THREE.Group()
  const lineMat = (text: string) => {
    const font = `400 320px ${fonts.display}, sans-serif`
    const c = document.createElement('canvas').getContext('2d')!
    c.font = font
    const m0 = c.measureText(text), pad = 34, up = Math.ceil(m0.actualBoundingBoxAscent) + pad
    const w = Math.ceil(m0.width) + pad * 2, h = up + Math.ceil(m0.actualBoundingBoxDescent) + pad
    const map = canvasTexture(w, h, (k) => { 
      k.font = font; k.fillStyle = '#fff'
      // A soft plum edge keeps the letters clear of the bright sky
      k.shadowColor = 'rgba(70,40,60,.55)'; k.shadowBlur = 30
      k.fillText(text, pad, up)
    })
    map.generateMipmaps = true
    // Comes out as --sun (near enough) once the film curve has been applied
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w / h, 1), new THREE.MeshBasicMaterial({ map, transparent: true, color: new THREE.Color(1.87, 0.646, 0.118), depthWrite: false }))
    m.userData.aspect = w / h
    m.userData.px = h
    return m
  }
  const wide = [lineMat('Grace Hopper EV')], tall = [lineMat('Grace'), lineMat('Hopper EV')]
  title.add(...wide, ...tall)
  camera.add(title)

  const board = makeBoard(fonts.text)
  camera.add(board)

  /* Post: light bloom for lamps and the low sun. Skipped on phones. */
  const composer = low ? null : new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }))
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.55, 2.2)
  if (composer) {
    composer.addPass(new RenderPass(scene, camera))
    // Bloom smears a single bad pixel across the frame, so catch NaN and runaway highlights first
    composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; bvec3 ok = lessThan(abs(c), vec3(1e4));
          gl_FragColor = vec4(all(ok) ? min(max(c, 0.), 24.) : vec3(0.), 1.); }`,
    }))
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
  }

  /* ------------------------------------------------------------------ layout */
  let W = 1, H = 1, portrait = false
  let marks: { y: number; shot: Shot; name: string }[] = []
  const cover = [...document.querySelectorAll<HTMLElement>('[data-opaque]')]
  let covers: [number, number][] = []
  const labels = mountLabels(labelHost)
  let copyEnd = 0
  const measure = () => {
    labels.measure()
    const copy = document.querySelector('.booth .copy')!.getBoundingClientRect()
    copyEnd = portrait ? 0 : copy.right + 16
    marks = [...document.querySelectorAll<HTMLElement>('[data-shot]')].map((el) => {
      const b = el.getBoundingClientRect(), name = el.dataset.shot!
      return { y: b.top + scrollY + b.height / 2 - innerHeight / 2, shot: SHOTS[name], name }
    })
    covers = cover.map((el) => { const b = el.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY] })
  }
  const resize = () => {
    // Height comes from the fixed canvas (100lvh), so mobile toolbars don't jolt it
    W = canvas.clientWidth; H = canvas.clientHeight
    portrait = W / H < 0.9
    renderer.setPixelRatio(dpr)
    renderer.setSize(W, H, false)
    composer?.setPixelRatio(dpr)
    composer?.setSize(W, H)
    camera.aspect = W / H
    measure()
    dirty = true
  }

  /* ------------------------------------------------------------------- input */
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 }
  // Dragging orbits the camera. The car itself always points down the road.
  let spinV = 0, yaw = 0, pitch = 0, dragging = false, px = 0, py = 0
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1 }
    if (dragging) {
      spinV = (e.clientX - px) * 0.0075; yaw += spinV; px = e.clientX
      if (e.pointerType === 'mouse') pitch = Math.min(0.75, Math.max(-0.3, pitch + (e.clientY - py) * 0.004))
      py = e.clientY; dirty = true
    }
  }
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('a,button,input,label,[data-solid],p,h1,h2,h3,figure')) return
    dragging = true; px = e.clientX; py = e.clientY; spinV = 0; document.documentElement.classList.add('is-turning')
  }
  const onUp = () => { dragging = false; document.documentElement.classList.remove('is-turning') }
  addEventListener('pointermove', onMove, { passive: true })
  addEventListener('pointerdown', onDown)
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onUp)

  /* -------------------------------------------------------------------- loop */
  const cur: Shot = { ...SHOTS.hero }
  let pos = scrollY, travel = 0, speed = 0, last = performance.now(), raf = 0, dirty = true, slow = 0, frames = 0
  let intro = still ? 1 : 0, shown = false, gone = false

  let rest = 0 // 1 when the camera has arrived at a shot
  const sample = (y: number) => {
    let i = 0
    while (i < marks.length - 2 && y > marks[i + 1].y) i++
    const a = marks[i], b = marks[Math.min(i + 1, marks.length - 1)]
    let t = clamp01((y - a.y) / Math.max(1, b.y - a.y))
    // The photos hide the stage on the way to the last shot, so swap behind them
    if (still || b.name === 'end') t = t < 0.5 ? 0 : 1
    for (const k of KEYS) cur[k] = a.shot[k] + (b.shot[k] - a.shot[k]) * t
    rest = clamp01(Math.abs(t - 0.5) * 12 - 5)
    return t < 0.5 ? a.name : b.name
  }

  const tmp = new THREE.Vector3(), sunDusk = new THREE.Color(0xffa36b), sunNight = new THREE.Color(0x9aa6ff), sunBooth = new THREE.Color(0xffffff)

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - last) / 1000)
    const real = now - last
    last = now
    const top = scrollY, bottom = top + innerHeight
    const covered = covers.some(([a, b]) => a <= top + 60 && b >= top + 60)
    if (covered) document.documentElement.dataset.scene = 'photos'
    const hidden = covers.some(([a, b]) => a <= top && b >= bottom)
    // Reveal once a few frames are up, or straight away if the photos cover the stage
    if (!shown && (frames >= 4 || hidden)) { shown = true; canvas.dataset.ready = 'true'; onReady() }
    if (document.hidden || hidden) return

    const before = pos
    pos = still ? top : damp(pos, top, 9, dt)
    if (Math.abs(pos - top) < 0.3) pos = top
    if (still && shown && !dirty && before === pos && !live.running) return
    dirty = false
    const name = sample(pos)
    if (!covered && document.documentElement.dataset.scene !== name) document.documentElement.dataset.scene = name

    if (shown) intro = Math.min(1, intro + dt / 2.2)
    const open = 1 - Math.pow(1 - intro, 4)

    mouse.sx = damp(mouse.sx, still ? 0 : mouse.x, 3.5, dt)
    mouse.sy = damp(mouse.sy, still ? 0 : mouse.y, 3.5, dt)
    if (!dragging) {
      yaw += spinV; spinV *= Math.exp(-4 * dt)
      // Stay where you were left, then line up again on the way to the next scene
      if (Math.abs(pos - top) > 2) {
        spinV = 0
        yaw = damp(yaw, Math.round(yaw / (Math.PI * 2)) * Math.PI * 2, 4, dt)
        pitch = damp(pitch, 0, 4, dt)
      }
    }

    // The control panel owns the car's speed while it is on screen
    const volts = live.volts
    const pushed = volts > 0 ? Math.pow(clamp01((volts - 1.2) / 1.8), 1.3) * 9 : 0
    const want = pushed + (still ? 0 : cur.cruise * 9)
    speed = damp(speed, want, 1.5, dt)
    travel += speed * dt
    const time = still ? 4 : now / 1000

    const wob = cur.steer * (still ? 0.8 : Math.sin(time * 0.9))
    const brakeNow = cur.brake * (still ? 1 : smooth(clamp01(0.5 + 0.9 * Math.sin(time * 1.4))))
    car.set({ build: cur.build, travel, steer: wob, brake: brakeNow, lights: cur.night * (1 - cur.booth), showActuator: cur.brake > 0.35 })
    car.group.position.y = Math.sin(travel * 2.1) * 0.0025 * Math.min(1, speed / 4)

    world.u.uTime.value = time
    world.u.uTravel.value = travel
    world.u.uBooth.value = cur.booth
    world.u.uNight.value = cur.night
    world.u.uScan.value = cur.scan
    for (const p of world.plants) p.visible = cur.booth < 0.98

    // Light
    key.color.copy(sunDusk).lerp(sunNight, cur.night).lerp(sunBooth, cur.booth)
    const kI = 3.6 + (0.7 - 3.6) * cur.night
    key.intensity = kI + (2.6 - kI) * cur.booth
    tmp.set(-3.6, 3.1, -4.6).lerp(new THREE.Vector3(1.4, 7, 2.6), cur.booth)
    key.position.copy(tmp)
    const eI = 0.75 + (0.42 - 0.75) * cur.night
    scene.environmentIntensity = eI + (0.95 - eI) * cur.booth
    fill.intensity = (0.75 - 0.5 * cur.night) * (1 - cur.booth) + 0.7 * cur.booth
    ;(catcher.material as THREE.ShadowMaterial).opacity = 0.5 - 0.12 * cur.booth
    ;(ao.material as THREE.MeshBasicMaterial).opacity = clamp01((cur.build - 3.3) / 0.6) * 0.6
    bloom.strength = 0.26 * (1 - cur.booth)

    // Camera
    const az = THREE.MathUtils.degToRad(cur.az + mouse.sx * 3.5 + (1 - open) * 26) + yaw
    const el = Math.min(1.35, Math.max(0.026, THREE.MathUtils.degToRad(cur.el - mouse.sy * 1.6 + (1 - open) * 5) + pitch))
    const fit = portrait ? Math.min(2, 1.14 / camera.aspect ** 0.85) : Math.max(1, 1.5 / camera.aspect)
    const close = cur.brake
    const r = cur.r * (portrait ? 1 + 0.12 * cur.title : 1) * (fit + (Math.min(fit, 1.4) - fit) * close) * (1 + (1 - open) * 0.25)
    tmp.set(cur.tx, cur.ty, cur.tz)
    camera.position.set(tmp.x + Math.cos(az) * Math.cos(el) * r, tmp.y + Math.sin(el) * r, tmp.z + Math.sin(az) * Math.cos(el) * r)
    camera.position.y = Math.max(0.22, camera.position.y)
    camera.lookAt(tmp)
    camera.fov = cur.fov + Math.min(5, speed * 0.5)
    const shiftX = portrait ? 0 : cur.sx, shiftY = portrait ? 0.22 * clamp01((cur.sx - 0.03) * 10) - cur.sy * 1.7 + cur.up : cur.sy
    camera.setViewOffset(W, H, -shiftX * W, shiftY * H, W, H)
    camera.updateProjectionMatrix()

    camera.updateMatrixWorld()
    labels.update(name, rest, camera, W, H, copyEnd, portrait)

    // Title plane sits behind the car and scales to the window
    title.visible = cur.title > 0.01
    if (title.visible) {
      const d = portrait ? r + 4 : r + 2.6, vh = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), vw = vh * camera.aspect
      const gone = 1 - cur.title
      wide[0].visible = !portrait; tall.forEach((m) => (m.visible = portrait))
      const place = (m: THREE.Mesh, width: number, y: number) => {
        const h = width / m.userData.aspect
        m.scale.set(h, h, 1); m.position.set(-shiftX * vw, y * vh + gone * vh * 0.35, -d)
        ;(m.material as THREE.MeshBasicMaterial).opacity = clamp01(1.4 * cur.title)
        return h / vh
      }
      if (portrait) {
        const hh = place(tall[1], vw * 0.93, 0.165)
        // Same type size on both lines, stacked with a sliver between them
        const up = (hh * tall[0].userData.px) / tall[1].userData.px, k = up * vh * tall[0].userData.aspect
        place(tall[0], k, 0.165 + (hh + up) / 2 - 0.012)
        tall[0].position.x = -(vw * 0.93 - k) / 2
      } else place(wide[0], vw * 0.955, 0.272)
    }

    board.visible = cur.board > 0.01
    if (board.visible) {
      const b = cur.board, s = portrait ? 0.17 : 0.27
      const x = 0.03
      board.getObjectByName('leads')!.visible = !portrait
      board.scale.setScalar(s)
      board.position.set(portrait ? 0.02 : x, (portrait ? 0.015 : -0.02) - (1 - b) * 0.9, -1.15)
      board.rotation.set(0.1 + mouse.sy * 0.12 + (1 - b) * 1.2, -0.42 + mouse.sx * 0.25 + (still ? 0 : Math.sin(time * 0.6) * 0.05), 0.1)
    }

    if (composer) composer.render(dt)
    else renderer.render(scene, camera)

    // Drop resolution if the machine can't hold frame rate
    frames++
    if (frames > 40 && real < 200) {
      slow = slow * 0.96 + real * 0.04
      if (frames % 90 === 0 && slow > 24 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.82); resize() }
    }
  }

  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  ro.observe(document.body)
  resize()
  pos = scrollY
  // Build every shader up front, off the main thread where the browser can, so no scene stalls later
  if (composer) renderer.setRenderTarget(composer.readBuffer)
  const compiled = renderer.compileAsync(scene, camera).catch(() => {})
  renderer.setRenderTarget(null)
  compiled.then(() => { if (!gone) { last = performance.now(); raf = requestAnimationFrame(frame) } })
  const unstep = still ? undefined : mountSteps()
  if (process.env.NODE_ENV === 'development') (window as unknown as Record<string, unknown>).__stage = { scene, camera, cur, SHOTS, renderer, get info() { return { dpr, slow, frames } } }

  return {
    dispose() {
      gone = true
      cancelAnimationFrame(raf)
      unstep?.()
      labels.dispose()
      ro.disconnect()
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerdown', onDown)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onUp)
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        for (const k of m.material ? [m.material].flat() : []) k.dispose()
      })
      composer?.dispose()
      renderer.dispose()
    },
  }
}
