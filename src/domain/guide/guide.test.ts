import { BUILT_IN_RECIPES, getBuiltInRecipe } from '../recipes'
import { METHODS, type Brew, type Gear, type GearType } from '../types'
import {
  BED_SHAPES, COMPARE_KEYS, GEAR_ADVICE, GRIND_CHARTS, METHOD_GUIDES, RECIPE_FITS, adviceFor, bedDepthCm, chooseMethod, compareValue,
  defaultTaste, flairPreheat, grindStarts, maxShotG, ownedMethods, rankRecipes, restStatus, roastDistance, scoreRecipe, startTempC, tradeOff,
  type ChooseInput,
} from './index'

const stamp = { createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' }
const gear = (type: GearType, name: string, catalogId?: string): Gear => ({ id: name, type, name, catalogId, ...stamp })
const brew = (recipeId: string, rating?: 1 | 2 | 3 | 4 | 5): Brew =>
  ({ id: `${recipeId}-${rating}`, brewedAt: stamp.createdAt, method: getBuiltInRecipe(recipeId)!.method, recipeId, beanId: 'b', doseG: 15, waterG: 240, rating, flavorTags: [], isBest: false, ...stamp }) as Brew
const ask = (over: Partial<ChooseInput> = {}): ChooseInput => ({ roast: 'medium', taste: 'sweet', drink: 'hot', pace: 'relaxed', cups: 'one', ...over })

/** พิมพ์ชื่อเองทั้งหมด ไม่ได้ผูกกับฐานข้อมูลรุ่น */
const TYPED_KIT = [gear('brewer', 'Flair 58 Plus 2'), gear('brewer', 'V60'), gear('brewer', 'Timemore B75'), gear('grinder', 'DF64'), gear('grinder', 'Timemore S3')]

describe('ข้อมูลของคู่มือ', () => {
  it('ทุกวิธีมีแหล่ง วิดีโอ และค่าที่อยู่ในช่วง', () => {
    for (const m of METHODS) {
      const g = METHOD_GUIDES[m]
      expect(g.method).toBe(m)
      expect(g.sources.length, m).toBeGreaterThan(0)
      expect(g.videos.length, m).toBeGreaterThan(0)
      for (const v of g.videos) expect(v.url, m).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/)
      for (const k of COMPARE_KEYS) expect([1, 2, 3, 4, 5]).toContain(compareValue(g, k))
      expect(g.minutes[0]).toBeLessThan(g.minutes[1])
    }
  })

  it('ลิงก์แหล่งและร้านค้าเป็น https และราคามีวันที่กำกับ', () => {
    const urls = [
      ...METHODS.flatMap((m) => METHOD_GUIDES[m].sources.map((s) => s.url)),
      ...GEAR_ADVICE.flatMap((a) => [...a.prices.map((p) => p.url), ...(a.sources ?? []).map((s) => s.url)]),
      ...Object.values(GRIND_CHARTS).map((c) => c.source.url),
    ]
    for (const u of urls) expect(new URL(u).protocol).toBe('https:')
    for (const p of GEAR_ADVICE.flatMap((a) => a.prices)) {
      expect(p.seenAt).toMatch(/^2026-\d\d-\d\d$/)
      expect(p.thb[0]).toBeLessThanOrEqual(p.thb[1])
    }
  })

  it('สูตรของแอปทุกสูตรมีข้อมูล "เหมาะกับอะไร" และไม่มีรหัสที่ไม่รู้จัก', () => {
    expect(Object.keys(RECIPE_FITS).sort()).toEqual(BUILT_IN_RECIPES.map((r) => r.id).sort())
  })

  it('เบดกรวยลึกกว่าก้นแบน และก้นแบนลึกกว่าตะกร้า เมื่อผงเท่ากัน', () => {
    const [cone, flat, basket] = BED_SHAPES.map((shape) => bedDepthCm(shape))
    expect(cone).toBeGreaterThan(flat)
    expect(flat).toBeGreaterThan(basket)
  })

  it('tradeOff บอกจุดที่ต่างมากสุดของทางเลือก', () => {
    expect(tradeOff('v60', 'v60')).toEqual({})
    expect(tradeOff('espresso', 'v60')).toMatchObject({ more: 'clarity' })
  })
})

describe('chooseMethod', () => {
  it('คั่วอ่อน Washed อยากได้สดใส ดื่มร้อน → V60 พร้อมเหตุผลและทางเลือกคนละวิธี', () => {
    const r = chooseMethod(ask({ roast: 'light', process: 'washed', taste: 'bright' }))
    expect(r.pick?.method).toBe('v60')
    expect(r.pick?.reasons.map((x) => x.kind)).toEqual(expect.arrayContaining(['roast', 'taste', 'process']))
    expect(r.alternative?.method).not.toBe('v60')
  })

  it('คั่วกลาง-เข้ม อยากได้เข้ม ดื่มเย็น → Espresso', () => {
    expect(chooseMethod(ask({ roast: 'mediumDark', taste: 'bold', drink: 'iced' })).pick?.method).toBe('espresso')
  })

  it('คั่วอ่อน ดื่มเย็น สดใส ไม่มีเครื่อง Espresso → ดริปเย็น', () => {
    expect(chooseMethod(ask({ roast: 'light', taste: 'bright', drink: 'iced', methods: new Set(['v60', 'coldBrew']) })).pick?.recipe.id).toBe('v60-iced')
  })

  it('เลือกเฉพาะวิธีที่มีอุปกรณ์ · ทำไม่ได้เลย = ไม่มีคำแนะนำ', () => {
    for (const c of rankRecipes(ask({ methods: new Set(['flatBottom']) }))) expect(c.method).toBe('flatBottom')
    expect(chooseMethod(ask({ drink: 'milk', methods: new Set(['v60']) }))).toEqual({})
  })

  it('ช็อตที่ใหญ่เกินเครื่องไม่ถูกแนะนำ', () => {
    const input = ask({ roast: 'light', taste: 'bright', methods: new Set(['espresso']) })
    const ids = (maxShot?: number) => rankRecipes({ ...input, maxShotG: maxShot }).map((c) => c.recipe.id)
    expect(ids()).toContain('espresso-allonge')
    expect(ids(55)).not.toContain('espresso-allonge')
  })

  it('คะแนนที่ผู้ใช้เคยให้มีน้ำหนักสูงสุด ทั้งบวกและลบ', () => {
    const input = ask({ roast: 'light', taste: 'bright' })
    const base = chooseMethod(input).pick!.recipe.id
    const liked = chooseMethod({ ...input, history: [brew('v60-four-six', 5), brew(base, 1)] })
    expect(liked.pick?.recipe.id).toBe('v60-four-six')
    expect(liked.pick?.reasons[0]).toEqual({ kind: 'history', rating: 5 })
    const recipe = getBuiltInRecipe(base)!
    expect(scoreRecipe(recipe, { ...input, history: [brew(base, 1)] })?.cautions).toContain('lowBefore')
    expect(scoreRecipe(recipe, { ...input, history: [brew(base)] })?.cautions).not.toContain('lowBefore')
  })

  it('รีบ + อยากได้เย็น ไม่แนะนำ Cold brew เป็นตัวแรก · หลายแก้วได้สูตรที่ชงได้หลายแก้ว', () => {
    expect(chooseMethod(ask({ roast: 'dark', taste: 'smooth', drink: 'iced', pace: 'quick' })).pick?.method).not.toBe('coldBrew')
    expect(RECIPE_FITS[chooseMethod(ask({ roast: 'dark', taste: 'bold', cups: 'many' })).pick!.recipe.id].many).toBe(true)
  })

  it('ทุกคำตอบที่เป็นไปได้ (ทุกวิธี) มีตัวเลือกและมีเหตุผลอย่างน้อย 1 ข้อ', () => {
    for (const roast of ['light', 'mediumLight', 'medium', 'mediumDark', 'dark'] as const)
      for (const taste of ['bright', 'sweet', 'bold', 'smooth'] as const)
        for (const drink of ['hot', 'iced', 'milk'] as const)
          for (const pace of ['relaxed', 'quick'] as const)
            for (const cups of ['one', 'many'] as const) {
              const { pick, alternative } = chooseMethod({ roast, taste, drink, pace, cups })
              expect(pick?.reasons.length, `${roast} ${taste} ${drink} ${pace} ${cups}`).toBeGreaterThan(0)
              expect(alternative).toBeDefined()
            }
  })
})

describe('จุดเริ่มต้น', () => {
  it('อุณหภูมิตามระดับคั่วเฉพาะสูตรที่เจ้าของสูตรบอกไว้', () => {
    const flair = getBuiltInRecipe('espresso-preinfusion')!
    expect([startTempC(flair, 'light'), startTempC(flair, 'medium'), startTempC(flair, 'dark')]).toEqual([95, 90, 85])
    const v60 = getBuiltInRecipe('default-v60')!
    expect(startTempC(v60, 'dark')).toBe(v60.tempC)
    expect([flairPreheat('light'), flairPreheat('medium'), flairPreheat('dark')]).toEqual(['high', 'medium', 'low'])
  })

  it('พักเมล็ด: Espresso 7 วัน ดริป 5 วัน · วันที่คั่วในอนาคตไม่ตัดสิน', () => {
    const now = new Date('2026-12-31T12:00:00')
    expect(restStatus({ roastDate: '2026-12-25' }, 'espresso', now)).toMatchObject({ days: 6, status: 'tooFresh', min: 7 })
    expect(restStatus({ roastDate: '2026-12-25' }, 'v60', now)?.status).toBe('ok')
    expect(restStatus({ roastDate: '2027-01-05' }, 'v60', now)).toBeUndefined()
  })

  it('roastDistance และรสเริ่มต้นตามระดับคั่ว', () => {
    expect(roastDistance('light', ['medium', 'dark'])).toBe(2)
    expect(roastDistance('medium', ['light', 'dark'])).toBe(0)
    expect([defaultTaste('light'), defaultTaste('medium'), defaultTaste('dark')]).toEqual(['bright', 'sweet', 'bold'])
  })
})

describe('อุปกรณ์ของผู้ใช้', () => {
  it('รู้วิธีที่ทำได้จากชื่อที่พิมพ์เอง และนับ Cold brew เมื่อมีดริปเปอร์', () => {
    const { methods, known } = ownedMethods(TYPED_KIT, [])
    expect(known).toBe(true)
    expect([...methods].sort()).toEqual(['coldBrew', 'espresso', 'flatBottom', 'v60'])
    expect(ownedMethods([], [])).toEqual({ methods: new Set(), known: false })
    expect(ownedMethods([], [{ method: 'moka' }]).methods.has('moka')).toBe(true)
  })

  it('เบอร์บด: DF64 แยกตามคั่ว · S3 เป็นคลิก · เครื่องที่ไม่มีตารางไม่เดา', () => {
    const starts = grindStarts(TYPED_KIT, 'espresso', 'light')
    expect(starts).toMatchObject([{ grinder: 'DF64', unit: 'dial', range: [5, 12], byRoast: true }, { grinder: 'Timemore S3', unit: 'clicks', range: [1, 15], byRoast: false }])
    expect(grindStarts([gear('grinder', 'เครื่องบดคุณยาย')], 'v60', 'light')).toEqual([])
  })

  it('ช็อตสูงสุดมาจากสเปกของเครื่อง · ไม่รู้รุ่น = ไม่จำกัด', () => {
    expect(maxShotG([gear('brewer', 'Flair', 'flair-58-plus-2')])).toBe(55)
    expect(maxShotG([gear('brewer', 'My espresso machine')])).toBeUndefined()
    expect(maxShotG([])).toBeUndefined()
  })

  it('คำแนะนำซื้อขึ้นกับของที่มี: B75 → กระดาษก้นแบน · มีเฟรนช์เพรสแล้วบอกว่ามี · ไม่มีเครื่อง Espresso โมก้าน่าสนใจขึ้น', () => {
    const forKit = (g: Gear[]) => new Map(adviceFor(g, ownedMethods(g, []).methods).map((a) => [a.id, a]))
    const mine = forKit(TYPED_KIT)
    expect(mine.get('waveFilter')?.verdict).toBe('worth')
    expect(mine.get('moka')?.verdict).toBe('skip')
    const press = forKit([gear('brewer', 'French press')])
    expect(press.has('waveFilter')).toBe(false)
    expect(press.get('frenchPress')?.have).toBe(true)
    expect(press.get('moka')?.verdict).toBe('maybe')
  })
})
