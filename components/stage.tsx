'use client'
import { useEffect, useRef } from 'react'

export function Stage() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let gone = false
    let handle: { dispose(): void } | undefined
    const css = getComputedStyle(document.documentElement)
    const display = css.getPropertyValue('--archivo').split(',')[0].trim()
    const script = css.getPropertyValue('--script').split(',')[0].trim()
    ;(async () => {
      try {
        // Canvas textures need the real fonts in hand before they are drawn
        await Promise.all([document.fonts.load(`800 100px ${display}`), document.fonts.load(`100px ${script}`), document.fonts.load(`600 40px ${display}`)])
        const { mountStage } = await import('@/lib/stage')
        if (gone || !ref.current) return
        handle = mountStage(ref.current, { display, script })
      } catch (err) {
        console.warn('3D view unavailable, showing photos instead.', err)
        document.documentElement.classList.add('no-stage')
      }
    })()
    return () => { gone = true; handle?.dispose() }
  }, [])
  return <div aria-hidden="true"><canvas ref={ref} className="stage" /><div className="shade" /></div>
}
