import { pressureSegments, type BrewPlan } from '../../domain/brewPlan'
import { useT } from '../../i18n/I18nProvider'
import { formatDuration } from '../format'
import { stepPressure } from './recipeText'

const W = 320
const H = 104
const PAD = { left: 24, right: 8, top: 8, bottom: 20 }
const MAX_BAR = 10
const GRID_BARS = [0, 3, 6, 9]

interface Props {
  plan: BrewPlan
  /** เวลาปัจจุบัน (วินาที) — ใส่ตอนกำลังชงเพื่อแสดงเส้นบอกตำแหน่ง */
  elapsedSec?: number
}

/** กราฟแรงดันตามเวลาของสูตร Espresso — ดูแล้วดันตามได้ · แผนที่ไม่มีข้อมูลแรงดัน = ไม่แสดง */
export function PressureChart({ plan, elapsedSec }: Props) {
  const t = useT()
  const segments = pressureSegments(plan.steps)
  if (segments.length === 0) return null

  const x = (sec: number) => PAD.left + (Math.min(sec, plan.totalTimeSec) / plan.totalTimeSec) * (W - PAD.left - PAD.right)
  const y = (bar: number) => H - PAD.bottom - (Math.min(bar, MAX_BAR) / MAX_BAR) * (H - PAD.top - PAD.bottom)
  const label = plan.steps
    .map((s) => `${formatDuration(s.startSec)} ${stepPressure(s, t) ?? t('recipe.noPressure')}`)
    .join(', ')

  return (
    <figure>
      <figcaption className="text-xs font-medium text-stone-600 dark:text-stone-400">{t('recipe.pressure')}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('recipe.pressureAria', { steps: label })} className="mt-1 w-full">
        {GRID_BARS.map((bar) => (
          <g key={bar}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(bar)} y2={y(bar)} className="stroke-stone-300 dark:stroke-stone-600" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(bar) + 4} textAnchor="end" className="fill-stone-600 text-[11px] dark:fill-stone-300">{bar}</text>
          </g>
        ))}
        {segments.map((points) => (
          <polyline
            key={points[0].sec}
            points={points.map((p) => `${x(p.sec)},${y(p.bar)}`).join(' ')}
            className="fill-none stroke-amber-700 dark:stroke-amber-400"
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {elapsedSec !== undefined && (
          <line x1={x(elapsedSec)} x2={x(elapsedSec)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-stone-900 dark:stroke-stone-100" strokeWidth={2} strokeDasharray="4 3" />
        )}
        <text x={PAD.left} y={H - 5} className="fill-stone-600 text-[11px] dark:fill-stone-300">0:00</text>
        <text x={W - PAD.right} y={H - 5} textAnchor="end" className="fill-stone-600 text-[11px] dark:fill-stone-300">{formatDuration(plan.totalTimeSec)}</text>
      </svg>
    </figure>
  )
}
