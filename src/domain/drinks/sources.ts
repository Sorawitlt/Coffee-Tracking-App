import type { RecipeSource, RecipeSourceKind } from '../recipeSources'

/** วันที่เปิดอ่านแหล่งทั้งหมดล่าสุด */
export const DRINK_SOURCES_VERIFIED_AT = '2026-12-31'

const s = (kind: RecipeSourceKind, title: string, url: string): RecipeSource => ({ kind, title, url })
const ippodo = (title: string, slug: string) =>
  s('originator', `Ippodo Tea: ${title}`, `https://ippodotea.com/blogs/recipes-to-brew-japanese-tea/${slug}`)

/** แหล่งที่อ่านหน้าจริงแล้วเท่านั้น — จุดที่แหล่งไม่ตรงกันเขียนใน `d.<id>.unc` */
export const DRINK_SOURCES = {
  chbAmericano: s('secondary', 'Complete Home Barista: Iced Americano', 'https://completehomebarista.com/recipes/iced-americano/'),
  beAmericano: s('retailer', 'Barista Essentials: Iced Americano', 'https://barista-essentials.de/en/blogs/coffee-recipes/iced-americano'),
  hoffmannIced: s('originator', 'James Hoffmann: How to make iced filter coffee (video)', 'https://www.youtube.com/watch?v=PApBycDrPo0'),
  counterCulture: s('originator', 'Counter Culture Coffee: Cold brew', 'https://www.counterculturecoffee.com/pages/cold-brew'),
  chbLatte: s('secondary', 'Complete Home Barista: Iced Latte', 'https://completehomebarista.com/recipes/iced-latte/'),
  holyBean: s('originator', 'Holy Bean: Iced latte brew guide', 'https://holybean.dk/en/brew-guide/iced-latte/'),
  milbok: s('secondary', 'European Coffee Trip: Dirty coffee recipe', 'https://europeancoffeetrip.com/dirty-coffee-recipe-milbok'),
  tanaka: s('originator', 'Barista Magazine: The Dirty, a chat with Katsuyuki Tanaka', 'https://www.baristamagazine.com/understanding-the-dirty-a-chat-with-katsuyuki-tanaka/'),
  thairath: s('secondary', 'ไทยรัฐออนไลน์: สูตรกาแฟ (Thairath)', 'https://www.thairath.co.th/lifestyle/food/2536690'),
  wongnaiEsYen: s('secondary', 'Wongnai: สูตรกาแฟ Espresso เย็น', 'https://www.wongnai.com/recipes/ugc/fb8411fa225a4db0a0de8011f7324a50'),
  arla: s('manufacturer', 'Arla: Flat white vs latte vs cappuccino', 'https://arlafoods.co.uk/brands/arla-barista/articles/flat-white-vs-latte-vs-cappuccino'),
  niche: s('manufacturer', 'Niche Coffee: Espresso to milk ratios', 'https://www.nichecoffee.co.uk/blogs/exploring-coffee/espresso-to-milk-ratios-getting-the-balance-right'),
  originFlat: s('originator', 'Origin Coffee: How to make a flat white', 'https://www.origincoffee.co.uk/blogs/journal/how-to-make-a-flat-white'),
  milkTemp: s('secondary', 'Perfect Daily Grind: What temperature should your milk be', 'https://perfectdailygrind.com/2019/02/what-temperature-should-your-cappuccino-milk-be/'),
  noWand: s('secondary', 'Complete Home Barista: Froth milk without a steam wand', 'https://completehomebarista.com/guides/how-to-froth-milk-without-steam-wand/'),
  usucha: ippodo('Usucha', 'usucha-thin-matcha'),
  koicha: ippodo('Koicha', 'koicha'),
  icedMatcha: ippodo('Iced matcha', 'iced-matcha'),
  icedMatchaLatte: ippodo('Iced matcha latte', 'iced-matcha-latte'),
  matchaLatte: ippodo('Matcha latte', 'matcha-latte-recipe'),
  sencha: ippodo('Standard sencha brew', 'standard-sencha-brew'),
  icedSencha: ippodo('Iced sencha', 'iced-sencha'),
  verdant: s('retailer', 'Verdant Tea: Brewing guide', 'https://verdanttea.com/brewing'),
  ipot: s('retailer', 'In Pursuit of Tea: How to make tea', 'https://inpursuitoftea.com/how-to-make-tea'),
  yunnan: s('retailer', 'Yunnan Sourcing: Brewing guide', 'https://yunnansourcing.com/pages/brewing-guide-for-green-black-oolong-and-pu-erh-teas'),
  meiLeaf: s('retailer', 'Mei Leaf: How to brew tea properly', 'https://meileaf.com/article/how-to-brew-tea-properly/'),
  heyChina: s('retailer', 'Hey China: Tea brewing 101', 'https://www.heychina.com/b/tea-brewing-101-ratios-temperature-timing'),
  freshCup: s('secondary', 'Fresh Cup: Japanese iced tea', 'https://freshcup.com/japanese-iced-tea/'),
  iceSize: s('secondary', 'Cooking Issues: Does crushed ice dilute more?', 'https://cookingissues.com/2009/12/03/cocktail-science-does-crushed-ice-dilute-more/'),
  iceHeat: s('research', 'OpenStax College Physics: Phase change and latent heat', 'https://openstax.org/books/college-physics/pages/14-3-phase-change-and-latent-heat'),
  coldTaste: s('research', 'Serving temperature and flavour perception of coffee (PubMed 27765259)', 'https://pubmed.ncbi.nlm.nih.gov/27765259/'),
  sugarLimit: s('secondary', 'The Bangkok Insight: คำแนะนำน้ำตาลของกรมอนามัย (Thai Department of Health)', 'https://www.thebangkokinsight.com/news/lifestyle/1133452/'),
  condensedSugar: s('secondary', 'MyFoodData: Sweetened condensed milk', 'https://tools.myfooddata.com/nutrition-facts/171275/100g/1'),
} as const
