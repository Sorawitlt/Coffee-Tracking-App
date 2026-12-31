import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../app/App'
import { addBean, addBrew, addGear, db } from '../../db'
import { toLocalDate } from '../../domain/calc'
import { getBuiltInRecipe } from '../../domain/recipes'
import { SESSION_KEY } from '../assistant/session'

const daysAgo = (n: number) => toLocalDate(new Date(Date.now() - n * 86_400_000))
const seedBean = (name: string, over: Partial<Parameters<typeof addBean>[0]> = {}) =>
  addBean({ name, roaster: 'R', origin: 'O', roastLevel: 'light', process: 'washed', roastDate: daysAgo(12), weightG: 250, category: 'coffee', ...over })
const seedKit = async () => {
  await addGear({ type: 'brewer', name: 'Flair 58 Plus 2', catalogId: 'flair-58-plus-2' })
  await addGear({ type: 'brewer', name: 'V60', catalogId: 'hario-v60-02-ceramic' })
  await addGear({ type: 'grinder', name: 'DF64', catalogId: 'df-grinders-df64-gen-2' })
}

const nav = () => screen.getByRole('navigation', { name: 'เมนูหลัก' })
const press = (name: string | RegExp) => userEvent.click(screen.getAllByRole('button', { name })[0])
async function openGuide() {
  render(<App />)
  await userEvent.click(within(nav()).getByRole('button', { name: /คู่มือ/ }))
  await screen.findByRole('heading', { name: 'คู่มือชงกาแฟ' }, { timeout: 5000 })
}
const pickCard = () => screen.getByRole('region', { name: /^แนะนำ:/ })

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

describe('เลือกให้', () => {
  it('ยังไม่มีข้อมูลเลย → เลือกจากระดับคั่ว บอกว่าเลือกจากทุกวิธี', async () => {
    await openGuide()
    expect(screen.getByLabelText('ระดับคั่ว')).toHaveValue('medium')
    expect(screen.getByText(/ยังไม่มีอุปกรณ์ในแอป/)).toBeInTheDocument()
    expect(pickCard()).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('ระดับคั่ว'), 'light')
    expect(pickCard()).toHaveAccessibleName('แนะนำ: V60')
  })

  it('ใช้ถุง อุปกรณ์ และเปลี่ยนคำแนะนำตามคำตอบ · เริ่มชงแล้วฟอร์มเติมสูตร ถุง และอุณหภูมิ', async () => {
    await seedBean('Yirgacheffe')
    await seedBean('Cerrado', { roastLevel: 'dark', process: 'natural', roastDate: daysAgo(20) })
    await seedKit()
    await openGuide()
    expect(pickCard()).toHaveAccessibleName('แนะนำ: V60')
    expect(within(pickCard()).getByText(/DF64: เบอร์ 50 ถึง 60/)).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('เมล็ด'), 'Cerrado')
    await press('เย็น')
    expect(pickCard()).toHaveAccessibleName('แนะนำ: Espresso')

    await userEvent.click(within(pickCard()).getByRole('button', { name: 'เริ่มชงสูตรนี้' }))
    expect(await screen.findByRole('heading', { name: 'เตรียมชง' })).toBeInTheDocument()
    expect(within(nav()).getByRole('button', { name: /ชง/, current: 'page' })).toBeInTheDocument()
    expect(screen.getByLabelText(/วิธีชง/)).toHaveValue('espresso')
    expect(within(screen.getByLabelText(/^เมล็ด/)).getByRole<HTMLOptionElement>('option', { selected: true })).toHaveTextContent('Cerrado')
    expect(getBuiltInRecipe(screen.getByLabelText<HTMLSelectElement>('สูตร / เทคนิค').value)?.method).toBe('espresso')
  })

  it('เคยชงสูตรนี้แล้ว → ฟอร์มใช้ค่าของผู้ใช้ ไม่ทับด้วยค่าเริ่มต้นของคู่มือ', async () => {
    const bean = await seedBean('Yirgacheffe')
    await seedKit()
    await addBrew({ brewedAt: new Date().toISOString(), method: 'v60', beanId: bean.id, recipeId: 'v60-pulse', doseG: 17, waterG: 272, tempC: 91, rating: 5, flavorTags: [], isBest: false })
    await openGuide()
    expect(within(pickCard()).getByText(/คุณเคยให้ 5 ดาว/)).toBeInTheDocument()
    await userEvent.click(within(pickCard()).getByRole('button', { name: 'เริ่มชงสูตรนี้' }))
    expect(await screen.findByRole('textbox', { name: /^กาแฟ \(g\)/ })).toHaveValue('17')
    expect(screen.getByRole('textbox', { name: /^อุณหภูมิ/ })).toHaveValue('91')
  })

  it('มีการชงค้างอยู่ → ไม่ทับ และบอกให้จบก่อน', async () => {
    await seedBean('Yirgacheffe')
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: '▶ เริ่มชง' }))
    await screen.findByRole('button', { name: '▶ เริ่มจับเวลา' })
    const before = localStorage.getItem(SESSION_KEY)
    await userEvent.click(within(nav()).getByRole('button', { name: /คู่มือ/ }))
    await screen.findByRole('heading', { name: 'คู่มือชงกาแฟ' })
    await press('เริ่มชงสูตรนี้')
    expect(await screen.findByText(/ยังมีการชงค้างอยู่/)).toBeInTheDocument()
    expect(localStorage.getItem(SESSION_KEY)).toBe(before)
  })

  it('จากฟอร์มเตรียมชง "ให้แอปช่วยเลือก" → เปิดคู่มือพร้อมถุงที่เลือกอยู่', async () => {
    await seedBean('Newest', { roastDate: daysAgo(1) })
    const older = await seedBean('Older', { roastDate: daysAgo(30) })
    render(<App />)
    await userEvent.selectOptions(await screen.findByLabelText(/^เมล็ด/), older.id)
    await press(/ให้แอปช่วยเลือก/)
    expect(await screen.findByLabelText('เมล็ด', {}, { timeout: 5000 })).toHaveValue(older.id)
  })
})

describe('วิธีชงและอุปกรณ์', () => {
  it('เปิดอ่านวิธี เลื่อนภาพทีละขั้น เห็นวิดีโอและที่มา แล้วกลับ', async () => {
    await openGuide()
    await press('วิธีชง')
    await press(/French Press/)
    expect(screen.getByRole('heading', { name: 'French Press', level: 2 })).toHaveFocus()
    expect(screen.getByText('ขั้น 1 จาก 4')).toBeInTheDocument()
    await press('ขั้นถัดไป')
    expect(screen.getByText('ขั้น 2 จาก 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เล่น' })).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: /เปิดแท็บใหม่/ })) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
    await press('← วิธีชงทั้งหมด')
    expect(screen.getByRole('region', { name: 'เทียบทุกวิธี' })).toBeInTheDocument()
  })

  it('ตั้ง "ลดการเคลื่อนไหว" → ภาพไม่เล่นเอง', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
    try {
      await openGuide()
      await press('วิธีชง')
      await press(/V60/)
      expect(screen.getByRole('button', { name: 'เล่น' })).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('อุปกรณ์: แสดงของที่มี ตารางเบอร์บด และคำแนะนำซื้อพร้อมวันที่ของราคา', async () => {
    await seedKit()
    await openGuide()
    await press('อุปกรณ์')
    expect(screen.getByText(/ทำได้ 3 วิธี: Espresso, V60, Cold Brew/)).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Espresso 5–12 12–20 20–30/ })).toBeInTheDocument()
    expect(screen.getAllByText(/ราคาที่เห็นเมื่อ/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/กระดาษกรองก้นแบน/)).not.toBeInTheDocument()
  })
})
