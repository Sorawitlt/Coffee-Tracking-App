import { isBatch, isRated, type DrinkLog } from '../domain/drinks'
import { newId, nowIso } from '../domain/id'
import { deleteBrew } from './brews'
import { db } from './db'
import { stripUndefined } from './util'

/**
 * Repository ของ "แก้วที่ทำจากเมนู" (ขั้น 16–17)
 * - ไม่หักน้ำหนักเมล็ด — ช็อต/ดริปที่ใช้ถูกบันทึกและหักเป็นการชง (`Brew`) อยู่แล้ว
 * - ผูกกับช็อตด้วย `brewId` → คะแนนที่ค้างอยู่ย้ายมาอยู่ที่แก้วนี้ ช็อตเลิกค้าง (ให้คะแนนรอบเดียว)
 */
export type DrinkInput = Omit<DrinkLog, 'id' | 'createdAt' | 'updatedAt'>
export type DrinkChanges = Partial<DrinkInput>

const clean = <T extends DrinkInput>(d: T): T => ({
  ...stripUndefined(d),
  settings: stripUndefined(d.settings),
  ...(d.next ? { next: stripUndefined(d.next) } : {}),
})

/** ช็อตที่อยู่ในเมนูแล้ว ไม่ต้องให้คะแนนแยก */
async function settleBrew(brewId: string | undefined, at: string): Promise<void> {
  const brew = brewId ? await db.brews.get(brewId) : undefined
  if (!brew?.needsRating) return
  const { needsRating: _, ...rest } = brew
  await db.brews.put({ ...rest, updatedAt: at })
}

export async function addDrink(input: DrinkInput): Promise<DrinkLog> {
  const at = nowIso()
  const log: DrinkLog = { ...clean(input), id: newId(), createdAt: at, updatedAt: at }
  await db.transaction('rw', db.drinks, db.brews, async () => {
    await db.drinks.add(log)
    await settleBrew(log.brewId, at)
  })
  return log
}

/** ค่า `undefined` ใน changes = ล้างฟิลด์นั้นออก */
export async function updateDrink(id: string, changes: DrinkChanges): Promise<DrinkLog> {
  return db.transaction('rw', db.drinks, db.brews, async () => {
    const prev = await db.drinks.get(id)
    if (!prev) throw new Error(`Drink not found: ${id}`)
    const at = nowIso()
    const next = clean({ ...prev, ...changes, id, createdAt: prev.createdAt, updatedAt: at })
    await db.drinks.put(next)
    await settleBrew(next.brewId, at)
    return next
  })
}

export async function deleteDrink(id: string): Promise<void> {
  await db.drinks.delete(id)
}

/** ช็อตของแก้วนี้ที่ไม่มีแก้วอื่นใช้ร่วม (หัวเชื้อ Cold brew ไม่นับ) — ลบแก้วแล้วต้องจัดการช็อตนี้ด้วย */
async function ownBrew(drink: DrinkLog) {
  const brew = drink.brewId ? await db.brews.get(drink.brewId) : undefined
  if (!brew || isBatch(brew)) return undefined
  const shared = await db.drinks.filter((d) => d.brewId === brew.id && d.id !== drink.id).count()
  return shared ? undefined : brew
}

/** ลบทั้งแก้ว: เมนู + ช็อตที่ใช้ (คืนน้ำหนักเมล็ด) */
export async function deleteCup(id: string): Promise<void> {
  await db.transaction('rw', db.drinks, db.brews, db.beans, async () => {
    const drink = await db.drinks.get(id)
    if (!drink) return
    const brew = await ownBrew(drink)
    await db.drinks.delete(id)
    if (brew) await deleteBrew(brew.id)
  })
}

/** ไม่ได้ทำเมนูนี้แล้ว: เหลือแต่ช็อต ซึ่งกลับไปรอให้คะแนนถ้ายังไม่เคยชิม */
export async function detachDrink(id: string): Promise<void> {
  await db.transaction('rw', db.drinks, db.brews, async () => {
    const drink = await db.drinks.get(id)
    if (!drink) return
    const brew = await ownBrew(drink)
    await db.drinks.delete(id)
    if (brew && drink.needsRating && !isRated(brew)) await db.brews.put({ ...brew, needsRating: true, updatedAt: nowIso() })
  })
}

export function getDrinkLog(id: string): Promise<DrinkLog | undefined> {
  return db.drinks.get(id)
}

/** แก้วที่ทำ เรียงล่าสุดก่อน */
export function listDrinks(): Promise<DrinkLog[]> {
  return db.drinks.orderBy('madeAt').reverse().toArray()
}
