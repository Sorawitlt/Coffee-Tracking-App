import { ESPRESSO_FAST_SEC, ESPRESSO_SLOW_SEC, ESPRESSO_TIME_MARGIN_SEC, METHOD_PROFILES } from './methods'
import type { Brew, Method, Recipe, RecipeStep } from './types'

/**
 * สูตรที่ติดมากับแอป (PLAN ข้อ 5.1) มี 2 กลุ่ม
 *
 * - สูตรตั้งต้น 1 สูตรต่อวิธีชง — ID คงที่ `default-<method>` ใช้เมื่อผู้ใช้ไม่ได้เลือกสูตร
 * - สูตร/เทคนิคอื่นของวิธีเดียวกัน — ID ใน `TECHNIQUE_IDS` อ้างอิงผู้คิดค้นหรือผู้ผลิต (ดู `recipeSources.ts`)
 *
 * กติกา
 * - ID ห้ามเปลี่ยนหรือนำกลับมาใช้ใหม่ (บันทึกการชงและไฟล์สำรองอ้างถึง)
 * - สูตรของแอปแก้ไขไม่ได้ ผู้ใช้ต้อง "ทำสำเนา" เป็นสูตรของตัวเอง
 * - `targetWaterG` ในแต่ละขั้น = น้ำหนักสะสมบนตาชั่ง · `pressureBar` = แรงดันตอนจบขั้น
 * - ตัวเลขที่ต้นทางไม่ได้บอก (แอปต้องตั้งเอง) ต้องเขียนไว้ในข้อความ `recipe.<id>.caveat`
 */

/** เวลาคงที่ของสูตรตั้งต้น — ไม่ใช้ "ตอนนี้" เพื่อให้ seed ซ้ำแล้วได้ข้อมูลเหมือนเดิมทุกครั้ง */
const DEFAULTS_TIMESTAMP = '2026-11-09T00:00:00.000Z'

export const defaultRecipeId = (method: Method): string => `default-${method}`

type DefaultSpec = Pick<Recipe, 'doseG' | 'waterG' | 'tempC' | 'totalTimeSec'> & {
  name: string
  steps: RecipeStep[]
}

const SPECS: Record<Method, DefaultSpec> = {
  // 1 : 2 · 18 g → 36 g · 92–94 °C · 25–30 s
  espresso: {
    name: 'Espresso',
    doseG: 18,
    waterG: 36,
    tempC: 93,
    totalTimeSec: 28,
    steps: [{ atSec: 0, action: 'extract', targetWaterG: 36, pressureBar: 9 }],
  },
  // 1 : 16 · 15 g : 240 g · 92–96 °C · 2:30–3:30
  v60: {
    name: 'V60',
    doseG: 15,
    waterG: 240,
    tempC: 94,
    totalTimeSec: 180,
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 45 },
      { atSec: 45, action: 'pour', targetWaterG: 150 },
      { atSec: 75, action: 'pour', targetWaterG: 240 },
      { atSec: 105, action: 'drawdown' },
    ],
  },
  // 1 : 16 · 20 g : 320 g · 92–96 °C · 3:00–4:00
  kalita: {
    name: 'Kalita Wave',
    doseG: 20,
    waterG: 320,
    tempC: 94,
    totalTimeSec: 210,
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 60 },
      { atSec: 45, action: 'pour', targetWaterG: 140 },
      { atSec: 75, action: 'pour', targetWaterG: 200 },
      { atSec: 105, action: 'pour', targetWaterG: 260 },
      { atSec: 135, action: 'pour', targetWaterG: 320 },
      { atSec: 165, action: 'drawdown' },
    ],
  },
  // 1 : 15 · 15 g : 225 g · 90–94 °C · บลูม 30 g 30 วินาที (Timemore)
  flatBottom: {
    name: 'Flat-bottom (B75)',
    doseG: 15,
    waterG: 225,
    tempC: 92,
    totalTimeSec: 150,
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 30 },
      { atSec: 30, action: 'pour', targetWaterG: 130 },
      { atSec: 60, action: 'pour', targetWaterG: 225 },
      { atSec: 90, action: 'drawdown' },
    ],
  },
  // 1 : 16 · 30 g : 480 g · 93–96 °C · 4:00–5:00
  chemex: {
    name: 'Chemex',
    doseG: 30,
    waterG: 480,
    tempC: 95,
    totalTimeSec: 270,
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 90 },
      { atSec: 45, action: 'pour', targetWaterG: 240 },
      { atSec: 90, action: 'pour', targetWaterG: 360 },
      { atSec: 135, action: 'pour', targetWaterG: 480 },
      { atSec: 180, action: 'drawdown' },
    ],
  },
  // 1 : 15 · 15 g : 225 g · 85–92 °C · 1:30–2:30
  aeropress: {
    name: 'AeroPress',
    doseG: 15,
    waterG: 225,
    tempC: 88,
    totalTimeSec: 120,
    steps: [
      { atSec: 0, action: 'pour', targetWaterG: 225 },
      { atSec: 10, action: 'stir' },
      { atSec: 15, action: 'steep' },
      { atSec: 90, action: 'press' },
    ],
  },
  // 1 : 15 · 30 g : 450 g · 93–96 °C · 4:00 (+ พัก)
  frenchPress: {
    name: 'French Press',
    doseG: 30,
    waterG: 450,
    tempC: 95,
    totalTimeSec: 240,
    steps: [
      { atSec: 0, action: 'pour', targetWaterG: 450 },
      { atSec: 10, action: 'steep' },
      { atSec: 220, action: 'stir' },
      { atSec: 240, action: 'press' },
    ],
  },
  // ~1 : 7–10 · ผงเต็มตะกร้า น้ำถึงวาล์ว (ขนาด 3 ถ้วย) · เริ่มด้วยน้ำร้อนจัด · 4–6 นาที
  moka: {
    name: 'Moka Pot',
    doseG: 17,
    waterG: 150,
    totalTimeSec: 300,
    steps: [
      { atSec: 0, action: 'heat' },
      { atSec: 270, action: 'removeFromHeat' },
    ],
  },
  // 1 : 8 (หัวเชื้อ) · 100 g : 800 g · น้ำเย็น/อุณหภูมิห้อง · 12–18 ชม. ในตู้เย็น
  coldBrew: {
    name: 'Cold Brew',
    doseG: 100,
    waterG: 800,
    totalTimeSec: 15 * 3600,
    steps: [
      { atSec: 0, action: 'pour', targetWaterG: 800 },
      { atSec: 30, action: 'stir' },
      { atSec: 60, action: 'steep' },
      { atSec: 15 * 3600, action: 'filter' },
    ],
  },
}

function buildDefault(method: Method): Recipe {
  const spec = SPECS[method]
  const profile = METHOD_PROFILES[method]
  return {
    id: defaultRecipeId(method),
    method,
    category: profile.category,
    isDefault: true,
    grindHint: profile.grindHint,
    createdAt: DEFAULTS_TIMESTAMP,
    updatedAt: DEFAULTS_TIMESTAMP,
    ...spec,
  }
}

/** สูตรตั้งต้น 1 สูตรต่อวิธีชง */
export const DEFAULT_RECIPES: readonly Recipe[] = (Object.keys(SPECS) as Method[]).map(buildDefault)

export function getDefaultRecipe(method: Method): Recipe {
  return buildDefault(method)
}

// ---------- สูตร/เทคนิคอื่นของแต่ละวิธี ----------

export const TECHNIQUE_IDS = [
  'espresso-preinfusion',
  'espresso-declining',
  'espresso-lever',
  'espresso-low-pressure',
  'espresso-blooming',
  'espresso-turbo',
  'espresso-allonge',
  'espresso-ristretto',
  'v60-four-six',
  'v60-pulse',
  'v60-single-pour',
  'v60-iced',
  'kalita-pulse',
  'flatBottom-two-pour',
  'flatBottom-single-pour',
  'flatBottom-fast-four',
] as const
export type TechniqueId = (typeof TECHNIQUE_IDS)[number]

type TechniqueSpec = Pick<Recipe, 'method' | 'doseG' | 'waterG' | 'tempC' | 'grindHint' | 'totalTimeSec' | 'timeRangeSec' | 'iceG' | 'steps'> & {
  name: string
}

const TECHNIQUES: Record<TechniqueId, TechniqueSpec> = {
  // ===== Espresso =====
  // Flair: 3 บาร์ 5–10 s แล้ว 6–7 บาร์ · 18 → 40 g
  'espresso-preinfusion': {
    name: 'Preinfusion 3 → 7 bar',
    method: 'espresso',
    doseG: 18,
    waterG: 40,
    tempC: 90,
    grindHint: 'veryFine',
    totalTimeSec: 30,
    timeRangeSec: [25, 40],
    steps: [
      { atSec: 0, action: 'preinfuse', pressureBar: 3 },
      { atSec: 8, action: 'extract', pressureBar: 7, targetWaterG: 40 },
    ],
  },
  // Decent "Best overall pressure profile": 4 บาร์ → 8.4 บาร์ 10 s → ผ่อนลงหา 6 บาร์ใน 30 s
  'espresso-declining': {
    name: 'Declining 8.4 → 7.4 bar',
    method: 'espresso',
    doseG: 18,
    waterG: 36,
    tempC: 88,
    grindHint: 'veryFine',
    totalTimeSec: 30,
    timeRangeSec: [25, 35],
    steps: [
      { atSec: 0, action: 'preinfuse', pressureBar: 4 },
      { atSec: 8, action: 'extract', pressureBar: 8.4 },
      { atSec: 18, action: 'decline', pressureFromBar: 8.4, pressureBar: 7.4, targetWaterG: 36 },
    ],
  },
  // Londinium R (Damian Brakel): 3 บาร์ 12 s → 9 บาร์ 8 s → ผ่อนลงหา 3 บาร์ใน 55 s
  'espresso-lever': {
    name: 'Lever 3 → 9 → 7 bar',
    method: 'espresso',
    doseG: 18,
    waterG: 36,
    tempC: 89,
    grindHint: 'veryFine',
    totalTimeSec: 40,
    timeRangeSec: [30, 50],
    steps: [
      { atSec: 0, action: 'preinfuse', pressureBar: 3 },
      { atSec: 12, action: 'extract', pressureBar: 9 },
      { atSec: 20, action: 'decline', pressureFromBar: 9, pressureBar: 6.8, targetWaterG: 36 },
    ],
  },
  // Decent "Gentle and sweet": 4 บาร์ → 6 บาร์ 16 s → ผ่อนลงหา 4 บาร์ใน 30 s
  'espresso-low-pressure': {
    name: 'Low pressure 6 bar',
    method: 'espresso',
    doseG: 18,
    waterG: 36,
    tempC: 88,
    grindHint: 'veryFine',
    totalTimeSec: 35,
    timeRangeSec: [30, 40],
    steps: [
      { atSec: 0, action: 'preinfuse', pressureBar: 4 },
      { atSec: 8, action: 'extract', pressureBar: 6 },
      { atSec: 24, action: 'decline', pressureFromBar: 6, pressureBar: 5.3, targetWaterG: 36 },
    ],
  },
  // Scott Rao: เติมน้ำถึง 4 บาร์ → หยุด 30 s → ไล่ขึ้น 5 s → สกัดต่อ · รวม 60–70 s
  'espresso-blooming': {
    name: 'Blooming',
    method: 'espresso',
    doseG: 18,
    waterG: 36,
    tempC: 97.5,
    grindHint: 'veryFine',
    totalTimeSec: 65,
    timeRangeSec: [60, 70],
    steps: [
      { atSec: 0, action: 'preinfuse', pressureBar: 4 },
      { atSec: 10, action: 'soak' },
      { atSec: 40, action: 'ramp', pressureFromBar: 0, pressureBar: 8 },
      { atSec: 45, action: 'decline', pressureFromBar: 8, pressureBar: 6, targetWaterG: 36 },
    ],
  },
  // Cameron, Hendon et al. 2020: 15 g → 40 g ที่ 6 บาร์ บดหยาบกว่าปกติมาก ไหลราว 15 s
  'espresso-turbo': {
    name: 'Turbo 6 bar',
    method: 'espresso',
    doseG: 15,
    waterG: 40,
    tempC: 92,
    grindHint: 'fine',
    totalTimeSec: 15,
    timeRangeSec: [10, 20],
    steps: [{ atSec: 0, action: 'extract', pressureBar: 6, targetWaterG: 40 }],
  },
  // Scott Rao: 1 : 5 ไหลเร็ว แรงดันสูงสุด 8–9 บาร์แล้วค่อย ๆ ลด
  'espresso-allonge': {
    name: 'Allongé 1:5',
    method: 'espresso',
    doseG: 18,
    waterG: 90,
    tempC: 92,
    grindHint: 'fine',
    totalTimeSec: 35,
    timeRangeSec: [30, 40],
    steps: [{ atSec: 0, action: 'decline', pressureFromBar: 8.5, pressureBar: 6, targetWaterG: 90 }],
  },
  // Decent "80's Espresso": 7.8 บาร์ 4 s → ผ่อนลงหา 5 บาร์ใน 50 s · 1 : 1 น้ำอุณหภูมิต่ำ
  'espresso-ristretto': {
    name: 'Ristretto 1:1',
    method: 'espresso',
    doseG: 18,
    waterG: 18,
    tempC: 82,
    grindHint: 'veryFine',
    totalTimeSec: 45,
    timeRangeSec: [40, 60],
    steps: [
      { atSec: 0, action: 'preinfuse', pressureBar: 3.8 },
      { atSec: 6, action: 'extract', pressureBar: 7.8 },
      { atSec: 10, action: 'decline', pressureFromBar: 7.8, pressureBar: 5.8, targetWaterG: 18 },
    ],
  },

  // ===== V60 =====
  // Tetsu Kasuya: 40% แรกคุมรส 60% หลังคุมความเข้ม · เทครั้งละ 60 g
  'v60-four-six': {
    name: '4:6',
    method: 'v60',
    doseG: 20,
    waterG: 300,
    tempC: 92,
    grindHint: 'coarse',
    totalTimeSec: 210,
    timeRangeSec: [210, 210],
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 60 },
      { atSec: 45, action: 'pour', targetWaterG: 120 },
      { atSec: 90, action: 'pour', targetWaterG: 180 },
      { atSec: 135, action: 'pour', targetWaterG: 240 },
      { atSec: 165, action: 'pour', targetWaterG: 300 },
      { atSec: 180, action: 'drawdown' },
    ],
  },
  // James Hoffmann "A Better 1 Cup V60": เทครั้งละ 50 g
  'v60-pulse': {
    name: 'Pulse pour',
    method: 'v60',
    doseG: 15,
    waterG: 250,
    tempC: 100,
    grindHint: 'mediumFine',
    totalTimeSec: 180,
    timeRangeSec: [165, 195],
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 50 },
      { atSec: 10, action: 'swirl' },
      { atSec: 45, action: 'pour', targetWaterG: 100 },
      { atSec: 70, action: 'pour', targetWaterG: 150 },
      { atSec: 90, action: 'pour', targetWaterG: 200 },
      { atSec: 110, action: 'pour', targetWaterG: 250 },
      { atSec: 120, action: 'swirl' },
      { atSec: 125, action: 'drawdown' },
    ],
  },
  // Scott Rao: บลูม 3 เท่า แล้วเทที่เหลือรวดเดียว
  'v60-single-pour': {
    name: 'Single pour',
    method: 'v60',
    doseG: 22,
    waterG: 360,
    tempC: 96,
    grindHint: 'mediumFine',
    totalTimeSec: 180,
    timeRangeSec: [120, 240],
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 66 },
      { atSec: 10, action: 'stir' },
      { atSec: 45, action: 'pour', targetWaterG: 360 },
      { atSec: 95, action: 'stir' },
      { atSec: 105, action: 'swirl' },
      { atSec: 110, action: 'drawdown' },
    ],
  },
  // James Hoffmann: 65 g ต่อลิตร น้ำแข็ง 40% น้ำร้อน 60%
  'v60-iced': {
    name: 'Iced',
    method: 'v60',
    doseG: 16,
    waterG: 150,
    iceG: 100,
    tempC: 96,
    grindHint: 'mediumFine',
    totalTimeSec: 165,
    timeRangeSec: [150, 180],
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 40 },
      { atSec: 10, action: 'swirl' },
      { atSec: 45, action: 'pour', targetWaterG: 150 },
      { atSec: 90, action: 'stir' },
      { atSec: 95, action: 'drawdown' },
    ],
  },

  // ===== ก้นแบน =====
  // Stumptown: บลูม 60 g → 200 g → เททีละ 25–50 g จนครบ
  'kalita-pulse': {
    name: 'Pulse pour',
    method: 'kalita',
    doseG: 21,
    waterG: 345,
    tempC: 96,
    grindHint: 'mediumFine',
    totalTimeSec: 170,
    timeRangeSec: [165, 180],
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 60 },
      { atSec: 10, action: 'stir' },
      { atSec: 45, action: 'pour', targetWaterG: 200 },
      { atSec: 75, action: 'pour', targetWaterG: 250 },
      { atSec: 90, action: 'pour', targetWaterG: 300 },
      { atSec: 105, action: 'pour', targetWaterG: 345 },
      { atSec: 120, action: 'drawdown' },
    ],
  },
  // The Basic Barista: บลูม 45 g → 150 g → รอแห้ง → 250 g
  'flatBottom-two-pour': {
    name: 'Two pours',
    method: 'flatBottom',
    doseG: 15,
    waterG: 250,
    tempC: 94,
    grindHint: 'mediumFine',
    totalTimeSec: 165,
    timeRangeSec: [150, 180],
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 45 },
      { atSec: 10, action: 'swirl' },
      { atSec: 45, action: 'pour', targetWaterG: 150 },
      { atSec: 80, action: 'pour', targetWaterG: 250 },
      { atSec: 100, action: 'drawdown' },
    ],
  },
  // Eight Ounce Coffee: บลูม 45 g แล้วเทที่เหลือรวดเดียว
  'flatBottom-single-pour': {
    name: 'Single pour',
    method: 'flatBottom',
    doseG: 15,
    waterG: 245,
    tempC: 92,
    grindHint: 'mediumFine',
    totalTimeSec: 150,
    steps: [
      { atSec: 0, action: 'bloom', targetWaterG: 45 },
      { atSec: 5, action: 'stir' },
      { atSec: 45, action: 'pour', targetWaterG: 245 },
      { atSec: 85, action: 'stir' },
      { atSec: 90, action: 'drawdown' },
    ],
  },
  // Du Jianing (แชมป์ WBrC 2019): เทต่อเนื่อง 4 ช่วง 60/80/50/50 g ไม่หยุดบลูม
  'flatBottom-fast-four': {
    name: 'Fast four pours',
    method: 'flatBottom',
    doseG: 16,
    waterG: 240,
    tempC: 94,
    grindHint: 'medium',
    totalTimeSec: 100,
    timeRangeSec: [100, 100],
    steps: [
      { atSec: 0, action: 'pour', targetWaterG: 60 },
      { atSec: 10, action: 'pour', targetWaterG: 140 },
      { atSec: 30, action: 'pour', targetWaterG: 190 },
      { atSec: 40, action: 'pour', targetWaterG: 240 },
      { atSec: 50, action: 'drawdown' },
    ],
  },
}

export const TECHNIQUE_RECIPES: readonly Recipe[] = TECHNIQUE_IDS.map((id) => ({
  id,
  category: 'coffee',
  isDefault: true,
  createdAt: DEFAULTS_TIMESTAMP,
  updatedAt: DEFAULTS_TIMESTAMP,
  ...TECHNIQUES[id],
}))

/** สูตรทั้งหมดที่ติดมากับแอป — สูตรตั้งต้นของแต่ละวิธีมาก่อนเสมอ */
export const BUILT_IN_RECIPES: readonly Recipe[] = [...DEFAULT_RECIPES, ...TECHNIQUE_RECIPES]

const BUILT_IN_BY_ID: ReadonlyMap<string, Recipe> = new Map(BUILT_IN_RECIPES.map((r) => [r.id, r]))

export const getBuiltInRecipe = (id: string | undefined): Recipe | undefined => (id === undefined ? undefined : BUILT_IN_BY_ID.get(id))

export const isDefaultRecipeId = (id: string): boolean => DEFAULT_RECIPES.some((r) => r.id === id)

// ---------- เลือกสูตร ----------

/** รหัสสูตรของการชง — บันทึกเก่าที่ไม่ได้ผูกสูตรถือเป็นสูตรตั้งต้นของวิธีนั้น */
export function recipeIdOf(brew: Pick<Brew, 'method' | 'recipeId'>): string {
  return brew.recipeId ?? defaultRecipeId(brew.method)
}

/** หาสูตรจากรหัส — ไม่พบ (ถูกลบ) หรือเป็นของวิธีอื่น = สูตรตั้งต้นของวิธีนั้น */
export function resolveRecipe(recipes: readonly Recipe[], method: Method, recipeId: string | undefined): Recipe {
  const found = recipes.find((r) => r.id === recipeId) ?? getBuiltInRecipe(recipeId)
  return found && found.method === method ? found : getDefaultRecipe(method)
}

// ---------- ช่วงเวลาของสูตร ----------

type TimedRecipe = Pick<Recipe, 'method' | 'totalTimeSec' | 'timeRangeSec'>

/**
 * ช่วงเวลาปกติของสูตร (วินาที)
 * สูตรของผู้ใช้ที่ไม่ได้ระบุช่วง: ใช้ช่วงของวิธีชง ยกเว้นตั้งเวลาเป้าหมายไว้นอกช่วงนั้น → ใช้เวลาเป้าหมายของสูตรเอง
 */
export function recipeTimeRange(recipe: TimedRecipe): readonly [number, number] {
  if (recipe.timeRangeSec) return recipe.timeRangeSec
  const range = METHOD_PROFILES[recipe.method].timeRangeSec
  const t = recipe.totalTimeSec
  return t > 0 && (t < range[0] || t > range[1]) ? [t, t] : range
}

/** เกณฑ์เวลาที่ถือว่า Espresso ไหลเร็ว/ช้าผิดปกติ "สำหรับสูตรนี้" — สูตรมาตรฐาน = 20/35 */
export function espressoTimeLimits(recipe?: TimedRecipe): { fastSec: number; slowSec: number } {
  if (!recipe || METHOD_PROFILES[recipe.method].style !== 'espresso') return { fastSec: ESPRESSO_FAST_SEC, slowSec: ESPRESSO_SLOW_SEC }
  const [lo, hi] = recipeTimeRange(recipe)
  return { fastSec: Math.max(0, lo - ESPRESSO_TIME_MARGIN_SEC), slowSec: hi + ESPRESSO_TIME_MARGIN_SEC }
}
