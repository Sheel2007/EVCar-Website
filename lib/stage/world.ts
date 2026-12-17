import * as THREE from 'three'
import { mulberry } from './car'

/*
 * The field and the paint booth are the same world. `booth` runs 0..1: plants
 * sink into the ground outward from the car and the sky bleaches to wall white.
 * `travel` scrolls the field past a car that never leaves the origin.
 */

const COMMON = /* glsl */ `
  uniform float uTime, uTravel, uBooth, uNight, uScan;
  uniform vec3 uBoothCol;
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+17.1; a*=.5; } return s; }
  // Flat by the road, rising into low hills either side
  float land(vec2 p){ float d = abs(p.y);
    return (smoothstep(3., 9., d) * .25 * n2(p * .35) + smoothstep(7., 30., d) * (1.2 + 3.2 * n2(p * .07 + 3.))) * (1. - uBooth); }
  vec3 haze(){ return mix(mix(vec3(.36,.125,.17), vec3(.060,.040,.105), uNight), uBoothCol, uBooth); }
`

const FOG = /* glsl */ `
  float fogAt(float d){ return 1. - exp(-pow(d * .027, 2.4)); }
`

export interface WorldUniforms {
  uTime: { value: number }
  uTravel: { value: number }
  uBooth: { value: number }
  uNight: { value: number }
  uScan: { value: number }
  uBoothCol: { value: THREE.Color }
}

export function makeWorld(low: boolean) {
  const group = new THREE.Group()
  const u: WorldUniforms = {
    uTime: { value: 0 }, uTravel: { value: 0 }, uBooth: { value: 0 }, uNight: { value: 0 }, uScan: { value: 0 },
    uBoothCol: { value: new THREE.Color(0xd3d2d6) },
  }
  const tail = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'

  /* Sky */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(90, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: u as never,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: COMMON + /* glsl */ `
        varying vec3 vD;
        float ridge(float a, float f, float s){ return fbm(vec2(a * f + s, s)) ; }
        void main(){
          vec3 d = normalize(vD);
          float y = max(d.y, 0.);
          vec3 sunDir = normalize(vec3(-.55, .07, -.83));
          float sun = max(dot(d, sunDir), 0.);
          vec3 low  = mix(vec3(.62,.16,.105), vec3(.16,.085,.19), uNight);
          vec3 mid  = mix(vec3(.20,.070,.215), vec3(.045,.032,.10), uNight);
          vec3 high = mix(vec3(.030,.026,.125), vec3(.010,.010,.035), uNight);
          vec3 c = mix(haze(), low, smoothstep(.0, .06, y));
          c = mix(c, mid, smoothstep(.04, .24, y));
          c = mix(c, high, smoothstep(.18, .62, y));
          c += vec3(1.,.42,.16) * (pow(sun, 9.) * .2 + pow(sun, 90.) * .8) * (1. - uNight * .85);
          // Long flat clouds, lit from underneath
          vec2 q = d.xz / (d.y + .16);
          float cl = fbm(q * vec2(.9, 2.1) + vec2(uTime * .006 - uTravel * .0015, 0.));
          float body = smoothstep(.50, .78, cl) * smoothstep(.02, .16, y) * (1. - smoothstep(.55, .95, y));
          float lit = smoothstep(.2, 1., sun) * .8 + .3;
          vec3 cc = mix(vec3(.15,.065,.19), vec3(.85,.27,.20), lit * (1. - smoothstep(.1,.5,y)));
          cc = mix(cc, vec3(.06,.045,.10), uNight);
          c = mix(c, cc, body * .75);
          float st = step(.9975, h2(floor(d.xz / (d.y + .3) * 190.)));
          c += st * uNight * smoothstep(.12, .5, y) * .6;
          // Two ridgelines in the haze
          float a = atan(d.z, d.x);
          float t = uTravel * .0006;
          float r1 = .035 + .10 * ridge(cos(a) * 2. + t, 2.2, 4.), r2 = .005 + .085 * ridge(sin(a) * 2.5 + cos(a) + t * 2., 3., 9.);
          c = mix(c, mix(haze(), mid, .55), smoothstep(r1, r1 - .004, d.y));
          c = mix(c, mix(haze(), mid * .55, .6), smoothstep(r2, r2 - .004, d.y));
          vec3 wall = uBoothCol * (1. + .10 * smoothstep(-.1, .6, d.y));
          c = mix(c, wall, uBooth);
          gl_FragColor = vec4(c, 1.); ${tail}
        }`,
    }),
  )
  sky.renderOrder = -10
  sky.frustumCulled = false
  group.add(sky)

  /* Ground */
  const g = new THREE.PlaneGeometry(120, 120, low ? 90 : 160, low ? 90 : 160).rotateX(-Math.PI / 2)
  const ground = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u as never,
    vertexShader: COMMON + /* glsl */ `
      varying vec3 vW; varying float vDist;
      void main(){ vec3 p = position; p.y = land(vec2(p.x + uTravel, p.z)) - .004; vW = p;
        vec4 mv = modelViewMatrix * vec4(p, 1.); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: COMMON + FOG + /* glsl */ `
      varying vec3 vW; varying float vDist;
      void main(){
        vec2 p = vec2(vW.x + uTravel, vW.z);
        float near = 1. - smoothstep(6., 26., vDist);
        vec3 soil = mix(vec3(.030,.028,.026), vec3(.062,.058,.040), fbm(p * 1.4));
        soil = mix(soil, vec3(.13,.065,.14), .55 * smoothstep(5., 18., abs(p.y)));
        float edge = 1.95 + .10 * (n2(p * vec2(2.2, 1.)) - .5);
        float road = 1. - smoothstep(edge - .05, edge + .08, abs(p.y));
        float grit = mix(.5, h2(floor(p * 170.)), near);
        vec3 tar = vec3(.047,.045,.052) * (.72 + .5 * grit) * (.8 + .4 * fbm(p * .9));
        float line = smoothstep(.052, .042, abs(abs(p.y) - 1.68));
        float wear = smoothstep(.28, .5, fbm(p * 5.));
        tar = mix(tar, vec3(.52,.50,.47), line * wear * .8 * (1. - smoothstep(0., .45, uBooth)));
        vec3 c = mix(soil, tar, road);
        vec3 amb = mix(vec3(1.05,.78,.90), vec3(.34,.30,.55), uNight);
        c *= amb * 1.5;
        // Headlamp pool
        vec2 b = vW.xz - vec2(1.4, 0.);
        float beam = smoothstep(0., 2.2, b.x) * exp(-b.x * .16) * smoothstep(.62 * b.x + .7, .2 * b.x, abs(b.y));
        c += (mix(soil, tar, road) * 9.) * vec3(1., .87, .66) * beam * uNight;
        // Planned perception pass: range rings crossing the ground
        float rr = length(vW.xz), w = fract(rr * .11 - uTime * .22);
        float ring = smoothstep(.93, 1., w) * exp(-rr * .07) + smoothstep(.985,1.,w) ;
        c += vec3(1., .40, .06) * ring * uScan * .55 * smoothstep(1.2, 2.2, rr) * exp(-rr*.05);
        c = mix(c, haze(), fogAt(vDist));
        // Booth floor: pale concrete with the steel grate from the real booth
        float rad = length(vW.xz);
        vec3 fl = uBoothCol * mix(.80, 1., smoothstep(2.5, 13., rad));
        fl *= .985 + .03 * fbm(vW.xz * 3.);
        vec2 gp = vW.xz;
        float inG = step(abs(gp.x), 2.35) * step(abs(gp.y), 1.1);
        vec2 gf = abs(fract(gp * vec2(11., 34.)) - .5);
        float bar = 1. - smoothstep(.30, .38, gf.x) * 1. ; 
        float hole = smoothstep(.5, .42, gf.x) * smoothstep(.44, .34, gf.y);
        float aa = 1. - smoothstep(7., 16., vDist);
        vec3 gr = mix(vec3(.17), mix(vec3(.25), vec3(.035), hole), aa);
        float frame = step(2.31, abs(gp.x)) + step(1.06, abs(gp.y)) + step(abs(gp.x - .78), .012) + step(abs(gp.x + .78), .012);
        gr = mix(gr, vec3(.22), clamp(frame, 0., 1.));
        fl = mix(fl, gr, inG * .92);
        c = mix(c, fl, uBooth);
        gl_FragColor = vec4(c, 1.); ${tail}
      }`,
  }))
  ground.frustumCulled = false
  group.add(ground)

  /* Plants: alliums and grass, wrapped around the car as it travels */
  const SPAN = 80
  const plantVert = (wind: number) => COMMON + /* glsl */ `
    attribute vec4 aPlace; attribute vec3 aTint; attribute float aPart;
    varying vec3 vC; varying float vDist; varying float vLit;
    void main(){
      float x = mod(aPlace.x - uTravel + ${SPAN / 2}., ${SPAN}.) - ${SPAN / 2}.;
      vec3 root = vec3(x, 0., aPlace.y);
      float r = length(root.xz);
      // Sink outward from the car as the booth arrives, regrow the other way
      float grow = 1. - smoothstep(0., 1., clamp(uBooth * 3.2 - r * .045, 0., 1.));
      grow *= smoothstep(${low ? '3.4, 5.0' : '2.2, 3.5'}, distance(root.xz, cameraPosition.xz));
      vec3 p = position * aPlace.z; 
      float ca = cos(aPlace.w * 6.283), sa = sin(aPlace.w * 6.283);
      p.xz = mat2(ca, -sa, sa, ca) * p.xz;
      vec3 nn = normal; nn.xz = mat2(ca, -sa, sa, ca) * nn.xz;
      float gust = sin(uTime * 1.3 + x * .55 + aPlace.y * .7) + .5 * sin(uTime * 2.7 + x * 1.7 + aPlace.w * 9.);
      float h = max(p.y, 0.);
      p.x += gust * ${wind.toFixed(3)} * h * h * 1.6; p.z += gust * ${(wind * 0.6).toFixed(3)} * h * h;
      p *= grow;
      p += root; p.y += land(vec2(x + uTravel, aPlace.y));
      vec4 mv = viewMatrix * vec4(p, 1.); vDist = -mv.z; gl_Position = projectionMatrix * mv;
      vec3 sun = normalize(vec3(-.55, .35, -.75));
      float back = pow(max(dot(normalize(p - cameraPosition), normalize(vec3(-.55,.1,-.83))), 0.), 3.);
      vLit = .42 + .55 * max(dot(nn, sun), 0.) + back * .75;
      vLit *= mix(.35, 1., smoothstep(0., .45, position.y));
      vec3 stem = vec3(.085,.105,.055);
      vC = mix(stem, aTint, aPart);
      vC = mix(vC, vC * vec3(1.5,.95,.75), back * .6);
      // Headlamps catch the verge
      vec2 b = root.xz - vec2(1.4, 0.);
      float beam = smoothstep(0., 2.5, b.x) * exp(-b.x * .12) * smoothstep(.75 * b.x + 1.4, .25 * b.x, abs(b.y));
      vLit = vLit * mix(.92, .17, uNight) + beam * uNight * 1.8;
      // Plants right by the lens fall into shadow and frame the shot
      vLit *= mix(.16, 1., smoothstep(1.6, 4.4, distance(root, cameraPosition)));
      float w = fract(r * .11 - uTime * .22);
      vC += vec3(1.6,.6,.08) * smoothstep(.95, 1., w) * exp(-r * .05) * uScan * h;
    }`
  const plantFrag = COMMON + FOG + /* glsl */ `
    varying vec3 vC; varying float vDist; varying float vLit;
    void main(){ vec3 c = vC * vLit * mix(vec3(1.25,1.02,1.1), vec3(.75,.72,1.1), uNight);
      gl_FragColor = vec4(mix(c, haze(), fogAt(vDist)), 1.); ${tail} }`

  const rnd = mulberry(20)
  const tri = (pos: number[], nor: number[], prt: number[], a: number[], b: number[], c: number[], n: number[], k: number) => {
    pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { nor.push(...n); prt.push(k) }
  }
  const build = (pos: number[], nor: number[], prt: number[]) => {
    const q = new THREE.InstancedBufferGeometry()
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    q.setAttribute('aPart', new THREE.Float32BufferAttribute(prt, 1))
    return q
  }

  // A pompom head is a ball of small florets on a bent stem
  const allium = () => {
    const pos: number[] = [], nor: number[] = [], prt: number[] = []
    const H = 0.62
    tri(pos, nor, prt, [-0.006, 0, 0], [0.006, 0, 0], [0.004, H, 0], [0, 0.5, 0.8], 0)
    tri(pos, nor, prt, [-0.006, 0, 0], [0.004, H, 0], [-0.004, H, 0], [0, 0.5, 0.8], 0)
    tri(pos, nor, prt, [0, 0, -0.006], [0, 0, 0.006], [0, H, 0], [0.8, 0.5, 0], 0)
    // Dark core so the ball never reads as hollow
    const core = new THREE.IcosahedronGeometry(0.049, 1).attributes.position
    for (let i = 0; i < core.count; i += 3) {
      const v = [0, 1, 2].map((k) => [core.getX(i + k), core.getY(i + k) + H, core.getZ(i + k)])
      tri(pos, nor, prt, v[0], v[1], v[2], new THREE.Vector3(v[0][0], v[0][1] - H, v[0][2]).normalize().toArray(), 0.45)
    }
    const N = low ? 46 : 84
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996
      const n = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
      const R0 = 0.058 * (0.85 + rnd() * 0.3)
      const t1 = new THREE.Vector3(0.3, 1, 0.2).cross(n).normalize(), t2 = n.clone().cross(t1)
      const c = n.clone().multiplyScalar(R0), s = 0.0175
      const at = (u: number, v: number, o: number) => c.clone().addScaledVector(t1, u * s).addScaledVector(t2, v * s).addScaledVector(n, o * s).add(new THREE.Vector3(0, H, 0)).toArray()
      const shade = n.toArray()
      const tone = 0.72 + rnd() * 0.28
      tri(pos, nor, prt, at(-1, -0.2, 0.3), at(1, -0.2, 0.3), at(0, 0, -0.9), shade, tone)
      tri(pos, nor, prt, at(0, 1, 0.3), at(-0.9, -0.7, 0.3), at(0.1, 0, -0.3), shade, tone)
      tri(pos, nor, prt, at(0, 1, 0.3), at(0.1, 0, -0.3), at(0.9, -0.7, 0.3), shade, tone)
    }
    return build(pos, nor, prt)
  }
  const tuft = () => {
    const pos: number[] = [], nor: number[] = [], prt: number[] = []
    for (let i = 0; i < (low ? 5 : 9); i++) {
      const a = rnd() * 6.28, l = 0.16 + rnd() * 0.3, b = 0.05 + rnd() * 0.14, o = [(rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.16]
      const dx = Math.cos(a), dz = Math.sin(a), w = 0.0075
      const A = [o[0] - dz * w, 0, o[1] + dx * w], B = [o[0] + dz * w, 0, o[1] - dx * w]
      const C = [o[0] + dx * b * 0.4 - dz * w * 0.8, l * 0.6, o[1] + dz * b * 0.4 + dx * w * 0.8], D = [o[0] + dx * b * 0.4 + dz * w * 0.8, l * 0.6, o[1] + dz * b * 0.4 - dx * w * 0.8]
      const E = [o[0] + dx * b, l, o[1] + dz * b], n = [dx * 0.5, 0.7, dz * 0.5]
      tri(pos, nor, prt, A, B, D, n, 0.55); tri(pos, nor, prt, A, D, C, n, 0.75); tri(pos, nor, prt, C, D, E, n, 1)
    }
    return build(pos, nor, prt)
  }
  const scatter = (geo: THREE.InstancedBufferGeometry, n: number, inner: number, spread: number, scale: [number, number], tints: number[], clump: number, wind: number) => {
    const place = new Float32Array(n * 4), tint = new Float32Array(n * 3)
    const cols = tints.map((t) => new THREE.Color(t)), c = new THREE.Color()
    const heads = Array.from({ length: 90 }, () => [(rnd() - 0.5) * SPAN, rnd() * spread, Math.floor(rnd() * cols.length)])
    for (let i = 0; i < n; i++) {
      let x = (rnd() - 0.5) * SPAN, d = Math.pow(rnd(), 1.75) * spread, k = Math.floor(rnd() * cols.length)
      if (rnd() < clump) { const hd = heads[Math.floor(rnd() * heads.length)]; x = hd[0] + (rnd() + rnd() - 1) * 4; d = Math.abs(hd[1] + (rnd() + rnd() - 1) * 2.2); if (rnd() < 0.8) k = hd[2] }
      place.set([x, (rnd() < 0.5 ? -1 : 1) * (inner + d), scale[0] + rnd() * (scale[1] - scale[0]), rnd()], i * 4)
      c.copy(cols[k]).multiplyScalar(0.8 + rnd() * 0.45)
      tint.set([c.r, c.g, c.b], i * 3)
    }
    geo.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4))
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3))
    geo.instanceCount = n
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u as never, side: THREE.DoubleSide, vertexShader: plantVert(wind), fragmentShader: plantFrag }))
    m.frustumCulled = false
    group.add(m)
    return m
  }
  const plants = [
    scatter(tuft(), low ? 6000 : 22000, 1.95, 26, [0.7, 1.5], [0x4f6138, 0x6d7040, 0x43513f, 0x7d6b48], 0.1, 0.12),
    scatter(allium(), low ? 1500 : 5200, 2.25, 24, [0.6, 1.35], [0xa66fd6, 0x8a5bc9, 0xcf7fbf, 0xd9a2d0, 0x6f4fb0], 0.62, 0.09),
  ]

  return { group, u, plants }
}
