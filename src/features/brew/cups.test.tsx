import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../app/App'
import { addBean, addBrew, addDrink, db } from '../../db'
import { toLocalDate } from '../../domain/calc'
import { defaultSettings, getDrink, planDrink } from '../../domain/drinks'

const spec = getDrink('icedLatte')
const settings = defaultSettings(spec)
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
const seedBean = () => addBean({ name: 'Guji', roaster: 'R', origin: 'O', roastLevel: 'medium', roastDate: toLocalDate(new Date(Date.now() - 12 * 86_400_000)), weightG: 250, category: 'coffee' })
const seedShot = (beanId: string, over: Partial<Parameters<typeof addBrew>[0]> = {}) =>
  addBrew({ brewedAt: ago(60), method: 'espresso', beanId, grindSetting: 12, doseG: 18, waterG: 36, totalTimeSec: 28, ...over })
const seedDrink = (over: Partial<Parameters<typeof addDrink>[0]> = {}) =>
  addDrink({ madeAt: ago(50), drink: 'icedLatte', settings, amounts: planDrink(spec, settings).amounts, ...over })
const nav = () => screen.getByRole('navigation', { name: 'เมนูหลัก' })
const press = async (name: string | RegExp) => userEvent.click((await screen.findAllByRole('button', { name }, { timeout: 5000 }))[0])
const openLog = async () => {
  render(<App />)
  await userEvent.click(within(nav()).getByRole('button', { name: /บันทึก/ }))
  await screen.findByRole('button', { name: '+ บันทึกการชง' })
}

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

it('บันทึกเก่า: แก้วเย็นเห็นในแท็บบันทึก เปิดแล้วมีคำแนะนำ แก้ได้ และไม่มีการเตือนย้อนหลัง', async () => {
  const bean = await seedBean()
  await seedShot(bean.id)
  const old = await seedDrink({ beanId: bean.id, taste: 'weak', baseTaste: 'fine', advice: { part: 'milk', kind: 'lessMilk' }, next: { ...settings, strength: 1 } })
  await openLog()
  expect(screen.queryByText(/ยังไม่ได้ให้คะแนน/)).not.toBeInTheDocument()
  expect(await screen.findByText(/^ครั้งหน้า: ลดนม/)).toBeInTheDocument()
  await press(/^เปิดแก้ว ลาเต้เย็น/)
  expect(await screen.findByText('แก้ตรงนี้ก่อน: นม', {}, { timeout: 5000 })).toBeInTheDocument()
  await press('4 ดาว')
  // ผูกกับช็อตที่ชงใกล้กันย้อนหลังได้
  await userEvent.selectOptions(screen.getByLabelText('ช็อตที่ใช้'), (await db.brews.toArray())[0].id)
  await press('บันทึกที่แก้')
  expect(await screen.findByText('✓ บันทึกแก้วนี้แล้ว')).toBeInTheDocument()
  const saved = (await db.drinks.get(old.id))!
  expect(saved).toMatchObject({ rating: 4, taste: 'weak', brewId: expect.any(String), createdAt: old.createdAt, advice: { kind: 'lessMilk' } })
  // กลายเป็นรายการเดียว
  await waitFor(() => expect(screen.queryByText(/Espresso · Guji/)).not.toBeInTheDocument())
})

it('ช็อตที่เคยบอกรสไว้แล้ว: ไม่ถามซ้ำ และแนะนำให้แก้ที่ช็อต', async () => {
  const bean = await seedBean()
  const shot = await seedShot(bean.id, { rating: 2, balance: 1 })
  await seedDrink({ beanId: bean.id, brewId: shot.id, needsRating: true })
  await openLog()
  await press('ให้คะแนนแก้วนี้')
  expect(await screen.findByText(/ตอนชิมเปล่า ๆ คุณให้ไว้: ขม/, {}, { timeout: 5000 })).toBeInTheDocument()
  await press('ขมหรือฝาด')
  expect(screen.queryByText('แล้วกาแฟเปล่า ๆ ก่อนผสมล่ะ')).not.toBeInTheDocument()
  expect(screen.getByText('แก้ตรงนี้ก่อน: ตัวกาแฟ')).toBeInTheDocument()
  expect(screen.getByText('บดหยาบขึ้น 1 ขั้น (เบอร์ 12 → 13)')).toBeInTheDocument()
  expect(screen.getByText('ส่วนผสม').nextElementSibling).toHaveTextContent('ใช้ค่าเดิมไปก่อน')
})

it('เปิดบันทึกการชงเดิม: คำแนะนำกลับมาแสดง และเปลี่ยนตามทันทีที่แก้รส', async () => {
  const bean = await seedBean()
  await seedShot(bean.id, { rating: 3, balance: -1, advice: { kind: 'underExtracted', adjustment: { variable: 'grind', direction: 'finer', steps: 1, from: 12, to: 11 }, alternatives: [], notes: [] } })
  await openLog()
  await press(/^แก้ไขบันทึก/)
  const form = await screen.findByRole('form', { name: 'แก้ไขบันทึกการชง' })
  expect(within(form).getByText('บดละเอียดขึ้น 1 ขั้น (เบอร์ 12 → 11)')).toBeInTheDocument()
  await press('ขม')
  expect(within(form).getByText('บดหยาบขึ้น 1 ขั้น (เบอร์ 12 → 13)')).toBeInTheDocument()
})

it('เตือนบนหน้าชง → ให้คะแนนแก้วนั้นได้เลย หรือข้ามแล้วไม่เตือนอีก', async () => {
  const bean = await seedBean()
  await seedShot(bean.id, { needsRating: true })
  await seedDrink({ drink: 'usucha', settings: defaultSettings(getDrink('usucha')), amounts: { matcha: 2, hotWater: 60 }, madeAt: ago(5), needsRating: true })
  render(<App />)
  const prompt = await screen.findByRole('region', { name: 'แก้วที่ยังไม่ได้ให้คะแนน' })
  expect(within(prompt).getByText(/มัทฉะใส.*ยังไม่ได้ให้คะแนนเลย/)).toBeInTheDocument()
  expect(within(nav()).getByText(/ยังไม่ได้ให้คะแนน 2 แก้ว/)).toBeInTheDocument()
  await userEvent.click(within(prompt).getByRole('button', { name: 'ข้าม ไม่ให้คะแนนแก้วนี้' }))
  expect(await screen.findByText(/Espresso ยังไม่ได้ให้คะแนนเลย/)).toBeInTheDocument()
  await press('ให้คะแนนแก้วนี้')
  await press('5 ดาว')
  await press('บันทึก')
  await press('เสร็จสิ้น')
  expect(await screen.findByText('✓ บันทึกแก้วนี้แล้ว')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('region', { name: 'แก้วที่ยังไม่ได้ให้คะแนน' })).not.toBeInTheDocument())
})

it('ช็อตที่ค้างให้คะแนน เอาไปทำเมนูทีหลังได้จากหน้าให้คะแนน', async () => {
  const bean = await seedBean()
  await seedShot(bean.id, { needsRating: true })
  await openLog()
  await press('ให้คะแนนแก้วนี้')
  await press('อเมริกาโน่เย็น')
  expect(await screen.findByRole('heading', { name: 'อเมริกาโน่เย็น', level: 2 }, { timeout: 5000 })).toBeInTheDocument()
  await press('แก้ค่าช็อต')
  const dose = await screen.findByLabelText(/^กาแฟ \(g\)/)
  await userEvent.clear(dose)
  await userEvent.type(dose, '17')
  await press('บันทึก')
  await waitFor(async () => expect((await db.brews.toArray())[0].doseG).toBe(17))
  expect((await db.beans.toArray())[0].remainingG).toBe(233)
  expect(await screen.findByText(/จากกาแฟ 17/)).toBeInTheDocument()
})
