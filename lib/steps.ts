/*
 * One gesture, one step. A flick of the wheel, a swipe or an arrow key plays the
 * scroll to the next scene, and the 3D view follows it. The photo section is an
 * ordinary page: it scrolls freely until you reach either end of it.
 */
const DURATION = 1250

const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2

export function mountSteps(): () => void {
  const root = document.documentElement
  let stops: number[] = []
  let free: [number, number] = [Infinity, Infinity]
  let raf = 0, from = 0, goal = 0, heading = 0

  const measure = () => {
    const vh = innerHeight, out: number[] = []
    for (const el of document.querySelectorAll<HTMLElement>('[data-shot]')) {
      const b = el.getBoundingClientRect(), top = b.top + scrollY
      out.push(top)
      // A scene too tall for the window gets a second stop at its foot
      if (b.height > vh + 24) out.push(top + b.height - vh)
    }
    const page = document.querySelector<HTMLElement>('[data-opaque]')
    if (page) {
      const b = page.getBoundingClientRect(), top = b.top + scrollY
      free = [top, Math.max(top, top + b.height - vh)]
      out.push(...free)
    }
    const max = root.scrollHeight - vh
    stops = [...new Set(out.map((y) => Math.round(Math.min(max, Math.max(0, y)))))].sort((a, b) => a - b)
    free = [Math.round(free[0]), Math.round(Math.min(max, free[1]))]
  }

  const go = (to: number) => {
    cancelAnimationFrame(raf)
    from = scrollY; goal = to; heading = Math.sign(to - from)
    const gap = Math.abs(to - from)
    if (gap < 1) { raf = 0; return }
    const ms = DURATION * Math.min(1, Math.max(0.35, gap / innerHeight))
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms))
      scrollTo({ top: from + (to - from) * ease(t), behavior: 'instant' })
      raf = t < 1 ? requestAnimationFrame(tick) : 0
    }
    raf = requestAnimationFrame(tick)
  }

  const next = (dir: number) => {
    const y = scrollY
    return dir > 0 ? stops.find((s) => s > y + 2) : stops.findLast((s) => s < y - 2)
  }
  const step = (dir: number) => { const to = next(dir); if (to !== undefined) go(to) }
  // True where the page should scroll like any other
  const roams = (dir: number) => dir > 0 ? scrollY >= free[0] - 1 && scrollY < free[1] - 1 : scrollY > free[0] + 1 && scrollY <= free[1] + 1
  const zoomed = () => (visualViewport?.scale ?? 1) > 1.01

  /* Wheel and trackpad. A trackpad keeps sending events long after the fingers
     lift, so after a step we wait for a fresh push: a pause, a speed-up, or a
     wheel that is still being turned at full rate. */
  let seen = 0, peak = 0, recent = 0, sum = 0, spent = false
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || zoomed() || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
    const size = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1)
    const dir = Math.sign(e.deltaY), now = performance.now()
    const fresh = now - seen > 160 || size > recent * 1.6 + 6
    seen = now
    if (raf) {
      e.preventDefault()
      peak = Math.max(peak, size); recent = recent * 0.7 + size * 0.3
      if (dir === -heading && size > 6) { spent = true; step(dir) }
      return
    }
    if (fresh) { spent = false; peak = 0; sum = 0; recent = size }
    peak = Math.max(peak, size); recent = recent * 0.7 + size * 0.3
    if (roams(dir)) { spent = true; return }
    e.preventDefault()
    if (spent && size < peak * 0.85) return
    sum += size
    if (sum < 6) return
    sum = 0; spent = true
    step(dir)
  }

  /* Touch */
  let ty = 0, tx = 0, hand: 'wait' | 'ours' | 'theirs' = 'theirs'
  const onTouchStart = (e: TouchEvent) => {
    hand = e.touches.length > 1 || zoomed() || (e.target as HTMLElement).closest('input') ? 'theirs' : 'wait'
    ty = e.touches[0].clientY; tx = e.touches[0].clientX
  }
  const onTouchMove = (e: TouchEvent) => {
    if (hand === 'theirs') return
    const dy = ty - e.touches[0].clientY, dx = tx - e.touches[0].clientX
    if (hand === 'wait') {
      if (Math.abs(dy) < 4 && Math.abs(dx) < 4) return
      if (Math.abs(dx) > Math.abs(dy) || (!raf && roams(Math.sign(dy)))) { hand = 'theirs'; return }
    }
    if (e.cancelable) e.preventDefault()
    if (hand === 'wait' && Math.abs(dy) > 14) {
      hand = 'ours'
      if (!raf || Math.sign(dy) === -heading) step(Math.sign(dy))
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
    const at = e.target as HTMLElement
    if (at.closest('input')) return
    if (e.key === ' ' && at.closest('a,button')) return
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === ' ' ? -1 : 0
    if (!dir || (!raf && roams(dir))) return
    e.preventDefault()
    if (!raf || dir === -heading) step(dir)
  }

  /* Anything else that moves the page (scrollbar, momentum, find in page) can
     leave it between scenes, so ease it onto the nearest one. */
  let idle = 0, held = false
  const settle = () => {
    clearTimeout(idle)
    idle = window.setTimeout(() => {
      if (raf || held || zoomed()) return
      const y = scrollY
      if (y >= free[0] - 1 && y <= free[1] + 1) return
      go(stops.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a), stops[0]))
    }, 180)
  }
  const hold = () => { held = true }
  const release = () => { held = false; settle() }

  const onClick = (e: MouseEvent) => {
    // Links take over from a step in progress
    if ((e.target as HTMLElement).closest('a[href^="#"]')) { cancelAnimationFrame(raf); raf = 0 }
  }

  // Keep the current scene in place when the window changes shape
  let width = innerWidth, height = innerHeight
  const refit = () => {
    const i = stops.findIndex((s) => Math.abs(s - scrollY) < 3), n = stops.length
    const resized = width !== innerWidth || height !== innerHeight
    width = innerWidth; height = innerHeight
    measure()
    if (resized && !raf && i >= 0 && stops.length === n) scrollTo({ top: stops[i], behavior: 'instant' })
  }
  const ro = new ResizeObserver(refit)
  ro.observe(document.body)
  measure()

  const off = new AbortController(), { signal } = off
  addEventListener('wheel', onWheel, { passive: false, signal })
  addEventListener('touchstart', onTouchStart, { passive: true, signal })
  addEventListener('touchmove', onTouchMove, { passive: false, signal })
  addEventListener('touchstart', hold, { passive: true, signal })
  addEventListener('touchend', release, { signal })
  addEventListener('touchcancel', release, { signal })
  addEventListener('keydown', onKey, { signal })
  addEventListener('click', onClick, { signal })
  addEventListener('scroll', settle, { passive: true, signal })
  addEventListener('resize', refit, { signal })
  return () => { off.abort(); ro.disconnect(); cancelAnimationFrame(raf); clearTimeout(idle) }
}
