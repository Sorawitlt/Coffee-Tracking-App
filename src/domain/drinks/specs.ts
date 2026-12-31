import type { RecipeSource } from '../recipeSources'
import { DRINK_SOURCES as S } from './sources'
import { DRINK_IDS, type DrinkFamily, type DrinkId, type DrinkSettings, type PartId, type SweetLevel, type TeaStyle } from './types'

/**
 * เมนูที่ติดมากับแอป — ตัวเลขตั้งต้นมาจากแหล่งใน `sources` (คอมเมนต์บอกค่าที่ต้นทางให้)
 * ค่าที่แอปตั้งเอง (ความจุแก้ว สัดส่วนน้ำแข็ง ขั้นของความเข้ม) เป็นหลักจำง่าย → UI บอกไว้ใน `d.<id>.unc` และ `rules`
 */

/** วัตถุดิบหลัก — กาแฟทั้งสามแบบส่งต่อไปชงในแท็บ "ชง" ได้ */
export type DrinkBase = 'espresso' | 'filter' | 'concentrate' | 'matcha' | 'tea'

export type DrinkBuild =
  | 'icedShot' | 'esYen' | 'milkShot' | 'icedFilter' | 'coldBrew'
  | 'whisk' | 'icedMatcha' | 'icedMatchaLatte' | 'matchaLatte' | 'tea'

export interface TeaBrew {
  /** ใบชาต่อน้ำ 100 ml (g) */
  gPer100: number
  tempC: number
  /** เวลาแช่แต่ละน้ำ (วินาที) */
  steeps: readonly number[]
  /** ล้างใบเร็ว ๆ ก่อนน้ำแรก (วินาที) */
  rinseSec?: number
}

export interface DrinkSpec {
  id: DrinkId
  family: DrinkFamily
  base: DrinkBase
  build: DrinkBuild
  /** ขนาดที่กดเลือกได้ (ml) และค่าเริ่มต้น */
  sizes: readonly number[]
  size: number
  /** ใช้ความจุแก้วได้แค่ไหน (เผื่อที่คน/ยกดื่ม) */
  fill: number
  /**
   * สัดส่วนตั้งต้น ความหมายตาม `build`
   * icedShot/icedFilter/มัทฉะ: ของเหลวรวมน้ำแข็ง ÷ กาแฟหรือมัทฉะ · milkShot/esYen: นม ÷ กาแฟ · coldBrew: น้ำ ÷ หัวเชื้อ
   */
  ratio: number
  /** ความเข้มเปลี่ยน 1 ระดับ = สัดส่วนเปลี่ยนกี่เท่า */
  step: number
  /** น้ำแข็งเป็นสัดส่วนของทั้งแก้ว: น้อย / ปกติ / เยอะ */
  iceShare?: readonly [number, number, number]
  /** นมหลังตีฟองพองเป็นกี่เท่า */
  growth?: number
  /** ส่วนที่ปรับความเข้มได้ และผู้ใช้กำหนดกรัมเองได้ */
  liquid?: 'water' | 'milk'
  sweet: SweetLevel
  /** น้ำของมัทฉะต่อมัทฉะ 1 g */
  whiskRatio?: number
  tempC?: number
  tea?: Partial<Record<TeaStyle, TeaBrew>>
  /** ชั้นในภาพแก้ว จากล่างขึ้นบน */
  layers: readonly PartId[]
  sources: readonly RecipeSource[]
}

type Spec = Omit<DrinkSpec, 'id'>

const GLASSES = [240, 360, 480, 650] as const
const CUPS = [150, 180, 220, 240, 300] as const
const POTS = [300, 500, 800] as const

/** ทุกเมนูที่ใช้หลักน้ำแข็งละลาย อ้างอิงสองแหล่งนี้ */
const ICE = [S.iceHeat, S.iceSize] as const

const hotMilk = (ratio: number, growth: number, size: number, sources: readonly RecipeSource[]): Spec => ({
  family: 'milk', base: 'espresso', build: 'milkShot', sizes: CUPS, size, fill: 0.97, ratio, step: 1.15, growth, liquid: 'milk', sweet: 0,
  tempC: 60, layers: ['shot', 'milk'], sources: [...sources, S.milkTemp, S.noWand],
})

const tea = (big: TeaBrew, small: TeaBrew | undefined, sources: readonly RecipeSource[]): Spec => ({
  family: 'tea', base: 'tea', build: 'tea', sizes: POTS, size: 500, fill: 1, ratio: 0, step: 1.2, sweet: 0,
  tea: small ? { big, small } : { big }, layers: ['hotWater'], sources: [...sources, S.meiLeaf, S.heyChina, S.freshCup, ...ICE],
})

const GONGFU = [10, 15, 20, 30, 45, 60] as const

const SPECS: Record<DrinkId, Spec> = {
  // 18 → 36 g + น้ำ 120 g + น้ำแข็ง 100 g (CHB) · 36 g + น้ำ ~70 ml + น้ำแข็ง 2/3 แก้ว (Barista Essentials)
  icedAmericano: {
    family: 'iced', base: 'espresso', build: 'icedShot', sizes: GLASSES, size: 360, fill: 0.9, ratio: 14, step: 1.12,
    iceShare: [0.4, 0.5, 0.6], liquid: 'water', sweet: 0, layers: ['water', 'shot'],
    sources: [S.chbAmericano, S.beAmericano, S.coldTaste, ...ICE],
  },
  // 65 g ต่อลิตร · น้ำร้อน 60% น้ำแข็งในเหยือก 40% (Hoffmann)
  icedFilter: {
    family: 'iced', base: 'filter', build: 'icedFilter', sizes: GLASSES, size: 360, fill: 0.9, ratio: 15.6, step: 1.07,
    iceShare: [0.2, 0.3, 0.34], sweet: 0, layers: ['hotWater'], sources: [S.hoffmannIced, S.coldTaste, ...ICE],
  },
  // หัวเชื้อ 1 : 8 ผสมน้ำเย็น 1 : 1 แล้วใส่น้ำแข็ง (Counter Culture)
  coldBrewIced: {
    family: 'iced', base: 'concentrate', build: 'coldBrew', sizes: GLASSES, size: 360, fill: 0.82, ratio: 1, step: 1.3,
    iceShare: [0.35, 0.45, 0.55], liquid: 'water', sweet: 0, layers: ['water', 'concentrate'], sources: [S.counterCulture, ...ICE],
  },
  // 36 g + นม 120–150 g + น้ำแข็ง 120 g (CHB) · นม 155 ml (Holy Bean)
  icedLatte: {
    family: 'milk', base: 'espresso', build: 'icedShot', sizes: GLASSES, size: 360, fill: 0.9, ratio: 16, step: 1.12,
    iceShare: [0.32, 0.42, 0.52], liquid: 'milk', sweet: 0, layers: ['milk', 'shot'], sources: [S.chbLatte, S.holyBean, ...ICE],
  },
  // แก้ว 180 ml · นมเย็น 130 g · กาแฟ 18 → 45 g (European Coffee Trip)
  dirty: {
    family: 'milk', base: 'espresso', build: 'milkShot', sizes: [120, 150, 180, 240], size: 180, fill: 0.96, ratio: 7.2, step: 1.15,
    liquid: 'milk', sweet: 0, layers: ['milk', 'shot'], sources: [S.milbok, S.tanaka],
  },
  // กาแฟ 2 ออนซ์ + นมข้นหวาน นมข้นจืด นมสด อย่างละ 30 ml (ไทยรัฐ) · 3 ออนซ์ + อย่างละ 1 ออนซ์ (Wongnai)
  esYen: {
    family: 'milk', base: 'espresso', build: 'esYen', sizes: [360, 480, 650], size: 480, fill: 0.9, ratio: 3.4, step: 1.2,
    iceShare: [0.7, 0.88, 1], sweet: 3, layers: ['condensed', 'shot', 'evaporated', 'milk'],
    sources: [S.thairath, S.wongnaiEsYen, S.condensedSugar, S.sugarLimit, ...ICE],
  },
  // กาแฟ 1 : นม 4 · พอง 1/3 · แก้ว 150–240 ml (Arla)
  latte: hotMilk(8, 4 / 3, 240, [S.arla, S.niche]),
  // กาแฟ 1 : นม 3 · พอง 2/3 · ฟองหนากว่า 2 ซม. (Arla)
  cappuccino: hotMilk(6, 5 / 3, 220, [S.arla, S.niche]),
  // 36 g + นม 120 ml ฟอง 0.5 ซม. (Origin) · พอง 1/4 (Arla)
  flatWhite: hotMilk(6.6, 5 / 4, 180, [S.originFlat, S.arla, S.niche]),

  // 2 g : 60 ml · 80 °C · ตี 15 วินาที (Ippodo)
  usucha: {
    family: 'matcha', base: 'matcha', build: 'whisk', sizes: [60, 75, 90, 120], size: 60, fill: 1, ratio: 30, step: 1.2, sweet: 0,
    whiskRatio: 30, tempC: 80, layers: ['hotWater'], sources: [S.usucha],
  },
  // 4 g : 30 ml · 80 °C · คนช้า ๆ 15 วินาที (Ippodo)
  koicha: {
    family: 'matcha', base: 'matcha', build: 'whisk', sizes: [30, 40, 60], size: 30, fill: 1, ratio: 7.5, step: 1.15, sweet: 0,
    whiskRatio: 7.5, tempC: 80, layers: ['hotWater'], sources: [S.koicha],
  },
  // 2 g : 60 ml แล้วใส่น้ำแข็ง 1–2 ก้อน (Ippodo)
  icedMatcha: {
    family: 'matcha', base: 'matcha', build: 'icedMatcha', sizes: [120, 150, 180, 240], size: 150, fill: 0.9, ratio: 50, step: 1.15,
    iceShare: [0.3, 0.4, 0.45], liquid: 'water', sweet: 0, whiskRatio: 30, tempC: 80, layers: ['water', 'hotWater'],
    sources: [S.icedMatcha, S.usucha, ...ICE],
  },
  // 3 g : น้ำ 100 ml : นม 100 ml + น้ำแข็ง (Ippodo)
  icedMatchaLatte: {
    family: 'matcha', base: 'matcha', build: 'icedMatchaLatte', sizes: GLASSES, size: 360, fill: 0.9, ratio: 100, step: 1.15,
    iceShare: [0.25, 0.35, 0.45], liquid: 'milk', sweet: 0, whiskRatio: 33, tempC: 80, layers: ['milk', 'hotWater'],
    sources: [S.icedMatchaLatte, S.matchaLatte, ...ICE],
  },
  // 3 g : น้ำ 100 ml : นม 100 ml อุ่นหรือตีฟอง (Ippodo)
  matchaLatte: {
    family: 'matcha', base: 'matcha', build: 'matchaLatte', sizes: CUPS, size: 220, fill: 0.95, ratio: 67, step: 1.15, growth: 1.15,
    liquid: 'milk', sweet: 0, whiskRatio: 33, tempC: 80, layers: ['hotWater', 'milk'], sources: [S.matchaLatte, S.usucha, S.milkTemp, S.noWand],
  },

  // กาใหญ่: 5 g / 355–475 ml (Verdant), 3–5 g / 240–480 ml (In Pursuit of Tea) → ~1.2 g ต่อ 100 ml
  greenTea: tea(
    { gPer100: 1.2, tempC: 80, steeps: [120] },
    // 10 g / 210 ml · 80 °C · 60 วินาที (Ippodo) — น้ำที่สองขึ้นไปต้นทางไม่ได้บอกเวลา
    { gPer100: 4.8, tempC: 80, steeps: [60] },
    [S.sencha, S.icedSencha, S.verdant, S.ipot],
  ),
  oolong: tea({ gPer100: 1.2, tempC: 98, steeps: [150] }, { gPer100: 4.5, tempC: 95, steeps: GONGFU, rinseSec: 10 }, [S.yunnan, S.verdant, S.ipot]),
  blackTea: tea({ gPer100: 1.2, tempC: 96, steeps: [180] }, { gPer100: 5.5, tempC: 90, steeps: GONGFU, rinseSec: 10 }, [S.yunnan, S.verdant, S.ipot]),
  whiteTea: tea({ gPer100: 1.2, tempC: 90, steeps: [150] }, { gPer100: 5.5, tempC: 85, steeps: GONGFU, rinseSec: 10 }, [S.yunnan, S.verdant, S.ipot]),
  puerh: tea({ gPer100: 1.2, tempC: 96, steeps: [180], rinseSec: 5 }, { gPer100: 6, tempC: 98, steeps: [15, 15, 20, 20, 30, 45], rinseSec: 20 }, [S.yunnan, S.verdant, S.ipot]),
  herbal: tea({ gPer100: 1.2, tempC: 99, steeps: [300] }, undefined, [S.ipot, S.verdant]),
}

export const DRINKS_MENU: readonly DrinkSpec[] = DRINK_IDS.map((id) => ({ id, ...SPECS[id] }))
const BY_ID: ReadonlyMap<DrinkId, DrinkSpec> = new Map(DRINKS_MENU.map((d) => [d.id, d]))
export const getDrink = (id: DrinkId): DrinkSpec => BY_ID.get(id)!

export const isCoffeeDrink = (spec: DrinkSpec): boolean => spec.base === 'espresso' || spec.base === 'filter' || spec.base === 'concentrate'
/** เมนูนี้มีน้ำแข็งในแก้วไหม (ชาขึ้นกับที่ผู้ใช้เลือก) */
export const hasIce = (spec: DrinkSpec, settings: Pick<DrinkSettings, 'iced'>): boolean =>
  spec.build === 'tea' ? settings.iced : spec.iceShare !== undefined

/** ช็อตมาตรฐานเมื่อยังไม่มีประวัติของผู้ใช้ */
export const STANDARD_SHOT = { doseG: 18, yieldG: 36 } as const
