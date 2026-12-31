import Dexie from 'dexie'
import backupFixture from '../test/fixtures/backup-before-recipes.json'
import { defaultSettings, getDrink, planDrink } from '../domain/drinks'
import { parseBackup } from '../domain/backup'
import { DB_NAME, addDrink, countData, createBackup, db, deleteDrink, ensureDefaults, listDrinks, restoreBackup } from './index'

const settings = defaultSettings(getDrink('icedLatte'))
const sample = (over: Partial<Parameters<typeof addDrink>[0]> = {}) => addDrink({
  madeAt: '2026-12-31T08:00:00.000Z', drink: 'icedLatte', settings, amounts: planDrink(getDrink('icedLatte'), settings).amounts,
  taste: 'weak', baseTaste: 'fine', advice: { part: 'milk', kind: 'lessMilk' }, next: { ...settings, strength: 1 }, notes: 'ทดสอบ', ...over,
})
const reparse = (file: unknown) => parseBackup(JSON.stringify(file))

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
})

it('บันทึก เรียงล่าสุดก่อน และลบได้', async () => {
  const a = await sample()
  const b = await sample({ madeAt: '2027-01-01T08:00:00.000Z' })
  expect((await listDrinks()).map((d) => d.id)).toEqual([b.id, a.id])
  await deleteDrink(a.id)
  expect((await listDrinks()).map((d) => d.id)).toEqual([b.id])
})

describe('สำรองและนำกลับ', () => {
  it('แก้วที่บันทึกไปกลับครบ นับจำนวนได้ และไฟล์เป็นรุ่น 2 (แอปรุ่นเก่าจะปฏิเสธ ไม่ทิ้งข้อมูลเงียบ ๆ)', async () => {
    await sample()
    const before = await listDrinks()
    const file = await createBackup()
    expect(file.formatVersion).toBe(2)
    expect((await countData()).drinks).toBe(1)
    const parsed = reparse(file)
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.error))
    await db.drinks.clear()
    expect((await restoreBackup(parsed.backup)).drinks).toBe(1)
    expect(await listDrinks()).toEqual(before)
  })

  it('ไม่มีแก้วที่บันทึก → ไฟล์ยังเป็นรุ่น 1 แอปรุ่นเก่าอ่านได้', async () => {
    expect((await createBackup()).formatVersion).toBe(1)
  })

  it('ไฟล์เก่าที่ไม่มีเมนูยังนำกลับได้ และแทนที่ข้อมูลทั้งหมดในเครื่องเหมือนเดิม', async () => {
    await sample()
    const parsed = reparse(backupFixture)
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.error))
    await restoreBackup(parsed.backup)
    expect(await db.brews.count()).toBe(backupFixture.data.brews.length)
    expect(await db.drinks.count()).toBe(0)
  })

  it('แถวที่เสียถูกปฏิเสธพร้อมบอกตาราง ไม่นำเข้าครึ่ง ๆ กลาง ๆ', async () => {
    await sample()
    const breakIt = async (edit: (row: Record<string, unknown>) => void) => {
      const file = JSON.parse(JSON.stringify(await createBackup()))
      edit(file.data.drinks[0])
      return reparse(file)
    }
    for (const edit of [
      (r: Record<string, unknown>) => { r.drink = 'mocha' },
      (r: Record<string, unknown>) => { r.settings = { ...(r.settings as object), sizeMl: -1 } },
      (r: Record<string, unknown>) => { r.settings = 'x' },
      (r: Record<string, unknown>) => { r.amounts = { milk: 'a lot' } },
      (r: Record<string, unknown>) => { r.next = {} },
      (r: Record<string, unknown>) => { delete r.madeAt },
    ]) {
      const result = await breakIt(edit)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatchObject({ table: 'drinks' })
    }
  })
})

describe('อัปเกรดฐานข้อมูลของแอปรุ่นก่อน', () => {
  /** โครงสร้างเดิมก่อนมีเมนู (คัดลอกจาก version 1) */
  const openOld = async () => {
    const old = new Dexie(DB_NAME)
    old.version(1).stores({
      beans: 'id, name, roaster, roastDate, category, updatedAt',
      gear: 'id, type, updatedAt',
      recipes: 'id, method, category, updatedAt',
      brews: 'id, brewedAt, beanId, method, recipeId, rating, updatedAt, [beanId+brewedAt], [method+brewedAt]',
      settings: 'id',
    })
    await old.open()
    return old
  }

  it('ข้อมูลเดิมอยู่ครบหลังอัปเดต และถ้าย้อนกลับไปแอปรุ่นเก่า ข้อมูลเดิมก็ยังเปิดได้', async () => {
    await db.delete()
    const old = await openOld()
    await old.table('beans').bulkAdd(backupFixture.data.beans)
    await old.table('brews').bulkAdd(backupFixture.data.brews)
    old.close()

    await db.open()
    await ensureDefaults()
    expect(await db.beans.count()).toBe(backupFixture.data.beans.length)
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
    expect((await db.brews.toArray()).sort(byId)).toEqual([...backupFixture.data.brews].sort(byId))
    await sample()
    db.close()

    const again = await openOld()
    expect(await again.table('brews').count()).toBe(backupFixture.data.brews.length)
    again.close()

    await db.open()
    expect(await db.drinks.count()).toBe(1)
  })
})
