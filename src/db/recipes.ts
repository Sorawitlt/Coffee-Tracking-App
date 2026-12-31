import { BUILT_IN_RECIPES, getBuiltInRecipe } from '../domain/recipes'
import type { Recipe } from '../domain/types'
import { db } from './db'

/**
 * อ่านสูตรตาม ID — ไม่พบ = undefined
 * สูตรที่ติดมากับแอปอ่านจากโค้ดก่อนเสมอ → ได้เวอร์ชันล่าสุดแม้ฐานข้อมูลยังไม่ได้ seed ใหม่
 */
export async function getRecipe(id: string): Promise<Recipe | undefined> {
  return getBuiltInRecipe(id) ?? db.recipes.get(id)
}

/** สูตรทั้งหมดที่เลือกได้: สูตรของแอป (ตามลำดับในแอป) แล้วต่อด้วยสูตรของผู้ใช้เรียงตามชื่อ */
export async function listRecipes(): Promise<Recipe[]> {
  const own = await db.recipes.filter((r) => !r.isDefault && !getBuiltInRecipe(r.id)).toArray()
  return [...BUILT_IN_RECIPES, ...own.sort((a, b) => a.name.localeCompare(b.name))]
}
