import { GROUNDS_ABSORPTION, roundTo } from '../calc'
import { STANDARD_SHOT, hasIce, type DrinkSpec, type TeaBrew } from './specs'
import type { Amounts, DrinkSettings, PartId, SweetLevel } from './types'

/**
 * คำนวณปริมาณทุกส่วนของเมนู (Pure function)
 *
 * หลักการ
 * 1. ความเข้มที่เลือกกำหนดปริมาณรวม แล้วความจุแก้วเป็นเพดาน — แก้วเล็กไปจะบอก (`capped`) ไม่ล้นเงียบ ๆ
 * 2. น้ำแข็งนับเป็นส่วนหนึ่งของเครื่องดื่ม เพราะสุดท้ายละลายลงแก้ว
 *    น้ำแข็งที่ลอยแทนที่น้ำเท่ากับน้ำหนักตัวเอง (อาร์คิมิดีส) → ระดับในแก้ว = น้ำหนักของเหลว + น้ำแข็ง และไม่ล้นเพิ่มตอนละลาย
 * 3. ตัวเลือกแต่ละตัวขยับส่วนของตัวเองเท่านั้น (ความเข้ม → น้ำ/นม หรือผง · น้ำแข็ง → น้ำแข็ง) ยกเว้นแก้วเต็ม
 *    คำแนะนำหลังชิมจึงบอกได้ตรงว่าเปลี่ยนอะไร
 * 4. น้ำแข็งที่ละลายทันทีคิดจากสมดุลความร้อน (`meltedG`) เป็นค่าประมาณ ไม่ใช่ค่าที่วัด
 */

// ---------- น้ำแข็ง ----------

/** ความร้อนแฝงของการหลอมเหลว (J/g) และความร้อนจำเพาะของน้ำ/น้ำแข็ง (J/g·°C) — OpenStax */
const FUSION = 334
const C_WATER = 4.186
const C_ICE = 2.09
/** ช่องแช่แข็งบ้าน */
const FREEZER_C = -18
const FRIDGE_C = 5
/** อุณหภูมิห้อง (เมืองร้อน) */
const ROOM_C = 28

/** เต็มแก้วที่สุดที่แอปจะเทให้ (เผื่อที่ให้น้ำตาลและการคน) */
const NEAR_RIM = 0.97

/** น้ำแข็งก้อนกองในแก้วมีช่องว่าง: แก้ว 100 ml ใส่ได้ราว 55 g (หลักจำง่าย ขึ้นกับรูปก้อน) */
export const ICE_PACK = 0.55

interface Warm {
  g: number
  tempC: number
}

/** น้ำแข็งที่ละลายจนทั้งแก้วลงมาที่ 0 °C (g) — ไม่เกินน้ำแข็งที่มี */
export function meltedG(iceG: number, liquids: readonly Warm[]): number {
  if (iceG <= 0) return 0
  const heat = liquids.reduce((sum, l) => sum + l.g * C_WATER * l.tempC, 0)
  const cold = iceG * C_ICE * -FREEZER_C
  return Math.min(iceG, Math.max(0, (heat - cold) / FUSION))
}

/** น้ำแข็งที่ต้องใช้ให้ของร้อนเย็นลงถึง 0 °C พอดี (g) */
const iceToChill = ({ g, tempC }: Warm) => (g * C_WATER * tempC) / (FUSION + C_ICE * -FREEZER_C)

// ---------- ความหวาน ----------

/** น้ำตาลที่เติมต่อระดับ = 1.6% ของทั้งแก้ว (หลักจำง่าย: แก้ว 360 ml ราว 5 g ต่อระดับ) */
const SUGAR_SHARE = 0.016
/** นมข้นหวานต่อกาแฟ 18 g ตามระดับความหวาน (g) — ระดับ 3 = 30 ml ตามสูตรต้นทาง */
const CONDENSED: Record<SweetLevel, number> = { 0: 0, 1: 13, 2: 26, 3: 39 }
/** น้ำตาลในนมข้นหวาน (54.4 g ต่อ 100 g) */
const CONDENSED_SUGAR = 0.544
/** 1 ช้อนชา = 4 g · คำแนะนำของกรมอนามัยสำหรับผู้ใหญ่: ไม่เกิน 6 ช้อนชาต่อวัน */
export const SUGAR_PER_TSP = 4
export const SUGAR_LIMIT_TSP = 6

// ---------- ผลลัพธ์ ----------

export type PlanFlag =
  /** แก้วเต็มก่อนถึงสัดส่วนที่เลือก → เข้มกว่าที่เลือก */
  | 'capped'
  /** กำหนดกรัมเองจนเกินความจุแก้ว */
  | 'overflow'
  /** ช็อตเดียวแล้วเหลือที่ในแก้วเกิน 4 ใน 10 */
  | 'roomLeft'
  /** น้ำแข็งมากกว่าที่แก้วน่าจะใส่ได้ */
  | 'icePacked'
  /** ของร้อนละลายน้ำแข็งเกือบหมดตั้งแต่ตอนผสม */
  | 'iceGone'
  /** น้ำแข็งเกินครึ่งละลายตอนผสม */
  | 'iceHalf'

export interface DrinkPlan {
  amounts: Amounts
  /** ปริมาตรในแก้ว/กา (ml) และสัดส่วนของความจุ */
  volumeMl: number
  fill: number
  /** น้ำแข็งที่ละลายทันทีตอนผสม (g, ประมาณ) */
  meltG?: number
  /** น้ำทั้งหมด ÷ กาแฟ ตอนจิบแรก และตอนน้ำแข็งละลายหมด */
  ratioFirst?: number
  ratioFull?: number
  /** นม ÷ ช็อต */
  milkRatio?: number
  /** น้ำตาลที่เติมทั้งหมด รวมในนมข้นหวาน (g) */
  sugarG: number
  tempC?: number
  steeps?: readonly number[]
  rinseSec?: number
  flags: PlanFlag[]
}

const to5 = (g: number) => Math.max(0, Math.round(g / 5) * 5)
const to10 = (g: number) => Math.max(0, Math.round(g / 10) * 10)
const toHalf = (g: number) => Math.max(0, Math.round(g * 2) / 2)

/** ปริมาตรต่อน้ำหนัก (ml/g) — ตัวที่ไม่ระบุ = 1 */
const ML_PER_G: Partial<Record<PartId, number>> = { milk: 1 / 1.03, condensed: 1 / 1.3, evaporated: 1 / 1.07, sugar: 0.6 }
/** ส่วนที่ไม่ได้อยู่ในแก้ว */
const OUTSIDE: ReadonlySet<PartId> = new Set(['coffee', 'leaf', 'matcha'])

function volumeOf(amounts: Amounts, growth = 1): number {
  return (Object.entries(amounts) as [PartId, number][]).reduce(
    (sum, [id, g]) => (OUTSIDE.has(id) ? sum : sum + g * (ML_PER_G[id] ?? 1) * (id === 'milk' ? growth : 1)),
    0,
  )
}

export const strengthRatio = (spec: DrinkSpec, s: Pick<DrinkSettings, 'strength'>): number => spec.ratio * spec.step ** -s.strength

const iceShare = (spec: DrinkSpec, s: DrinkSettings) => spec.iceShare?.[s.ice + 1] ?? 0
const sugarFor = (s: DrinkSettings, totalG: number) => toHalf(s.sweet * SUGAR_SHARE * totalG)

/** วิธีชงชาที่ใช้จริง: กาเล็กไม่มีสำหรับบางชนิด · ชาเย็นชงครั้งเดียวเสมอ */
export function teaBrewOf(spec: DrinkSpec, s: Pick<DrinkSettings, 'style' | 'iced'>): TeaBrew {
  const { big, small } = spec.tea!
  return s.style === 'small' && small ? small : big!
}

/** ชาเย็นแช่นานกว่าร้อน 30 วินาที (Fresh Cup: 30–60 วินาที) */
const ICED_TEA_EXTRA_SEC = 30

function planTea(spec: DrinkSpec, s: DrinkSettings): DrinkPlan {
  const brew = teaBrewOf(spec, s)
  const tempC = s.tempC ?? brew.tempC
  const base = s.iced ? [brew.steeps[0] + ICED_TEA_EXTRA_SEC] : brew.steeps
  const shift = (s.steepSec ?? base[0]) - base[0]
  const steeps = base.map((sec) => Math.max(5, sec + shift))
  const hotWater = s.sizeMl
  // ชาเย็น: ใบชาคิดจากน้ำทั้งหมดหลังน้ำแข็งละลาย จึงเข้มเท่าชาร้อนตอนดื่ม · น้ำแข็งเผื่อไว้ให้เหลือลอย 1 ใน 4
  const pourC = brew.tempC - 8 // ปรับอุณหภูมิทีละ 5 °C ต่างกันไม่ถึงก้อน ใช้ค่าเดียวเพื่อไม่ให้น้ำแข็งกับใบชาขยับตาม
  const chill = s.iced ? iceToChill({ g: hotWater, tempC: pourC }) : 0
  const ice = s.iced ? (s.iceG ?? to10(chill * [1.1, 1.25, 1.45][s.ice + 1])) : 0
  const melt = s.iced ? meltedG(ice, [{ g: hotWater, tempC: pourC }]) : 0
  const leaf = toHalf(((hotWater + chill) / 100) * brew.gPer100 * spec.step ** s.strength)
  const sugar = sugarFor(s, hotWater + chill)
  const amounts: Amounts = { leaf, hotWater, ...(ice ? { ice } : {}), ...(sugar ? { sugar } : {}) }
  return {
    amounts, volumeMl: hotWater + ice, fill: 1, sugarG: sugar, tempC, steeps, flags: [],
    ...(brew.rinseSec && !s.iced ? { rinseSec: brew.rinseSec } : {}),
    ...(ice ? { meltG: Math.round(melt) } : {}),
  }
}

export function planDrink(spec: DrinkSpec, s: DrinkSettings): DrinkPlan {
  if (spec.build === 'tea') return planTea(spec, s)

  const room = s.sizeMl * spec.fill
  const x = strengthRatio(spec, s)
  const dose = roundTo(s.shots * s.shotDoseG, 1)
  const shot = roundTo(s.shots * s.shotYieldG, 1)
  const maxIce = s.sizeMl * ICE_PACK
  const [, midIce] = spec.iceShare ?? [0, 0, 0]
  const a: Amounts = {}
  let capped = false
  const sugar = spec.build === 'esYen' ? 0 : sugarFor(s, spec.build === 'whisk' ? s.sizeMl : room)
  // แก้วเต็มกว่าปกติได้เมื่อเลือกให้อ่อนลงหรือน้ำแข็งเยอะ (หัวเชื้อและมัทฉะ: เสมอ เพราะปริมาณตั้งต้นพอดี `room` อยู่แล้ว) แต่ไม่ล้นแม้ใส่น้ำตาล
  const roomy = s.strength < 0 || s.ice > 0 || spec.base === 'concentrate' || spec.base === 'matcha'
  const limit = Math.min(roomy ? Math.max(room, s.sizeMl * NEAR_RIM) : room, s.sizeMl - sugar * ML_PER_G.sugar!)

  /** เติมน้ำหรือนมเท่าที่อยากได้ แต่ไม่เกินที่ว่างในแก้ว */
  const pour = (want: number, space: number) => {
    capped = want - space > room * 0.05
    return s.liquidG ?? Math.max(0, Math.min(to5(want), Math.floor(space / 5) * 5))
  }

  switch (spec.build) {
    case 'icedShot': {
      const total = Math.min(dose * spec.ratio, room)
      const iceFor = (share: number) => to5(Math.min(total * share, maxIce))
      a.coffee = dose
      a.shot = shot
      a.ice = s.iceG ?? iceFor(iceShare(spec, s))
      // คิดจากช็อต 1:2 และน้ำแข็งระดับปกติเสมอ → เปลี่ยนช็อตหรือน้ำแข็งแล้วน้ำ/นมไม่ขยับตาม
      a[spec.liquid!] = pour(dose * (x - 2) - iceFor(midIce), limit - shot - a.ice)
      break
    }
    case 'esYen': {
      const scale = dose / STANDARD_SHOT.doseG
      const milksAt = (ratio: number) => to10(Math.min(dose * ratio, room - shot))
      a.coffee = dose
      a.shot = shot
      a.condensed = Math.round(CONDENSED[s.sweet] * scale)
      a.evaporated = milksAt(x) / 2
      a.milk = milksAt(x) / 2
      const others = volumeOf({ shot: dose * 2, condensed: CONDENSED[3] * scale, evaporated: milksAt(spec.ratio) })
      a.ice = s.iceG ?? to5(Math.min(maxIce, room - others) * iceShare(spec, s))
      break
    }
    case 'milkShot':
      a.coffee = dose
      a.shot = shot
      a.milk = pour(dose * x, ((limit - shot) / (spec.growth ?? 1)) * 1.03)
      break
    case 'icedFilter': {
      // ผงกาแฟอุ้มน้ำไว้ 2 เท่าของน้ำหนัก จึงต้องใช้น้ำมากกว่าที่ได้ดื่ม · ความเข้มเปลี่ยนที่ผงกาแฟ น้ำเท่าเดิม
      const water = (room * (1 - midIce)) / (1 - GROUNDS_ABSORPTION / spec.ratio)
      a.coffee = toHalf(water / x)
      a.hotWater = to5(water * 0.6)
      a.brewIce = to5(water * 0.4)
      a.ice = to5(room * iceShare(spec, s))
      break
    }
    case 'coldBrew':
      a.ice = s.iceG ?? to5(Math.min(room * iceShare(spec, s), maxIce))
      a.concentrate = to5((room * (1 - midIce)) / (1 + spec.ratio))
      a.water = pour(a.concentrate * x, limit - a.ice - a.concentrate)
      break
    case 'whisk':
      a.matcha = toHalf(s.sizeMl / x)
      a.hotWater = s.sizeMl
      break
    default: {
      // มัทฉะเย็น / มัทฉะลาเต้ — ความเข้มเปลี่ยนที่ผงมัทฉะ น้ำที่ใช้ตีเท่าเดิม
      const iceFor = (share: number) => to5(Math.min(room * share, maxIce))
      const matcha = Math.max(1, toHalf(room / spec.ratio))
      a.matcha = Math.max(1, toHalf(room / x))
      a.hotWater = Math.min(to5(matcha * spec.whiskRatio!), to5(room * 0.6), Math.floor((room - iceFor(midIce)) / 5) * 5)
      if (spec.iceShare) a.ice = s.iceG ?? iceFor(iceShare(spec, s))
      const growth = spec.growth ?? 1
      const rest = pour((room - a.hotWater - iceFor(midIce)) / growth, (limit - a.hotWater - (a.ice ?? 0)) / growth)
      a[spec.liquid!] = s.liquidG === undefined && rest < 10 ? 0 : rest
      capped = false
    }
  }
  if (sugar) a.sugar = sugar
  for (const [id, g] of Object.entries(a) as [PartId, number][]) if (g <= 0) delete a[id]

  // ดริปเย็น: ในแก้วมีกาแฟที่ดริปได้ (น้ำร้อน + น้ำแข็งในเหยือก − ที่ผงอุ้มไว้) กับน้ำแข็งใหม่
  const inCup: Amounts =
    spec.build === 'icedFilter'
      ? { hotWater: (a.hotWater ?? 0) + (a.brewIce ?? 0) - (a.coffee ?? 0) * GROUNDS_ABSORPTION, ice: a.ice, sugar: a.sugar ?? 0 }
      : a
  const volumeMl = Math.round(volumeOf(inCup, spec.growth))
  const fill = volumeMl / s.sizeMl

  const plan: DrinkPlan = {
    amounts: a, volumeMl, fill, flags: [], tempC: s.tempC ?? spec.tempC,
    sugarG: roundTo((a.sugar ?? 0) + (a.condensed ?? 0) * CONDENSED_SUGAR, 1),
  }

  if (hasIce(spec, s) && a.ice) {
    const waterC = s.chilled ? FRIDGE_C : ROOM_C
    const melt =
      spec.build === 'icedFilter'
        ? 0 // เย็นจากน้ำแข็งในเหยือกแล้ว น้ำแข็งในแก้วละลายช้า ๆ ระหว่างดื่ม
        : meltedG(a.ice, [
            { g: a.shot ?? 0, tempC: 70 },
            { g: a.concentrate ?? 0, tempC: FRIDGE_C },
            { g: a.water ?? 0, tempC: waterC },
            { g: a.hotWater ?? 0, tempC: 70 },
            { g: (a.milk ?? 0) + (a.evaporated ?? 0), tempC: FRIDGE_C },
            { g: a.condensed ?? 0, tempC: ROOM_C },
          ])
    if (melt > 0) plan.meltG = Math.round(melt)
    if (spec.id === 'icedAmericano') {
      const liquid = shot + (a.water ?? 0)
      plan.ratioFirst = roundTo((liquid + melt) / dose, 1)
      plan.ratioFull = roundTo((liquid + a.ice) / dose, 1)
    }
  }
  if (spec.build === 'icedFilter' && a.coffee) plan.ratioFull = roundTo(((a.hotWater ?? 0) + (a.brewIce ?? 0)) / a.coffee, 1)
  if (a.shot && (a.milk || a.evaporated)) plan.milkRatio = roundTo(((a.milk ?? 0) + (a.evaporated ?? 0)) / a.shot, 1)

  if (spec.build === 'whisk') return plan
  if (fill > 1) plan.flags.push('overflow')
  else if (capped && s.liquidG === undefined) plan.flags.push('capped')
  else if (fill < 0.6 && spec.base === 'espresso' && s.shots === 1) plan.flags.push('roomLeft')
  if ((a.ice ?? 0) > maxIce * 1.05) plan.flags.push('icePacked')
  const melted = a.ice ? (plan.meltG ?? 0) / a.ice : 0
  if (melted >= 0.95) plan.flags.push('iceGone')
  else if (melted > 0.5) plan.flags.push('iceHalf')
  return plan
}

// ---------- ค่าตั้งต้น ----------

export interface ShotSize {
  doseG: number
  yieldG: number
}

/** จำนวนช็อตที่พอดีกับแก้ว: ช็อตเดียวถ้าได้เครื่องดื่มเกิน 6 ใน 10 ของที่ใส่ได้ ไม่งั้นสองช็อต */
export function shotsForSize(spec: DrinkSpec, s: DrinkSettings): number {
  if (spec.base !== 'espresso') return 1
  if (spec.build === 'esYen') return s.sizeMl >= 600 ? 2 : 1
  const one = planDrink(spec, { ...s, shots: 1, iceG: undefined, liquidG: undefined })
  return one.fill / spec.fill >= 0.62 ? 1 : 2
}

export function defaultSettings(spec: DrinkSpec, shot: ShotSize = STANDARD_SHOT): DrinkSettings {
  const s: DrinkSettings = {
    sizeMl: spec.size, strength: 0, ice: 0, sweet: spec.sweet, shots: 1, shotDoseG: shot.doseG, shotYieldG: shot.yieldG,
    chilled: true, style: 'big', iced: false,
  }
  return { ...s, shots: shotsForSize(spec, s) }
}

/** เปลี่ยนขนาดแก้ว → เลือกจำนวนช็อตใหม่ และเลิกใช้กรัมที่กำหนดเอง (ผูกกับแก้วเดิม) */
export function withSize(spec: DrinkSpec, s: DrinkSettings, sizeMl: number): DrinkSettings {
  const next: DrinkSettings = { ...s, sizeMl, iceG: undefined, liquidG: undefined }
  return { ...next, shots: shotsForSize(spec, next) }
}

/** ขนาดกาเล็ก/ไกวาน (ml) */
export const SMALL_POTS: readonly number[] = [100, 150, 210]
/** ขนาดที่กดเลือกได้ของเมนูนี้ */
export const sizesOf = (spec: DrinkSpec, s: Pick<DrinkSettings, 'style'>): readonly number[] =>
  spec.build === 'tea' && s.style === 'small' ? SMALL_POTS : spec.sizes

/** สลับแบบชงชา → ค่าอุณหภูมิ/เวลาที่ปรับไว้เป็นของแบบเดิม ใช้ต่อไม่ได้ */
export function withTea(s: DrinkSettings, patch: Partial<Pick<DrinkSettings, 'style' | 'iced'>>): DrinkSettings {
  const next = { ...s, ...patch, tempC: undefined, steepSec: undefined, iceG: undefined }
  // กาเล็กชงหลายน้ำ ใส่น้ำแข็งไม่ได้ในแอปรุ่นนี้
  if (patch.iced) next.style = 'big'
  if (patch.style === 'small') return { ...next, iced: false, sizeMl: SMALL_POTS.includes(s.sizeMl) ? s.sizeMl : 150 }
  return next.style === 'big' && s.sizeMl < 300 ? { ...next, sizeMl: 500 } : next
}
