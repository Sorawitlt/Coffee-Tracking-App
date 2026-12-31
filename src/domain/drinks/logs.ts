import type { Brew } from '../types'
import { recipeIdOf } from '../recipes'
import { BASE_METHOD } from './advise'
import { defaultSettings, type ShotSize } from './plan'
import { isCoffeeDrink, type DrinkSpec } from './specs'
import type { DrinkId, DrinkLog, DrinkSettings } from './types'

/** แก้วล่าสุดของเมนูนี้ — เลือกถุงไว้ใช้ของถุงนั้นเท่านั้น เพราะแต่ละถุงอยากได้น้ำไม่เท่ากัน */
export function lastDrink(logs: readonly DrinkLog[], drink: DrinkId, beanId?: string): DrinkLog | undefined {
  return logs
    .filter((l) => l.drink === drink && l.beanId === beanId)
    .reduce<DrinkLog | undefined>((a, b) => (a && a.madeAt >= b.madeAt ? a : b), undefined)
}

/** การชงล่าสุดของกาแฟที่เมนูนี้ใช้ (ถุงเดียวกันก่อน) — ไม่นับช็อตที่ยาวผิดปกติแบบ Allongé */
export function lastCoffeeBrew(spec: DrinkSpec, brews: readonly Brew[], beanId?: string): Brew | undefined {
  const method = BASE_METHOD[spec.base]
  const list = brews
    .filter((b) => b.method === method && recipeIdOf(b) !== 'espresso-allonge')
    .sort((a, b) => b.brewedAt.localeCompare(a.brewedAt))
  return list.find((b) => b.beanId === beanId) ?? (beanId === undefined ? list[0] : undefined)
}

export interface StartingPoint {
  settings: DrinkSettings
  /** ค่ามาจากไหน: แก้วก่อนที่ปรับแล้ว / แก้วก่อนเหมือนเดิม / ช็อตล่าสุดของผู้ใช้ / ค่าของเมนู */
  from: 'adjusted' | 'last' | 'shot' | 'menu'
  log?: DrinkLog
}

export function startingPoint(spec: DrinkSpec, logs: readonly DrinkLog[], brews: readonly Brew[], beanId?: string): StartingPoint {
  const log = lastDrink(logs, spec.id, isCoffeeDrink(spec) ? beanId : undefined)
  if (log) return { settings: { ...defaultSettings(spec), ...(log.next ?? log.settings) }, from: log.next ? 'adjusted' : 'last', log }
  const brew = spec.base === 'espresso' ? lastCoffeeBrew(spec, brews, beanId) : undefined
  // ช็อตที่ใช้ผสมได้ต้องอยู่ในช่วงปกติ (1:1 ถึง 1:3)
  const usable = brew && brew.waterG >= brew.doseG && brew.waterG <= brew.doseG * 3
  const shot: ShotSize | undefined = usable ? { doseG: brew.doseG, yieldG: brew.yieldG || brew.waterG } : undefined
  return { settings: defaultSettings(spec, shot), from: shot ? 'shot' : 'menu' }
}
