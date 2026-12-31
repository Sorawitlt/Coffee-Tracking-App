import { getGearModel, searchGearModels, type GearModel } from '../catalog'
import type { RecipeSource, RecipeSourceKind } from '../recipeSources'
import type { Brew, Gear, LocalDate, Method, RoastLevel } from '../types'

/** คู่มืออุปกรณ์: ผู้ใช้มีอะไรแล้ว ตั้งเบอร์บดตรงไหน และอะไรควรซื้อเพิ่ม (คำแนะนำเท่านั้น) */

const s = (kind: RecipeSourceKind, title: string, url: string): RecipeSource => ({ kind, title, url })

// ---------- ผู้ใช้มีอะไรแล้ว ----------

/** รุ่นในฐานข้อมูลของอุปกรณ์ชิ้นนี้ — ใช้รหัสที่ผูกไว้ก่อน ไม่มีจึงเดาจากชื่อ/ยี่ห้อ/รุ่นที่ผู้ใช้พิมพ์ */
export function gearModelOf(gear: Pick<Gear, 'type' | 'name' | 'brand' | 'model' | 'catalogId'>): GearModel | undefined {
  const linked = getGearModel(gear.catalogId)
  if (linked) return linked
  const queries = [gear.brand && gear.model ? `${gear.brand} ${gear.model}` : undefined, gear.model, gear.name]
  for (const q of queries) {
    if (!q || q.trim().length < 3) continue
    const [hit] = searchGearModels(q, { type: gear.type, limit: 1 })
    if (hit) return hit
  }
  return undefined
}

/** คำในชื่ออุปกรณ์ชงที่บอกวิธีชงได้ แม้ไม่มีรุ่นในฐานข้อมูล */
const NAME_HINTS: readonly (readonly [RegExp, Method])[] = [
  [/flair|espresso|เอสเปรสโซ|robot|bambino|gaggia|rancilio|linea|delonghi|picopresso|nanopresso/i, 'espresso'],
  [/b75|orea|april|flat.?bottom|ก้นแบน/i, 'flatBottom'],
  [/kalita|wave/i, 'kalita'],
  [/chemex/i, 'chemex'],
  [/aero.?press/i, 'aeropress'],
  [/french.?press|เฟรน|chambord|plunger/i, 'frenchPress'],
  [/moka|โมก้า|มอคค่า/i, 'moka'],
  [/cold.?brew|mizudashi|toddy|สกัดเย็น/i, 'coldBrew'],
  [/v-?60|switch|origami|cone|กรวย/i, 'v60'],
]

/** วิธีชงที่อุปกรณ์ชิ้นนี้ทำได้ */
export function methodsOfGear(gear: Gear): Method[] {
  if (gear.type !== 'brewer') return []
  const fromModel = gearModelOf(gear)?.specs.methods
  if (fromModel?.length) return fromModel
  const text = [gear.brand, gear.model, gear.name].filter(Boolean).join(' ')
  const hint = NAME_HINTS.find(([re]) => re.test(text))
  return hint ? [hint[1]] : []
}

const DRIPPERS: readonly Method[] = ['v60', 'kalita', 'flatBottom', 'chemex']

export interface OwnedMethods {
  methods: ReadonlySet<Method>
  /** false = ยังไม่มีข้อมูลอุปกรณ์หรือประวัติให้ใช้ */
  known: boolean
}

/**
 * วิธีชงที่ผู้ใช้ทำได้ตอนนี้ = จากรายการอุปกรณ์ + วิธีที่เคยบันทึกการชง
 * Cold brew ไม่ต้องมีเครื่อง: มีดริปเปอร์ (ไว้กรอง) ก็ทำในเหยือกธรรมดาได้
 */
export function ownedMethods(gear: readonly Gear[], brews: readonly Pick<Brew, 'method'>[]): OwnedMethods {
  const methods = new Set<Method>([...gear.flatMap(methodsOfGear), ...brews.map((b) => b.method)])
  const known = methods.size > 0
  if (DRIPPERS.some((m) => methods.has(m))) methods.add('coldBrew')
  return { methods, known }
}

/**
 * น้ำหนักช็อตสูงสุดที่เครื่อง Espresso ของผู้ใช้ทำได้ในครั้งเดียว (g ≈ ml ตามที่ผู้ผลิตระบุ)
 * มีหลายเครื่อง = เอาเครื่องที่ทำได้มากสุด · มีเครื่องที่ไม่รู้ค่า = ไม่จำกัด
 */
export function maxShotG(gear: readonly Gear[]): number | undefined {
  const machines = gear.filter((g) => methodsOfGear(g).includes('espresso'))
  if (machines.length === 0) return undefined
  const limits = machines.map((g) => gearModelOf(g)?.specs.output)
  if (limits.some((o) => o === undefined || o.unit !== 'ml')) return undefined
  return Math.max(...limits.map((o) => o!.value))
}

// ---------- เบอร์บดตามระดับคั่ว ----------

export type RoastGroup = 'light' | 'medium' | 'dark'

export function roastGroup(roast: RoastLevel): RoastGroup {
  if (roast === 'light' || roast === 'mediumLight') return 'light'
  return roast === 'medium' ? 'medium' : 'dark'
}

type Range = readonly [number, number]
type ByRoast = Record<RoastGroup, Range>

export interface GrindChart {
  /** `dial` = เลขบนหน้าปัดนับจากจุดศูนย์จริง · `clicks` = จำนวนคลิกจากจุดศูนย์ */
  unit: 'dial' | 'clicks'
  methods: Partial<Record<Method, Range | ByRoast>>
  source: RecipeSource
}

const POUR_DF64: ByRoast = { light: [50, 60], medium: [60, 70], dark: [70, 80] }
const POUR_S3: Range = [50, 80]

/** ตารางเบอร์บดจากผู้ผลิต — ตัวเลขเป็นจุดเริ่ม ต้องหาจุดศูนย์ของเครื่องตัวเองก่อน */
export const GRIND_CHARTS: Readonly<Record<string, GrindChart>> = {
  'df-grinders-df64-gen-2': {
    unit: 'dial',
    methods: {
      espresso: { light: [5, 12], medium: [12, 20], dark: [20, 30] },
      aeropress: { light: [10, 15], medium: [15, 25], dark: [25, 35] },
      moka: { light: [15, 20], medium: [20, 30], dark: [30, 40] },
      v60: POUR_DF64,
      kalita: POUR_DF64,
      flatBottom: POUR_DF64,
      chemex: POUR_DF64,
      frenchPress: { light: [65, 70], medium: [70, 75], dark: [75, 80] },
      coldBrew: { light: [80, 85], medium: [85, 90], dark: [90, 95] },
    },
    source: s('manufacturer', 'DF Grinders: Grind sizing for the DF64 (Oct 2025)', 'https://cdn.shopify.com/s/files/1/0774/3632/2009/files/1_DF64_Grind_Size_US.pdf'),
  },
  'timemore-chestnut-s3': {
    unit: 'clicks',
    methods: { espresso: [1, 15], moka: [5, 20], v60: POUR_S3, kalita: POUR_S3, flatBottom: POUR_S3, chemex: POUR_S3, frenchPress: [80, 90] },
    source: s('manufacturer', 'Timemore: Chestnut S3', 'https://www.timemore.com/collections/em5/products/timemore-manual-coffee-grinder-chestnut-s3'),
  },
}

export interface GrindStart {
  grinder: string
  unit: GrindChart['unit']
  range: Range
  /** true = ผู้ผลิตแยกตามระดับคั่ว */
  byRoast: boolean
  source: RecipeSource
}

/** เบอร์บดเริ่มต้นของเครื่องบดแต่ละตัวที่ผู้ใช้มี (เฉพาะรุ่นที่มีตารางจากผู้ผลิต) */
export function grindStarts(gear: readonly Gear[], method: Method, roast: RoastLevel): GrindStart[] {
  return gear.flatMap((g) => {
    if (g.type !== 'grinder') return []
    const chart = GRIND_CHARTS[gearModelOf(g)?.id ?? '']
    const entry = chart?.methods[method]
    if (!chart || !entry) return []
    const byRoast = 'light' in entry
    return [{ grinder: g.name, unit: chart.unit, range: byRoast ? entry[roastGroup(roast)] : entry, byRoast, source: chart.source }]
  })
}

// ---------- ควรซื้ออะไรเพิ่ม ----------

/** `check` = คุ้มหรือไม่ขึ้นกับของที่ใช้อยู่ ซึ่งแอปไม่รู้ (เช่น น้ำ) */
export type Verdict = 'worth' | 'check' | 'maybe' | 'skip'

export interface GearPrice {
  /** ราคาที่เห็น (บาท) ต่ำสุด–สูงสุด */
  thb: Range
  shop: string
  url: string
  /** วันที่ของหน้าร้านที่อ่าน — ราคาเปลี่ยนได้ UI ต้องแสดงวันที่คู่กันเสมอ */
  seenAt: LocalDate
  soldOut?: boolean
}

export interface GearAdvice {
  id: 'waveFilter' | 'water' | 'frenchPress' | 'switch' | 'aeropress' | 'moka' | 'chemex' | 'coldBottle' | 'refractometer' | 'grinder'
  verdict: Verdict
  /** ซื้อแล้วได้วิธีชงนี้เพิ่ม — มีอยู่แล้วจะแสดงว่า "มีแล้ว" */
  method?: Method
  /** เกี่ยวเฉพาะคนที่มีอุปกรณ์วิธีเหล่านี้ */
  needs?: readonly Method[]
  prices: readonly GearPrice[]
  sources?: readonly RecipeSource[]
}

export const GEAR_ADVICE: readonly GearAdvice[] = [
  {
    id: 'waveFilter',
    verdict: 'worth',
    needs: ['flatBottom', 'kalita'],
    prices: [
      { thb: [150, 295], shop: 'On This Day', url: 'https://onthisdayco.com/product-category/drip-coffee-tools/coffee-filter-paper/', seenAt: '2026-11-27' },
    ],
    sources: [
      s('manufacturer', 'Timemore: A simple coffee setup for beginners', 'https://www.timemore.com/blogs/read-our-blog/a-simple-coffee-setup-for-beginners'),
    ],
  },
  {
    id: 'water',
    verdict: 'check',
    prices: [
      { thb: [160, 160], shop: 'Third Wave Water (LINE SHOPPING: standground)', url: 'https://shop.line.me/@standground/product/1006202385', seenAt: '2026-12-31' },
      { thb: [1090, 1090], shop: 'Aquacode, 12 packs (LINE SHOPPING: The Home Barista)', url: 'https://shop.line.me/@thehomebarista/product/1002990107', seenAt: '2026-12-11' },
    ],
    sources: [s('secondary', 'SCAA water standard (2009): TDS 75–250, alkalinity about 40 mg/L', 'https://cdn.shopify.com/s/files/1/0561/9102/5336/files/water-standards.pdf')],
  },
  {
    id: 'frenchPress',
    verdict: 'maybe',
    method: 'frenchPress',
    prices: [
      { thb: [385, 385], shop: 'On This Day (Cafede Kona 350 ml)', url: 'https://onthisdayco.com/product/cafede-kona-french-press/', seenAt: '2026-12-31' },
      { thb: [330, 330], shop: 'Bluekoff (Cafede Kona 350 ml)', url: 'https://www.bluekoff.com/Product/Detail/6588', seenAt: '2026-12-31' },
    ],
  },
  {
    id: 'switch',
    verdict: 'maybe',
    needs: ['v60'],
    prices: [{ thb: [1650, 1650], shop: 'Aroma Thailand', url: 'https://aromathailand.com/product/immersion-dripper-switch/', seenAt: '2026-12-31' }],
    sources: [s('secondary', 'The Coffee Chronicler: Hario Switch', 'https://coffeechronicler.com/hario-switch/')],
  },
  { id: 'aeropress', verdict: 'skip', method: 'aeropress', prices: [] },
  {
    id: 'moka',
    verdict: 'skip',
    method: 'moka',
    prices: [{ thb: [1965, 1965], shop: 'HomePro (Bialetti 3 cups)', url: 'https://www.homepro.co.th/p/1140797', seenAt: '2026-12-31', soldOut: true }],
  },
  { id: 'chemex', verdict: 'skip', method: 'chemex', prices: [] },
  { id: 'coldBottle', verdict: 'skip', prices: [] },
  { id: 'refractometer', verdict: 'skip', prices: [] },
  { id: 'grinder', verdict: 'skip', prices: [] },
]

/** วิธีที่ใช้แรงดัน — มีแล้วไม่ต้องซื้อหม้อโมก้าเพื่อ "กาแฟเข้มแบบเอสเปรสโซ" */
export function adviceFor(gear: readonly Gear[], owned: ReadonlySet<Method>): (GearAdvice & { have: boolean })[] {
  const models = gear.map((g) => gearModelOf(g)?.id)
  return GEAR_ADVICE.filter((a) => !a.needs || a.needs.some((m) => owned.has(m)))
    .filter((a) => a.id !== 'grinder' || gear.some((g) => g.type === 'grinder'))
    // ไม่มีเครื่อง Espresso = คำตัดสินเรื่องโมก้าไม่ใช้ (เหตุผลคือ "มีเครื่องที่ทำได้ดีกว่าแล้ว")
    .map((a) => (a.id === 'moka' && !owned.has('espresso') ? { ...a, verdict: 'maybe' as const } : a))
    .map((a) => ({
      ...a,
      have: (a.method !== undefined && owned.has(a.method)) || (a.id === 'switch' && models.includes('hario-v60-switch-02')),
    }))
}
