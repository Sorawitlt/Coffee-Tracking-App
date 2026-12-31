import { daysOffRoast } from '../calc'
import { BUILT_IN_RECIPES, getBuiltInRecipe, recipeIdOf } from '../recipes'
import type { RecipeSource } from '../recipeSources'
import { METHOD_PROFILES } from '../methods'
import type { Bean, BeanProcess, Brew, Method, Recipe, RoastLevel } from '../types'
import { GUIDE_SOURCES as S } from './methodGuide'

/**
 * ตัวช่วยเลือกวิธีชง — กฎให้คะแนนแบบเปิดเผยเหตุผล (ไม่ใช้ AI ทำงานออฟไลน์)
 *
 * เลือกระดับ "สูตร" ไม่ใช่แค่วิธี เพราะ Espresso คนละแรงดันเหมาะกับเมล็ดคนละแบบ
 * ทุกคะแนนที่ให้ต้องมีเหตุผล (`Reason`) ที่ UI แสดงได้ และบอกว่ามาจากแหล่งหรือเป็นหลักจำง่าย
 */

export const TASTES = ['bright', 'sweet', 'bold', 'smooth'] as const
export type Taste = (typeof TASTES)[number]
export const DRINKS = ['hot', 'iced', 'milk'] as const
export type Drink = (typeof DRINKS)[number]
export const PACES = ['relaxed', 'quick'] as const
export type Pace = (typeof PACES)[number]
export const CUPS = ['one', 'many'] as const
export type Cups = (typeof CUPS)[number]

const ROASTS: readonly RoastLevel[] = ['light', 'mediumLight', 'medium', 'mediumDark', 'dark']

export interface RecipeFit {
  /** ช่วงระดับคั่วที่เหมาะ */
  roast: readonly [RoastLevel, RoastLevel]
  /** แหล่งของช่วงคั่ว — ไม่มี = หลักจำง่ายของคนชงกาแฟ ไม่ได้มาจากแหล่งใดแหล่งหนึ่ง */
  roastSource?: RecipeSource
  /** 2 = จุดเด่นของสูตร, 1 = พอได้ */
  taste: Partial<Record<Taste, 1 | 2>>
  drinks: readonly Drink[]
  /** 1 = พลาดยาก … 3 = ต้องฝึก */
  difficulty: 1 | 2 | 3
  /** ชงพอสำหรับหลายแก้วในรอบเดียว */
  many?: boolean
}

const fit = (
  roast: RecipeFit['roast'], taste: RecipeFit['taste'], drinks: RecipeFit['drinks'], difficulty: RecipeFit['difficulty'],
  extra: Pick<RecipeFit, 'roastSource' | 'many'> = {},
): RecipeFit => ({ roast, taste, drinks, difficulty, ...extra })

const ALL_DRINKS = DRINKS
const FLAT = (extra: RecipeFit['difficulty']) => fit(['light', 'mediumDark'], { sweet: 2, bright: 1, smooth: 1 }, ['hot'], extra)

/** ลำดับในตารางใช้ตัดสินเมื่อคะแนนเท่ากัน (บน = แนะนำก่อน) */
export const RECIPE_FITS: Readonly<Record<string, RecipeFit>> = {
  // --- ดริปทรงกรวย ---
  'v60-iced': fit(['light', 'medium'], { bright: 2, sweet: 1 }, ['iced'], 2, { roastSource: S.wildKaffee }),
  'v60-pulse': fit(['light', 'mediumLight'], { bright: 2, sweet: 1 }, ['hot'], 2, { roastSource: S.wildKaffee }),
  'default-v60': fit(['light', 'medium'], { bright: 2, sweet: 1 }, ['hot'], 2, { roastSource: S.wildKaffee }),
  'v60-single-pour': fit(['light', 'medium'], { bright: 2, smooth: 1 }, ['hot'], 2, { roastSource: S.wildKaffee, many: true }),
  // --- ก้นแบน ---
  'default-flatBottom': FLAT(1),
  'default-kalita': FLAT(1),
  'flatBottom-two-pour': FLAT(2),
  'flatBottom-single-pour': FLAT(2),
  'flatBottom-fast-four': FLAT(3),
  'kalita-pulse': FLAT(2),
  'v60-four-six': fit(['light', 'dark'], { sweet: 2, bright: 1 }, ['hot'], 2),
  // --- Espresso (ช่วงคั่วตามคู่มือของ Decent และ Flair) ---
  'espresso-lever': fit(['medium', 'dark'], { bold: 2, sweet: 2, smooth: 1 }, ALL_DRINKS, 2, { roastSource: S.decent }),
  'espresso-low-pressure': fit(['mediumLight', 'mediumDark'], { sweet: 2, smooth: 2, bold: 1 }, ALL_DRINKS, 2, { roastSource: S.decent }),
  'espresso-preinfusion': fit(['light', 'dark'], { sweet: 1, bold: 1, bright: 1 }, ALL_DRINKS, 2, { roastSource: S.flairDial }),
  'espresso-turbo': fit(['light', 'medium'], { bright: 2, sweet: 1 }, ['hot', 'iced'], 2, { roastSource: S.decent }),
  'espresso-ristretto': fit(['mediumDark', 'dark'], { bold: 2, smooth: 2 }, ALL_DRINKS, 2, { roastSource: S.decent }),
  'espresso-declining': fit(['mediumLight', 'dark'], { sweet: 1, bold: 1, smooth: 1 }, ALL_DRINKS, 2, { roastSource: S.decent }),
  'default-espresso': fit(['mediumDark', 'dark'], { bold: 2, sweet: 1 }, ALL_DRINKS, 3, { roastSource: S.decent }),
  'espresso-allonge': fit(['light', 'mediumLight'], { bright: 2, smooth: 1 }, ['hot', 'iced'], 2, { roastSource: S.decent }),
  'espresso-blooming': fit(['light', 'mediumLight'], { bright: 2, bold: 1 }, ['hot', 'iced'], 3, { roastSource: S.decent }),
  // --- อื่น ๆ ---
  'default-aeropress': fit(['light', 'dark'], { sweet: 1, smooth: 1, bold: 1, bright: 1 }, ['hot', 'milk'], 1),
  'default-frenchPress': fit(['medium', 'dark'], { bold: 2, sweet: 1 }, ['hot', 'milk'], 1, { roastSource: S.chronicler, many: true }),
  'default-chemex': fit(['light', 'medium'], { smooth: 2, bright: 1 }, ['hot'], 2, { many: true }),
  'default-moka': fit(['medium', 'dark'], { bold: 2 }, ALL_DRINKS, 2, { many: true }),
  'default-coldBrew': fit(['medium', 'dark'], { smooth: 2, sweet: 1 }, ['iced', 'milk'], 1, { many: true }),
}

export interface ChooseInput {
  roast: RoastLevel
  process?: BeanProcess
  taste: Taste
  drink: Drink
  pace: Pace
  cups: Cups
  /** วิธีที่ให้เลือกได้ — ไม่ส่ง = ทุกวิธี */
  methods?: ReadonlySet<Method>
  /** น้ำหนักช็อตสูงสุดของเครื่อง (g) */
  maxShotG?: number
  /** มีเครื่อง Flair — สูตรของผู้ผลิตได้คะแนนเพิ่ม */
  hasFlair?: boolean
  /** ประวัติการชงของเมล็ดถุงนี้ */
  history?: readonly Brew[]
}

export type Reason =
  | { kind: 'roast'; source?: RecipeSource }
  | { kind: 'taste'; taste: Taste; strong: boolean }
  | { kind: 'drink'; drink: Drink }
  | { kind: 'process'; process: 'washed' | 'natural'; source: RecipeSource }
  | { kind: 'history'; rating: number }
  | { kind: 'maker'; source: RecipeSource }
  | { kind: 'easy' }
  | { kind: 'many' }

export type Caution =
  /** ระดับคั่วอยู่นอกช่วงที่สูตรเหมาะ */
  | 'roastOff'
  /** รสที่อยากได้ไม่ใช่จุดเด่นของสูตร */
  | 'tasteOff'
  /** ต้องรอข้ามคืน */
  | 'longWait'
  /** สูตรนี้ต้องฝึก */
  | 'hard'
  /** ได้แก้วเดียวต่อรอบ */
  | 'oneCup'
  /** เคยชงถุงนี้แล้วให้คะแนนต่ำ */
  | 'lowBefore'

export interface Choice {
  recipe: Recipe
  method: Method
  score: number
  reasons: Reason[]
  cautions: Caution[]
}

export interface ChooseResult {
  pick?: Choice
  /** ทางเลือกสำรอง — คนละวิธีชงเสมอถ้ามี ไม่มีจึงเป็นคนละสูตร */
  alternative?: Choice
  /** สูตรที่ควรเลี่ยงกับเมล็ดนี้ (คั่วห่างจากช่วงที่เหมาะ 2 ขั้นขึ้นไป) ในวิธีที่ผู้ใช้มี */
  avoid?: Recipe
}

/** ระยะห่างจากช่วงคั่วที่เหมาะ (ขั้น) — 0 = อยู่ในช่วง */
export function roastDistance(roast: RoastLevel, [lo, hi]: RecipeFit['roast']): number {
  const i = ROASTS.indexOf(roast)
  return Math.max(ROASTS.indexOf(lo) - i, i - ROASTS.indexOf(hi), 0)
}

const isEspresso = (method: Method) => METHOD_PROFILES[method].style === 'espresso'

/** คะแนนสูงสุดที่เคยให้สูตรนี้กับถุงนี้ */
function bestRating(history: readonly Brew[], recipeId: string): number | undefined {
  const ratings = history.filter((b) => recipeIdOf(b) === recipeId).flatMap((b) => b.rating ?? [])
  return ratings.length ? Math.max(...ratings) : undefined
}

export function scoreRecipe(recipe: Recipe, input: ChooseInput): Choice | undefined {
  const f = RECIPE_FITS[recipe.id]
  if (!f || !f.drinks.includes(input.drink)) return undefined
  if (input.methods && !input.methods.has(recipe.method)) return undefined
  if (isEspresso(recipe.method) && input.maxShotG !== undefined && recipe.waterG > input.maxShotG) return undefined

  const reasons: Reason[] = []
  const cautions: Caution[] = []
  let score = 0

  // ผลชิมของผู้ใช้เองมีน้ำหนักกว่ากฎทั่วไป
  const rating = bestRating(input.history ?? [], recipe.id)
  if (rating !== undefined && rating >= 4) {
    score += 4
    reasons.push({ kind: 'history', rating })
  } else if (rating !== undefined && rating <= 2) {
    score -= 3
    cautions.push('lowBefore')
  }

  const distance = roastDistance(input.roast, f.roast)
  if (distance === 0) {
    score += 4
    reasons.push({ kind: 'roast', source: f.roastSource })
  } else {
    score += distance === 1 ? 1 : -3
    cautions.push('roastOff')
  }

  const taste = f.taste[input.taste]
  if (taste) {
    score += taste === 2 ? 4 : 2
    reasons.push({ kind: 'taste', taste: input.taste, strong: taste === 2 })
  } else {
    score -= 1
    cautions.push('tasteOff')
  }

  if (input.drink !== 'hot') reasons.push({ kind: 'drink', drink: input.drink })

  if (input.process === 'washed' && (recipe.method === 'v60' || recipe.method === 'chemex')) {
    score += 1
    reasons.push({ kind: 'process', process: 'washed', source: S.wildKaffee })
  }
  if ((input.process === 'natural' || input.process === 'anaerobic') && isEspresso(recipe.method)) {
    score += 1
    reasons.push({ kind: 'process', process: 'natural', source: S.naturalEspresso })
  }

  if (recipe.id === 'espresso-preinfusion' && input.hasFlair) {
    score += 1
    reasons.push({ kind: 'maker', source: S.flairDial })
  }

  if (input.pace === 'quick') {
    if (f.difficulty === 1) {
      score += 2
      reasons.push({ kind: 'easy' })
    }
    if (f.difficulty === 3) score -= 2
  }
  if (f.difficulty === 3) cautions.push('hard')
  if (METHOD_PROFILES[recipe.method].style === 'coldBrew') {
    if (input.pace === 'quick') score -= 6
    cautions.push('longWait')
  }

  if (input.cups === 'many') {
    if (f.many) {
      score += 3
      reasons.push({ kind: 'many' })
    } else {
      score -= 1
      cautions.push('oneCup')
    }
  }

  return { recipe, method: recipe.method, score, reasons, cautions }
}

const ORDER = Object.keys(RECIPE_FITS)

/** ให้คะแนนทุกสูตรที่เข้าเงื่อนไข เรียงมากไปน้อย (เท่ากัน = ตามลำดับใน `RECIPE_FITS`) */
export function rankRecipes(input: ChooseInput): Choice[] {
  return ORDER.map((id) => getBuiltInRecipe(id))
    .flatMap((r) => (r ? (scoreRecipe(r, input) ?? []) : []))
    .sort((a, b) => b.score - a.score)
}

export function chooseMethod(input: ChooseInput): ChooseResult {
  const ranked = rankRecipes(input)
  const pick = ranked[0]
  if (!pick) return {}
  const alternative = ranked.find((c) => c.method !== pick.method) ?? ranked[1]
  const avoid = BUILT_IN_RECIPES.find((r) => {
    const f = RECIPE_FITS[r.id]
    return f && (!input.methods || input.methods.has(r.method)) && roastDistance(input.roast, f.roast) >= 2
  })
  return { pick, alternative, avoid }
}

// ---------- จุดเริ่มต้น ----------

/** อุณหภูมิตามระดับคั่วที่เจ้าของสูตรบอกไว้เอง (light / medium / dark) */
const TEMP_BY_ROAST: Readonly<Record<string, readonly [number, number, number]>> = {
  'espresso-preinfusion': [95, 90, 85],
  'v60-four-six': [93, 88, 83],
}

export function startTempC(recipe: Recipe, roast: RoastLevel): number | undefined {
  const temps = TEMP_BY_ROAST[recipe.id]
  if (!temps) return recipe.tempC
  return temps[roast === 'light' || roast === 'mediumLight' ? 0 : roast === 'medium' ? 1 : 2]
}

/** ระดับอุ่นหัวชงของ Flair 58 ตามระดับคั่ว (ผู้ผลิต: ต่ำ 85 / กลาง 90 / สูง 95 °C) */
export function flairPreheat(roast: RoastLevel): 'low' | 'medium' | 'high' {
  if (roast === 'light' || roast === 'mediumLight') return 'high'
  return roast === 'medium' ? 'medium' : 'low'
}

/** พักเมล็ดขั้นต่ำก่อนชง (วัน) ตามที่โรงคั่ว Origin แนะนำ — แหล่งอื่นบอกไม่ตรงกัน UI ต้องบอก */
export const REST_MIN_DAYS = { espresso: 7, filter: 5 } as const

export type RestStatus = 'tooFresh' | 'ok'

export function restStatus(bean: Pick<Bean, 'roastDate'>, method: Method, now: Date = new Date()): { days: number; status: RestStatus; min: number } | undefined {
  const days = daysOffRoast(bean.roastDate, now)
  if (days === undefined || days < 0) return undefined
  const min = isEspresso(method) ? REST_MIN_DAYS.espresso : REST_MIN_DAYS.filter
  return { days, status: days < min ? 'tooFresh' : 'ok', min }
}

/** รสที่มักเข้ากับระดับคั่วนี้ — ใช้เป็นค่าเริ่มต้นของตัวเลือก (หลักจำง่าย) */
export function defaultTaste(roast: RoastLevel): Taste {
  if (roast === 'light' || roast === 'mediumLight') return 'bright'
  return roast === 'medium' ? 'sweet' : 'bold'
}
