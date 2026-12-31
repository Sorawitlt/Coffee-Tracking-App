import { useId } from 'react'
import type { DrinkPlan, DrinkSettings, DrinkSpec, PartId } from '../../domain/drinks'
import { useDrinkT } from './useDrinkT'

/**
 * ภาพแก้วที่ชั้นและระดับมาจากปริมาณจริง (วาดเอง SVG) — สีเป็นตัวช่วยเท่านั้น ตัวเลขอยู่ในรายการข้าง ๆ เสมอ
 */

const COLOR: Partial<Record<PartId, string>> = {
  shot: '#4a2c17', concentrate: '#4a2c17', water: '#bfe0ec', milk: '#f6ecd8', condensed: '#ecd08f', evaporated: '#ead9bd', sugar: '#f5f5f4', ice: '#dff1f8', brewIce: '#dff1f8',
}
/** สีของ "น้ำร้อน" คือสีของสิ่งที่ชงในน้ำนั้น */
const BREW_COLOR: Partial<Record<DrinkSpec['id'], string>> = {
  icedFilter: '#8a5226', greenTea: '#c5cc62', oolong: '#d39b3e', blackTea: '#a34e22', whiteTea: '#e3cb84', puerh: '#5f2c18', herbal: '#d98a5b',
}
export const partColor = (part: PartId, spec: DrinkSpec): string =>
  part === 'hotWater' ? (BREW_COLOR[spec.id] ?? '#7f9f45') : part === 'matcha' ? '#7f9f45' : (COLOR[part] ?? '#8a5226')

const CUBES = [
  [34, 18, -8], [58, 12, 10], [78, 22, -4], [44, 40, 6], [68, 42, -12], [32, 62, 12], [56, 66, -5], [80, 60, 8],
] as const

interface Props {
  spec: DrinkSpec
  plan: DrinkPlan
  settings: DrinkSettings
  className?: string
  /** ภาพประกอบในรายการ — โปรแกรมอ่านหน้าจอข้ามได้ */
  decorative?: boolean
}

export function CupDrawing({ spec, plan, settings, className = '', decorative = false }: Props) {
  const dt = useDrinkT()
  const clip = useId()
  const pot = spec.build === 'tea'
  const pct = Math.round(plan.fill * 100)
  const label = pot ? dt('r.potAria') : dt('r.cupAria', { ml: settings.sizeMl, pct })
  const a11y = decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label }

  if (pot) {
    const color = partColor('hotWater', spec)
    return (
      <svg viewBox="0 0 120 120" className={className} {...a11y}>
        <clipPath id={clip}><path d="M28 44h52c10 14 10 44-4 58H32C18 88 18 58 28 44z" /></clipPath>
        <rect x="16" y="56" width="76" height="50" fill={color} clipPath={`url(#${clip})`} />
        <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          <path d="M28 44h52c10 14 10 44-4 58H32C18 88 18 58 28 44z" />
          <path d="M86 78c12-2 10-22 22-28" />
          <path d="M23 56C6 50 4 86 22 84" />
          <path d="M32 44c4-14 40-14 44 0M54 32v-6" />
        </g>
        {settings.iced && [[98, 88], [106, 100], [92, 102]].map(([x, y]) => (
          <rect key={x} x={x - 6} y={y - 6} width="12" height="12" rx="2" fill={COLOR.ice} stroke="#5b8fa3" strokeWidth="1.5" />
        ))}
      </svg>
    )
  }

  const mug = spec.growth !== undefined
  const bowl = spec.build === 'whisk'
  const [top, bottom, topHalf, bottomHalf] = bowl ? [50, 110, 48, 24] : mug ? [30, 112, 40, 30] : [10, 116, 40, 30]
  const outline = `M${60 - topHalf} ${top}L${60 - bottomHalf} ${bottom}Q60 ${bottom + 6} ${60 + bottomHalf} ${bottom}L${60 + topHalf} ${top}`
  const height = (bottom - top) * Math.min(1, bowl ? 0.75 : plan.fill)
  const surface = bottom + 3 - height

  const g = (part: PartId) => plan.amounts[part] ?? 0
  const layers = spec.layers.map((part) => ({ part, g: part === 'milk' ? g(part) * (spec.growth ?? 1) : g(part) })).filter((l) => l.g > 0)
  const total = layers.reduce((sum, l) => sum + l.g, 0)
  let y = bottom + 3
  const bands = layers.map((l) => {
    const h = (height * l.g) / total
    y -= h
    return { ...l, y, h }
  })
  const ice = g('ice')
  const cubes = ice ? Math.max(2, Math.min(CUBES.length, Math.round((ice / settings.sizeMl) * 16))) : 0

  return (
    <svg viewBox="0 0 120 120" className={className} {...a11y}>
      <clipPath id={clip}><path d={`${outline}Z`} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        {bands.map((b) => <rect key={b.part} x="8" y={b.y} width="104" height={b.h + 0.5} fill={partColor(b.part, spec)} />)}
        {CUBES.slice(0, cubes).map(([x, dy, rot]) => (
          <rect
            key={`${x}-${dy}`} x={x - 8} y={surface + dy - 14} width="16" height="16" rx="3" transform={`rotate(${rot} ${x} ${surface + dy - 6})`}
            fill={COLOR.ice} fillOpacity="0.8" stroke="#5b8fa3" strokeWidth="1.5"
          />
        ))}
      </g>
      <path d={outline} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {mug && <path d="M97 48c16-2 16 30-4 32" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  )
}
