import { useId } from 'react'
import type { Method } from '../../domain/types'
import type { BrewState, Scene } from './scenes'

/**
 * ภาพตัดขวางของอุปกรณ์ชง วาดเองทั้งหมดด้วย SVG จากสถานะ (`BrewState`) — ไม่มีไฟล์ภาพ ใช้ออฟไลน์ได้
 * รูปทรงเป็นแบบทั่วไปเพื่ออธิบายหลักการ ไม่ได้ลอกแบบสินค้ารุ่นใด
 *
 * `phase` 0–1 วนซ้ำ ใช้ขยับหยดน้ำและสายน้ำ (คงที่ = ภาพนิ่ง)
 */
interface Props {
  method: Method
  state: BrewState
  scene?: Pick<Scene, 'pour' | 'flow' | 'heat' | 'cold'>
  phase?: number
  className?: string
}

const GLASS = 'fill-none stroke-stone-500 dark:stroke-stone-400'
const METAL = 'fill-stone-300 stroke-stone-500 dark:fill-stone-600 dark:stroke-stone-400'
const COFFEE = 'fill-[#6b3a1b] dark:fill-[#a4683a]'
const GROUNDS = 'fill-[#8a5a33] dark:fill-[#7a4b28]'
const WET = 'fill-[#4a2712] dark:fill-[#56301a]'
const WATER = 'fill-sky-300 dark:fill-sky-500'
const PAPER = 'fill-none stroke-amber-300 dark:stroke-amber-200'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** น้ำที่ค่อย ๆ เปลี่ยนเป็นสีกาแฟ (สีฟ้าหายเร็วกว่า ไม่งั้นสองสีผสมกันเป็นเทา) */
function Liquid({ x, y, w, h, brew }: { x: number; y: number; w: number; h: number; brew: number }) {
  if (h <= 0) return null
  return (
    <>
      <rect x={x} y={y} width={w} height={h} className={WATER} opacity={0.75 * Math.max(0, 1 - 2.5 * brew)} />
      <rect x={x} y={y} width={w} height={h} className={COFFEE} opacity={brew} />
    </>
  )
}

/** หยดที่ตกจาก y1 ถึง y2 */
function Drops({ xs, y1, y2, phase, className = COFFEE }: { xs: readonly number[]; y1: number; y2: number; phase: number; className?: string }) {
  if (y2 - y1 < 4) return null
  return (
    <>
      {xs.flatMap((x, i) => [0, 0.5].map((o) => {
        const p = (phase * 2 + o + i * 0.17) % 1
        return <ellipse key={`${i}-${o}`} cx={x} cy={lerp(y1, y2, p * p)} rx={2.4} ry={3.6} className={className} />
      }))}
    </>
  )
}

function Kettle({ phase, y }: { phase: number; y: number }) {
  const x = 160 + 16 * Math.cos(phase * Math.PI * 2)
  return (
    <g>
      <path d={`M ${x + 3} 20 Q ${x + 8} 8 ${x + 26} 8 L ${x + 60} 8`} className="fill-none stroke-stone-500 dark:stroke-stone-400" strokeWidth={6} strokeLinecap="round" />
      <line x1={x} y1={20} x2={x} y2={y} className="stroke-sky-400" strokeWidth={4} strokeLinecap="round" strokeDasharray="10 3" strokeDashoffset={-phase * 52} />
    </g>
  )
}

function Server({ cup, x = 112, y = 176, w = 96, h = 70 }: { cup: number; x?: number; y?: number; w?: number; h?: number }) {
  const id = useId()
  const top = y + h - 4 - (h - 16) * cup
  const shape = `M ${x + 12} ${y} L ${x} ${y + h - 10} Q ${x} ${y + h} ${x + 10} ${y + h} L ${x + w - 10} ${y + h} Q ${x + w} ${y + h} ${x + w} ${y + h - 10} L ${x + w - 12} ${y} Z`
  return (
    <g>
      <clipPath id={id}><path d={shape} /></clipPath>
      {cup > 0 && <rect x={x} y={top} width={w} height={h} className={COFFEE} clipPath={`url(#${id})`} />}
      <path d={shape} className={GLASS} strokeWidth={3} strokeLinejoin="round" />
      <path d={`M ${x + w - 6} ${y + 18} q 24 4 6 34`} className={GLASS} strokeWidth={4} strokeLinecap="round" />
    </g>
  )
}

/** ดริปเปอร์ 3 ทรง: กรวย ก้นแบน และ Chemex (ทรงนาฬิกาทราย) */
function Dripper({ kind, state, scene, phase }: { kind: 'cone' | 'flat' | 'chemex'; state: BrewState; scene?: Props['scene']; phase: number }) {
  const id = useId()
  const flat = kind === 'flat'
  const base = 154
  const inner = flat ? `M 104 58 L 128 ${base} L 192 ${base} L 216 58 Z` : `M 100 58 L 156 ${base} L 164 ${base} L 220 58 Z`
  const bedTop = base - (flat ? 26 : 52) - state.wet * 3
  const waterTop = bedTop - state.water * (flat ? 56 : 36)
  const holes = flat ? [144, 160, 176] : [160]
  const cupTop = kind === 'chemex' ? 240 - 62 * state.cup : 242 - 54 * state.cup
  const serverId = `${id}-b`
  const body = 'M 152 160 L 112 210 Q 104 246 124 246 L 196 246 Q 216 246 208 210 L 168 160 Z'
  return (
    <g>
      <clipPath id={id}><path d={inner} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <Liquid x={90} y={waterTop} w={140} h={bedTop - waterTop} brew={state.brew} />
        <rect x={90} y={bedTop} width={140} height={base - bedTop} className={GROUNDS} />
        <rect x={90} y={bedTop} width={140} height={base - bedTop} className={WET} opacity={state.wet} />
        {scene?.flow && <Drops xs={flat ? [138, 150, 162, 174, 186] : [146, 153, 160, 167, 174]} y1={bedTop + 2} y2={base} phase={phase} className="fill-sky-200/80" />}
      </g>
      <path d={inner} className={PAPER} strokeWidth={kind === 'chemex' ? 6 : 3} strokeLinejoin="round" />
      {kind === 'chemex' ? (
        <>
          <clipPath id={serverId}><path d={body} /></clipPath>
          {state.cup > 0 && <rect x={100} y={cupTop} width={120} height={80} className={COFFEE} clipPath={`url(#${serverId})`} />}
          <path d={`M 92 52 L 152 160 L 112 210 Q 104 246 124 246 L 196 246 Q 216 246 208 210 L 168 160 L 228 52`} className={GLASS} strokeWidth={3} strokeLinejoin="round" />
          <rect x={138} y={150} width={44} height={20} rx={5} className="fill-amber-700 dark:fill-amber-600" />
        </>
      ) : (
        <>
          <path d={flat ? `M 97 54 L 122 160 L 198 160 L 223 54` : `M 92 54 L 151 160 L 169 160 L 228 54`} className={GLASS} strokeWidth={4} strokeLinejoin="round" />
          <path d="M 108 166 L 212 166" className="stroke-stone-500 dark:stroke-stone-400" strokeWidth={6} strokeLinecap="round" />
          <Server cup={state.cup} />
        </>
      )}
      {scene?.flow && <Drops xs={holes} y1={kind === 'chemex' ? 172 : 170} y2={cupTop} phase={phase} />}
      {scene?.pour && <Kettle phase={phase} y={Math.min(waterTop, bedTop)} />}
    </g>
  )
}

function Espresso({ state, scene }: { state: BrewState; scene?: Props['scene'] }) {
  const pistonY = 66 + state.press * 56
  const waterBottom = 140
  const waterTop = Math.max(pistonY + 12, waterBottom - state.water * 62)
  // คันโยก: ยกอยู่ตอนเริ่ม กดลงแล้วลูกสูบลงตาม — ก้านต่อกับคันโยกเสมอ
  const angle = lerp(11, -25, state.press)
  const leverY = 44 - 85 * Math.tan((angle * Math.PI) / 180)
  const needle = lerp(-120, 120, state.bar / 12)
  return (
    <g>
      <rect x={232} y={40} width={16} height={200} rx={6} className={METAL} strokeWidth={2} />
      <rect x={90} y={238} width={170} height={10} rx={5} className={METAL} strokeWidth={2} />
      <rect x={196} y={96} width={40} height={14} className={METAL} strokeWidth={2} />
      <rect x={150} y={leverY} width={10} height={pistonY - leverY} className={METAL} strokeWidth={2} />
      <g transform={`rotate(${angle} 240 44)`}>
        <rect x={76} y={38} width={168} height={11} rx={5} className={METAL} strokeWidth={2} />
        <rect x={56} y={35} width={34} height={17} rx={8} className="fill-amber-800 dark:fill-amber-600" />
      </g>
      <circle cx={240} cy={44} r={7} className={METAL} strokeWidth={2} />
      {/* กระบอกน้ำ + ลูกสูบ */}
      <rect x={114} y={waterTop} width={82} height={waterBottom - waterTop} className={WATER} opacity={state.water > 0 ? 0.8 : 0} />
      <rect x={114} y={pistonY} width={82} height={12} rx={3} className="fill-stone-600 dark:fill-stone-300" />
      <path d="M 112 60 L 112 176 M 198 60 L 198 176" className={GLASS} strokeWidth={4} strokeLinecap="round" />
      {/* แผ่นกรองบนผง → ผงที่กดแน่น → ตะกร้า */}
      <line x1={115} x2={195} y1={142} y2={142} className="stroke-stone-500 dark:stroke-stone-300" strokeWidth={3} strokeDasharray="4 2" />
      <rect x={114} y={145} width={82} height={24} className={GROUNDS} />
      <rect x={114} y={145} width={82} height={24 * state.wet} className={WET} />
      <path d="M 110 172 L 200 172 L 190 182 L 120 182 Z" className={METAL} strokeWidth={2} />
      <rect x={40} y={170} width={72} height={12} rx={6} className="fill-amber-800 dark:fill-amber-600" />
      {scene?.flow && (
        <path
          d={`M 146 183 Q 150 194 155 200 L 155 ${230 - 22 * state.cup} M 164 183 Q 160 194 155 200`}
          className="fill-none stroke-[#6b3a1b] dark:stroke-[#a4683a]" strokeWidth={4} strokeLinecap="round"
        />
      )}
      {state.cup > 0 && <path d={`M ${126 + 4 * (1 - state.cup)} ${232 - 20 * state.cup} L ${184 - 4 * (1 - state.cup)} ${232 - 20 * state.cup} L 178 234 L 132 234 Z`} className={COFFEE} />}
      {state.cup > 0.15 && <path d={`M 127 ${232 - 20 * state.cup} L 183 ${232 - 20 * state.cup}`} className="stroke-amber-500" strokeWidth={3} />}
      <path d="M 122 206 L 130 237 L 180 237 L 188 206" className={GLASS} strokeWidth={3} strokeLinejoin="round" />
      {/* เกจแรงดัน */}
      <circle cx={286} cy={74} r={26} className="fill-white stroke-stone-500 dark:fill-stone-900 dark:stroke-stone-400" strokeWidth={3} />
      <path d="M 283.9 54.1 A 20 20 0 0 1 306 74" className="fill-none stroke-emerald-600" strokeWidth={4} />
      <line x1={286} y1={74} x2={286} y2={58} transform={`rotate(${needle} 286 74)`} className="stroke-red-600" strokeWidth={3} strokeLinecap="round" />
      <text x={286} y={118} textAnchor="middle" className="fill-stone-700 text-[13px] font-semibold dark:fill-stone-200">{Math.round(state.bar)} bar</text>
    </g>
  )
}

function AeroPress({ state, scene, phase }: { state: BrewState; scene?: Props['scene']; phase: number }) {
  const bottom = 160
  const sealY = state.press === 0 ? -40 : lerp(48, bottom - 26, state.press)
  const waterTop = Math.max(sealY + 10, bottom - 18 - state.water * 88)
  return (
    <g>
      <Liquid x={128} y={waterTop} w={64} h={bottom - 18 - waterTop} brew={state.brew} />
      <rect x={128} y={bottom - 18} width={64} height={18} className={state.wet > 0.5 ? WET : GROUNDS} />
      {state.press > 0 && (
        <>
          <rect x={136} y={sealY - 74} width={48} height={74} className="fill-stone-200/70 stroke-stone-500 dark:fill-stone-600/70 dark:stroke-stone-400" strokeWidth={2} />
          <rect x={126} y={sealY - 82} width={68} height={8} rx={3} className={METAL} strokeWidth={2} />
          <rect x={128} y={sealY} width={64} height={10} rx={3} className="fill-stone-700 dark:fill-stone-300" />
        </>
      )}
      <path d={`M 125 44 L 125 ${bottom} M 195 44 L 195 ${bottom}`} className={GLASS} strokeWidth={4} strokeLinecap="round" />
      <path d="M 112 44 L 125 44 M 195 44 L 208 44" className={GLASS} strokeWidth={5} strokeLinecap="round" />
      <line x1={126} x2={194} y1={bottom + 2} y2={bottom + 2} className="stroke-amber-300 dark:stroke-amber-200" strokeWidth={3} />
      <rect x={118} y={bottom + 5} width={84} height={9} rx={3} className={METAL} strokeWidth={2} />
      <Server cup={state.cup} y={182} h={64} />
      {scene?.flow && <Drops xs={[142, 154, 166, 178]} y1={bottom + 16} y2={242 - 48 * state.cup} phase={phase} />}
      {scene?.pour && <Kettle phase={phase} y={waterTop} />}
    </g>
  )
}

function FrenchPress({ state, scene, phase }: { state: BrewState; scene?: Props['scene']; phase: number }) {
  const bottom = 236
  const waterTop = bottom - 16 - state.water * 140
  // ผงลอยเป็นชั้นด้านบนตอนแช่ (wet ≤ 0.5) แล้วจมเมื่อคน (wet → 1)
  const sink = Math.max(0, state.wet * 2 - 1)
  const floatShare = state.water > 0.2 ? (1 - sink) * Math.min(1, state.water * 1.2) : 0
  const meshY = lerp(waterTop - 6, bottom - 26, state.press)
  return (
    <g>
      <Liquid x={106} y={waterTop} w={108} h={bottom - waterTop} brew={state.brew} />
      <rect x={106} y={waterTop - 4} width={108} height={16 * floatShare} rx={4} className={state.wet > 0.3 ? WET : GROUNDS} />
      <rect x={106} y={bottom - 18 * (1 - floatShare)} width={108} height={18 * (1 - floatShare)} className={state.wet > 0.3 ? WET : GROUNDS} />
      {state.press > 0 && (
        <g>
          <rect x={157} y={meshY - 172} width={6} height={172} className={METAL} strokeWidth={1.5} />
          <rect x={98} y={46} width={124} height={10} rx={4} className={METAL} strokeWidth={2} />
          <circle cx={160} cy={meshY - 176} r={9} className="fill-stone-700 dark:fill-stone-300" />
          <rect x={107} y={meshY} width={106} height={7} rx={2} className={METAL} strokeWidth={2} />
          <line x1={108} x2={212} y1={meshY + 10} y2={meshY + 10} className="stroke-stone-600 dark:stroke-stone-300" strokeWidth={3} strokeDasharray="3 2" />
        </g>
      )}
      <path d={`M 102 56 L 102 ${bottom} Q 102 242 110 242 L 210 242 Q 218 242 218 ${bottom} L 218 56`} className={GLASS} strokeWidth={4} strokeLinejoin="round" />
      <path d="M 102 60 L 90 50" className={GLASS} strokeWidth={4} strokeLinecap="round" />
      <path d="M 220 84 Q 258 90 254 140 Q 252 184 220 190" className="fill-none stroke-stone-700 dark:stroke-stone-300" strokeWidth={9} strokeLinecap="round" />
      {scene?.pour && <Kettle phase={phase} y={waterTop} />}
    </g>
  )
}

function Moka({ state, scene, phase }: { state: BrewState; scene?: Props['scene']; phase: number }) {
  const id = useId()
  const boiler = 'M 118 160 L 104 232 L 216 232 L 202 160 Z'
  const upper = 'M 122 132 L 108 48 L 212 48 L 198 132 Z'
  const waterTop = 232 - state.water * 50
  const cupTop = 130 - state.cup * 52
  return (
    <g>
      <clipPath id={`${id}a`}><path d={boiler} /></clipPath>
      <clipPath id={`${id}b`}><path d={upper} /></clipPath>
      <rect x={100} y={waterTop} width={120} height={232 - waterTop} className={WATER} opacity={0.85} clipPath={`url(#${id}a)`} />
      {state.cup > 0 && <rect x={100} y={cupTop} width={120} height={132 - cupTop} className={COFFEE} clipPath={`url(#${id}b)`} />}
      <path d={boiler} className={GLASS} strokeWidth={4} strokeLinejoin="round" />
      <path d={upper} className={GLASS} strokeWidth={4} strokeLinejoin="round" />
      <path d="M 212 52 L 226 48 L 212 66" className={GLASS} strokeWidth={4} strokeLinejoin="round" />
      <rect x={112} y={134} width={96} height={24} rx={4} className={METAL} strokeWidth={2} />
      {/* ตะกร้าผง + ท่อน้ำด้านล่าง + ปล่องด้านบน */}
      <rect x={134} y={140} width={52} height={24} className={GROUNDS} />
      <rect x={134} y={164 - 24 * state.wet} width={52} height={24 * state.wet} className={WET} />
      <path d="M 134 139 L 134 166 L 152 170 L 152 222 M 186 139 L 186 166 L 168 170 L 168 222" className="fill-none stroke-stone-600 dark:stroke-stone-300" strokeWidth={3} />
      <path d="M 154 132 L 154 72 M 166 132 L 166 72" className="stroke-stone-600 dark:stroke-stone-300" strokeWidth={3} />
      {scene?.flow && (
        <>
          {[0, 0.33, 0.66].map((o) => <circle key={o} cx={160} cy={lerp(222, 172, (phase * 2 + o) % 1)} r={3} className="fill-sky-400" />)}
          <path d={`M 160 74 Q 146 60 142 ${cupTop} M 160 74 Q 174 60 178 ${cupTop}`} className="fill-none stroke-[#6b3a1b] dark:stroke-[#a4683a]" strokeWidth={4} strokeLinecap="round" />
        </>
      )}
      <circle cx={112} cy={186} r={5} className={METAL} strokeWidth={2} />
      <path d="M 214 70 Q 262 76 254 128" className="fill-none stroke-stone-700 dark:stroke-stone-300" strokeWidth={10} strokeLinecap="round" />
      {scene?.heat && [128, 150, 172, 194].map((x, i) => {
        const h = 9 + 4 * Math.sin((phase * 2 + i * 0.3) * Math.PI * 2)
        return <path key={x} d={`M ${x - 6} 252 Q ${x - 5} ${246 - h / 2} ${x} ${246 - h} Q ${x + 5} ${246 - h / 2} ${x + 6} 252 Z`} className="fill-orange-500" />
      })}
    </g>
  )
}

/** ตำแหน่งแนวนอนของผงที่ลอยอยู่ (กระจายไม่เป็นแนว) */
const FLOATING = [130, 188, 152, 201, 119, 170, 142, 194, 126, 160, 184, 135, 176, 148]

function ColdBrew({ state, scene, phase }: { state: BrewState; scene?: Props['scene']; phase: number }) {
  const bottom = 236
  const shift = state.press * -44
  const level = state.water * (1 - state.cup * 0.35)
  const waterTop = bottom - 14 - level * 136
  const sunk = Math.max(0, state.wet * 2 - 1)
  return (
    <g>
      <g transform={`translate(${shift} 0)`}>
        <Liquid x={110} y={waterTop} w={100} h={bottom - waterTop} brew={state.brew} />
        {/* ผงลอยปนในน้ำ แล้วค่อย ๆ จม — ขั้นสุดท้ายกรองออกหมด */}
        <g opacity={1 - state.press}>
          <rect x={110} y={bottom - 14 - 4 * sunk} width={100} height={14 + 4 * sunk} className={state.wet > 0.3 ? WET : GROUNDS} />
          {state.water > 0.4 && FLOATING.map((x, i) => (
            <circle key={i} cx={x} cy={waterTop + 12 + i * 6.8 + sunk * 14 + Math.sin(phase * Math.PI * 2 + i) * 2} r={2.6} className={WET} opacity={0.75} />
          ))}
        </g>
        <path d={`M 118 58 L 118 74 Q 106 80 106 96 L 106 ${bottom} Q 106 242 114 242 L 206 242 Q 214 242 214 ${bottom} L 214 96 Q 214 80 202 74 L 202 58`} className={GLASS} strokeWidth={4} strokeLinejoin="round" />
        {!scene?.pour && state.water > 0 && <rect x={112} y={46} width={96} height={14} rx={4} className={METAL} strokeWidth={2} />}
      </g>
      {scene?.cold && (
        <g className="stroke-sky-500 dark:stroke-sky-300" strokeWidth={3} strokeLinecap="round">
          {[0, 60, 120].map((a) => <line key={a} x1={262} x2={262} y1={62} y2={94} transform={`rotate(${a + phase * 60} 262 78)`} />)}
        </g>
      )}
      {state.press > 0 && (
        <g opacity={state.press}>
          <path d="M 206 148 L 214 240 L 270 240 L 278 148" className={GLASS} strokeWidth={3} strokeLinejoin="round" />
          <path d={`M ${213 - 5 * state.cup} ${236 - 66 * state.cup} L ${271 + 5 * state.cup} ${236 - 66 * state.cup} L 268 237 L 216 237 Z`} className={COFFEE} opacity={0.9} />
          {state.cup > 0.5 && [[222, 178, -8], [246, 174, 10], [234, 198, 4]].map(([x, y, r]) => (
            <rect key={x} x={x} y={y} width={17} height={17} rx={3} transform={`rotate(${r} ${x + 8} ${y + 8})`} className="fill-sky-100/80 stroke-sky-300" strokeWidth={1.5} />
          ))}
        </g>
      )}
      {scene?.pour && <Kettle phase={phase} y={waterTop} />}
    </g>
  )
}

export function BrewerDrawing({ method, state, scene, phase = 0.2, className = '' }: Props) {
  const p = { state, scene, phase }
  return (
    <svg viewBox="30 0 290 258" className={className} aria-hidden focusable="false">
      {method === 'espresso' ? <Espresso state={state} scene={scene} />
        : method === 'aeropress' ? <AeroPress {...p} />
        : method === 'frenchPress' ? <FrenchPress {...p} />
        : method === 'moka' ? <Moka {...p} />
        : method === 'coldBrew' ? <ColdBrew {...p} />
        : <Dripper kind={method === 'v60' ? 'cone' : method === 'chemex' ? 'chemex' : 'flat'} {...p} />}
    </svg>
  )
}
