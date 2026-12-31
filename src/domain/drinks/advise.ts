import { roundTo } from '../calc'
import { advise, type DialInInput } from '../dialIn'
import type { Advice, Method } from '../types'
import { planDrink, sizesOf, teaBrewOf } from './plan'
import { hasIce, isCoffeeDrink, type DrinkSpec } from './specs'
import type { AdvicePart, BaseTaste, DrinkAdviceKind, DrinkSettings, DrinkTaste, IceLevel, Strength, SweetLevel } from './types'

/**
 * คำแนะนำหลังชิมของเมนู — กฎที่อ่านได้ ไม่ใช้ AI ทำงานออฟไลน์
 *
 * หลักการ (ต่อจาก Dial-in Advisor ใน `dialIn.ts`)
 * 1. ปรับทีละ 1 อย่าง: ข้อแรกคือคำแนะนำ ที่เหลือเป็นทางเลือกสำรอง
 * 2. แยก "ปัญหาที่ตัวกาแฟ" ออกจาก "ปัญหาที่ส่วนผสม" ด้วยคำถามเดียว: ชิมกาแฟเปล่า ๆ ก่อนผสมแล้วเป็นอย่างไร
 *    น้ำ น้ำแข็ง และนม ทำให้จางหรือกลบรสได้ แต่ไม่ได้สร้างความเปรี้ยวหรือขม → เปรี้ยว/ขมเริ่มที่กาแฟก่อน
 *    ยกเว้นกาแฟเปล่าอร่อยอยู่แล้ว → แก้ที่ส่วนผสม
 * 3. จืด: ลดน้ำหรือนมก่อนน้ำแข็ง เพราะลดน้ำแข็งแล้วไม่เย็นและละลายเร็วขึ้น
 * 4. แนะนำเฉพาะสิ่งที่ทำให้ปริมาณเปลี่ยนจริง — ปรับจนสุดแล้วจะข้ามไปข้อถัดไป
 */

export interface DrinkFix {
  part: AdvicePart
  kind: DrinkAdviceKind
  /** ค่าสำหรับแก้วถัดไป — ไม่มี = เปลี่ยนวิธีทำ ปริมาณเท่าเดิม */
  next?: DrinkSettings
  /** `fixCoffee`: คำแนะนำของตัวกาแฟ (ระดับบด อุณหภูมิ ฯลฯ) */
  coffee?: Advice
}

export interface DrinkAdvice extends DrinkFix {
  alternatives: DrinkFix[]
  /** ยังไม่รู้ว่าปัญหาอยู่ที่กาแฟหรือส่วนผสม → ครั้งหน้าให้ชิมกาแฟเปล่า ๆ ก่อน */
  tasteBaseNext: boolean
}

/** การชงล่าสุดของกาแฟในแก้วนี้ — ใช้บอกเบอร์บด/อุณหภูมิที่ควรเปลี่ยนเป็นตัวเลข */
export type CoffeeContext = Pick<DialInInput, 'grindSetting' | 'grindScale' | 'canAdjustGrind' | 'tempC'>

export const BASE_METHOD: Partial<Record<DrinkSpec['base'], Method>> = { espresso: 'espresso', filter: 'v60', concentrate: 'coldBrew' }

/** อาการที่ถามได้ของแต่ละเมนู */
export function tasteOptions(spec: DrinkSpec, s: DrinkSettings): DrinkTaste[] {
  const iced = hasIce(spec, s)
  const list: DrinkTaste[] = ['good', 'weak', 'strong']
  if (isCoffeeDrink(spec)) list.push('sour')
  list.push('bitter')
  if (iced) list.push('watery')
  if (iced || spec.id === 'dirty') list.push('notCold')
  if (s.sweet < 3 && (spec.family === 'milk' || spec.id === 'icedMatchaLatte' || spec.id === 'matchaLatte')) list.push('notSweet')
  if (s.sweet > 0) list.push('tooSweet')
  if (spec.growth && spec.growth > 1) list.push('cooked')
  if (spec.base === 'matcha') list.push('lumpy')
  if (spec.id === 'usucha') list.push('noFoam')
  return list
}

/** ต้องถามไหมว่ากาแฟเปล่า ๆ เป็นอย่างไร */
export const asksBase = (spec: DrinkSpec, taste: DrinkTaste | undefined): boolean =>
  isCoffeeDrink(spec) && (taste === 'sour' || taste === 'bitter' || taste === 'weak')

const clampStrength = (n: number) => Math.min(2, Math.max(-2, n)) as Strength
const samePlan = (spec: DrinkSpec, a: DrinkSettings, b: DrinkSettings) => {
  const [p, q] = [planDrink(spec, a), planDrink(spec, b)]
  return JSON.stringify([p.amounts, p.tempC, p.steeps]) === JSON.stringify([q.amounts, q.tempC, q.steeps]) && a.chilled === b.chilled
}

export function adviseDrink(
  spec: DrinkSpec,
  s: DrinkSettings,
  taste: DrinkTaste,
  base: BaseTaste = 'unknown',
  context: CoffeeContext = {},
): DrinkAdvice {
  const milky = spec.liquid === 'milk' || spec.build === 'esYen'
  const iced = hasIce(spec, s)
  const plan = planDrink(spec, s)
  const usesWater = Boolean(plan.amounts.water)

  // --- เครื่องมือปรับทีละอย่าง ---
  /** เข้มขึ้น/อ่อนลง — ถ้ากำหนดกรัมเองไว้ ปรับกรัมนั้น */
  const strength = (dir: 1 | -1): DrinkSettings => {
    if (s.liquidG !== undefined) return { ...s, liquidG: Math.max(0, Math.round((s.liquidG * (dir > 0 ? 0.85 : 1.15)) / 5) * 5) }
    const one = { ...s, strength: clampStrength(s.strength + dir) }
    // แก้วเล็ก: ปัดเศษแล้ว 1 ระดับอาจได้ปริมาณเท่าเดิม → ขยับอีกระดับ
    return samePlan(spec, s, one) ? { ...s, strength: clampStrength(s.strength + dir * 2) } : one
  }
  const kindOf = (dir: 1 | -1): Pick<DrinkFix, 'part' | 'kind'> => {
    if (spec.base === 'matcha') return { part: 'matcha', kind: dir > 0 ? 'moreMatcha' : 'lessMatcha' }
    if (spec.base === 'tea') return { part: 'leaf', kind: dir > 0 ? 'moreLeaf' : 'lessLeaf' }
    if (spec.base === 'filter') return { part: 'coffee', kind: dir > 0 ? 'moreCoffee' : 'lessCoffee' }
    if (milky) return { part: 'milk', kind: dir > 0 ? 'lessMilk' : 'moreMilk' }
    return { part: 'water', kind: dir > 0 ? 'lessWater' : 'moreWater' }
  }
  const stronger = (): DrinkFix => ({ ...kindOf(1), next: strength(1) })
  const weaker = (): DrinkFix => ({ ...kindOf(-1), next: strength(-1) })
  const shotYield = (delta: number): DrinkFix => ({
    part: 'coffee', kind: delta > 0 ? 'longerShot' : 'shorterShot',
    next: { ...s, shotYieldG: roundTo(Math.min(s.shotDoseG * 3, Math.max(s.shotDoseG * 1.5, s.shotYieldG + delta)), 1) },
  })
  const moreShot = (): DrinkFix => ({ part: 'coffee', kind: 'moreShot', next: { ...s, shots: Math.min(3, s.shots + 1) } })
  const sweet = (dir: 1 | -1): DrinkFix => ({
    part: 'sweet', kind: dir > 0 ? 'moreSweet' : 'lessSweet', next: { ...s, sweet: Math.min(3, Math.max(0, s.sweet + dir)) as SweetLevel },
  })
  const moreIce = (): DrinkFix => ({
    part: 'ice', kind: 'moreIce',
    next: s.iceG !== undefined ? { ...s, iceG: s.iceG + 20 } : { ...s, ice: Math.min(1, s.ice + 1) as IceLevel },
  })
  const biggerCup = (): DrinkFix => {
    const sizeMl = sizesOf(spec, s).find((ml) => ml > s.sizeMl) ?? s.sizeMl
    return { part: 'cup', kind: 'biggerCup', next: { ...s, sizeMl } }
  }
  const chillWater = (): DrinkFix[] => (usesWater && !s.chilled ? [{ part: 'water', kind: 'chillWater', next: { ...s, chilled: true } }] : [])
  const tip = (part: AdvicePart, kind: DrinkAdviceKind): DrinkFix => ({ part, kind })
  const fixCoffee = (symptom: Pick<DialInInput, 'balance' | 'body'>): DrinkFix => {
    const method = BASE_METHOD[spec.base]!
    const espresso = method === 'espresso'
    const coffee = advise({
      method, doseG: espresso ? s.shotDoseG : (plan.amounts.coffee ?? 100), waterG: espresso ? s.shotYieldG : (plan.amounts.hotWater ?? 800),
      iceG: plan.amounts.brewIce, ...context, ...symptom,
    })
    return { part: 'coffee', kind: 'fixCoffee', coffee }
  }
  const temp = (delta: number, min: number): DrinkFix => ({
    part: 'water', kind: 'coolerWater', next: { ...s, tempC: Math.max(min, (plan.tempC ?? 80) + delta) },
  })
  const steep = (dir: 1 | -1): DrinkFix => {
    const now = plan.steeps?.[0] ?? 60
    const step = now > 60 ? 30 : now > 20 ? 10 : 5
    return { part: 'leaf', kind: dir > 0 ? 'longerSteep' : 'shorterSteep', next: { ...s, steepSec: Math.max(5, now + dir * step) } }
  }

  // --- กฎของแต่ละอาการ ---
  const rules = (): DrinkFix[] => {
    if (spec.base === 'tea') {
      // ชาออกซิไดซ์น้อย (เขียว/ขาว/อู่หลง) ขมจากน้ำร้อน · ชาดำ/ผูเอ่อร์/สมุนไพรลดเวลาก่อน
      const delicate = spec.id === 'greenTea' || spec.id === 'whiteTea' || spec.id === 'oolong'
      const cooler = temp(-5, 60)
      switch (taste) {
        case 'bitter': return delicate ? [cooler, steep(-1), weaker()] : [steep(-1), cooler, weaker()]
        case 'weak': return [stronger(), steep(1)]
        case 'watery': return [stronger(), tip('ice', 'bigIce')]
        case 'strong': return [weaker(), steep(-1)]
        case 'notCold': return [moreIce(), tip('technique', 'chillGlass')]
        case 'tooSweet': return [sweet(-1)]
        case 'notSweet': return [sweet(1)]
        default: return []
      }
    }
    if (spec.base === 'matcha') {
      switch (taste) {
        case 'bitter': return [(plan.tempC ?? 80) > 75 ? temp(-5, 70) : weaker(), tip('technique', 'gentleWhisk'), weaker()]
        case 'weak': return [stronger()]
        case 'watery': return [...chillWater(), tip('ice', 'bigIce'), stronger()]
        case 'strong': return [weaker()]
        case 'lumpy': return [tip('technique', 'sift')]
        case 'noFoam': return [tip('technique', 'foam')]
        case 'notCold': return [...chillWater(), moreIce(), tip('technique', 'chillGlass')]
        case 'tooSweet': return [sweet(-1)]
        case 'notSweet': return [sweet(1)]
        case 'cooked': return [tip('milk', 'coolerMilk')]
        default: return []
      }
    }
    const espresso = spec.base === 'espresso'
    switch (taste) {
      case 'sour':
        if (base !== 'fine') return [fixCoffee({ balance: -1 }), ...(espresso ? [shotYield(4)] : []), sweet(1)]
        return espresso ? [shotYield(4), sweet(1)] : [sweet(1), weaker()]
      case 'bitter':
        if (base !== 'fine') return [fixCoffee({ balance: 1 }), weaker(), sweet(1)]
        return [...(spec.growth ? [tip('milk', 'coolerMilk')] : []), weaker(), ...(espresso ? [shotYield(-4)] : [])]
      case 'weak':
        if (base === 'same') return [...(espresso ? [shotYield(-4), moreShot()] : [fixCoffee({ body: -1 })]), stronger()]
        return [stronger(), ...(espresso ? [moreShot()] : [])]
      case 'watery':
        return [...chillWater(), tip('ice', 'bigIce'), stronger()]
      case 'strong':
        return [...(plan.flags.includes('capped') ? [biggerCup()] : []), weaker(), biggerCup()]
      case 'notCold':
        return [...chillWater(), ...(iced ? [moreIce()] : []), tip('technique', 'chillGlass')]
      case 'tooSweet': return [sweet(-1)]
      case 'notSweet': return [sweet(1), ...(spec.growth ? [tip('milk', 'coolerMilk')] : [])]
      case 'cooked': return [tip('milk', 'coolerMilk')]
      default: return []
    }
  }

  const seen = new Set<DrinkAdviceKind>()
  const fixes = rules().filter((f) => {
    if (seen.has(f.kind) || (f.next && samePlan(spec, s, f.next))) return false
    seen.add(f.kind)
    return true
  })
  const [first = { part: 'none', kind: 'keep' } as DrinkFix, ...alternatives] = fixes
  return { ...first, alternatives, tasteBaseNext: asksBase(spec, taste) && base === 'unknown' }
}

/** อุณหภูมิ/เวลาที่ใช้จริงของชา (ให้ UI แสดงค่าตั้งต้นในช่องปรับเอง) */
export const teaDefaults = (spec: DrinkSpec, s: DrinkSettings) => teaBrewOf(spec, s)
