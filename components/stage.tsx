'use client'
import { useEffect, useRef } from 'react'

export function Stage() {
  const ref = useRef<HTMLCanvasElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let gone = false
    let handle: { dispose(): void } | undefined
    const root = document.documentElement
    root.style.overflow = 'hidden' // hold still until there is something to scroll through
    const reveal = () => { root.style.overflow = ''; root.removeAttribute('data-loading') }
    const css = getComputedStyle(document.documentElement)
    const display = css.getPropertyValue('--display').split(',')[0].trim()
    const text = css.getPropertyValue('--text').split(',')[0].trim()
    const script = css.getPropertyValue('--script').split(',')[0].trim()
    ;(async () => {
      try {
        // Canvas textures need the real fonts in hand before they are drawn
        await Promise.all([document.fonts.load(`100px ${display}`), document.fonts.load(`600 40px ${text}`), document.fonts.load(`100px ${script}`)])
        const { mountStage } = await import('@/lib/stage')
        if (gone || !ref.current || !labels.current) return
        handle = mountStage(ref.current, labels.current, { display, text, script }, reveal)
      } catch (err) {
        console.warn('3D view unavailable, showing photos instead.', err)
        root.classList.add('no-stage')
        reveal()
      }
    })()
    return () => { gone = true; root.style.overflow = ''; handle?.dispose() }
  }, [])
  return <div aria-hidden="true"><canvas ref={ref} className="stage" /><div className="shade" /><div ref={labels} className="labels" /></div>
}
