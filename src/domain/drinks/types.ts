import type { ISODateTime, Rating, Timestamps } from '../types'

/**
 * โมเดลของ "เมนู" (PLAN ขั้น 16): กาแฟเย็น นม มัทฉะ และชาที่ชงกับกา
 * - เมนูเป็นข้อมูลของแอป (ดู `specs.ts`) · ที่เก็บลงฐานข้อมูลมีแค่ "แก้วที่ทำ" (`DrinkLog`)
 * - `DrinkId` ห้ามเปลี่ยนหรือนำกลับมาใช้ใหม่ (บันทึกและไฟล์สำรองอ้างถึง)
 */

export const DRINK_IDS = [
  'icedAmericano', 'icedFilter', 'coldBrewIced',
  'icedLatte', 'dirty', 'esYen', 'latte', 'cappuccino', 'flatWhite',
  'usucha', 'koicha', 'icedMatcha', 'icedMatchaLatte', 'matchaLatte',
  'greenTea', 'oolong', 'blackTea', 'whiteTea', 'puerh', 'herbal',
] as const
export type DrinkId = (typeof DRINK_IDS)[number]

export const DRINK_FAMILIES = ['iced', 'milk', 'matcha', 'tea'] as const
export type DrinkFamily = (typeof DRINK_FAMILIES)[number]

/** ส่วนผสมทุกตัวหน่วยเป็นกรัม */
export const PART_IDS = [
  /** ผงกาแฟ (ไม่ได้อยู่ในแก้ว) */
  'coffee',
  'shot',
  /** หัวเชื้อ Cold brew */
  'concentrate',
  'matcha',
  'leaf',
  'hotWater',
  'water',
  /** น้ำแข็งในเหยือกตอนดริป — ตั้งใจให้ละลาย */
  'brewIce',
  'ice',
  'milk',
  'condensed',
  'evaporated',
  'sugar',
] as const
export type PartId = (typeof PART_IDS)[number]
export type Amounts = Partial<Record<PartId, number>>

export type Strength = -2 | -1 | 0 | 1 | 2
export type IceLevel = -1 | 0 | 1
export type SweetLevel = 0 | 1 | 2 | 3
/** กาใหญ่แช่ครั้งเดียว / กาเล็กหรือไกวานชงหลายน้ำ */
export type TeaStyle = 'big' | 'small'

/** สิ่งที่ผู้ใช้เลือกได้ — ปริมาณทุกตัวคำนวณจากค่านี้ (`planDrink`) */
export interface DrinkSettings {
  /** ความจุแก้ว · อุซุฉะ/โคฉะ = ปริมาณน้ำ · ชา = น้ำที่ใส่กา (ml) */
  sizeMl: number
  /** −2 อ่อนมาก … +2 เข้มมาก */
  strength: Strength
  ice: IceLevel
  sweet: SweetLevel
  /** จำนวนช็อต และช็อตของผู้ใช้ (กาแฟ → น้ำหนักช็อต ต่อ 1 ช็อต) */
  shots: number
  shotDoseG: number
  shotYieldG: number
  /** น้ำที่เติมมาจากตู้เย็น (false = อุณหภูมิห้อง) */
  chilled: boolean
  /** ชา */
  style: TeaStyle
  /** ชา: ชงใส่น้ำแข็ง */
  iced: boolean
  /** อุณหภูมิน้ำของมัทฉะ/ชา — ไม่ระบุ = ค่าของเมนู */
  tempC?: number
  /** เวลาแช่น้ำแรกของชา (วินาที) — ไม่ระบุ = ค่าของเมนู */
  steepSec?: number
  /** ผู้ใช้กำหนดเป็นกรัมเอง — ไม่ระบุ = คำนวณให้ */
  iceG?: number
  liquidG?: number
}

export const TASTES_OF_DRINK = [
  'good', 'sour', 'bitter', 'weak', 'watery', 'strong', 'notCold', 'tooSweet', 'notSweet', 'cooked', 'lumpy', 'noFoam',
] as const
export type DrinkTaste = (typeof TASTES_OF_DRINK)[number]

/** ชิมกาแฟเปล่า ๆ ก่อนผสมแล้วเป็นอย่างไร — ใช้แยกปัญหาของช็อตออกจากปัญหาของส่วนผสม */
export const BASE_TASTES = ['unknown', 'fine', 'same'] as const
export type BaseTaste = (typeof BASE_TASTES)[number]

/** ส่วนที่ควรแก้ */
export const ADVICE_PARTS = ['coffee', 'water', 'ice', 'milk', 'sweet', 'matcha', 'leaf', 'cup', 'technique', 'none'] as const
export type AdvicePart = (typeof ADVICE_PARTS)[number]

export const DRINK_ADVICE_KINDS = [
  'keep', 'fixCoffee', 'longerShot', 'shorterShot', 'moreShot', 'lessShot', 'moreCoffee', 'lessCoffee',
  'lessWater', 'moreWater', 'lessMilk', 'moreMilk', 'coolerMilk',
  'chillWater', 'bigIce', 'moreIce', 'chillGlass', 'biggerCup',
  'lessSweet', 'moreSweet',
  'moreMatcha', 'lessMatcha', 'coolerWater', 'gentleWhisk', 'sift', 'foam',
  'moreLeaf', 'lessLeaf', 'shorterSteep', 'longerSteep',
  /** ปรับจนสุดเท่าที่แก้วนี้ทำได้แล้ว */
  'limit',
] as const
export type DrinkAdviceKind = (typeof DRINK_ADVICE_KINDS)[number]

/** แก้วที่ทำแล้ว 1 แก้ว */
export interface DrinkLog extends Timestamps {
  id: string
  madeAt: ISODateTime
  drink: DrinkId
  /** ถุงที่ใช้ (เมนูกาแฟ) — แต่ละถุงจำค่าของตัวเอง */
  beanId?: string
  /** ช็อต/ดริป/หัวเชื้อที่ใช้ในแก้วนี้ — มี = แก้วเดียวกัน ให้คะแนนรอบเดียวที่นี่ · บันทึกเก่าไม่มี */
  brewId?: string
  settings: DrinkSettings
  /** ปริมาณที่แอปบอกตอนนั้น (snapshot) */
  amounts: Amounts
  /** ดาวของทั้งแก้ว */
  rating?: Rating
  taste?: DrinkTaste
  baseTaste?: BaseTaste
  /** ยังค้างให้คะแนน → แอปเตือน */
  needsRating?: boolean
  /** คำแนะนำหลัก (snapshot) */
  advice?: { part: AdvicePart; kind: DrinkAdviceKind }
  /** ค่าสำหรับแก้วถัดไปหลังปรับตามคำแนะนำ — ไม่มี = ใช้ค่าเดิม */
  next?: DrinkSettings
  notes?: string
}
