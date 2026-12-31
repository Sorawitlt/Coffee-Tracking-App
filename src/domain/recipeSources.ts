import { defaultRecipeId, type TechniqueId } from './recipes'

/**
 * แหล่งที่มาของสูตรที่ติดมากับแอป — แยกจากตัวสูตรเพราะเป็นข้อมูลของแอป ไม่ต้องเก็บลงฐานข้อมูล/ไฟล์สำรอง
 *
 * กติกา (บังคับด้วย `recipes.test.ts`)
 * - ทุกเทคนิคต้องมีแหล่งอย่างน้อย 1 แห่ง แหล่งแรกคือแหล่งหลัก
 * - บอกชนิดแหล่งตามจริง: อ่านผ่านเว็บอื่นที่ถอดสูตรมา = `secondary` ไม่ใช่ `originator`
 * - ตัวเลขที่แหล่งไม่ได้บอกหรือขัดกันเอง เขียนใน `recipe.<id>.caveat`
 */

export type RecipeSourceKind =
  /** ผู้คิดค้นหรือเจ้าของสูตรเผยแพร่เอง */
  | 'originator'
  /** ผู้ผลิตอุปกรณ์ */
  | 'manufacturer'
  /** งานวิจัย */
  | 'research'
  /** ร้านค้า/ผู้จัดจำหน่าย */
  | 'retailer'
  /** เว็บที่ถอดหรือเล่าสูตรต่อ */
  | 'secondary'

export interface RecipeSource {
  kind: RecipeSourceKind
  title: string
  url: string
}

/** วันที่ตรวจตัวเลขกับแหล่งล่าสุด */
export const RECIPE_SOURCES_VERIFIED_AT = '2026-12-31'

const s = (kind: RecipeSourceKind, title: string, url: string): RecipeSource => ({ kind, title, url })

const DECENT_GUIDE = s('manufacturer', 'Decent Espresso: Profile guide', 'https://decentespresso.com/profile_guide')
const decentProfile = (title: string, file: string) =>
  s('manufacturer', `Decent Espresso: ${title} (profile file)`, `https://github.com/decentespresso/de1app/blob/main/de1plus/profiles/${file}`)

const SOURCES: Record<TechniqueId, readonly RecipeSource[]> & Record<string, readonly RecipeSource[]> = {
  [defaultRecipeId('espresso')]: [DECENT_GUIDE],
  [defaultRecipeId('flatBottom')]: [
    s('manufacturer', 'Timemore: A simple coffee setup for beginners', 'https://www.timemore.com/blogs/read-our-blog/a-simple-coffee-setup-for-beginners'),
  ],
  'espresso-preinfusion': [
    s('manufacturer', 'Flair Espresso: Dialing in the Flair 58 Plus', 'https://flairespresso.com/blogs/news/dialing-in-flair-58-plus-manual-espresso-maker'),
  ],
  'espresso-declining': [decentProfile('Best overall pressure profile', 'Best%20overall%20pressure%20profile.tcl'), DECENT_GUIDE],
  'espresso-lever': [decentProfile('Londonium, by Damian Brakel', 'Londonium.tcl'), DECENT_GUIDE],
  'espresso-low-pressure': [decentProfile('Gentle and sweet', 'Gentle%20and%20sweet.tcl'), DECENT_GUIDE],
  'espresso-blooming': [
    s('originator', 'Scott Rao: Blooming profiles (Decent Commons)', 'https://decentespresso.com/commons/profiles/blooming-profiles-rao'),
    DECENT_GUIDE,
  ],
  'espresso-turbo': [
    s('research', 'Cameron et al. 2020, Matter: Systematically Improving Espresso', 'https://www.cell.com/matter/fulltext/S2590-2385(19)30410-2'),
  ],
  'espresso-allonge': [decentProfile('Rao Allongé', 'rao_allonge.tcl'), DECENT_GUIDE],
  'espresso-ristretto': [decentProfile("80's Espresso", '80s_Espresso.tcl'), DECENT_GUIDE],
  'v60-four-six': [
    s('originator', 'Philocoffea (Tetsu Kasuya): Coffee brewing method', 'https://en.philocoffea.com/blogs/blog/coffee-brewing-method'),
    s('manufacturer', 'Hario UK: Interview with Tetsu Kasuya', 'https://hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-tetsu-kasuya'),
  ],
  'v60-pulse': [s('originator', 'James Hoffmann: A Better 1 Cup V60 Technique (video)', 'https://www.youtube.com/watch?v=1oB1oDrDkHM')],
  'v60-single-pour': [
    s('originator', 'Scott Rao: (old) V60 method (video)', 'https://www.youtube.com/watch?v=c0Qe_ASxfNM'),
    s('originator', 'Scott Rao: V60 video (blog)', 'https://www.scottrao.com/blog/2017/9/14/v60-video'),
  ],
  'v60-iced': [s('originator', 'James Hoffmann: Better than cold brew, how to make iced filter coffee (video)', 'https://www.youtube.com/watch?v=PApBycDrPo0')],
  'kalita-pulse': [s('originator', 'Stumptown Coffee Roasters: Kalita Wave brew guide', 'https://www.stumptowncoffee.com/pages/brew-guide-kalita-wave')],
  'flatBottom-two-pour': [
    s('retailer', 'The Basic Barista: Brewing with the Timemore B75', 'https://thebasicbarista.com/en-us/blogs/recipes/brewing-timemore-b75-crystal-eye-dripper'),
  ],
  'flatBottom-single-pour': [
    s('retailer', 'Eight Ounce Coffee: Timemore Crystal Eye B75', 'https://eightouncecoffee.com/products/timemore-crystal-eye-b75-dripper-plastic'),
  ],
  'flatBottom-fast-four': [s('secondary', 'Pourist: Du Jianing, Timemore B75', 'https://pourist.app/en/recipes/du-jianing-timemore-b75')],
}

/** แหล่งที่มาของสูตร — ไม่มี = สูตรกลางของแอป หรือสูตรของผู้ใช้ */
export const recipeSources = (recipeId: string): readonly RecipeSource[] => SOURCES[recipeId] ?? []
