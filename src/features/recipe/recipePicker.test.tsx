import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import backupFixture from '../../test/fixtures/backup-before-recipes.json'
import { addBean, addBrew, addGear, db } from '../../db'
import AssistantPage from '../assistant/AssistantPage'
import LogPage from '../brew/LogPage'

/** เลือกสูตร → เติมค่า → ชง → บันทึก → คำแนะนำตามสูตร (ใช้ฐานข้อมูลจำลองจริง ไม่ mock) */

const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString()

const seedBean = (name = 'Ethiopia Guji') =>
  addBean({ name, roaster: 'R', origin: 'Ethiopia', roastLevel: 'light', roastDate: '2026-11-01', weightG: 250, category: 'coffee' })

const picker = () => screen.findByLabelText('สูตร / เทคนิค')
const field = (label: RegExp) => screen.getByLabelText(label)

async function openLog() {
  const user = userEvent.setup()
  render(<LogPage onGoToBeans={vi.fn()} />)
  await user.click(await screen.findByRole('button', { name: '+ บันทึกการชง' }))
  return user
}

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

describe('เลือกสูตรในฟอร์ม', () => {
  it('Espresso มีให้เลือก 9 แบบ เลือกแล้วเติมค่าของสูตร และคงเครื่องบดไว้', async () => {
    const bean = await seedBean()
    const grinder = await addGear({ type: 'grinder', name: 'DF64', grindScale: { min: 0, max: 90, step: 1 } })
    await addBrew({ brewedAt: hoursAgo(5), method: 'espresso', beanId: bean.id, grinderId: grinder.id, grindSetting: 12, doseG: 19, waterG: 40, tempC: 94 })
    const user = await openLog()

    const select = await picker()
    expect(within(select).getAllByRole('option')).toHaveLength(9)
    expect(select).toHaveValue('default-espresso')
    expect(field(/^กาแฟ \(g\)/)).toHaveValue('19')

    await user.selectOptions(select, 'espresso-turbo')
    expect(field(/^กาแฟ \(g\)/)).toHaveValue('15')
    expect(field(/^น้ำ \(g\)/)).toHaveValue('40')
    expect(field(/^เบอร์บด/)).toHaveValue('')
    expect(screen.getByLabelText('เครื่องบด')).toHaveValue(grinder.id)
    expect(screen.getByText('สูตรนี้ใช้ 92 °C')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /กราฟแรงดัน: 0:00 6 บาร์/ })).toBeInTheDocument()

    // กลับไปสูตรเดิม → ได้ค่าที่เคยชงคืน
    await user.selectOptions(await picker(), 'default-espresso')
    expect(field(/^กาแฟ \(g\)/)).toHaveValue('19')
    expect(field(/^เบอร์บด/)).toHaveValue('12')
  })

  it('แสดงที่มาเป็นลิงก์ และบอกจุดที่ต้นทางไม่ได้ยืนยัน', async () => {
    await seedBean()
    const user = await openLog()
    await user.selectOptions(await screen.findByLabelText(/วิธีชง/), 'v60')
    await user.selectOptions(await picker(), 'v60-single-pour')
    expect(screen.getByRole('link', { name: /Scott Rao: \(old\) V60 method/ })).toHaveAttribute('href', expect.stringMatching(/^https:/))
    expect(screen.getByText(/ไม่ได้บอกอุณหภูมิ/)).toBeInTheDocument()
  })

  it('เลือกสูตรแล้วเปลี่ยนเมล็ด → สูตรยังอยู่; เปลี่ยนวิธีชง → สูตรตั้งต้นของวิธีใหม่', async () => {
    const a = await seedBean('A')
    const b = await seedBean('B')
    await addBrew({ brewedAt: hoursAgo(2), method: 'espresso', beanId: b.id, doseG: 18, waterG: 36 })
    await addBrew({ brewedAt: hoursAgo(1), method: 'espresso', beanId: a.id, doseG: 18, waterG: 36 })
    const user = await openLog()
    await user.selectOptions(await picker(), 'espresso-lever')
    await user.selectOptions(screen.getByLabelText(/^เมล็ด/), b.id)
    expect(await picker()).toHaveValue('espresso-lever')
    await user.selectOptions(screen.getByLabelText(/วิธีชง/), 'flatBottom')
    expect(await picker()).toHaveValue('default-flatBottom')
  })

  it('สูตรเย็น: มีช่องน้ำแข็ง อัตราส่วนนับน้ำแข็ง และบันทึกลงฐานข้อมูล', async () => {
    await seedBean()
    const user = await openLog()
    await user.selectOptions(await screen.findByLabelText(/วิธีชง/), 'v60')
    expect(screen.queryByLabelText(/^น้ำแข็ง/)).not.toBeInTheDocument()
    await user.selectOptions(await picker(), 'v60-iced')
    expect(field(/^น้ำแข็ง/)).toHaveValue('100')
    expect(screen.getByText(/1:15\.6/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    await waitFor(async () => expect(await db.brews.count()).toBe(1))
    expect((await db.brews.toArray())[0]).toMatchObject({ recipeId: 'v60-iced', waterG: 150, iceG: 100 })
    // การ์ดบอกชื่อสูตร
    expect(await screen.findByText('ดริปเย็น (James Hoffmann)')).toBeInTheDocument()
  })
})

describe('คำแนะนำหลังชงตามสูตร', () => {
  const saveShot = async (recipeId: string, sec: string) => {
    const bean = await seedBean()
    const grinder = await addGear({ type: 'grinder', name: 'DF64', grindScale: { min: 0, max: 90, step: 1 } })
    await addBrew({ brewedAt: hoursAgo(2), method: 'espresso', beanId: bean.id, grinderId: grinder.id, grindSetting: 20, recipeId, doseG: 18, waterG: 36 })
    const user = await openLog()
    await user.type(await screen.findByLabelText(/^เวลาชง/), sec)
    await user.click(screen.getByRole('button', { name: '5 ดาว' }))
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    return screen.findByRole('region', { name: 'คำแนะนำสำหรับครั้งหน้า' })
  }

  it('Turbo 15 วินาที → ไม่ฟ้องว่าไหลเร็ว', async () => {
    const advice = await saveShot('espresso-turbo', '15')
    expect(within(advice).queryByText(/ไหลเร็ว/)).not.toBeInTheDocument()
    expect(within(advice).getByText(/อร่อยแล้ว/)).toBeInTheDocument()
  })

  it('Blooming 40 วินาที → บอกว่าเร็วไปสำหรับสูตรนี้ ด้วยเกณฑ์ของสูตร', async () => {
    const advice = await saveShot('espresso-blooming', '40')
    expect(within(advice).getByText(/ไหลเร็วเกินไปสำหรับสูตรนี้ \(น้อยกว่า 55 วินาที\)/)).toBeInTheDocument()
    expect(within(advice).getByText('บดละเอียดขึ้น 1 ขั้น (เบอร์ 20 → 19)')).toBeInTheDocument()
  })
})

describe('ข้อมูลเก่าในหน้าจอใหม่', () => {
  beforeEach(async () => {
    await db.beans.bulkAdd(backupFixture.data.beans as never[])
    await db.gear.bulkAdd(backupFixture.data.gear as never[])
    await db.recipes.bulkAdd(backupFixture.data.recipes as never[])
    await db.brews.bulkAdd(backupFixture.data.brews as never[])
  })

  it('สูตรของผู้ใช้เลือกได้ แยกกลุ่ม และชื่อขึ้นบนการ์ด', async () => {
    const user = userEvent.setup()
    render(<LogPage onGoToBeans={vi.fn()} />)
    expect(await screen.findByText('ช็อตยาวของฉัน')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: '+ บันทึกการชง' }))
    const own = within(await picker()).getByRole('group', { name: 'สูตรของฉัน' })
    expect(within(own).getByRole('option', { name: 'ช็อตยาวของฉัน' })).toBeInTheDocument()
  })

  it('แก้ไขบันทึกเก่าที่ไม่ได้ผูกสูตร → บันทึกแล้วข้อมูลเดิมไม่เปลี่ยน', async () => {
    const user = userEvent.setup()
    render(<LogPage onGoToBeans={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: /^แก้ไขบันทึก V60/ }))
    expect(await picker()).toHaveValue('default-v60')
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    const old = backupFixture.data.brews[1]
    await waitFor(async () => expect((await db.brews.get(old.id))?.updatedAt).not.toBe(old.updatedAt))
    const { updatedAt: _u, advice: _a, ...now } = (await db.brews.get(old.id))!
    const { updatedAt: _u2, ...before } = old
    expect(now).toEqual(before)
  })

  it('คำแนะนำเก่าที่ไม่มีเกณฑ์เก็บไว้ ยังอ่านเป็น 20 วินาทีเหมือนเดิม', async () => {
    const { describeAdvice } = await import('../brew/adviceText')
    const { getBrew } = await import('../../db')
    const brew = (await getBrew(backupFixture.data.brews[0].id))!
    expect(describeAdvice(brew.advice!, 'espresso').diagnosis).toMatch(/น้อยกว่า 20 วินาที/)
  })
})

describe('ผู้ช่วยชงกับสูตรแรงดัน', () => {
  it('เลือกแบบคันโยก → หน้าจับเวลาแสดงชื่อสูตร แรงดันแต่ละขั้น และกราฟ', async () => {
    await seedBean()
    const user = userEvent.setup()
    render(<AssistantPage onGoToBeans={vi.fn()} />)
    await user.selectOptions(await screen.findByLabelText(/วิธีชง/), 'espresso')
    await user.selectOptions(await picker(), 'espresso-lever')
    await user.click(screen.getByRole('button', { name: '▶ เริ่มชง' }))
    expect(await screen.findByText('แบบเครื่องคันโยก (Lever)')).toBeInTheDocument()
    expect(screen.getByText(/ขั้นแรก: พรีอินฟิวส์ 3 บาร์/)).toBeInTheDocument()
    expect(screen.getByText('เป้าหมาย 0:30–0:50')).toBeInTheDocument()
    const steps = screen.getByRole('list', { name: 'ขั้นตอนทั้งหมด' })
    expect(within(steps).getByText('9 → 6.8 บาร์ · ช็อตถึง 36 g')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /กราฟแรงดัน/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '▶ เริ่มจับเวลา' }))
    expect(within(screen.getByRole('group', { name: 'ขั้นตอนปัจจุบัน' })).getByText('3 บาร์')).toBeInTheDocument()
  })

  it('Allongé 1:5 มีปุ่มอัตราส่วนของตัวเอง และสูตรเย็นแบ่งน้ำแข็งตามส่วนเมื่อเปลี่ยนอัตราส่วน', async () => {
    await seedBean()
    const user = userEvent.setup()
    render(<AssistantPage onGoToBeans={vi.fn()} />)
    await user.selectOptions(await screen.findByLabelText(/วิธีชง/), 'espresso')
    await user.selectOptions(await picker(), 'espresso-allonge')
    expect(screen.getByRole('button', { name: '1:5' })).toHaveAttribute('aria-pressed', 'true')

    await user.selectOptions(screen.getByLabelText(/วิธีชง/), 'v60')
    await user.selectOptions(await picker(), 'v60-iced')
    await user.click(screen.getByRole('button', { name: '1:15' }))
    // 16 × 15 = 240 → น้ำแข็ง 40% = 96, น้ำร้อน 144
    expect(field(/^น้ำ \(g\)/)).toHaveValue('144')
    expect(field(/^น้ำแข็ง/)).toHaveValue('96')
  })
})
