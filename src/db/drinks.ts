import type { DrinkLog } from '../domain/drinks'
import { newId, nowIso } from '../domain/id'
import { db } from './db'
import { stripUndefined } from './util'

/**
 * Repository ของ "แก้วที่ทำ" (ขั้น 16)
 * ไม่หักน้ำหนักเมล็ด — ช็อต/ดริปที่ใช้ถูกบันทึกและหักในแท็บ "ชง" อยู่แล้ว
 */
export type DrinkInput = Omit<DrinkLog, 'id' | 'createdAt' | 'updatedAt'>

export async function addDrink(input: DrinkInput): Promise<DrinkLog> {
  const at = nowIso()
  const log: DrinkLog = {
    ...stripUndefined(input),
    settings: stripUndefined(input.settings),
    ...(input.next ? { next: stripUndefined(input.next) } : {}),
    id: newId(), createdAt: at, updatedAt: at,
  }
  await db.drinks.add(log)
  return log
}

export async function deleteDrink(id: string): Promise<void> {
  await db.drinks.delete(id)
}

/** แก้วที่ทำ เรียงล่าสุดก่อน */
export function listDrinks(): Promise<DrinkLog[]> {
  return db.drinks.orderBy('madeAt').reverse().toArray()
}
