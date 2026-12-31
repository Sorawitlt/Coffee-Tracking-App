import { getBuiltInRecipe, isDefaultRecipeId, recipeIdOf } from '../../domain/recipes'
import type { Brew, Recipe } from '../../domain/types'
import { isMessageKey, type MessageKey, type TFunction } from '../../i18n'
import { formatDuration, formatGrams } from '../format'

/**
 * ข้อความของสูตร — ชื่อ/คำอธิบายสูตรของแอปอยู่ใน i18n (`recipe.<id>.name|summary|caveat`)
 * สูตรของผู้ใช้ใช้ชื่อที่ผู้ใช้ตั้งเอง
 */

const textKey = (id: string, field: 'name' | 'summary' | 'caveat'): MessageKey | undefined => {
  const key = `recipe.${id}.${field}`
  return getBuiltInRecipe(id) && isMessageKey(key) ? key : undefined
}

export function recipeName(recipe: Pick<Recipe, 'id' | 'name'>, t: TFunction): string {
  const key = textKey(recipe.id, 'name')
  return key ? t(key) : recipe.name
}

export function recipeSummary(recipeId: string, t: TFunction): string | undefined {
  const key = textKey(recipeId, 'summary')
  return key && t(key)
}

/** จุดที่ต้นทางไม่ได้บอกหรือขัดกันเอง แยกเป็นข้อ ๆ */
export function recipeCaveats(recipeId: string, t: TFunction): string[] {
  const key = textKey(recipeId, 'caveat')
  return key ? t(key).split(' · ') : []
}

/**
 * ชื่อสูตรที่ควรแสดงบนการ์ดการชง — สูตรตั้งต้นของวิธี (และบันทึกเก่าที่ไม่ได้ผูกสูตร) ไม่ต้องแสดง
 * สูตรของผู้ใช้ที่ถูกลบไปแล้วก็ไม่แสดง
 */
export function brewRecipeName(
  brew: Pick<Brew, 'method' | 'recipeId'>,
  t: TFunction,
  recipes: readonly Recipe[] = [],
): string | undefined {
  const id = recipeIdOf(brew)
  if (isDefaultRecipeId(id)) return undefined
  const recipe = getBuiltInRecipe(id) ?? recipes.find((r) => r.id === id)
  return recipe && recipeName(recipe, t)
}

export function timeRangeText([lo, hi]: readonly [number, number]): string {
  return hi === lo ? formatDuration(lo) : `${formatDuration(lo)}–${formatDuration(hi)}`
}

interface PressureStep {
  pressureBar?: number
  pressureFromBar?: number
}

/** แรงดันของขั้น เช่น "3 บาร์" หรือ "9 → 7 บาร์" — ไม่มีข้อมูล = undefined */
export function stepPressure({ pressureBar, pressureFromBar }: PressureStep, t: TFunction): string | undefined {
  if (pressureBar === undefined) return undefined
  return pressureFromBar === undefined || pressureFromBar === pressureBar
    ? t('recipe.bar', { bar: formatGrams(pressureBar) })
    : t('recipe.barChange', { from: formatGrams(pressureFromBar), to: formatGrams(pressureBar) })
}
