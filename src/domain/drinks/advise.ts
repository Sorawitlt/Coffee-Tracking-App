import { roundTo } from '../calc'
import { advise, type DialInInput } from '../dialIn'
import { ESPRESSO_FAST_SEC } from '../methods'
import type { Advice, Method } from '../types'
import { planDrink, sizesOf, teaBrewOf } from './plan'
import { hasIce, isCoffeeDrink, type DrinkSpec } from './specs'
import type { AdvicePart, BaseTaste, DrinkAdviceKind, DrinkSettings, DrinkTaste, IceLevel, PartId, Strength, SweetLevel } from './types'

/**
 * คำแนะนำหลังชิมของเมนู — กฎที่อ่านได้ ไม่ใช้ AI ทำงานออฟไลน์
 *
 * หลักการ (ต่อจาก Dial-in Advisor ใน `dialIn.ts`)
 * 1. ปรับทีละ 1 อย่าง: ข้อแรกคือคำแนะนำ ที่เหลือเป็นทางเลือกสำรอง
 * 2. แยก "ปัญหาที่ตัวกาแฟ" ออกจาก "ปัญหาที่ส่วนผสม" ด้วยคำถามเดียว: ชิมกาแฟเปล่า ๆ ก่อนผสมแล้วเป็นอย่างไร
 *    น้ำ น้ำแข็ง และนม ทำให้จางหรือกลบรสได้ แต่ไม่ได้สร้างความเปรี้ยวหรือขม → เปรี้ยว/ขมเริ่มที่กาแฟก่อน
 *    ยกเว้นกาแฟเปล่าอร่อยอยู่แล้ว → แก้ที่ส่วนผสม
 * 3. จืด: ลดน้ำหรือนมก่อนน้ำแข็ง เพราะลดน้ำแข็งแล้วไม่เย็นและละลายเร็วขึ้น
 * 4. เปลี่ยนเฉพาะส่วนที่บอก: ส่วนอื่นต้องเท่าเดิมทุกกรัม (`onlyChanges`) ถ้าค่าอัตโนมัติจะขยับตาม ให้ตรึงกรัมเดิมไว้
 * 5. ต้องเปลี่ยนมากพอให้ชิมออก (`TASTEABLE`) และไม่ล้นแก้ว ไม่งั้นข้ามไปข้อถัดไป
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

/**
 * กาแฟที่ใช้ในแก้วนี้ — ใช้บอกเบอร์บด/อุณหภูมิที่ควรเปลี่ยนเป็นตัวเลข
 * เวลาไหลและ "เปรี้ยวและขมพร้อมกัน" ส่งมาเฉพาะเมื่อรู้แน่ว่าแก้วนี้ทำจากช็อตนั้น (`brewId`)
 */
export type CoffeeContext = Pick<DialInInput, 'grindSetting' | 'grindScale' | 'canAdjustGrind' | 'tempC' | 'totalTimeSec' | 'espressoLimits' | 'sourAndBitter'>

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

/** ส่วนผสมที่แต่ละคำแนะนำเปลี่ยนได้ — ไม่มีในรายการ = ต้องไม่เปลี่ยนกรัมใด ๆ (เปลี่ยนวิธีทำ อุณหภูมิ หรือเวลา) */
export const CHANGES: Partial<Record<DrinkAdviceKind, readonly PartId[]>> = {
  longerShot: ['shot'], shorterShot: ['shot'], moreShot: ['coffee', 'shot'], lessShot: ['coffee', 'shot'],
  moreCoffee: ['coffee'], lessCoffee: ['coffee'], lessWater: ['water'], moreWater: ['water'],
  lessMilk: ['milk', 'evaporated'], moreMilk: ['milk', 'evaporated'], moreIce: ['ice'], biggerCup: ['water', 'milk'],
  lessSweet: ['sugar', 'condensed'], moreSweet: ['sugar', 'condensed'],
  moreMatcha: ['matcha'], lessMatcha: ['matcha'], moreLeaf: ['leaf'], lessLeaf: ['leaf'],
}
const INCREASES: ReadonlySet<DrinkAdviceKind> = new Set([
  'longerShot', 'moreShot', 'moreCoffee', 'moreWater', 'moreMilk', 'moreIce', 'biggerCup', 'moreSweet', 'moreMatcha', 'moreLeaf',
])
/** เต็มกว่านี้ยกดื่มแล้วหก */
const BRIM = 0.985
/** น้ำแข็งเพิ่มน้อยกว่านี้ไม่ถึงครึ่งก้อน */
const MIN_ICE_G = 10
/** เปลี่ยนน้อยกว่านี้ถือว่าชิมไม่ออก (หลักจำง่าย) */
export const TASTEABLE = 0.08

/** ค่าใหม่ใช้ได้ไหม: ขยับเฉพาะส่วนที่บอก ถูกทิศ มากพอให้ชิมออก และไม่ล้นแก้ว */
export function onlyChanges(spec: DrinkSpec, kind: DrinkAdviceKind, before: DrinkSettings, after: DrinkSettings): boolean {
  const [p, q] = [planDrink(spec, before), planDrink(spec, after)]
  const allowed = CHANGES[kind] ?? []
  const parts = [...new Set([...Object.keys(p.amounts), ...Object.keys(q.amounts)])] as PartId[]
  const changed = parts.filter((id) => (p.amounts[id] ?? 0) !== (q.amounts[id] ?? 0))
  if (changed.some((id) => !allowed.includes(id))) return false
  // ชาตวงใส่กา และมัทฉะตีในชาม ไม่มีคำว่าล้นแก้ว
  if (spec.build !== 'tea' && spec.build !== 'whisk' && q.fill > BRIM && q.fill > p.fill) return false
  if (!allowed.length) return p.tempC !== q.tempC || p.steeps?.[0] !== q.steeps?.[0] || before.chilled !== after.chilled
  const up = INCREASES.has(kind) ? 1 : -1
  return changed.length > 0 && changed.every((id) => ((q.amounts[id] ?? 0) - (p.amounts[id] ?? 0)) * up > 0) && changed.some((id) => {
    const from = p.amounts[id] ?? 0
    return from === 0 || Math.abs((q.amounts[id] ?? 0) - from) / from >= TASTEABLE
  })
}

const shotRanFast = (c: CoffeeContext) => c.totalTimeSec !== undefined && c.totalTimeSec < (c.espressoLimits?.fastSec ?? ESPRESSO_FAST_SEC)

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

  // --- เครื่องมือปรับทีละอย่าง (ค่าที่ให้เป็นตัวเลือกเรียงตามที่อยากใช้ก่อน) ---
  const iceNow = hasIce(spec, s) && spec.build !== 'icedFilter' && spec.build !== 'tea' ? plan.amounts.ice : undefined
  const liquidNow = spec.liquid ? plan.amounts[spec.liquid] : undefined
  /** ตรึงกรัมของส่วนอื่นไว้เท่าแก้วนี้ */
  const pinIce = iceNow === undefined ? {} : { iceG: iceNow }
  const pinLiquid = liquidNow === undefined ? {} : { liquidG: liquidNow }
  const fix = (part: AdvicePart, kind: DrinkAdviceKind, ...options: DrinkSettings[]): DrinkFix[] => {
    const next = options.find((o) => onlyChanges(spec, kind, s, o))
    return next ? [{ part, kind, next }] : []
  }
  /** เข้มขึ้น/อ่อนลง — ถ้ากำหนดกรัมเองไว้ หรือปรับระดับจนสุดแล้ว ปรับกรัมของน้ำ/นมโดยตรง */
  const strength = (dir: 1 | -1): DrinkSettings[] => [
    ...(s.liquidG === undefined ? [1, 2].map((n) => ({ ...s, strength: clampStrength(s.strength + dir * n) })) : []),
    ...(liquidNow ? [{ ...s, liquidG: Math.round((liquidNow * (dir > 0 ? 0.85 : 1.15)) / 5) * 5 }] : []),
  ]
  const kindOf = (dir: 1 | -1): [AdvicePart, DrinkAdviceKind] => {
    if (spec.base === 'matcha') return ['matcha', dir > 0 ? 'moreMatcha' : 'lessMatcha']
    if (spec.base === 'tea') return ['leaf', dir > 0 ? 'moreLeaf' : 'lessLeaf']
    if (spec.base === 'filter') return ['coffee', dir > 0 ? 'moreCoffee' : 'lessCoffee']
    if (milky) return ['milk', dir > 0 ? 'lessMilk' : 'moreMilk']
    return ['water', dir > 0 ? 'lessWater' : 'moreWater']
  }
  // มัทฉะ: ความเข้มอยู่ที่ผง ไม่เกี่ยวกับน้ำ/นมที่กำหนดเอง
  const steps = (dir: 1 | -1) => [1, 2].map((n) => ({ ...s, strength: clampStrength(s.strength + dir * n) }))
  const stronger = () => fix(...kindOf(1), ...(spec.base === 'matcha' ? steps(1) : strength(1)))
  const weaker = () => fix(...kindOf(-1), ...(spec.base === 'matcha' ? steps(-1) : strength(-1)))
  const shotYield = (delta: number) => {
    const next = { ...s, shotYieldG: roundTo(Math.min(s.shotDoseG * 3, Math.max(s.shotDoseG * 1.5, s.shotYieldG + delta)), 1) }
    return fix('coffee', delta > 0 ? 'longerShot' : 'shorterShot', next, { ...next, ...pinLiquid }, { ...next, ...pinLiquid, ...pinIce })
  }
  const changeShots = (delta: 1 | -1) => {
    const shots = s.shots + delta
    return shots < 1 || shots > 3 ? [] : fix('coffee', delta > 0 ? 'moreShot' : 'lessShot', { ...s, shots, ...pinLiquid, ...pinIce })
  }
  const sweet = (dir: 1 | -1) => {
    const next = { ...s, sweet: Math.min(3, Math.max(0, s.sweet + dir)) as SweetLevel }
    return fix('sweet', dir > 0 ? 'moreSweet' : 'lessSweet', next, { ...next, ...pinLiquid, ...pinIce })
  }
  const colder = { ...s, ice: Math.min(1, s.ice + 1) as IceLevel }
  const moreIce = () => fix(
    'ice', 'moreIce',
    ...((planDrink(spec, colder).amounts.ice ?? 0) - (plan.amounts.ice ?? 0) >= MIN_ICE_G ? [colder] : []),
    ...(iceNow ? [20, 15, 10].map((g) => ({ ...s, iceG: iceNow + g, ...pinLiquid })) : []),
  )
  const biggerCup = () => {
    if (!liquidNow || (plan.fill < 0.85 && !plan.flags.includes('capped'))) return []
    const { liquidG: _, ...auto } = s
    const more = Math.round((liquidNow * 1.15) / 5) * 5
    // ไล่จากแก้วที่ใหญ่ขึ้นหนึ่งขนาด — ขยับแล้วเติมได้ไม่พอให้ชิมออก ค่อยข้ามไปขนาดถัดไป
    return fix('cup', 'biggerCup', ...sizesOf(spec, s).filter((ml) => ml > s.sizeMl).flatMap((sizeMl) => [{ ...auto, sizeMl, ...pinIce }, { ...s, sizeMl, ...pinIce, liquidG: more }]))
  }
  const chillWater = () => (usesWater && !s.chilled ? fix('water', 'chillWater', { ...s, chilled: true }) : [])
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
  const temp = (delta: number, min: number) => fix('water', 'coolerWater', { ...s, tempC: Math.max(min, (plan.tempC ?? 80) + delta) })
  const steep = (dir: 1 | -1) => {
    const now = plan.steeps?.[0] ?? 60
    const step = now > 60 ? 30 : now > 20 ? 10 : 5
    return fix('leaf', dir > 0 ? 'longerSteep' : 'shorterSteep', { ...s, steepSec: Math.max(5, now + dir * step) })
  }

  // --- กฎของแต่ละอาการ ---
  const rules = (): (DrinkFix | DrinkFix[])[] => {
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
        case 'watery': return [chillWater(), tip('ice', 'bigIce'), stronger()]
        case 'strong': return [weaker()]
        case 'lumpy': return [tip('technique', 'sift')]
        case 'noFoam': return [tip('technique', 'foam')]
        case 'notCold': return [chillWater(), moreIce(), tip('technique', 'chillGlass')]
        case 'tooSweet': return [sweet(-1)]
        case 'notSweet': return [sweet(1)]
        case 'cooked': return [tip('milk', 'coolerMilk')]
        default: return []
      }
    }
    const espresso = spec.base === 'espresso'
    switch (taste) {
      case 'sour':
        if (base !== 'fine') return [fixCoffee({ balance: -1 }), espresso ? shotYield(4) : [], sweet(1)]
        return espresso ? [shotYield(4), sweet(1)] : [sweet(1), weaker()]
      case 'bitter':
        if (base !== 'fine') return [fixCoffee({ balance: 1 }), weaker(), sweet(1)]
        return [spec.growth ? tip('milk', 'coolerMilk') : [], weaker(), espresso ? shotYield(-4) : []]
      case 'weak':
        // ช็อตไหลเร็วเกินเป็นค่าที่วัดได้ → กาแฟบางตั้งแต่ต้นทาง แก้ที่ช็อตก่อนลดน้ำหรือนม
        if (espresso && base !== 'fine' && shotRanFast(context)) return [fixCoffee({ body: -1 }), stronger(), changeShots(1)]
        // ดริป: เพิ่มผงคือการแก้ที่ตัวกาแฟอยู่แล้ว และขยับมากพอให้ชิมออก (ขั้นของ Dial-in เล็กกว่า 8%)
        if (base === 'same' && spec.base !== 'filter') return [...(espresso ? [shotYield(-4), changeShots(1)] : [fixCoffee({ body: -1 })]), stronger()]
        return [stronger(), espresso ? changeShots(1) : []]
      case 'watery':
        return [chillWater(), tip('ice', 'bigIce'), stronger()]
      case 'strong':
        return [...(espresso && plan.flags.includes('capped') ? [biggerCup()] : []), weaker(), ...(espresso ? [biggerCup(), changeShots(-1)] : [])]
      case 'notCold':
        return [chillWater(), iced ? moreIce() : [], tip('technique', 'chillGlass')]
      case 'tooSweet': return [sweet(-1)]
      case 'notSweet': return [sweet(1), spec.growth ? tip('milk', 'coolerMilk') : []]
      case 'cooked': return [tip('milk', 'coolerMilk')]
      default: return []
    }
  }

  const seen = new Set<DrinkAdviceKind>()
  const fixes = rules().flat().filter((f) => {
    if (seen.has(f.kind)) return false
    seen.add(f.kind)
    return true
  })
  const [first = { part: 'none', kind: taste === 'good' ? 'keep' : 'limit' } as DrinkFix, ...alternatives] = fixes
  return { ...first, alternatives, tasteBaseNext: asksBase(spec, taste) && base === 'unknown' }
}

/** อุณหภูมิ/เวลาที่ใช้จริงของชา (ให้ UI แสดงค่าตั้งต้นในช่องปรับเอง) */
export const teaDefaults = (spec: DrinkSpec, s: DrinkSettings) => teaBrewOf(spec, s)
