'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { code, live, plan, targetVolts, VCC } from '@/lib/throttle'

const W = 420, H = 132

export function Throttle() {
  const [speed, setSpeed] = useState(40)
  const [hold, setHold] = useState(5)
  const [run, setRun] = useState<{ t: number; v: number } | null>(null)
  const raf = useRef(0)
  const ticks = useMemo(() => plan(speed, hold), [speed, hold])
  const end = ticks[ticks.length - 1].t

  const stop = () => {
    cancelAnimationFrame(raf.current)
    live.volts = 0
    live.running = false
    setRun(null)
  }
  const start = () => {
    const t0 = performance.now()
    live.running = true
    const step = () => {
      const t = (performance.now() - t0) / 1000
      let v = 0
      for (const k of ticks) { if (k.t <= t) v = k.v; else break }
      live.volts = v
      if (t >= end + 0.4) return stop()
      setRun({ t, v })
      raf.current = requestAnimationFrame(step)
    }
    step()
  }
  useEffect(() => () => stop(), [])

  const x = (t: number) => (t / end) * W
  const y = (v: number) => H - (v / VCC) * H
  const path = ticks.reduce((d, k, i) => (i ? `${d}H${x(k.t).toFixed(1)}V${y(k.v).toFixed(1)}` : `M0 ${H}V${y(k.v).toFixed(1)}`), '')
  const volts = run?.v ?? 0

  return (
    <div className="panel" data-solid>
      <div className="readout">
        <p><strong>{volts.toFixed(2)}</strong> volts to the throttle port</p>
        <p>{code(volts)} of 4095 written to the DAC</p>
      </div>
      <svg viewBox={`0 -4 ${W} ${H + 8}`} className="trace" preserveAspectRatio="none" role="img" aria-label={`Voltage climbs from 1.5 to ${targetVolts(speed).toFixed(2)} volts, holds for ${hold} seconds, then steps back to zero.`}>
        <line x1="0" x2={W} y1={H} y2={H} />
        <path d={path} />
        {run && <path className="done" d={path} style={{ clipPath: `inset(-8px ${100 - Math.min(100, (run.t / end) * 100)}% -8px 0)` }} />}
      </svg>
      <div className="pair">
      <label>
        <span>Speed <output>{speed}%</output></span>
        <input type="range" min={0} max={100} step={5} value={speed} disabled={!!run} onChange={(e) => setSpeed(+e.target.value)} style={{ '--p': `${speed}%` } as React.CSSProperties} />
      </label>
      <label>
        <span>Time <output>{hold} s</output></span>
        <input type="range" min={0} max={15} step={1} value={hold} disabled={!!run} onChange={(e) => setHold(+e.target.value)} style={{ '--p': `${(hold / 15) * 100}%` } as React.CSSProperties} />
      </label>
      </div>
      <button type="button" onClick={run ? stop : start} className={run ? 'is-on' : ''}>{run ? 'Stop' : 'Start car'}</button>
    </div>
  )
}
