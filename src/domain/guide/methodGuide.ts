import type { RecipeSource, RecipeSourceKind } from '../recipeSources'
import type { Method } from '../types'

/**
 * ข้อมูลของคู่มือวิธีชง (PLAN ขั้น 14) — Pure data ไม่มีข้อความ UI (ข้อความอยู่ที่ `features/guide/text`)
 *
 * กติกา (บังคับด้วย `guide.test.ts`)
 * - ทุกวิธีต้องมีแหล่งอ้างอิงและวิดีโออย่างน้อย 1 รายการ
 * - `scale` เป็นระดับ "เทียบกันเอง" 1–5 ที่แอปสรุปจากแหล่งอ้างอิง ไม่ใช่ค่าที่วัดได้ → UI ต้องบอกทุกครั้งที่แสดง
 * - วิดีโอเป็นลิงก์ออกไปหน้าเดิม (ไม่คัดลอกวิดีโอ/ภาพของคนอื่นมาไว้ในแอป)
 */

export const SCALE_KEYS = ['body', 'clarity', 'acidity', 'intensity'] as const
export type ScaleKey = (typeof SCALE_KEYS)[number]
export type Level = 1 | 2 | 3 | 4 | 5

export interface GuideVideo {
  title: string
  channel: string
  url: string
  /** ความยาว (วินาที) — ใส่เฉพาะที่เห็นจากหน้าวิดีโอ */
  lengthSec?: number
  lang: 'en' | 'th'
}

export interface MethodGuide {
  method: Method
  scale: Record<ScaleKey, Level>
  /** ทำให้อร่อยได้ง่ายแค่ไหน (5 = ง่ายสุด) */
  ease: Level
  /** เวลาตั้งแต่เริ่มเตรียมจนได้ดื่ม (นาที) โดยประมาณ */
  minutes: readonly [number, number]
  /** จำนวนแก้วต่อรอบ */
  cups: readonly [number, number]
  videos: readonly GuideVideo[]
  sources: readonly RecipeSource[]
}

/** วันที่ตรวจแหล่งและลิงก์วิดีโอล่าสุด */
export const GUIDE_VERIFIED_AT = '2026-12-31'

const s = (kind: RecipeSourceKind, title: string, url: string): RecipeSource => ({ kind, title, url })

// ---------- แหล่งที่ใช้ร่วมกัน ----------

export const GUIDE_SOURCES = {
  basketStudy: s(
    'research',
    'Frost et al. 2019, Journal of Food Science: basket geometry and drip coffee flavor',
    'https://pages.uoregon.edu/chendon/coffee_literature/old_literature/2019%20J.%20Food%20Sci.,%20%20Basket%20geometry%20from%20sensory%20--%20no%20control%20for%20concentration.pdf',
  ),
  coldStudy: s('research', 'Batali et al. 2022, Foods: cold brew vs hot brew at equal strength', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9407127'),
  tempStudy: s('research', 'Batali et al. 2020, Scientific Reports: brew temperature and drip coffee flavor', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7536440'),
  eightStudy: s('research', 'Angeloni et al. 2019, Food Research International: eight extraction methods', 'https://www.pubmed.gov/30716922/'),
  nineStudy: s('research', 'Gloess et al. 2013: nine common coffee extraction methods', 'https://agris.fao.org/search/en/records/65e00b616eef00c2cea3a38f'),
  cholesterolStudy: s('research', 'Tromsø Study (2022): brewing method and serum cholesterol', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8995942'),
  peets: s('secondary', "Peet's Coffee: How brewing methods affect flavor", 'https://www.peets.com/blogs/peets/how-coffee-brewing-methods-affect-flavor'),
  equator: s('secondary', 'Equator Coffees: Our guide to the best coffee brewers', 'https://www.equatorcoffees.com/blogs/journal/our-guide-to-the-best-coffee-brewers'),
  breville: s('manufacturer', 'Breville: French press vs pour over', 'https://www.breville.com/en-us/blog/coffee-and-espresso/french-press-vs-pour-over'),
  chronicler: s('secondary', 'The Coffee Chronicler: AeroPress vs French press', 'https://coffeechronicler.com/aeropress-vs-french-press/'),
  wildKaffee: s('secondary', 'Wild Kaffee: Which coffee suits which brewing method', 'https://wild-kaffee.com/en/blogs/news/which-coffee-suits-best-which-brewing-method'),
  clive: s('retailer', 'Clive Coffee: Espresso vs filter beans', 'https://clivecoffee.com/blogs/learn/espresso-vs-filter-coffee-beans-how-to-choose-the-right-bag-clive'),
  decent: s('manufacturer', 'Decent Espresso: Profile guide', 'https://decentespresso.com/profile_guide'),
  flairDial: s('manufacturer', 'Flair Espresso: Dialing in the Flair 58 Plus', 'https://flairespresso.com/blogs/news/dialing-in-flair-58-plus-manual-espresso-maker'),
  timemoreSetup: s('manufacturer', 'Timemore: A simple coffee setup for beginners', 'https://www.timemore.com/blogs/read-our-blog/a-simple-coffee-setup-for-beginners'),
  naturals: s('secondary', "The Roasters Pack: How to best brew natural coffees", 'https://theroasterspack.com/blogs/news/how-to-best-brew-natural-coffees'),
  naturalEspresso: s('secondary', 'Perfect Daily Grind: Natural processed coffee as espresso', 'https://perfectdailygrind.com/2023/09/natural-processed-coffee-espresso/'),
  iced: s('secondary', 'Starbucks: Iced Americano, cold brew or iced coffee', 'https://about.starbucks.com/stories/2026/coffee-science-iced-americano-cold-brew-or-iced-coffee-whats-the-difference/'),
  chemexFilter: s('retailer', 'Clive Coffee: Chemex bonded filters', 'https://clivecoffee.com/products/chemex-pre-folded-filters-round'),
  moka: s('secondary', 'Kaffeemacher: Moka pot', 'https://kaffeemacher.de/en/blogs/coffee-knowledge/espressokocher-mokka-kanne'),
  restOrigin: s('secondary', 'Origin Coffee: Resting coffee', 'https://www.origincoffee.co.uk/blogs/journal/resting-coffee'),
  restRao: s('secondary', 'Scott Rao: Resting roasts', 'https://www.scottrao.com/blog/restingbeans'),
} as const satisfies Record<string, RecipeSource>

const S = GUIDE_SOURCES
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`

export const METHOD_GUIDES: Record<Method, MethodGuide> = {
  espresso: {
    method: 'espresso',
    scale: { body: 5, clarity: 2, acidity: 3, intensity: 5 },
    ease: 1,
    minutes: [8, 12],
    cups: [1, 1],
    videos: [
      { title: 'UPDATED: Flair 58 Plus 2 Tutorial - All Stainless Steel Brewing', channel: 'Flair Espresso', url: yt('ZOSDYv1t7Oo'), lang: 'en' },
    ],
    sources: [S.eightStudy, S.nineStudy, S.decent, S.flairDial, S.clive],
  },
  v60: {
    method: 'v60',
    scale: { body: 2, clarity: 5, acidity: 4, intensity: 2 },
    ease: 2,
    minutes: [5, 8],
    cups: [1, 2],
    videos: [
      { title: 'ชงกาแฟดริปร้อนด้วย V60 แบบง่ายๆ', channel: 'Varinda Coffee', url: yt('hCIK2TL5YQ4'), lengthSec: 213, lang: 'th' },
      { title: 'A Better 1 Cup V60 Technique', channel: 'James Hoffmann', url: yt('1oB1oDrDkHM'), lang: 'en' },
      { title: 'Better than cold brew: How to make iced filter coffee', channel: 'James Hoffmann', url: yt('PApBycDrPo0'), lang: 'en' },
    ],
    sources: [S.basketStudy, S.peets, S.wildKaffee, S.equator, S.tempStudy],
  },
  kalita: {
    method: 'kalita',
    scale: { body: 3, clarity: 4, acidity: 3, intensity: 2 },
    ease: 3,
    minutes: [5, 8],
    cups: [1, 2],
    videos: [{ title: 'Kalita Wave Brew Guide', channel: 'Stumptown Coffee Roasters', url: yt('z8oMKNrbME0'), lengthSec: 143, lang: 'en' }],
    sources: [S.basketStudy, S.equator, S.naturals],
  },
  flatBottom: {
    method: 'flatBottom',
    scale: { body: 3, clarity: 4, acidity: 3, intensity: 2 },
    ease: 3,
    minutes: [5, 7],
    cups: [1, 1],
    videos: [
      { title: 'Timemore B75 Ultimate Brewing Guide', channel: 'Chemicoffea - Daily Coffee Recipe', url: yt('PjpnPls6GWo'), lengthSec: 158, lang: 'en' },
    ],
    sources: [S.basketStudy, S.timemoreSetup, S.naturals],
  },
  chemex: {
    method: 'chemex',
    scale: { body: 1, clarity: 5, acidity: 3, intensity: 2 },
    ease: 2,
    minutes: [7, 10],
    cups: [2, 4],
    videos: [{ title: 'Chemex Brew Guide', channel: 'Stumptown Coffee Roasters', url: yt('eLeb6nfAmuw'), lengthSec: 155, lang: 'en' }],
    sources: [S.chemexFilter, S.equator],
  },
  aeropress: {
    method: 'aeropress',
    scale: { body: 3, clarity: 4, acidity: 3, intensity: 3 },
    ease: 4,
    minutes: [4, 6],
    cups: [1, 1],
    videos: [{ title: 'The Ultimate AeroPress Technique (Episode #3)', channel: 'James Hoffmann', url: yt('j6VlT_jUVPc'), lengthSec: 313, lang: 'en' }],
    sources: [S.chronicler, S.equator, S.eightStudy],
  },
  frenchPress: {
    method: 'frenchPress',
    scale: { body: 4, clarity: 2, acidity: 2, intensity: 3 },
    ease: 5,
    minutes: [6, 12],
    cups: [1, 4],
    videos: [
      { title: 'วิธีชงกาแฟด้วย French Press + วิธีทำความสะอาด', channel: 'Oriental Coffee', url: yt('e_iWWZ9JVWY'), lengthSec: 833, lang: 'th' },
      { title: 'The Ultimate French Press Technique', channel: 'James Hoffmann', url: yt('st571DYYTR8'), lang: 'en' },
    ],
    sources: [S.peets, S.breville, S.chronicler, S.cholesterolStudy],
  },
  moka: {
    method: 'moka',
    scale: { body: 4, clarity: 2, acidity: 2, intensity: 4 },
    ease: 3,
    minutes: [6, 10],
    cups: [1, 3],
    videos: [{ title: 'The Ultimate Moka Pot Technique (Episode #3)', channel: 'James Hoffmann', url: yt('BfDLoIvb0w4'), lengthSec: 725, lang: 'en' }],
    sources: [S.moka, S.eightStudy],
  },
  coldBrew: {
    method: 'coldBrew',
    scale: { body: 3, clarity: 3, acidity: 1, intensity: 3 },
    ease: 5,
    minutes: [12 * 60, 18 * 60],
    cups: [3, 6],
    videos: [{ title: 'Blue Bottle Coffee Concepts - DIY Cold Brew', channel: 'Blue Bottle Coffee', url: yt('c1qzfSo42rE'), lengthSec: 61, lang: 'en' }],
    sources: [S.coldStudy, S.eightStudy, S.iced],
  },
}

export type CompareKey = ScaleKey | 'ease'
export const COMPARE_KEYS: readonly CompareKey[] = [...SCALE_KEYS, 'ease']

export const compareValue = (g: MethodGuide, key: CompareKey): Level => (key === 'ease' ? g.ease : g.scale[key])

/** จุดที่ `b` ต่างจาก `a` มากที่สุดด้านละ 1 จุด — ใช้บอกว่าทางเลือกสำรอง "ได้อะไร แลกกับอะไร" */
export function tradeOff(a: Method, b: Method): { more?: ScaleKey; less?: ScaleKey } {
  let more: ScaleKey | undefined
  let less: ScaleKey | undefined
  const diff = (k: ScaleKey) => METHOD_GUIDES[b].scale[k] - METHOD_GUIDES[a].scale[k]
  for (const k of SCALE_KEYS) {
    if (diff(k) > 0 && (more === undefined || diff(k) > diff(more))) more = k
    if (diff(k) < 0 && (less === undefined || diff(k) < diff(less))) less = k
  }
  return { more, less }
}
