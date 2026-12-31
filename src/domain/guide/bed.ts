/**
 * รูปทรงของชั้นกาแฟ (เบด) ในอุปกรณ์แต่ละแบบ — ใช้กับภาพ 3 มิติ "กาแฟเท่ากัน เบดลึกไม่เท่ากัน"
 *
 * เป็นการคำนวณจากรูปทรงล้วน ๆ บนข้อสมมติด้านล่าง ไม่ใช่ค่าที่วัดจากอุปกรณ์จริง (UI ต้องบอก)
 */

export const BED_SHAPES = ['cone', 'flat', 'basket'] as const
export type BedShape = (typeof BED_SHAPES)[number]

/** สมมติ: ผงกาแฟ 1 แก้ว (15–18 g) กินที่ราว 40 ml */
export const BED_VOLUME_ML = 40
/** ดริปเปอร์ทรงกรวย 60° → ครึ่งมุม 30° */
export const CONE_HALF_ANGLE_DEG = 30
/** สมมติ: ก้นดริปเปอร์ก้นแบนกว้าง 50 มม. */
export const FLAT_BASE_MM = 50
/** ตะกร้าเอสเปรสโซ 58 มม. */
export const BASKET_MM = 58

const cylinderDepthCm = (volumeMl: number, diameterMm: number) => volumeMl / (Math.PI * (diameterMm / 20) ** 2)

/** ความลึกของเบด (ซม.) เมื่อใส่กาแฟปริมาตรเท่ากัน */
export function bedDepthCm(shape: BedShape, volumeMl = BED_VOLUME_ML): number {
  if (shape === 'flat') return cylinderDepthCm(volumeMl, FLAT_BASE_MM)
  if (shape === 'basket') return cylinderDepthCm(volumeMl, BASKET_MM)
  // กรวย: V = (π/3)·h³·tan²θ
  const tan = Math.tan((CONE_HALF_ANGLE_DEG * Math.PI) / 180)
  return Math.cbrt((3 * volumeMl) / (Math.PI * tan * tan))
}
