import { brewMetrics, roundTo } from './calc'
import { toCsv, type CsvColumn } from './csv'
import { PART_IDS, planDrink, getDrink, type DrinkLog } from './drinks'
import { GEAR_TYPES, remainingDisplayG } from './inventory'
import type { Bean, Brew, Gear } from './types'

/**
 * แปลงข้อมูลเป็นตาราง CSV สำหรับวิเคราะห์ใน Excel / Google Sheets (PLAN ข้อ 3 โมดูล I)
 *
 * - หัวคอลัมน์เป็นภาษาอังกฤษ + ระบุหน่วย (`dose_g`, `temp_c`) → ใช้ได้ทุกภาษาและต่อเข้าระบบอื่น (เช่น ERP) ได้ตรง ๆ
 * - ค่าที่เป็นตัวเลือก (วิธีชง ระดับคั่ว ฯลฯ) ส่งออกเป็น **รหัส** ไม่ใช่ป้ายภาษาไทย → ข้อมูลไม่เปลี่ยนตามภาษาที่เลือก
 * - ค่าที่คำนวณได้ (ratio, EY, วันหลังคั่ว, ต้นทุนต่อแก้ว) คำนวณใหม่จาก `calc.ts` ตอนส่งออก ไม่ได้เก็บในฐานข้อมูล
 * - วันเวลาเป็นเวลาท้องถิ่น `YYYY-MM-DD HH:mm` → Excel/Sheets อ่านเป็นวันที่ได้ทันที
 * - ตัวเลขใช้จุดทศนิยมเสมอ ไม่ใส่ตัวคั่นหลักพัน
 */

const pad2 = (n: number) => String(n).padStart(2, '0')

/** ISO 8601 → "YYYY-MM-DD HH:mm" ตามเวลาท้องถิ่น (อ่านไม่ได้ = ว่าง) */
export function toLocalDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

const round = (n: number | undefined, decimals: number) => (n === undefined ? undefined : roundTo(n, decimals))

/** การชงเรียงจากเก่า → ใหม่ (เหมาะกับการทำกราฟ/Pivot ใน Spreadsheet) */
export function brewsToCsv(brews: readonly Brew[], beans: readonly Bean[], gear: readonly Gear[], drinks: readonly DrinkLog[] = []): string {
  const beanById = new Map(beans.map((b) => [b.id, b]))
  const gearById = new Map(gear.map((g) => [g.id, g]))
  const sorted = [...brews].sort((a, b) => a.brewedAt.localeCompare(b.brewedAt))

  interface Row {
    brew: Brew
    bean?: Bean
    m: ReturnType<typeof brewMetrics>
  }
  const rows: Row[] = sorted.map((brew) => {
    const bean = beanById.get(brew.beanId)
    return { brew, bean, m: brewMetrics(brew, bean) }
  })

  const columns: CsvColumn<Row>[] = [
    { header: 'brew_id', value: (r) => r.brew.id },
    { header: 'brewed_at', value: (r) => toLocalDateTime(r.brew.brewedAt) },
    { header: 'method', value: (r) => r.brew.method },
    { header: 'bean_id', value: (r) => r.brew.beanId },
    { header: 'bean_name', value: (r) => r.bean?.name },
    { header: 'roaster', value: (r) => r.bean?.roaster },
    { header: 'origin', value: (r) => r.bean?.origin },
    { header: 'roast_date', value: (r) => r.bean?.roastDate },
    { header: 'days_off_roast', value: (r) => r.m.daysOffRoast },
    { header: 'grinder', value: (r) => (r.brew.grinderId ? gearById.get(r.brew.grinderId)?.name : undefined) },
    { header: 'brewer', value: (r) => (r.brew.brewerId ? gearById.get(r.brew.brewerId)?.name : undefined) },
    { header: 'dose_g', value: (r) => r.brew.doseG },
    { header: 'water_g', value: (r) => r.brew.waterG },
    { header: 'ratio_1_to_x', value: (r) => round(r.m.ratio, 2) },
    { header: 'yield_g', value: (r) => r.brew.yieldG },
    { header: 'beverage_g', value: (r) => round(r.m.beverageG, 1) },
    { header: 'beverage_estimated', value: (r) => r.m.beverageEstimated },
    { header: 'temp_c', value: (r) => r.brew.tempC },
    { header: 'grind_setting', value: (r) => r.brew.grindSetting },
    { header: 'bloom_sec', value: (r) => r.brew.bloomSec },
    { header: 'total_time_sec', value: (r) => r.brew.totalTimeSec },
    { header: 'tds_pct', value: (r) => r.brew.tds },
    { header: 'ey_pct', value: (r) => round(r.m.ey, 2) },
    { header: 'rating', value: (r) => r.brew.rating },
    { header: 'balance', value: (r) => r.brew.balance },
    { header: 'body', value: (r) => r.brew.body },
    { header: 'sweetness', value: (r) => r.brew.sweetness },
    { header: 'sour_and_bitter', value: (r) => r.brew.sourAndBitter },
    { header: 'flavor_tags', value: (r) => r.brew.flavorTags.join(';') },
    { header: 'is_best', value: (r) => r.brew.isBest },
    { header: 'advice', value: (r) => r.brew.advice?.kind },
    { header: 'cost_per_cup', value: (r) => round(r.m.costPerCup, 2) },
    { header: 'currency', value: (r) => (r.m.costPerCup === undefined ? undefined : r.m.currency) },
    { header: 'notes', value: (r) => r.brew.notes },
    // ต่อท้าย (ไม่แทรกกลาง) → สูตร/การอ้างคอลัมน์เดิมในชีตของผู้ใช้ไม่เลื่อน; ใช้ join กับไฟล์อุปกรณ์ได้
    { header: 'grinder_id', value: (r) => r.brew.grinderId },
    { header: 'brewer_id', value: (r) => r.brew.brewerId },
    { header: 'recipe_id', value: (r) => r.brew.recipeId },
    { header: 'ice_g', value: (r) => r.brew.iceG },
    // การชงที่เอาไปทำเมนู: คะแนนอยู่ในไฟล์เมนู (`brew_id` ตรงกัน)
    { header: 'used_in_drink', value: (r) => drinks.filter((d) => d.brewId === r.brew.id).map((d) => d.drink).join(';') },
  ]
  return toCsv(rows, columns)
}

/** คลังเมล็ด เรียงตามวันที่คั่วล่าสุดก่อน */
export function beansToCsv(beans: readonly Bean[]): string {
  const sorted = [...beans].sort((a, b) => b.roastDate.localeCompare(a.roastDate))
  const columns: CsvColumn<Bean>[] = [
    { header: 'bean_id', value: (b) => b.id },
    { header: 'name', value: (b) => b.name },
    { header: 'roaster', value: (b) => b.roaster },
    { header: 'origin', value: (b) => b.origin },
    { header: 'variety', value: (b) => b.variety },
    { header: 'process', value: (b) => b.process },
    { header: 'roast_level', value: (b) => b.roastLevel },
    { header: 'roast_date', value: (b) => b.roastDate },
    { header: 'category', value: (b) => b.category },
    { header: 'weight_g', value: (b) => b.weightG },
    // ยอดคงเหลือในฐานข้อมูลติดลบได้ (ชงเกินที่บันทึก) — ส่งออกเป็น ≥ 0 เหมือนที่แสดงในแอป
    { header: 'remaining_g', value: (b) => round(remainingDisplayG(b), 1) },
    { header: 'price_total', value: (b) => b.priceTotal },
    { header: 'currency', value: (b) => b.currency },
    { header: 'archived', value: (b) => b.archived },
    { header: 'notes', value: (b) => b.notes },
    { header: 'created_at', value: (b) => toLocalDateTime(b.createdAt) },
  ]
  return toCsv(sorted, columns)
}

/**
 * รายการอุปกรณ์ เรียงตามชนิด (ลำดับเดียวกับฟอร์ม) แล้วตามชื่อ
 * ยี่ห้อ/รุ่น/รหัสรุ่นในฐานข้อมูลแยกคอลัมน์ → ใช้ทำทะเบียนอุปกรณ์ (Asset) หรือ map เข้ารหัสวัสดุใน ERP ได้ตรง ๆ
 */
export function gearToCsv(gear: readonly Gear[]): string {
  const sorted = [...gear].sort(
    (a, b) => GEAR_TYPES.indexOf(a.type) - GEAR_TYPES.indexOf(b.type) || a.name.localeCompare(b.name),
  )
  const columns: CsvColumn<Gear>[] = [
    { header: 'gear_id', value: (g) => g.id },
    { header: 'type', value: (g) => g.type },
    { header: 'name', value: (g) => g.name },
    { header: 'brand', value: (g) => g.brand },
    { header: 'model', value: (g) => g.model },
    { header: 'catalog_id', value: (g) => g.catalogId },
    { header: 'grind_min', value: (g) => g.grindScale?.min },
    { header: 'grind_max', value: (g) => g.grindScale?.max },
    { header: 'grind_step', value: (g) => g.grindScale?.step },
    { header: 'notes', value: (g) => g.notes },
    { header: 'created_at', value: (g) => toLocalDateTime(g.createdAt) },
  ]
  return toCsv(sorted, columns)
}

/**
 * แก้วที่ทำจาก "เมนู" เรียงจากเก่า → ใหม่ — ปริมาณเป็นค่าที่บันทึกไว้ตอนทำ (หน่วย g)
 * ช็อต/ดริปที่ใช้อยู่ในไฟล์การชง (เชื่อมด้วย `brew_id` — แก้วที่บันทึกก่อนมีการผูกช็อตว่างไว้)
 */
export function drinksToCsv(drinks: readonly DrinkLog[], beans: readonly Bean[]): string {
  const beanById = new Map(beans.map((b) => [b.id, b]))
  const sorted = [...drinks].sort((a, b) => a.madeAt.localeCompare(b.madeAt))
  const columns: CsvColumn<DrinkLog>[] = [
    { header: 'drink_log_id', value: (d) => d.id },
    { header: 'made_at', value: (d) => toLocalDateTime(d.madeAt) },
    { header: 'drink', value: (d) => d.drink },
    { header: 'bean_id', value: (d) => d.beanId },
    { header: 'bean_name', value: (d) => (d.beanId ? beanById.get(d.beanId)?.name : undefined) },
    { header: 'size_ml', value: (d) => d.settings.sizeMl },
    { header: 'strength', value: (d) => d.settings.strength },
    { header: 'ice_level', value: (d) => d.settings.ice },
    { header: 'sweet_level', value: (d) => d.settings.sweet },
    { header: 'shots', value: (d) => (getDrink(d.drink).base === 'espresso' ? d.settings.shots : undefined) },
    ...PART_IDS.map((part): CsvColumn<DrinkLog> => ({ header: `${part.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}_g`, value: (d) => d.amounts[part] })),
    { header: 'added_sugar_g', value: (d) => planDrink(getDrink(d.drink), d.settings).sugarG },
    { header: 'taste', value: (d) => d.taste },
    { header: 'coffee_alone', value: (d) => d.baseTaste },
    { header: 'fix_part', value: (d) => d.advice?.part },
    { header: 'fix', value: (d) => d.advice?.kind },
    { header: 'notes', value: (d) => d.notes },
    { header: 'brew_id', value: (d) => d.brewId },
    { header: 'rating', value: (d) => d.rating },
  ]
  return toCsv(sorted, columns)
}
