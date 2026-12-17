/*
 * The numbers here are the ones in backend.py and frontend.py
 * (github.com/Sheel2007/EVCar): target = 2.5 V + speed% of 0.5 V, start at
 * 1.5 V, climb 0.1 V a second, hold, then step down 0.1 V every third of a second.
 */
export const VCC = 3.3
export const START = 1.5
export const STEP = 0.1

export const targetVolts = (speed: number) => 2.5 + 0.5 * (speed / 100)
export const code = (volts: number) => Math.trunc((Math.max(0, volts) / VCC) * 4095)

export interface Tick { t: number; v: number }

export function plan(speed: number, hold: number): Tick[] {
  const target = targetVolts(speed), out: Tick[] = [{ t: 0, v: START }]
  let v = START, t = 0
  while (v < target - 1e-9) { t += 1; v = Math.min(target, v + STEP); out.push({ t, v }) }
  // frontend.py sleeps for the duration inside volt(), then the ramp comes down
  t += hold
  while (v > 1e-9) { t += 1 / 3; v = Math.max(0, v - STEP); out.push({ t, v }) }
  return out
}

/** Read by the render loop every frame, written by the control panel. */
export const live = { volts: 0, running: false }
