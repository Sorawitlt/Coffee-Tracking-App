import { useEffect, useRef, useState } from 'react'
import type { Method } from '../../domain/types'
import { METHOD_LABEL } from '../labels'
import { BrewerDrawing } from './BrewerDrawing'
import { SCENES, stateAt } from './scenes'
import { guideList, useGuideT } from './useGuideT'
import { useReducedMotion } from './useReducedMotion'

const ICON_BUTTON =
  'inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-base font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700'

/**
 * ภาพเคลื่อนไหวของวิธีชง: เล่นเองหนึ่งรอบแล้วหยุด (หยุด/เลื่อนทีละขั้นได้เสมอ)
 * ผู้ใช้ที่ตั้ง "ลดการเคลื่อนไหว" เห็นเป็นภาพนิ่งทีละขั้น และกดเล่นเองได้
 */
export function BrewAnimation({ method }: { method: Method }) {
  const gt = useGuideT()
  const reduced = useReducedMotion()
  const scenes = SCENES[method]
  const captions = guideList(`${method}.anim`, gt)
  const [playing, setPlaying] = useState(!reduced)
  // ตำแหน่ง = ขั้น + ความคืบหน้าในขั้น · ภาพนิ่งแสดงตอนจบขั้น
  const [at, setAt] = useState(() => (reduced ? { step: 0, p: 1, clock: 0 } : { step: 0, p: 0, clock: 0 }))
  const last = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!playing) return
    let frame = requestAnimationFrame(function tick(now) {
      // แท็บถูกพักไว้นาน = ไม่กระโดดข้ามขั้น
      const dt = Math.min(0.1, last.current === undefined ? 0 : (now - last.current) / 1000)
      last.current = now
      setAt((prev) => {
        const p = prev.p + dt / scenes[prev.step].sec
        const clock = prev.clock + dt
        if (p < 1) return { step: prev.step, p, clock }
        return prev.step < scenes.length - 1 ? { step: prev.step + 1, p: 0, clock } : { step: prev.step, p: 1, clock }
      })
      frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
      last.current = undefined
    }
  }, [playing, scenes])

  const ended = at.step === scenes.length - 1 && at.p >= 1
  useEffect(() => {
    if (ended) setPlaying(false)
  }, [ended])

  const goTo = (step: number) => {
    setPlaying(false)
    setAt((prev) => ({ ...prev, step, p: 1 }))
  }
  const toggle = () => {
    if (ended) setAt({ step: 0, p: 0, clock: 0 })
    setPlaying(ended || !playing)
  }

  const caption = captions[at.step]
  return (
    <figure className="rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-800">
      <div role="img" aria-label={gt('anim.aria', { method: METHOD_LABEL[method], caption })}>
        <BrewerDrawing
          method={method}
          state={stateAt(method, at.step, at.p)}
          scene={at.p < 1 || !ended ? scenes[at.step] : undefined}
          phase={(at.clock * 0.7) % 1}
          className="mx-auto h-60 w-full"
        />
      </div>
      <figcaption>
        <p className="text-xs font-medium text-stone-600 dark:text-stone-400">{gt('anim.step', { n: at.step + 1, total: scenes.length })}</p>
        <p className="min-h-12 text-base font-medium" aria-live={playing ? 'off' : 'polite'}>{caption}</p>
        <div className="mt-2 flex gap-2">
          <button type="button" className={ICON_BUTTON} aria-label={gt('anim.prev')} disabled={at.step === 0} onClick={() => goTo(at.step - 1)}>
            <span aria-hidden>◀</span>
          </button>
          <button type="button" className={`${ICON_BUTTON} flex-1`} onClick={toggle}>
            {gt(playing ? 'anim.pause' : ended ? 'anim.replay' : 'anim.play')}
          </button>
          <button type="button" className={ICON_BUTTON} aria-label={gt('anim.next')} disabled={at.step === scenes.length - 1} onClick={() => goTo(at.step + 1)}>
            <span aria-hidden>▶</span>
          </button>
        </div>
        <p className="mt-2 text-xs text-stone-600 dark:text-stone-400">{gt('anim.note')}</p>
      </figcaption>
    </figure>
  )
}
