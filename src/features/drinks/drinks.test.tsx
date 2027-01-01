import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../app/App'
import { addBean, addBrew, addGear, db, listDrinks } from '../../db'
import { toLocalDate } from '../../domain/calc'
import th from './text/th.json'

const daysAgo = (n: number) => toLocalDate(new Date(Date.now() - n * 86_400_000))
const seedBean = (name: string) =>
  addBean({ name, roaster: 'R', origin: 'O', roastLevel: 'medium', process: 'washed', roastDate: daysAgo(12), weightG: 250, category: 'coffee' })

const nav = () => screen.getByRole('navigation', { name: 'เมนูหลัก' })
const press = (name: string | RegExp) => userEvent.click(screen.getAllByRole('button', { name })[0])
const opt = (group: string | RegExp, name: string) => within(screen.getByRole('group', { name: group })).getByRole('button', { name })
/** น้ำหนักของส่วนผสมในการ์ด "ใส่เท่านี้" */
const amount = (label: string) => {
  const dt = screen.getAllByText((_, el) => el?.tagName === 'DT' && el.firstChild?.textContent === label)[0]
  return parseFloat(dt.nextElementSibling!.textContent!)
}

async function openMenu() {
  render(<App />)
  await userEvent.click(within(nav()).getByRole('button', { name: /คู่มือ/ }))
  await screen.findByRole('heading', { name: 'คู่มือชงกาแฟ' }, { timeout: 5000 })
  await press(th.title)
}
async function openDrink(name: string) {
  await userEvent.click(await screen.findByRole('button', { name: (label) => label.startsWith(name) }))
  await screen.findByRole('heading', { name, level: 2 })
}

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

it('เมนูมีครบ 4 กลุ่ม เปิดแล้วกลับได้', async () => {
  await openMenu()
  for (const f of ['family.iced', 'family.milk', 'family.matcha', 'family.tea'] as const) expect(screen.getByRole('region', { name: th[f] })).toBeInTheDocument()
  await openDrink(th['d.usucha.name'])
  expect(amount(th['p.matcha'])).toBe(2)
  await press(th.back)
  expect(screen.getByRole('region', { name: th['family.tea'] })).toBeInTheDocument()
})

it('ปรับแก้ว ความเข้ม น้ำแข็ง แล้วทุกปริมาณคำนวณใหม่พร้อมกัน', async () => {
  await openMenu()
  await openDrink(th['d.icedAmericano.name'])
  const before = [amount(th['p.shot']), amount(th['p.water']), amount(th['p.ice'])]
  await userEvent.click(opt(th['c.size'], '650'))
  expect(amount(th['p.shot'])).toBe(before[0] * 2)
  expect(amount(th['p.water'])).toBeGreaterThan(before[1])
  expect(amount(th['p.ice'])).toBeGreaterThan(before[2])
  const water = amount(th['p.water'])
  await userEvent.click(opt(th['c.strength'], th['strength.2']))
  expect(amount(th['p.water'])).toBeLessThan(water)
  await userEvent.click(opt(th['c.water'], th['water.room']))
  expect(screen.getByText(th['p.waterRoom'])).toBeInTheDocument()
})

it('ชิมแล้วบอกส่วนที่ควรแก้ก่อน บันทึก แล้วเปิดใหม่ได้ค่าที่ปรับแล้วของถุงนั้น', async () => {
  const guji = await seedBean('Guji')
  await openMenu()
  await openDrink(th['d.icedAmericano.name'])
  expect(screen.getByLabelText(th['c.bean'])).toHaveValue(guji.id)
  const water = amount(th['p.water'])

  await press(th['t.weak'])
  const base = screen.getByRole('group', { name: th['b.title'] })
  expect(screen.getByText(th['b.next'])).toBeInTheDocument()
  await userEvent.click(within(base).getByRole('button', { name: th['b.same.weak'] }))
  expect(screen.getByText(th['a.shorterShot.do'])).toBeInTheDocument()
  await userEvent.click(within(base).getByRole('button', { name: th['b.fine'] }))
  expect(screen.getByText(th['a.lessWater.do'])).toBeInTheDocument()

  await press(th['v.saveNext'])
  await screen.findByText(th['v.saved'])
  expect(amount(th['p.water'])).toBeLessThan(water)
  const adjusted = amount(th['p.water'])
  const [log] = await listDrinks()
  expect(log).toMatchObject({ drink: 'icedAmericano', beanId: guji.id, taste: 'weak', baseTaste: 'fine', advice: { part: 'water', kind: 'lessWater' }, amounts: { water } })

  await press(th.back)
  await openDrink(th['d.icedAmericano.name'])
  expect(amount(th['p.water'])).toBe(adjusted)
  expect(screen.getByText(new RegExp(th['from.adjusted'].split(':')[0]))).toBeInTheDocument()
  // ไม่ระบุถุง = ยังไม่มีประวัติ → กลับไปค่าของเมนู
  await userEvent.selectOptions(screen.getByLabelText(th['c.bean']), '')
  expect(amount(th['p.water'])).toBe(water)
})

it('หยิบทางเลือกสำรองมาใช้แทนได้ และลบแก้วที่บันทึกได้หลังยืนยัน', async () => {
  await openMenu()
  await openDrink(th['d.icedLatte.name'])
  await press(th['t.weakMilk'])
  await press(`${th['a.useAlt']}: ${th['a.moreShot.do']}`)
  await press(th['v.saveNext'])
  await screen.findByText(th['v.saved'])
  expect((await listDrinks())[0]).toMatchObject({ advice: { kind: 'moreShot' }, next: { shots: 2 } })

  // เปิดแก้วนั้นในแท็บบันทึก แล้วลบได้หลังยืนยัน
  // รายการแก้วที่ผ่านมาอ่านสดจากฐานข้อมูล มาหลังข้อความ "บันทึกแล้ว" เล็กน้อย
  await screen.findByRole('button', { name: /^เปิดดูแก้ว/ })
  await press(/^เปิดดูแก้ว/)
  await screen.findByRole('button', { name: th['h.deleteCup'] })
  await press(th['h.deleteCup'])
  await press(th['h.no'])
  expect(await db.drinks.count()).toBe(1)
  await press(th['h.deleteCup'])
  await press(th['h.yes'])
  await waitFor(async () => expect(await db.drinks.count()).toBe(0))
})

it('ใช้ช็อตล่าสุดของถุง และส่งไปแท็บชงพร้อมค่าเดิม', async () => {
  const bean = await seedBean('Guji')
  const grinder = await addGear({ type: 'grinder', name: 'DF64' })
  await addBrew({ brewedAt: new Date().toISOString(), method: 'espresso', beanId: bean.id, grinderId: grinder.id, grindSetting: 12, doseG: 17, waterG: 38, yieldG: 38, flavorTags: [], isBest: false })
  await openMenu()
  await openDrink(th['d.icedLatte.name'])
  expect(amount(th['p.shot'])).toBe(38)
  await press(th['s.brewShot'])
  expect(await screen.findByRole('heading', { name: 'เตรียมชง' })).toBeInTheDocument()
  expect(screen.getByLabelText(/วิธีชง/)).toHaveValue('espresso')
  expect(screen.getByRole('textbox', { name: /^กาแฟ \(g\)/ })).toHaveValue('17')
})

it('ชาใส่น้ำแข็งแล้วใบชาเพิ่ม · กาเล็กบอกเวลาแต่ละน้ำ', async () => {
  await openMenu()
  await openDrink(th['d.oolong.name'])
  const leaf = amount(th['p.leaf'])
  await userEvent.click(opt(th['c.serveAs'], th['serve.iced']))
  expect(amount(th['p.leaf'])).toBeGreaterThan(leaf)
  expect(amount(th['p.ice'])).toBeGreaterThan(0)
  await userEvent.click(opt(th['c.serveAs'], th['serve.hot']))
  await userEvent.click(opt(th['c.style'], th['style.small']))
  expect(screen.getAllByText(/10, 15, 20, 30, 45, 60/).length).toBeGreaterThan(0)
})

it('กำหนดกรัมเองจนล้นแก้วแล้วเตือน และกลับไปให้แอปคำนวณได้', async () => {
  await openMenu()
  await openDrink(th['d.icedLatte.name'])
  const milk = amount(th['p.milk'])
  await userEvent.click(screen.getByText(th['c.manual']))
  const field = screen.getByRole('textbox', { name: /^นมสด \(g\)/ })
  await userEvent.clear(field)
  await userEvent.type(field, '400')
  expect(amount(th['p.milk'])).toBe(400)
  expect(screen.getByText(th['f.overflow'])).toBeInTheDocument()
  await press(th['c.auto'])
  expect(amount(th['p.milk'])).toBe(milk)
})

it('หน้าเตรียมชงมีทางลัดไปเมนู', async () => {
  await seedBean('Guji')
  render(<App />)
  await screen.findByRole('heading', { name: 'เตรียมชง' })
  const { default: main } = await import('../../i18n/th.json')
  await userEvent.click(await screen.findByRole('button', { name: main['brew.form.askMenu'] }))
  expect(await screen.findByRole('region', { name: th['family.iced'] }, { timeout: 5000 })).toBeInTheDocument()
})
