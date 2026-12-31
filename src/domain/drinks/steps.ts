import type { DrinkSpec } from './specs'
import type { DrinkPlan } from './plan'
import type { DrinkSettings, PartId } from './types'

/** ขั้นตอนทำ 1 ขั้น — ข้อความอยู่ที่ `st.<key>` */
export const STEP_KEYS = [
  'iceGlass', 'waterOnIce', 'milkOnIce', 'pullShot', 'sugarShot', 'condensedShot', 'evapShot', 'shotOver', 'esYenPour', 'milkTop', 'stir',
  'icePitcher', 'drip', 'swirlIce', 'pourOverIce', 'sugarStir', 'concentrate', 'waterIn', 'syrup',
  'chillGlass', 'coldMilk', 'floatShot', 'noStir',
  'shotCup', 'steamMilk', 'pourMilk',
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

function rows(spec: DrinkSpec, plan: DrinkPlan, s: DrinkSettings): Row[] {
  const a = plan.amounts
  const sugar: Row[] = a.sugar ? [[spec.base === 'matcha' ? 'sugarMatcha' : spec.base === 'espresso' ? 'sugarShot' : 'sugarStir']] : []
  /** เมนูที่ไม่มีของร้อนให้น้ำตาลละลาย ใช้น้ำเชื่อม 1:1 */
  const syrup: Row[] = a.sugar ? [['syrup', 'sugar']] : []
  switch (spec.build) {
    case 'icedShot':
      return [['iceGlass', 'ice'], spec.liquid === 'milk' ? ['milkOnIce', 'milk'] : ['waterOnIce', 'water'], ['pullShot'], ...sugar, ['shotOver', 'shot', 'sugar'], ['stir']]
    case 'esYen':
      return [['pullShot'], ...(a.condensed ? ([['condensedShot']] as Row[]) : []), ['evapShot'], ['iceGlass', 'ice'], ['esYenPour', 'shot', 'condensed', 'evaporated'], ['milkTop', 'milk']]
    case 'milkShot':
      return spec.id === 'dirty'
        ? [['chillGlass'], ['coldMilk', 'milk'], ...syrup, ['floatShot', 'shot'], ['noStir']]
        : [['shotCup', 'shot'], ...(a.sugar ? ([['sugarShot', 'sugar']] as Row[]) : []), ['steamMilk'], ['pourMilk', 'milk']]
    case 'icedFilter':
      return [['icePitcher', 'brewIce'], ['drip', 'hotWater'], ['swirlIce'], ...sugar, ['pourOverIce']]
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
export function planSteps(spec: DrinkSpec, plan: DrinkPlan, s: DrinkSettings): DrinkStep[] {
  let scale = 0
  const steps = rows(spec, plan, s).map(([key, ...adds]): DrinkStep => {
    const addG = Math.round(adds.reduce((sum, id) => sum + (plan.amounts[id] ?? 0), 0) * (key === 'syrup' ? SYRUP_PER_SUGAR : 1) * 10) / 10
    if (!addG) return { key }
    scale = Math.round((scale + addG) * 10) / 10
    return { key, addG, scaleG: scale }
  })
  if (steps.filter((x) => x.scaleG !== undefined).length < 2) return steps.map(({ key }) => ({ key }))
  return steps
}
