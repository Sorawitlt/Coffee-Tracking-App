import type { Brew } from '../types'
import type { DrinkSpec } from './specs'
import type { DrinkPlan } from './plan'
import type { DrinkSettings, PartId } from './types'

/** ขั้นตอนทำ 1 ขั้น — ข้อความอยู่ที่ `st.<key>` */
export const STEP_KEYS = [
  'iceGlass', 'waterOnIce', 'milkOnIce', 'pullShot', 'sugarShot', 'condensedShot', 'evapShot', 'shotOver', 'esYenPour', 'milkTop', 'stir',
  'icePitcher', 'drip', 'swirlIce', 'pourOverIce', 'sugarStir', 'concentrate', 'waterIn', 'syrup',
  'chillGlass', 'coldMilk', 'floatShot', 'noStir',
  'shotCup', 'shotPour', 'shotInCup', 'steamMilk', 'pourMilk',
  'sift', 'whiskWater', 'whisk', 'knead', 'matchaOver', 'matchaCup', 'milkIn', 'foamMilk', 'sugarMatcha',
  'warmPot', 'rinse', 'leafIn', 'steep', 'steepMany', 'pourAll', 'pourTeaIce', 'resteep',
] as const
export type StepKey = (typeof STEP_KEYS)[number]

export interface DrinkStep {
  key: StepKey
  /** น้ำหนักที่ใส่ในขั้นนี้ และเลขที่ตาชั่งควรอ่านหลังใส่ (ตั้งแก้วบนตาชั่งแล้วกดศูนย์ครั้งเดียว) */
  addG?: number
  scaleG?: number
}

/** น้ำเชื่อม 1:1 มีน้ำตาลครึ่งหนึ่ง */
export const SYRUP_PER_SUGAR = 2

type Row = readonly [StepKey, ...PartId[]]

/** กาแฟชงไว้แล้วครบตามที่แก้วนี้ใช้ → ไม่ต้องบอกให้ชงซ้ำ (ตั้ง 2 ช็อตแต่มีช็อตเดียว = ยังต้องชง) */
export const coffeeReady = (spec: DrinkSpec, s: DrinkSettings, brew: Pick<Brew, 'iceG'> | undefined): boolean =>
  brew !== undefined && (spec.base === 'espresso' ? s.shots === 1 : spec.build === 'icedFilter' && (brew.iceG ?? 0) > 0)

function rows(spec: DrinkSpec, plan: DrinkPlan, s: DrinkSettings, ready: boolean): Row[] {
  const pull: Row[] = ready ? [] : [['pullShot']]
  const a = plan.amounts
  const sugar: Row[] = a.sugar ? [[spec.base === 'matcha' ? 'sugarMatcha' : spec.base === 'espresso' ? 'sugarShot' : 'sugarStir']] : []
  /** เมนูที่ไม่มีของร้อนให้น้ำตาลละลาย ใช้น้ำเชื่อม 1:1 */
  const syrup: Row[] = a.sugar ? [['syrup', 'sugar']] : []
  switch (spec.build) {
    case 'icedShot':
      return [['iceGlass', 'ice'], spec.liquid === 'milk' ? ['milkOnIce', 'milk'] : ['waterOnIce', 'water'], ...pull, ...sugar, ['shotOver', 'shot', 'sugar'], ['stir']]
    case 'esYen':
      return [...pull, ...(a.condensed ? ([['condensedShot']] as Row[]) : []), ['evapShot'], ['iceGlass', 'ice'], ['esYenPour', 'shot', 'condensed', 'evaporated'], ['milkTop', 'milk']]
    case 'milkShot':
      return spec.id === 'dirty'
        ? [['chillGlass'], ['coldMilk', 'milk'], ...syrup, [ready ? 'shotPour' : 'floatShot', 'shot'], ['noStir']]
        : [[ready ? 'shotInCup' : 'shotCup', 'shot'], ...(a.sugar ? ([['sugarShot', 'sugar']] as Row[]) : []), ['steamMilk'], ['pourMilk', 'milk']]
    case 'icedFilter':
      return [...(ready ? [] : ([['icePitcher', 'brewIce'], ['drip', 'hotWater'], ['swirlIce']] as Row[])), ...sugar, ['pourOverIce']]
    case 'coldBrew':
      return [['iceGlass', 'ice'], ['concentrate', 'concentrate'], ['waterIn', 'water'], ...syrup, ['stir']]
    case 'whisk':
      return [['sift'], ['whiskWater', 'matcha', 'hotWater'], [spec.id === 'koicha' ? 'knead' : 'whisk'], ...sugar]
    case 'icedMatcha':
      return [['sift'], ['whiskWater'], ['whisk'], ...sugar, ['iceGlass', 'ice'], ...(a.water ? ([['waterIn', 'water']] as Row[]) : []), ['matchaOver', 'matcha', 'hotWater', 'sugar']]
    case 'icedMatchaLatte':
      return [['sift'], ['whiskWater'], ['whisk'], ...sugar, ['iceGlass', 'ice'], ['milkIn', 'milk'], ['matchaOver', 'matcha', 'hotWater', 'sugar']]
    case 'matchaLatte':
      return [['sift'], ['whiskWater'], ['whisk'], ...sugar, ['matchaCup', 'matcha', 'hotWater', 'sugar'], ['foamMilk'], ['pourMilk', 'milk']]
    case 'tea':
      return [
        ['warmPot'], ['leafIn'], ...(plan.rinseSec ? ([['rinse']] as Row[]) : []),
        [(plan.steeps?.length ?? 1) > 1 ? 'steepMany' : 'steep'],
        ...(s.iced ? ([['pourTeaIce']] as Row[]) : ([['pourAll']] as Row[])), ...sugar,
        ...(!s.iced && spec.id === 'greenTea' ? ([['resteep']] as Row[]) : []),
      ]
  }
}

/** ขั้นตอนพร้อมเลขบนตาชั่งสะสม — แสดงเลขเฉพาะเมนูที่ใส่ของในแก้วใบเดียวตั้งแต่ 2 อย่าง */
export function planSteps(spec: DrinkSpec, plan: DrinkPlan, s: DrinkSettings, ready = false): DrinkStep[] {
  let scale = 0
  const steps = rows(spec, plan, s, ready).map(([key, ...adds]): DrinkStep => {
    const addG = Math.round(adds.reduce((sum, id) => sum + (plan.amounts[id] ?? 0), 0) * (key === 'syrup' ? SYRUP_PER_SUGAR : 1) * 10) / 10
    if (!addG) return { key }
    scale = Math.round((scale + addG) * 10) / 10
    return { key, addG, scaleG: scale }
  })
  if (steps.filter((x) => x.scaleG !== undefined).length < 2) return steps.map(({ key }) => ({ key }))
  return steps
}
