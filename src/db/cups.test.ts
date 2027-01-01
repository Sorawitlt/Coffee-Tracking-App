import backupFixture from '../test/fixtures/backup-before-recipes.json'
import { parseBackup } from '../domain/backup'
import { defaultSettings, getDrink, listCups, planDrink } from '../domain/drinks'
import { addBean, addBrew, addDrink, createBackup, db, deleteBrew, deleteCup, detachDrink, listBrews, listDrinks, restoreBackup, updateDrink } from './index'

const spec = getDrink('icedLatte')
const settings = defaultSettings(spec)
const AT = '2027-01-01T06:00:00.000Z'
const pour = (brewId?: string, over = {}) => addDrink({ madeAt: AT, drink: 'icedLatte', brewId, settings, amounts: planDrink(spec, settings).amounts, ...over })
const shot = async (over = {}) => {
  const bean = await addBean({ name: 'Guji', roaster: 'R', origin: 'O', roastLevel: 'medium', roastDate: '2026-12-20', weightG: 250, category: 'coffee' })
  return addBrew({ brewedAt: AT, method: 'espresso', beanId: bean.id, doseG: 18, waterG: 36, needsRating: true, ...over })
}
const remaining = async () => (await db.beans.toArray())[0].remainingG

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
})

it('บันทึกด้วยรหัสเดิมซ้ำ → ได้ของเดิม ไม่หักเมล็ดซ้ำ', async () => {
  const s = await shot()
  const again = await addBrew({ brewedAt: AT, method: 'espresso', beanId: s.beanId, doseG: 18, waterG: 40 }, s.id)
  expect(again).toEqual(s)
  expect(await remaining()).toBe(232)
})

it('เอาช็อตไปทำเมนู: คะแนนที่ค้างย้ายไปที่แก้ว เมล็ดไม่ถูกหักเพิ่ม', async () => {
  const s = await shot()
  await pour(s.id, { needsRating: true })
  expect((await db.brews.get(s.id))!.needsRating).toBeUndefined()
  expect((await listDrinks())[0].needsRating).toBe(true)
  expect(await remaining()).toBe(232)
})

it('ไม่ได้ทำเมนูแล้ว → เหลือช็อตที่กลับมาค้างให้คะแนน · เคยให้คะแนนแล้วไม่ค้าง', async () => {
  const s = await shot()
  await detachDrink((await pour(s.id, { needsRating: true })).id)
  expect((await db.brews.get(s.id))!.needsRating).toBe(true)
  await db.brews.update(s.id, { rating: 4, needsRating: undefined })
  await detachDrink((await pour(s.id, { needsRating: true })).id)
  expect((await db.brews.get(s.id))!.needsRating).toBeUndefined()
  expect(await db.drinks.count()).toBe(0)
})

it('ลบแก้ว: ช็อตไปด้วยและคืนเมล็ด · แก้วอื่นยังใช้ช็อตนี้อยู่ไม่ลบช็อต · หัวเชื้อไม่ถูกลบตาม', async () => {
  const s = await shot()
  const [a, b] = [await pour(s.id), await pour(s.id)]
  await deleteCup(a.id)
  expect(await db.brews.count()).toBe(1)
  await deleteCup(b.id)
  expect(await db.brews.count()).toBe(0)
  expect(await remaining()).toBe(250)
  const batch = await addBrew({ brewedAt: AT, method: 'coldBrew', beanId: s.beanId, doseG: 100, waterG: 800 })
  await deleteCup((await pour(batch.id, { drink: 'coldBrewIced' })).id)
  expect(await db.brews.count()).toBe(1)
})

it('ลบการชง → แก้วเมนูยังอยู่ แค่ไม่ผูกกัน', async () => {
  const s = await shot()
  await pour(s.id)
  await deleteBrew(s.id)
  const [d] = await listDrinks()
  expect(d).not.toHaveProperty('brewId')
})

it('แก้แก้วเดิม: ค่า undefined ล้างฟิลด์ เวลาที่สร้างคงเดิม', async () => {
  const d = await pour(undefined, { needsRating: true, notes: 'x' })
  const next = await updateDrink(d.id, { needsRating: undefined, rating: 5 })
  expect(next).toMatchObject({ rating: 5, notes: 'x', createdAt: d.createdAt })
  expect(next).not.toHaveProperty('needsRating')
})

describe('สำรองและนำกลับ', () => {
  const reparse = async () => {
    const file = await createBackup()
    const r = parseBackup(JSON.stringify(file))
    if (!r.ok) throw new Error(JSON.stringify(r.error))
    return { file, backup: r.backup }
  }
  it('การผูกช็อต ดาว และสถานะค้างให้คะแนนไปกลับครบ · เป็นรุ่น 3 เฉพาะเมื่อมีข้อมูลนี้', async () => {
    const s = await shot()
    await pour(undefined)
    expect((await reparse()).file.formatVersion).toBe(2)
    await pour(s.id, { rating: 4, needsRating: true })
    await addBrew({ brewedAt: AT, method: 'espresso', beanId: s.beanId, doseG: 18, waterG: 36, needsRating: true })
    const [brews, drinks] = [await listBrews(), await listDrinks()]
    const { file, backup } = await reparse()
    expect(file.formatVersion).toBe(3)
    await restoreBackup(backup)
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
    expect((await listBrews()).sort(byId)).toEqual(brews.sort(byId))
    expect((await listDrinks()).sort(byId)).toEqual(drinks.sort(byId))
  })
  it('ไฟล์เก่านำกลับได้ และไม่มีแก้วไหนถูกเตือนย้อนหลัง', async () => {
    const r = parseBackup(JSON.stringify(backupFixture))
    if (!r.ok) throw new Error(JSON.stringify(r.error))
    await restoreBackup(r.backup)
    expect(listCups(await listBrews(), await listDrinks()).filter((c) => c.kind === 'brew' && c.brew.needsRating)).toEqual([])
    expect(await db.brews.count()).toBe(backupFixture.data.brews.length)
  })
})
