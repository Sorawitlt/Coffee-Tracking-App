import backupFixture from '../test/fixtures/backup-before-recipes.json'
import { parseBackup, type ParsedBackup } from '../domain/backup'
import { BUILT_IN_RECIPES } from '../domain/recipes'
import type { Brew } from '../domain/types'
import { createBackup, db, ensureDefaults, getRecipe, listRecipes, restoreBackup } from './index'

/**
 * ข้อมูลของผู้ใช้จากแอปรุ่นก่อนมีหลายสูตร ต้องใช้ต่อได้ครบ
 * `backup-before-recipes.json` สร้างจากโค้ดรุ่นเก่าจริง (ไม่ใช่เขียนมือ) — ห้ามแก้ให้เข้ากับโค้ดใหม่
 */

const parseOld = (): ParsedBackup => {
  const r = parseBackup(JSON.stringify(backupFixture))
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.backup
}

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('ไฟล์สำรองจากแอปรุ่นเก่า', () => {
  it('อ่านได้ครบ ทุกฟิลด์เหมือนเดิม ไม่เติมหรือตัดอะไร', () => {
    const b = parseOld()
    expect(b.brews).toEqual(backupFixture.data.brews)
    expect(b.recipes).toEqual(backupFixture.data.recipes)
    expect(b.beans).toEqual(backupFixture.data.beans)
    expect(b.gear).toEqual(backupFixture.data.gear)
  })

  it('นำเข้าแล้วสำรองออกใหม่ ได้ข้อมูลชุดเดิม และได้สูตรใหม่ของแอปเพิ่ม', async () => {
    await restoreBackup(parseOld())
    const again = await createBackup(backupFixture.exportedAt)
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
    expect([...again.data.brews].sort(byId)).toEqual([...backupFixture.data.brews].sort(byId))
    expect(again.data.recipes).toEqual(backupFixture.data.recipes)
    expect(again.formatVersion).toBe(1)
    expect(await db.recipes.count()).toBe(BUILT_IN_RECIPES.length + 1)
  })
})

describe('ฐานข้อมูลในเครื่องจากแอปรุ่นเก่า', () => {
  it('เปิดแอปรุ่นใหม่ → การชง สูตรของผู้ใช้ และเมล็ดยังอยู่ครบ สูตรใหม่ถูกเพิ่ม', async () => {
    await db.beans.bulkAdd(backupFixture.data.beans as never[])
    await db.brews.bulkAdd(backupFixture.data.brews as unknown as Brew[])
    await db.recipes.bulkAdd(backupFixture.data.recipes as never[])
    await ensureDefaults()
    expect(await db.brews.count()).toBe(3)
    expect(await db.beans.toArray()).toEqual(backupFixture.data.beans)
    expect(await getRecipe('my-long-shot')).toEqual(backupFixture.data.recipes[0])
    expect((await getRecipe('default-espresso'))?.waterG).toBe(36)
    expect(await getRecipe('no-such-recipe')).toBeUndefined()
  })

  it('listRecipes: สูตรของแอปมาก่อน ต่อด้วยสูตรของผู้ใช้ และไม่ซ้ำแม้ฐานข้อมูลมีสูตรของแอปอยู่แล้ว', async () => {
    await ensureDefaults()
    await db.recipes.bulkAdd(backupFixture.data.recipes as never[])
    const list = await listRecipes()
    expect(list).toHaveLength(BUILT_IN_RECIPES.length + 1)
    expect(list.at(-1)?.id).toBe('my-long-shot')
    expect(new Set(list.map((r) => r.id)).size).toBe(list.length)
  })
})

describe('ไฟล์สำรองของรุ่นใหม่', () => {
  it('การชงสูตรเย็นและสูตรแรงดันของผู้ใช้ สำรองแล้วอ่านกลับได้ครบ', async () => {
    const old = parseOld()
    const T = '2026-12-31T00:00:00.000Z'
    const own = {
      ...old.recipes[0], id: 'mine-2', timeRangeSec: [30, 45] as const, iceG: 50,
      steps: [
        { atSec: 0, action: 'preinfuse' as const, pressureBar: 3 },
        { atSec: 10, action: 'soak' as const },
        { atSec: 20, action: 'decline' as const, pressureFromBar: 9, pressureBar: 6, targetWaterG: 45 },
      ],
    }
    const iced: Brew = {
      id: 'iced', brewedAt: T, method: 'flatBottom', beanId: old.beans[0].id, recipeId: 'v60-iced', doseG: 16, waterG: 150, iceG: 100,
      flavorTags: [], isBest: false, createdAt: T, updatedAt: T,
      advice: { kind: 'espressoSlow', alternatives: [], notes: [], limitSec: 25 },
    }
    await restoreBackup({ ...old, recipes: [own], brews: [iced] })
    const r = parseBackup(JSON.stringify(await createBackup(T)))
    expect(r).toMatchObject({ ok: true })
    if (r.ok) {
      expect(r.backup.recipes).toEqual([own])
      expect(r.backup.brews).toEqual([iced])
    }
  })

  it('แรงดันหรือช่วงเวลาที่ผิดรูปแบบ → ปฏิเสธทั้งไฟล์', () => {
    const bad = (change: object) => {
      const f = structuredClone(backupFixture) as unknown as { data: { recipes: object[] } }
      f.data.recipes[0] = { ...f.data.recipes[0], ...change }
      return parseBackup(JSON.stringify(f))
    }
    expect(bad({ timeRangeSec: [40, 30] })).toMatchObject({ ok: false, error: { field: 'timeRangeSec' } })
    expect(bad({ steps: [{ atSec: 0, action: 'ramp', pressureBar: 'สูง' }] })).toMatchObject({ ok: false, error: { field: 'steps' } })
  })
})
