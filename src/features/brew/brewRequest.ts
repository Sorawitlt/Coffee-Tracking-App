import type { DrinkId, DrinkSettings } from '../../domain/drinks'
import type { Method } from '../../domain/types'

/** คำขอ "ชงสูตรนี้" จากคู่มือ → แท็บชงเปิดฟอร์มเตรียมชงที่เลือกค่าเหล่านี้ไว้แล้ว */
export interface BrewRequest {
  method: Method
  recipeId: string
  beanId?: string
  /** อุณหภูมิเริ่มต้นตามระดับคั่ว — ใช้เฉพาะเมื่อยังไม่เคยชงสูตรนี้ (เคยชงแล้วใช้ค่าของผู้ใช้เอง) */
  tempC?: number
  /** ปริมาณที่เมนูคำนวณไว้ — ใช้แทนค่าจากประวัติ เพราะต้องพอดีกับแก้วที่กำลังทำ */
  amounts?: { doseG: number; waterG: number; iceG?: number }
  /** กำลังทำเมนูนี้อยู่ → ชงเสร็จแล้วพากลับไปทำต่อ */
  forDrink?: PlannedDrink
}

/** เมนูกับแก้วที่เลือกไว้ก่อนไปชง */
export interface PlannedDrink {
  id: DrinkId
  settings: DrinkSettings
}
