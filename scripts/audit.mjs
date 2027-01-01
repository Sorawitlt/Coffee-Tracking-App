#!/usr/bin/env node
/**
 * ตรวจคุณภาพแอปที่ build แล้ว (ขั้น 10) — `npm run audit`
 *
 * 1. Lighthouse (มือถือ) บนหน้าแรก: Accessibility / Best Practices / SEO ต้อง ≥ 90 · Performance แสดงผลอย่างเดียว
 * 2. axe-core ทุกหน้าจอหลัก × โหมดสว่าง/มืด ที่จอกว้าง 360px: ต้องไม่มีปัญหา WCAG 2.2 A/AA
 *    (รวมคอนทราสต์สี) และหน้าต้องไม่ล้นแนวนอน
 * 3. PWA: manifest ครบ, Service worker คุมหน้า, ปิดเน็ตแล้วรีโหลด/เปลี่ยนทุกแท็บได้, ธีมที่เลือกคงอยู่หลังรีโหลด
 *    (Lighthouse ตั้งแต่ v12 ไม่มีหมวด PWA แล้ว จึงตรวจเกณฑ์ติดตั้งได้/ออฟไลน์เองที่นี่)
 *
 * ต้องรัน `npm run build` ก่อน · ใช้ Chrome/Chromium ที่ติดตั้งในเครื่อง (หรือกำหนด CHROME_PATH)
 * รายงาน Lighthouse ฉบับเต็มอยู่ที่ `.audit/lighthouse.html`
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import lighthouse from 'lighthouse'
import * as chromeLauncher from 'chrome-launcher'
import { chromium } from 'playwright-core'

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('..', import.meta.url))
const OUT_DIR = `${root}.audit`
const LH_MIN = 90
const LH_GATED = ['accessibility', 'best-practices', 'seo']
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const th = JSON.parse(readFileSync(`${root}src/i18n/th.json`, 'utf8'))
const en = JSON.parse(readFileSync(`${root}src/i18n/en.json`, 'utf8'))
const guideTh = JSON.parse(readFileSync(`${root}src/features/guide/text/th.json`, 'utf8'))
const guideEn = JSON.parse(readFileSync(`${root}src/features/guide/text/en.json`, 'utf8'))
const drinkTh = JSON.parse(readFileSync(`${root}src/features/drinks/text/th.json`, 'utf8'))
const drinkEn = JSON.parse(readFileSync(`${root}src/features/drinks/text/en.json`, 'utf8'))
const bothDrink = (key) => new RegExp(`^(${escape(drinkTh[key])}|${escape(drinkEn[key])})`)
const bothGuide = (key) => new RegExp(`^(${escape(guideTh[key])}|${escape(guideEn[key])})$`)
/** ชื่อปุ่มได้ทั้งสองภาษา (ไม่ผูกกับภาษาที่เปิดอยู่) */
const both = (key) => new RegExp(`^(${escape(th[key])}|${escape(en[key])})`)
function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const failures = []
const fail = (msg) => {
  failures.push(msg)
  console.log(`  ✗ ${msg}`)
}
const pass = (msg) => console.log(`  ✓ ${msg}`)

if (!existsSync(`${root}dist/index.html`)) {
  console.error('ไม่พบ dist/ — รัน `npm run build` ก่อน')
  process.exit(2)
}

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const found = chromeLauncher.Launcher.getInstallations()
  if (found.length) return found[0]
  console.error('ไม่พบ Chrome/Chromium — ติดตั้ง Google Chrome หรือกำหนด CHROME_PATH')
  process.exit(2)
}
const CHROME = chromePath()
process.env.CHROME_PATH = CHROME

const server = await preview({ root, logLevel: 'warn', preview: { port: 4173, strictPort: false } })
const url = server.resolvedUrls.local[0]
console.log(`Audit ${url} · Chrome: ${CHROME}\n`)

try {
  await runLighthouse()
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
  try {
    await runAxe(browser)
    await runPwa(browser)
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}

console.log(failures.length ? `\n✗ ไม่ผ่าน ${failures.length} รายการ` : '\n✓ ผ่านทุกเกณฑ์')
process.exit(failures.length ? 1 : 0)

// ---------------------------------------------------------------------------

async function runLighthouse() {
  console.log('1) Lighthouse (มือถือ, หน้าแรก)')
  const chrome = await chromeLauncher.launch({ chromePath: CHROME, chromeFlags: ['--headless=new', '--no-sandbox'] })
  try {
    const result = await lighthouse(url, {
      port: chrome.port,
      output: 'html',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    })
    mkdirSync(OUT_DIR, { recursive: true })
    writeFileSync(`${OUT_DIR}/lighthouse.html`, result.report)
    for (const [id, cat] of Object.entries(result.lhr.categories)) {
      const score = Math.round((cat.score ?? 0) * 100)
      const line = `${cat.title}: ${score}`
      if (!LH_GATED.includes(id)) console.log(`  · ${line} (แสดงผลอย่างเดียว — ขึ้นกับความเร็วเครื่องที่ตรวจ)`)
      else if (score >= LH_MIN) pass(line)
      else fail(`${line} (ต้อง ≥ ${LH_MIN})`)
    }
    const a11yFails = result.lhr.categories.accessibility.auditRefs
      .map((ref) => result.lhr.audits[ref.id])
      .filter((a) => a.score !== null && a.score < 1 && a.scoreDisplayMode === 'binary')
    for (const a of a11yFails) console.log(`    - ${a.id}: ${a.title}`)
  } finally {
    chrome.kill()
  }
}

async function runAxe(browser) {
  console.log('\n2) axe-core WCAG 2.2 AA · จอ 360px · ทุกหน้าจอ × สว่าง/มืด')
  const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, colorScheme, serviceWorkers: 'block' })
    const drive = await mockGoogle(context)
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // 403 ตอนจำลอง Drive เต็มเป็นของที่ตั้งใจให้เกิด
    page.on('console', (m) => m.type() === 'error' && !(drive.full && m.text().includes('403')) && errors.push(m.text()))

    const scan = async (name) => {
      await page.waitForTimeout(300) // รอแอนิเมชัน/กราฟวาดเสร็จ
      if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: axeSource })
      // เมนูล่างเป็น sticky: ปุ่มที่บังเอิญอยู่ใต้เมนูตอนสแกนถูกนับว่า "ถูกบัง" ทั้งที่เลื่อนขึ้นมากดได้
      // (และ scroll-padding กันโฟกัสถูกบังแล้ว) จึงวางเมนูตามปกติชั่วคราวระหว่างสแกน ขนาดเป้าแตะจริงยังถูกตรวจครบ
      const { violations } = await page.evaluate(async (tags) => {
        const nav = document.querySelector('nav')
        nav?.style.setProperty('position', 'static')
        try {
          return await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })
        } finally {
          nav?.style.removeProperty('position')
        }
      }, AXE_TAGS)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
      const label = `[${colorScheme}] ${name}`
      if (dark !== (colorScheme === 'dark')) fail(`${label}: ธีมไม่ตามการตั้งค่าเครื่อง (dark=${dark})`)
      // เมนู: ข้อความในปุ่มตัวเลือกล้นขอบปุ่ม (หน้าไม่ล้น จึงไม่ถูกจับด้วยข้อบน)
      const clipped = await page.evaluate(() => [...document.querySelectorAll('main article fieldset button')].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent))
      if (clipped.length) fail(`${label}: ข้อความล้นปุ่ม ${clipped.join(', ')}`)
      if (overflow > 0) fail(`${label}: ล้นแนวนอน ${overflow}px`)
      if (!violations.length) return pass(label)
      for (const v of violations) {
        // จัดกลุ่มตามข้อความปัญหา (เช่น คู่สีเดียวกัน) แสดงตัวอย่างตำแหน่งกลุ่มละ 1 จุด
        const groups = new Map()
        for (const n of v.nodes) {
          const why = (n.any?.[0]?.message ?? n.failureSummary ?? '').split('\n')[0]
          if (!groups.has(why)) groups.set(why, n.target.join(' '))
        }
        const detail = [...groups].map(([why, where]) => `\n      ${where}\n        ${why}`).join('')
        fail(`${label}: ${v.id} (${v.impact}) ×${v.nodes.length} — ${v.help}${detail}`)
      }
    }
    /** ภาพหน้าจอเต็มหน้าเก็บใน .audit/ ให้คนดูด้วยตา */
    const shot = (name) => page.screenshot({ path: `${OUT_DIR}/${colorScheme}-${name}.png`, fullPage: true, style: 'nav { position: static !important }' })
    const nav = (i) => page.locator('nav button').nth(i).click()
    const click = (name) => page.getByRole('button', { name }).first().click()

    await page.goto(url)
    await page.locator('nav').waitFor()
    await scan('ชง (หน้าแรก, ภาษาไทย, ยังไม่มีข้อมูล)')

    // ป้อนข้อมูลตัวอย่างผ่าน "นำข้อมูลกลับ" (ไฟล์ตั้งภาษาอังกฤษ → แอปสลับเป็นอังกฤษ)
    await click(new RegExp(`^(${escape(th['app.dataButton'])}|${escape(en['app.dataButton'])})`))
    await page.locator('input[type=file]').setInputFiles({
      name: 'audit-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(sampleBackup())),
    })
    await scan('ข้อมูลของฉัน — ยืนยันนำข้อมูลกลับ')
    await click(both('restore.confirmBtn'))
    await page.getByText(/^Data restored/).waitFor()
    await scan('ข้อมูลของฉัน (หลังนำกลับ)')
    // ส่วน Google Drive แสดงเฉพาะ build ที่มี VITE_GOOGLE_CLIENT_ID — ตรวจกับ Google จำลอง ไม่แตะบัญชีจริง
    const driveCard = page.getByRole('region', { name: both('drive.title') })
    const hasDrive = (await driveCard.count()) > 0
    if (!hasDrive) console.log('  · ข้ามส่วน Google Drive (ยังไม่ได้ตั้ง VITE_GOOGLE_CLIENT_ID)')
    else await driveScreens(page, driveCard, scan, drive, colorScheme)

    await nav(0)
    await scan('ชง (มีเมล็ด)')
    await click(both('brew.form.start'))
    await scan('จับเวลา — พร้อมชง')
    await click(both('assistant.start'))
    await page.waitForTimeout(1200)
    await scan('จับเวลา — กำลังชง')
    await click(both('assistant.finish'))
    await page.getByRole('button', { name: both('assistant.rateLater') }).waitFor()
    await scan('ชงเสร็จ — เก็บให้แล้ว เลือกว่าจะทำอะไรต่อ')
    await click(both('assistant.rateLater'))
    await page.getByRole('region', { name: both('rate.aria') }).waitFor()
    await scan('ชง — เตือนแก้วที่ยังไม่ได้ให้คะแนน')
    await click(both('rate.now'))
    await scan('ให้คะแนนแก้วที่ค้าง (กาแฟเปล่า)')

    await nav(1)
    await scan('บันทึก (รายการ)')
    await page.getByText(both('filter.filters')).first().click()
    await scan('บันทึก (เปิดตัวกรอง)')
    await click(both('log.add'))
    await scan('บันทึก — ฟอร์มบันทึกการชง')

    await nav(2)
    await scan('เมล็ด (รายการ)')
    await click(both('bean.list.add'))
    await scan('เมล็ด — ฟอร์มเพิ่มเมล็ด')
    await page.getByLabel(both('bean.form.variety')).fill('Gesha')
    await scan('เมล็ด — ฟอร์ม + แหล่งอ้างอิงสายพันธุ์')
    await nav(2)
    await click(both('bean.page.gear'))
    await scan('อุปกรณ์ (รายการ)')
    await click(both('gear.list.add'))
    await scan('อุปกรณ์ — ฟอร์มเพิ่ม')
    await page.getByRole('searchbox').fill('df64')
    await scan('อุปกรณ์ — ค้นหาฐานข้อมูลอ้างอิง')
    await click(/DF Grinders DF64 Gen 2/)
    await page.getByRole('region', { name: both('catalog.card.title') }).locator('summary').click()
    await scan('อุปกรณ์ — การ์ดฐานข้อมูล + แหล่งอ้างอิง')

    await nav(3)
    await page.locator('.recharts-surface').first().waitFor()
    await scan('สรุป (กราฟ)')
    const viewTable = page.getByRole('button', { name: both('chart.viewTable') })
    while (await viewTable.count()) await viewTable.first().click()
    await scan('สรุป (มุมมองตาราง)')

    // --- คู่มือ (อังกฤษ): ข้อความยาวกว่าไทย จึงเสี่ยงล้นกว่า ---
    const openMethod = async (name) => {
      await click(bothGuide('seg.methods'))
      await page.locator('main li button').filter({ hasText: name }).first().click()
      await page.getByRole('heading', { name, level: 2 }).waitFor()
    }
    const openDrink = async (id) => {
      await click(bothGuide('seg.menu'))
      await page.locator('main li button').filter({ hasText: bothDrink(`d.${id}.name`) }).first().click()
      await page.getByRole('heading', { name: bothDrink(`d.${id}.name`), level: 2 }).waitFor()
    }
    await nav(4)
    await page.getByRole('heading', { name: bothGuide('title') }).waitFor()
    await scan('คู่มือ — เลือกให้')
    await click(bothGuide('seg.menu'))
    await scan('เมนู — รายการ')
    for (const id of Object.keys(drinkTh).flatMap((k) => /^d\.(\w+)\.name$/.exec(k)?.[1] ?? [])) {
      await openDrink(id)
      await page.locator('main details summary').first().click()
      await click(bothDrink('t.bitter'))
      await scan(`เมนู — ${id} (ปรับเป็นกรัมเอง + ขม)`)
      await shot(`menu-en-${id}`)
    }
    await click(bothGuide('seg.methods'))
    await scan('คู่มือ — วิธีชง (รายการ + เทียบ + ภาพ 3 มิติ)')
    for (const name of ['Espresso', 'V60', 'Chemex', 'AeroPress', 'French Press', 'Moka Pot', 'Cold Brew']) {
      await openMethod(name)
      await scan(`คู่มือ — ${name}`)
    }
    await click(bothGuide('seg.gear'))
    await scan('คู่มือ — อุปกรณ์')

    // --- เลือกสูตร/เทคนิค (ภาษาไทย) + ภาพหน้าจอเต็มหน้าเก็บใน .audit/ ให้คนดูด้วยตา ---
    const pickRecipe = async (method, recipeId) => {
      await page.getByLabel(both('common.method')).selectOption(method)
      await page.getByLabel(both('recipe.pick')).selectOption(recipeId)
    }
    await page.getByRole('button', { name: both('app.language.switchTo') }).click()
    // การชงจากด้านบนยังค้างที่หน้าสรุป → ทิ้งแล้วเปิดใหม่ให้กลับมาที่หน้าเตรียมชง
    await page.evaluate(() => localStorage.removeItem('brewlog.assistant.session'))
    await page.reload()
    await page.locator('nav').waitFor()
    await nav(4)
    await page.getByRole('heading', { name: bothGuide('title') }).waitFor()
    await scan('คู่มือ — เลือกให้ (ไทย)')
    await shot('guide-choose')
    await click(bothGuide('seg.menu'))
    await scan('เมนู — รายการ (ไทย)')
    await shot('menu-list')
    await openDrink('icedAmericano')
    await shot('menu-iced-americano')
    await click(bothDrink('t.weak'))
    await click(bothDrink('b.fine'))
    await scan('เมนู — อเมริกาโนเย็น จืด (ไทย)')
    await shot('menu-iced-americano-weak')
    await openDrink('icedLatte')
    await page.getByRole('group', { name: bothDrink('c.size') }).getByRole('button', { name: '480' }).click()
    await scan('เมนู — ลาเต้เย็นแก้วใหญ่ มีคำเตือน (ไทย)')
    await shot('menu-iced-latte')
    await openDrink('esYen')
    await scan('เมนู — เอสเย็น (ไทย)')
    await shot('menu-es-yen')
    await openDrink('icedMatchaLatte')
    await click(bothDrink('t.bitter'))
    await scan('เมนู — มัทฉะลาเต้เย็น ขม (ไทย)')
    await shot('menu-iced-matcha-latte')
    await openDrink('oolong')
    await click(bothDrink('style.small'))
    await scan('เมนู — อู่หลงกาเล็ก (ไทย)')
    await shot('menu-oolong')
    await click(bothDrink('serve.iced'))
    await scan('เมนู — อู่หลงใส่น้ำแข็ง (ไทย)')
    await shot('menu-oolong-iced')
    await openMethod('V60')
    await scan('คู่มือ — V60 (ไทย)')
    await shot('guide-v60')
    await click(bothGuide('seg.gear'))
    await scan('คู่มือ — อุปกรณ์ (ไทย)')
    await shot('guide-gear')
    await nav(0)
    await pickRecipe('espresso', 'espresso-lever')
    await shot('recipe-espresso-lever')
    await page.getByText(both('recipe.details')).click()
    await scan('ชง — สูตรแรงดันแบบคันโยก + ขั้นตอนและที่มา')
    await shot('recipe-espresso-details')
    await pickRecipe('v60', 'v60-iced')
    await scan('ชง — สูตรดริปเย็น (มีช่องน้ำแข็ง)')
    await shot('recipe-v60-iced')
    await pickRecipe('espresso', 'espresso-lever')
    await click(both('brew.form.start'))
    await click(both('assistant.start'))
    // เลื่อนเวลาเริ่มย้อนไป 30 วินาทีแล้วเปิดแอปใหม่ → อยู่ในช่วงผ่อนแรงดัน (และได้ตรวจการกลับมาชงต่อด้วย)
    await page.evaluate(() => {
      const key = 'brewlog.assistant.session'
      const s = JSON.parse(localStorage.getItem(key))
      s.timer.startedAtMs -= 30_000
      s.startedAtMs -= 30_000
      localStorage.setItem(key, JSON.stringify(s))
    })
    await page.reload()
    await page.getByRole('timer').waitFor()
    await scan('จับเวลา — ช่วงผ่อนแรงดัน')
    await shot('brewing-espresso-lever')

    // --- แก้วเดียว คะแนนรอบเดียว: ช็อตเสร็จ → ทำลาเต้เย็นต่อ → ให้คะแนน → เปิดดูย้อนหลัง ---
    await click(both('assistant.finish'))
    await page.getByRole('button', { name: both('assistant.rateLater') }).waitFor()
    await scan('ช็อตเสร็จ — ดื่มเปล่าหรือทำเมนูต่อ (ไทย)')
    await shot('cup-1-shot-done')
    await click(bothDrink('d.icedLatte.name'))
    await page.getByRole('heading', { name: bothDrink('d.icedLatte.name'), level: 2 }).waitFor()
    await scan('แก้วที่กำลังทำจากช็อตเมื่อกี้ (ไทย)')
    await shot('cup-2-making')
    await click(bothDrink('v.later'))
    await page.getByRole('region', { name: both('rate.aria') }).waitFor()
    await scan('ชง — เตือนให้คะแนนลาเต้เย็น (ไทย)')
    await shot('cup-3-reminder')
    await click(both('rate.now'))
    await page.getByRole('heading', { name: bothDrink('d.icedLatte.name'), level: 2 }).waitFor()
    await page.getByRole('button', { name: /^3 (ดาว|stars)$/ }).first().click()
    await click(bothDrink('t.weakMilk'))
    await scan('ให้คะแนนทั้งแก้ว + คำแนะนำรวม (ไทย)')
    await shot('cup-4-rating')
    await click(bothDrink('v.saveNext'))
    await nav(1)
    await page.getByRole('group', { name: both('cup.kindAria') }).waitFor()
    await scan('บันทึก — กาแฟเปล่าและเมนูรวมกัน (ไทย)')
    await shot('cup-5-log')
    await page.getByRole('button', { name: new RegExp(`^(${escape(th['cup.open'])}|${escape(en['cup.open'])}) (${escape(drinkTh['d.icedLatte.name'])}|${escape(drinkEn['d.icedLatte.name'])})`) }).first().click()
    await page.getByRole('heading', { name: bothDrink('d.icedLatte.name'), level: 2 }).waitFor()
    await scan('เปิดแก้วเย็นที่บันทึกไว้ มีคำแนะนำ (ไทย)')
    await shot('cup-6-reopen-drink')
    await click(bothDrink('backLog'))
    await page.getByRole('button', { name: new RegExp(`^(${escape(th['brew.card.edit'])}|${escape(en['brew.card.edit'])}) V60`) }).filter({ hasText: '★★★☆☆' }).first().click()
    await page.getByRole('form').waitFor()
    await scan('เปิดบันทึกการชงเดิม มีคำแนะนำ (ไทย)')
    await shot('cup-7-reopen-brew')
    await nav(3)
    await page.getByRole('region', { name: both('insights.drinks') }).waitFor()
    await scan('สรุป — มีเมนูที่ทำ (ไทย)')
    await shot('cup-8-insights')

    if (errors.length) fail(`[${colorScheme}] console error: ${[...new Set(errors)].join(' | ')}`)
    await context.close()
  }
}

/** Google จำลองในเบราว์เซอร์: หน้าต่างเข้าสู่ระบบตอบสำเร็จทันที + ไฟล์สำรอง 2 เครื่องใน Drive */
async function mockGoogle(context) {
  const state = { full: false, files: [] }
  const hours = (n) => new Date(Date.now() - n * 3600000).toISOString()
  const add = (id, device, label, exportedAt, brews, beans) =>
    state.files.push({ id, name: `brew-log-backup-${exportedAt.slice(0, 10)}-${label.toLowerCase()}.json`, size: '1', appProperties: { app: 'brew-log', kind: 'backup', device, label, exportedAt, n_brews: String(brews), n_beans: String(beans) } })
  add('f1', 'tablet', 'Android tablet', hours(20), 42, 6)
  add('f2', 'old', 'Windows', hours(70), 31, 5)
  await context.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.google={accounts:{oauth2:{initTokenClient:(c)=>({requestAccessToken:()=>setTimeout(()=>c.callback({access_token:'x',expires_in:3599,scope:c.scope}),50)})}}}`,
    }),
  )
  await context.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const reply = (body, status = 200) => route.fulfill({ status, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    if (url.pathname.endsWith('/about')) return reply({ user: { permissionId: 'a', emailAddress: 'coffee.lover@example.com' } })
    if (url.searchParams.get('alt') === 'media') return reply(sampleBackup())
    if (req.method() === 'GET') return reply({ files: url.searchParams.get('q').includes("'folder'") ? [{ id: 'folder' }] : state.files })
    if (state.full) return reply({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403)
    const [, meta, content] = req.postData().split(/\r?\n--brewlog\d+|^--brewlog\d+/).map((p) => p.slice(p.indexOf('\r\n\r\n') + 4))
    const saved = { id: 'mine', ...JSON.parse(meta), size: String(Buffer.byteLength(content)) }
    state.files = [saved, ...state.files.filter((f) => f.id !== 'mine')]
    return reply(saved)
  })
  return state
}

/** ทุกสภาพของส่วน Google Drive + ภาพหน้าจอภาษาไทยเก็บใน .audit/ */
async function driveScreens(page, card, scan, drive, colorScheme) {
  const press = (key) => card.getByRole('button', { name: both(key) }).click()
  // เมนูล่างเป็น sticky จึงบังการ์ดที่ยาวกว่าจอในภาพ → ซ่อนไว้ระหว่างถ่าย
  const shot = (name) => card.screenshot({ path: `${OUT_DIR}/${colorScheme}-drive-${name}.png`, style: 'nav { visibility: hidden }' })
  const switchLanguage = () => page.getByRole('button', { name: both('app.language.switchTo') }).click()
  await switchLanguage() // → ไทย
  await scan('Google Drive — ยังไม่เชื่อม')
  await shot('1-start')
  await press('drive.backup')
  await card.getByText(both('drive.backupDone')).waitFor()
  await scan('Google Drive — สำรองแล้ว + มีไฟล์จากอีกเครื่อง')
  await shot('2-done')
  await press('drive.newerKeep')
  await press('drive.openList')
  await card.locator('li button').first().waitFor()
  await scan('Google Drive — รายการไฟล์')
  await shot('3-list')
  await card.locator('li button').nth(1).click()
  await card.getByRole('group').waitFor()
  await scan('Google Drive — ยืนยันนำกลับ')
  await shot('4-confirm')
  await card.getByRole('button', { name: both('common.cancel') }).click()
  drive.full = true
  await press('drive.backup')
  await card.getByRole('alert').waitFor()
  await scan('Google Drive — พื้นที่เต็ม')
  await shot('5-full')
  drive.full = false
  // เปิดแอปวันถัดไป: สิทธิ์หมด มีข้อมูลใหม่ค้าง → แถบชวนแตะบนแท็บเมล็ด
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('brewlog.drive'))
    localStorage.setItem('brewlog.drive', JSON.stringify({ ...s, backedUpAt: '2026-01-01T00:00:00.000Z', savedFingerprint: 'old' }))
  })
  await page.reload()
  await page.locator('nav button').nth(2).click()
  await page.getByRole('region', { name: both('drive.strip.aria') }).waitFor()
  await scan('Google Drive — แถบชวนสำรอง')
  await page.screenshot({ path: `${OUT_DIR}/${colorScheme}-drive-6-strip.png` })
  await page.evaluate(() => localStorage.removeItem('brewlog.drive'))
  await switchLanguage() // → อังกฤษ (ขั้นถัดไปใช้ภาษาอังกฤษ)
  await page.reload()
  await page.locator('nav').waitFor()
}

async function runPwa(browser) {
  console.log('\n3) PWA: ติดตั้งได้ + ใช้ออฟไลน์ได้')
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await context.newPage()
  await page.goto(url)
  await page.locator('nav').waitFor()

  // --- manifest & meta ---
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = href ? await (await page.request.get(new URL(href, url).href)).json() : null
  const check = (ok, msg) => (ok ? pass(msg) : fail(msg))
  check(manifest, 'มี Web App Manifest')
  if (manifest) {
    check(manifest.name && manifest.short_name, 'manifest: name / short_name')
    check(manifest.start_url && manifest.scope, 'manifest: start_url / scope')
    check(['standalone', 'fullscreen', 'minimal-ui'].includes(manifest.display), `manifest: display = ${manifest.display}`)
    check(manifest.theme_color && manifest.background_color, 'manifest: theme_color / background_color')
    const sizes = (manifest.icons ?? []).flatMap((i) => i.sizes.split(' '))
    check(sizes.includes('192x192') && sizes.includes('512x512'), 'manifest: ไอคอน 192 และ 512 px')
    check((manifest.icons ?? []).some((i) => i.purpose?.includes('maskable')), 'manifest: ไอคอน maskable (Android)')
    for (const icon of manifest.icons ?? []) {
      const res = await page.request.get(new URL(icon.src, new URL(href, url)).href)
      check(res.ok(), `ไอคอนโหลดได้: ${icon.src}`)
    }
  }
  check(await page.locator('meta[name=viewport]').count(), 'meta viewport')
  check(await page.locator('meta[name=theme-color]').count(), 'meta theme-color')
  check(await page.locator('link[rel=apple-touch-icon]').count(), 'apple-touch-icon (iOS)')

  // --- service worker ---
  await page.evaluate(() => navigator.serviceWorker.ready)
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload()
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service worker คุมหน้าแอป')

  // --- ธีมที่เลือกเองคงอยู่หลังรีโหลด (ไม่กะพริบ: ใส่ class ก่อนแอปเริ่ม) ---
  await page.getByRole('button', { name: new RegExp(`^${escape(th['theme.button'].split(':')[0])}|^Theme`) }).click()
  const picked = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  await page.reload()
  const atFirstPaint = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  check(picked === true && atFirstPaint === true, 'เลือกโหมดมืดแล้วรีโหลด: ยังเป็นโหมดมืด')

  // --- ออฟไลน์ ---
  await context.setOffline(true)
  const failed = []
  page.on('requestfailed', (r) => failed.push(r.url()))
  await page.reload()
  await page.locator('nav').waitFor({ timeout: 10000 })
  check(true, 'ปิดเน็ตแล้วรีโหลด: แอปเปิดได้')
  for (let i = 0; i < 4; i++) await page.locator('nav button').nth(i).click()
  await page.waitForTimeout(800)
  const insightsOk = await page.locator('main h2, main h3').count()
  check(insightsOk > 0, 'ปิดเน็ต: เปิดแท็บเดิมครบ (รวมก้อนกราฟที่โหลดทีหลัง)')
  await page.locator('nav button').nth(4).click()
  await page.getByRole('button', { name: bothGuide('seg.methods') }).click()
  await page.locator('main li button').first().click()
  check(await page.locator('main figure svg').count(), 'ปิดเน็ต: คู่มือเปิดได้พร้อมภาพเคลื่อนไหว')
  check(!failed.length, `ปิดเน็ต: ไม่มีไฟล์ที่โหลดไม่ได้${failed.length ? ` (${failed.join(', ')})` : ''}`)
  await context.close()
}

/** ข้อมูลตัวอย่างครอบคลุมทุกสถานะที่มีสี: เมล็ดสด/เก่า/ใกล้หมด, คะแนนต่าง ๆ, TDS ในและนอกเป้า, คำแนะนำ */
function sampleBackup() {
  const now = Date.now()
  const iso = (daysAgo) => new Date(now - daysAgo * 86400000).toISOString()
  const day = (daysAgo) => iso(daysAgo).slice(0, 10)
  const stamp = { createdAt: iso(30), updatedAt: iso(1) }
  const beans = [
    { id: 'b1', name: 'Ethiopia Guji', roaster: 'Roast Co', origin: 'Ethiopia', process: 'natural', roastLevel: 'light', roastDate: day(2), weightG: 250, remainingG: 200, priceTotal: 520, currency: 'THB', category: 'coffee', archived: false, ...stamp },
    { id: 'b2', name: 'Kenya AA', roaster: 'Roast Co', origin: 'Kenya', process: 'washed', roastLevel: 'mediumLight', roastDate: day(14), weightG: 250, remainingG: 25, priceTotal: 480, currency: 'THB', category: 'coffee', archived: false, ...stamp },
    { id: 'b3', name: 'Brazil Cerrado', roaster: 'Local', origin: 'Brazil', roastLevel: 'mediumDark', roastDate: day(60), weightG: 500, remainingG: 0, category: 'coffee', archived: false, ...stamp },
  ]
  const gear = [
    { id: 'g1', type: 'grinder', name: 'Comandante C40', brand: 'Comandante', model: 'C40 MK4 Nitro Blade', catalogId: 'comandante-c40-mk4', grindScale: { min: 0, max: 40, step: 1 }, ...stamp },
    { id: 'g2', type: 'brewer', name: 'Hario V60', ...stamp },
  ]
  const brew = (i, o) => ({
    id: `r${i}`, brewedAt: iso(i), method: 'v60', beanId: 'b2', grinderId: 'g1', brewerId: 'g2', doseG: 15, waterG: 240,
    grindSetting: 22, tempC: 94, totalTimeSec: 180, flavorTags: [], isBest: false, ...stamp, ...o,
  })
  const brews = [
    brew(1, { rating: 3, balance: -2, body: -1, tds: 1.2, yieldG: 205, flavorTags: ['citrus', 'tea'], notes: 'sour finish',
      advice: { kind: 'underExtracted', adjustment: { variable: 'grind', direction: 'finer', steps: 1, from: 22, to: 21 }, alternatives: [{ variable: 'temp', deltaC: 2, from: 94, to: 96 }], notes: [] } }),
    brew(2, { rating: 5, balance: 0, body: 0, tds: 1.35, yieldG: 205, isBest: true, flavorTags: ['berry'], advice: { kind: 'best', alternatives: [], notes: [] } }),
    brew(3, { method: 'espresso', beanId: 'b1', doseG: 18, waterG: 36, yieldG: 36, tds: 9.5, totalTimeSec: 18, rating: 2, balance: 2, sourAndBitter: true }),
    brew(4, { method: 'espresso', beanId: 'b1', doseG: 18, waterG: 36, totalTimeSec: 29 }),
    brew(5, { rating: 4, tds: 1.6, yieldG: 200 }),
    brew(8, { method: 'chemex', beanId: 'b3', doseG: 30, waterG: 480, rating: 4, tds: 1.1, yieldG: 420 }),
  ]
  const drinkSettings = { sizeMl: 360, strength: 0, ice: 0, sweet: 0, shots: 1, shotDoseG: 18, shotYieldG: 36, chilled: true, style: 'big', iced: false }
  const drinks = [
    { id: 'd1', madeAt: iso(1), drink: 'icedLatte', beanId: 'b1', settings: drinkSettings, amounts: { coffee: 18, shot: 36, ice: 120, milk: 130 },
      taste: 'weak', baseTaste: 'fine', advice: { part: 'milk', kind: 'lessMilk' }, next: { ...drinkSettings, strength: 1 }, ...stamp },
    { id: 'd2', madeAt: iso(4), drink: 'icedAmericano', beanId: 'b1', brewId: 'r4', rating: 4, settings: drinkSettings, amounts: { coffee: 18, shot: 36, ice: 125, water: 90 },
      taste: 'good', advice: { part: 'none', kind: 'keep' }, ...stamp },
  ]
  return {
    app: 'brew-log',
    formatVersion: 3,
    exportedAt: iso(0),
    data: { beans, gear, recipes: [], brews, drinks, settings: { language: 'en', units: 'metric', theme: 'system', defaultMethod: 'v60' } },
  }
}
