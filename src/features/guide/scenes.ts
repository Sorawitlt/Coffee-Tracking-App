import type { Method } from '../../domain/types'

/**
 * บทของภาพเคลื่อนไหวแต่ละวิธีชง — ตัวเลขล้วน ๆ ไม่มีการวาด (วาดที่ `BrewerDrawing.tsx`)
 *
 * แต่ละขั้นไล่จากสถานะตอนจบขั้นก่อนหน้าไปหาสถานะตอนจบของขั้นนี้
 * → หยุดที่ขั้นไหนก็ได้ภาพนิ่งที่ถูกต้อง (ใช้กับ "ลดการเคลื่อนไหว" และตัวอย่างในรายการ)
 */

export interface BrewState {
  /** ระดับน้ำในอุปกรณ์ชง 0–1 */
  water: number
  /** ผงเปียกแค่ไหน 0–1 (ผงพองขึ้นเล็กน้อยเมื่อเปียก) */
  wet: number
  /** ความเข้มของสีน้ำในอุปกรณ์ชง 0–1 (0 = น้ำเปล่า) */
  brew: number
  /** ระดับกาแฟในแก้ว/เหยือก 0–1 */
  cup: number
  /** ก้านกด/ลูกสูบ 0 = บนสุด, 1 = ล่างสุด */
  press: number
  /** แรงดัน (บาร์) — Espresso เท่านั้น */
  bar: number
}

export interface Scene {
  to: Partial<BrewState>
  /** เวลาที่ใช้เล่นขั้นนี้ (วินาที) — ย่อจากเวลาจริง */
  sec: number
  /** กำลังเทน้ำจากกา */
  pour?: boolean
  /** กาแฟกำลังหยด/ไหลลงแก้ว */
  flow?: boolean
  /** เปิดไฟ / แช่ตู้เย็น */
  heat?: boolean
  cold?: boolean
}

export const START: BrewState = { water: 0, wet: 0, brew: 0, cup: 0, press: 0, bar: 0 }

const DRIP: readonly Scene[] = [
  { sec: 2.2, pour: true, to: { water: 0.22, wet: 1, brew: 0.35 } },
  { sec: 3.4, pour: true, flow: true, to: { water: 1, brew: 0.45, cup: 0.35 } },
  { sec: 3.2, flow: true, to: { water: 0.3, brew: 0.6, cup: 0.85 } },
  { sec: 2, flow: true, to: { water: 0, cup: 1 } },
]

export const SCENES: Record<Method, readonly Scene[]> = {
  espresso: [
    { sec: 2, to: { water: 1 } },
    { sec: 2.6, to: { bar: 3, press: 0.12, wet: 1, water: 0.88 } },
    { sec: 4, flow: true, to: { bar: 7, press: 0.7, water: 0.3, cup: 1 } },
    { sec: 1.6, to: { bar: 0, press: 0.45 } },
  ],
  v60: DRIP,
  kalita: DRIP,
  flatBottom: DRIP,
  chemex: DRIP,
  aeropress: [
    { sec: 2.4, pour: true, to: { water: 1, wet: 1, brew: 0.25 } },
    { sec: 2.6, to: { press: 0.1, brew: 0.75 } },
    { sec: 3.4, flow: true, to: { press: 1, water: 0, brew: 0.9, cup: 1 } },
    { sec: 1.2, to: {} },
  ],
  frenchPress: [
    { sec: 2.4, pour: true, to: { water: 1, wet: 0.5, brew: 0.3 } },
    { sec: 3, to: { wet: 0.5, brew: 0.75 } },
    { sec: 2.2, to: { wet: 1, brew: 0.9 } },
    { sec: 2.8, to: { press: 1, brew: 1 } },
  ],
  moka: [
    { sec: 1.6, to: { water: 1 } },
    { sec: 2.6, heat: true, to: { water: 0.8, wet: 1 } },
    { sec: 3.6, heat: true, flow: true, to: { water: 0.15, cup: 0.95 } },
    { sec: 1.4, to: { cup: 1 } },
  ],
  coldBrew: [
    { sec: 2.4, pour: true, to: { water: 1, wet: 0.5, brew: 0.05 } },
    { sec: 2, cold: true, to: { wet: 1, brew: 0.15 } },
    { sec: 3.6, cold: true, to: { brew: 1 } },
    { sec: 2, to: { press: 1, cup: 1 } },
  ],
}

const KEYS = Object.keys(START) as (keyof BrewState)[]

/** สถานะตอนจบขั้นที่ `index` (−1 = ก่อนเริ่ม) */
export function endState(method: Method, index: number): BrewState {
  return SCENES[method].slice(0, index + 1).reduce<BrewState>((state, scene) => ({ ...state, ...scene.to }), START)
}

/** ภาพนิ่งประจำวิธี (รายการ/การ์ดแนะนำ): ตอนที่เห็นทั้งน้ำ ผง และกาแฟในแก้วพร้อมกัน */
export const portraitState = (method: Method): BrewState => endState(method, method === 'frenchPress' ? 3 : 2)

/** สถานะระหว่างขั้น `index` ที่ความคืบหน้า `p` 0–1 (เริ่มช้า-จบช้า) */
export function stateAt(method: Method, index: number, p: number): BrewState {
  const from = endState(method, index - 1)
  const to = endState(method, index)
  const t = Math.min(1, Math.max(0, p))
  const eased = t * t * (3 - 2 * t)
  return Object.fromEntries(KEYS.map((k) => [k, from[k] + (to[k] - from[k]) * eased])) as unknown as BrewState
}
