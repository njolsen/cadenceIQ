import { useEffect, useRef } from 'react'
import { burst, CONFETTI, fadeAt, move } from '../../lib/ride/confetti'

const COLORS = ['--color-blue', '--color-pink', '--color-good', '--color-medium', '--color-navy']

function draw(ctx, p) {
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.rotate(p.turn)
  ctx.fillStyle = ctx.strokeStyle = p.color
  if (p.shape === 'strip') { ctx.scale(1, Math.cos(p.sway)); ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2) }
  if (p.shape === 'dot') { ctx.beginPath(); ctx.arc(0, 0, p.size / 3, 0, 7); ctx.fill() }
  if (p.shape === 'ring') {
    ctx.lineWidth = 1.8
    ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 7); ctx.stroke()
    ctx.setLineDash([1.6, 2.4]); ctx.beginPath(); ctx.arc(0, 0, p.size / 2 + 1.8, 0, 7); ctx.stroke()
  }
  ctx.restore()
}

// Confetti over the finished ride (CIQ-230), once, in the app's colours. Nothing with reduced motion.
export default function Confetti() {
  const canvas = useRef(null)
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const css = getComputedStyle(document.documentElement)
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1)
    el.width = w * dpr
    el.height = h * dpr
    let pieces = burst(w, h, COLORS.map(c => css.getPropertyValue(c).trim()), Math.random)
    let frame, last = null, total = 0
    const step = at => {
      const dt = last == null ? 0 : Math.min(0.05, (at - last) / 1000)
      last = at
      total += dt
      pieces = pieces.map(p => move(p, dt))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.globalAlpha = fadeAt(total)
      for (const p of pieces) if (p.delay <= 0 && p.y < h + 20) draw(ctx, p)
      if (total < CONFETTI.LASTS_S) frame = requestAnimationFrame(step)
      else ctx.clearRect(0, 0, w, h)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={canvas} data-testid="confetti" aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none z-20" />
}
