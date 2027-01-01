import { addDrink, listBrews, listDrinks } from '../../db'
import { cupAmounts, getDrink, planDrink, startingPoint, withShot, type DrinkId, type DrinkLog, type DrinkSettings } from '../../domain/drinks'
import type { Brew } from '../../domain/types'

/** ชงไว้นานกว่านี้ = กำลังบันทึกย้อนหลัง ใช้เวลาของช็อตเป็นเวลาของแก้ว */
const NOW_WINDOW_MS = 6 * 3_600_000

/**
 * เอาการชงที่บันทึกแล้วไปทำเมนูต่อ — สร้างแก้วทันทีโดยยังไม่ให้คะแนน ปิดแอปไปก็ยังเตือนถูกแก้ว
 * ไม่ต้องกรอกอะไรซ้ำ: ถุง กาแฟ และน้ำหนักช็อตมาจากการชง ส่วนขนาดแก้วกับความเข้มมาจากแก้วก่อนของเมนูนี้
 */
export async function startDrink(brew: Brew, id: DrinkId, planned?: DrinkSettings): Promise<DrinkLog> {
  const [brews, logs] = await Promise.all([listBrews(), listDrinks()])
  const spec = getDrink(id)
  const settings = withShot(spec, planned ?? startingPoint(spec, logs, brews, brew.beanId).settings, brew)
  const now = new Date()
  const recent = now.getTime() - Date.parse(brew.brewedAt) < NOW_WINDOW_MS || brew.method === 'coldBrew'
  return addDrink({
    madeAt: recent ? now.toISOString() : brew.brewedAt,
    drink: id, beanId: brew.beanId, brewId: brew.id, settings, amounts: cupAmounts(spec, planDrink(spec, settings), brew), needsRating: true,
  })
}
