import { useEffect, useRef, type PointerEvent } from 'react'
import { BED_SHAPES, BED_VOLUME_ML, bedDepthCm } from '../../domain/guide'
import { bedSceneHeight, drawBeds } from './bedScene'
import { useGuideT } from './useGuideT'
import { useReducedMotion } from './useReducedMotion'

const REST_YAW = 0.35
const TURN = Math.PI / 6
const BUTTON =
  'inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-stone-300 bg-white text-base font-semibold text-stone-800 hover:bg-stone-100 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700'

/**
 * ภาพ 3 มิติที่หมุนได้: กาแฟเท่ากันในกรวย ก้นแบน และตะกร้าเอสเปรสโซ
 * ใช้ 3 มิติเฉพาะตรงนี้ เพราะเป็นเรื่องรูปทรงล้วน ๆ — ขั้นตอนการชงใช้ภาพตัดขวาง 2 มิติที่เห็นน้ำไหลชัดกว่า
 */
export function Bed3D() {
  const gt = useGuideT()
  const reduced = useReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null)
  const yaw = useRef(REST_YAW)
  const drag = useRef<number | undefined>(undefined)
  const cm = (shape: (typeof BED_SHAPES)[number]) => bedDepthCm(shape).toFixed(1)

  function draw() {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const width = el.clientWidth || 320
    const height = bedSceneHeight(width)
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    if (el.width !== Math.round(width * dpr)) {
      el.width = Math.round(width * dpr)
      el.height = Math.round(height * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawBeds(ctx, width, height, yaw.current)
  }

  // หมุนเข้ามาหนึ่งครั้งเมื่อเลื่อนมาเห็นภาพ เพื่อบอกว่าหมุนได้ แล้วหยุด
  useEffect(() => {
    draw()
    window.addEventListener('resize', draw)
    let frame = 0
    let observer: IntersectionObserver | undefined
    if (!reduced && canvas.current && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return
        observer?.disconnect()
        const start = performance.now()
        const spin = (now: number) => {
          const p = Math.min(1, (now - start) / 1600)
          if (drag.current !== undefined) return
          yaw.current = REST_YAW - 1.5 * (1 - p) ** 3
          draw()
          if (p < 1) frame = requestAnimationFrame(spin)
        }
        frame = requestAnimationFrame(spin)
      }, { threshold: 0.6 })
      observer.observe(canvas.current)
    }
    return () => {
      window.removeEventListener('resize', draw)
      observer?.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [reduced])

  const turn = (by: number) => {
    yaw.current += by
    draw()
  }
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    drag.current = e.clientX
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (drag.current === undefined) return
    turn((e.clientX - drag.current) * 0.012)
    drag.current = e.clientX
  }
  const onUp = () => {
    drag.current = undefined
  }

  return (
    <section aria-label={gt('bed.title')} className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-800">
      <h3 className="text-lg font-bold">{gt('bed.title')}</h3>
      <p className="text-sm text-stone-700 dark:text-stone-300">{gt('bed.intro')}</p>
      <canvas
        ref={canvas}
        role="img"
        aria-label={BED_SHAPES.map((s) => gt('bed.aria', { shape: gt(`bed.${s}`), cm: cm(s) })).join(', ')}
        className="w-full cursor-grab touch-pan-y active:cursor-grabbing"
        style={{ aspectRatio: `320 / ${bedSceneHeight(320)}` }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <ul className="grid grid-cols-3 gap-2 text-center text-sm">
        {BED_SHAPES.map((s) => (
          <li key={s}>
            <span className="block font-semibold">{gt(`bed.${s}`)}</span>
            <span className="block text-stone-700 dark:text-stone-300">{gt('bed.depth', { cm: cm(s) })}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-2">
        <button type="button" className={BUTTON} aria-label={gt('bed.left')} onClick={() => turn(-TURN)}><span aria-hidden>↺</span></button>
        <button type="button" className={BUTTON} aria-label={gt('bed.right')} onClick={() => turn(TURN)}><span aria-hidden>↻</span></button>
      </div>
      <ul className="space-y-2 text-sm">
        {BED_SHAPES.map((s) => (
          <li key={s}><strong>{gt(`bed.${s}`)}:</strong> {gt(`bed.${s}.why`)}</li>
        ))}
      </ul>
      <p className="text-xs text-stone-600 dark:text-stone-400">{gt('bed.note', { ml: BED_VOLUME_ML })}</p>
    </section>
  )
}
