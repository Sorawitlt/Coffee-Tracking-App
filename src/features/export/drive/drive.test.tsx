import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../../app/App'
import { addBean, addBrew, addDrink, createBackup, db, ensureDefaults, getSettings, listDrinks, updateBean } from '../../../db'
import { parseBackup, type BackupFile } from '../../../domain/backup'
import { driveProperties } from '../../../domain/driveBackup'
import { defaultSettings, getDrink, planDrink } from '../../../domain/drinks'
import DataPage from '../DataPage'
import { DRIVE_STATE_KEY, readDeviceState, writeDeviceState } from './deviceState'
import { backupToDrive, getDriveView, noteDataReplaced, resetDriveForTest } from './driveStore'
import { FakeGoogle } from './fakeGoogle'
import { AUTO_DELAY_MS } from './useDrive'

let google: FakeGoogle

beforeEach(async () => {
  await db.open()
  await Promise.all(db.tables.map((t) => t.clear()))
  await ensureDefaults()
  localStorage.clear()
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test.apps.googleusercontent.com')
  google = new FakeGoogle()
  google.install()
  resetDriveForTest()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const newBean = (name: string) =>
  addBean({ name, roaster: 'R', origin: 'O', roastLevel: 'light', roastDate: '2026-12-01', weightG: 250, category: 'coffee' })
async function seed(name = 'Guji') {
  const bean = await newBean(name)
  await addBrew({ brewedAt: '2026-12-30T01:00:00.000Z', method: 'v60', beanId: bean.id, doseG: 15, waterG: 240, notes: 'หอมดอกไม้' })
  return bean
}
const newDrink = (madeAt = '2026-12-31T08:00:00.000Z') => {
  const settings = defaultSettings(getDrink('icedLatte'))
  return addDrink({
    madeAt, drink: 'icedLatte', settings, amounts: planDrink(getDrink('icedLatte'), settings).amounts,
    taste: 'weak', baseTaste: 'fine', advice: { part: 'milk', kind: 'lessMilk' }, next: { ...settings, strength: 1 }, notes: 'นมกลบ',
  })
}
const names = async () => (await db.beans.toArray()).map((b) => b.name).sort()
const parse = (text: string) => {
  const r = parseBackup(text)
  if (!r.ok) throw new Error(r.error.code)
  return r.backup
}
const beanNames = (text: string) => parse(text).beans.map((b) => b.name).sort()

/** ไฟล์สำรองจาก "อีกเครื่อง" ใน Drive */
async function fromOtherDevice(name: string, exportedAt = '2026-12-31T05:00:00.000Z') {
  const mine = await createBackup()
  const other: BackupFile = JSON.parse(JSON.stringify({ ...mine, exportedAt }))
  const base = { id: `x-${name}`, name, roaster: 'R', origin: 'O', roastLevel: 'dark', roastDate: '2026-12-01', weightG: 100, remainingG: 100, category: 'coffee', archived: false, createdAt: exportedAt, updatedAt: exportedAt }
  Object.assign(other.data, { beans: [base], brews: [], gear: [], recipes: [] })
  return google.add(other, driveProperties(other, { id: 'other-device', label: 'iPhone' }))
}

const setup = () => {
  const user = userEvent.setup()
  render(<DataPage onClose={vi.fn()} />)
  const card = () => screen.getByRole('region', { name: 'Google Drive' })
  return {
    user, card,
    backup: () => user.click(within(card()).getByRole('button', { name: /สำรองขึ้น Drive/ })),
    openList: () => user.click(within(card()).getByRole('button', { name: 'นำข้อมูลกลับจาก Drive' })),
  }
}
const done = () => screen.findByText(/สำรองขึ้น Drive แล้ว/)

describe('ยังไม่ได้ตั้งค่า Google', () => {
  it('ไม่มีส่วน Drive ไม่โหลดอะไรจาก Google และปุ่มไฟล์เดิมยังอยู่', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    render(<DataPage onClose={vi.fn()} />)
    expect(await screen.findByRole('button', { name: /ดาวน์โหลดไฟล์สำรอง/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Google Drive' })).not.toBeInTheDocument()
    expect(document.querySelector('script[src*="google"]')).toBeNull()
  })
})

describe('สำรองขึ้น Drive', () => {
  it('แตะครั้งเดียว: เข้า Google → สร้างโฟลเดอร์และไฟล์ที่อ่านกลับได้ครบ → ถือว่าสำรองแล้ว', async () => {
    await seed()
    const { backup, card } = setup()
    await backup()
    await done()
    expect(google.files.map((f) => f.appProperties.kind).sort()).toEqual(['backup', 'folder'])
    expect(parse(google.backups[0].content).brews[0].notes).toBe('หอมดอกไม้')
    expect((await getSettings()).lastBackupAt).toBeDefined()
    expect(within(card()).getByText('me@example.com')).toBeInTheDocument()
    expect(await within(card()).findByTestId('drive-status')).toHaveTextContent('ข้อมูลล่าสุดอยู่ใน Drive แล้ว')
  })

  it('สิทธิ์เข้า Google ไม่ถูกเก็บลงเครื่อง (localStorage / IndexedDB / ไฟล์สำรอง)', async () => {
    await seed()
    const { backup } = setup()
    await backup()
    await done()
    expect(google.requests.at(-1)?.auth).toBe('Bearer token-1')
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify(await Promise.all(db.tables.map((t) => t.toArray()))) + google.backups[0].content
    expect(stored).not.toContain('token-1')
    // และทุกคำขอไปที่ Google เท่านั้น โดยสิทธิ์อยู่ใน header ไม่อยู่ใน URL
    for (const r of google.requests) {
      expect(r.url.origin).toBe('https://www.googleapis.com')
      expect(r.url.href).not.toContain('token-1')
    }
  })

  it('เครื่องว่าง → ไม่ส่งไฟล์ว่างขึ้นไปเป็นไฟล์ล่าสุด', async () => {
    const { backup } = setup()
    await backup()
    expect(await screen.findByRole('alert')).toHaveTextContent('ยังไม่มีข้อมูลให้สำรอง')
    expect(google.files).toHaveLength(0)
  })

  it('สำรองซ้ำวันเดียวกัน = ไฟล์เดิม · ข้อมูลลดลง = ไฟล์ใหม่ ไฟล์เดิมยังครบ', async () => {
    const bean = await seed()
    const { backup } = setup()
    await backup()
    await done()
    await act(() => updateBean(bean.id, { name: 'Guji 2' }))
    await backup()
    await waitFor(() => expect(beanNames(google.backups[0].content)).toEqual(['Guji 2']))
    expect(google.backups).toHaveLength(1)

    await act(() => db.brews.clear())
    await backup()
    await waitFor(() => expect(google.backups).toHaveLength(2))
    expect(google.backups.map((f) => parse(f.content).brews.length)).toEqual([1, 0])
  })

  it('ไฟล์ของวันนี้ถูกลบระหว่างทาง → สร้างไฟล์ใหม่ ไม่ล้มเหลว', async () => {
    await seed()
    await backupToDrive({ tap: true })
    google.fail = (method) => (method === 'PATCH' ? FakeGoogle.error(404, 'notFound') : undefined)
    await newBean('Kenya')
    await backupToDrive({ tap: true })
    expect(google.backups).toHaveLength(2)
    expect(getDriveView().error).toBeUndefined()
  })

  it('เก็บ 30 ไฟล์ต่อเครื่อง ไฟล์เก่าสุดลงถังขยะ ไม่แตะไฟล์ของเครื่องอื่น', async () => {
    await seed()
    const old = await createBackup()
    const me = { id: readDeviceState().deviceId, label: 'Linux' }
    writeDeviceState({})
    for (let d = 1; d <= 30; d++) {
      const f = { ...old, exportedAt: new Date(Date.UTC(2026, 9, d)).toISOString() }
      google.add(f, driveProperties(f, me))
    }
    const other = await fromOtherDevice('ของอีกเครื่อง', '2026-01-01T00:00:00.000Z')
    await backupToDrive({ tap: true })
    expect(google.files.filter((f) => f.trashed).map((f) => f.appProperties.exportedAt)).toEqual(['2026-10-01T00:00:00.000Z'])
    expect(other.trashed).toBe(false)
  })
})

describe('เมื่อมีปัญหา — ข้อมูลในเครื่องไม่เปลี่ยน และบอกว่าต้องทำอะไร', () => {
  it.each([
    ['blocked', /ไม่ให้เปิดหน้าต่าง/],
    ['closed', /ถูกปิดก่อนเสร็จ/],
    ['denied', /ยังไม่ได้อนุญาต/],
    ['noScope', /ติ๊กช่อง Google Drive/],
  ] as const)('เข้า Google: %s', async (how, message) => {
    await seed()
    google.signIn = how
    const { backup } = setup()
    await backup()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(google.requests).toHaveLength(0)
    expect((await getSettings()).lastBackupAt).toBeUndefined()

    google.signIn = 'ok'
    await backup()
    await done()
  })

  it.each([
    [new TypeError('Failed to fetch'), /ติดต่อ Google ไม่ได้/],
    [FakeGoogle.error(403, 'storageQuotaExceeded'), /พื้นที่ Google Drive เต็ม/],
    [FakeGoogle.error(403, 'accessNotConfigured'), /เปิด Google Drive API/],
    [FakeGoogle.error(403, 'domainPolicy'), /ผู้ดูแลองค์กร/],
    [FakeGoogle.error(403, 'userRateLimitExceeded'), /รอสักครู่/],
    [new Response('oops', { status: 503 }), /รอสักครู่/],
    [new Response('{}', { status: 401 }), /ต้องเข้า Google อีกครั้ง/],
  ])('อัปโหลดไม่ผ่าน (%s)', async (failure, message) => {
    await seed()
    google.fail = (method, url) => (method === 'POST' && url.pathname.startsWith('/upload') ? failure : undefined)
    const { backup } = setup()
    await backup()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(google.backups).toHaveLength(0)
    expect((await getSettings()).lastBackupAt).toBeUndefined()
    expect(await names()).toEqual(['Guji'])
  })

  it('หน้าต่าง Google หายไปเฉย ๆ → แตะซ้ำแล้วเริ่มใหม่ได้', async () => {
    await seed()
    google.signIn = 'hang'
    const { backup } = setup()
    await backup()
    expect(await screen.findByText(/รอเข้า Google/)).toBeInTheDocument()
    google.signIn = 'ok'
    await backup()
    await done()
    expect(google.popups).toHaveLength(2)
  })

  it('Google แจ้งว่าหน้าต่างปิดทั้งที่ยังเข้าอยู่ → พอเข้าสำเร็จ สำรองต่อให้เอง', async () => {
    await seed()
    google.signIn = 'closedThenOk'
    const { backup } = setup()
    await backup()
    expect(await screen.findByRole('alert')).toHaveTextContent('ถูกปิดก่อนเสร็จ')
    await done()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(google.backups).toHaveLength(1)
    expect(google.popups).toHaveLength(1)
  })

  it('เข้าคนละบัญชี → ไม่ส่งอะไร ให้เลือกก่อน · เลือกบัญชีใหม่แล้วเริ่มนับใหม่', async () => {
    await seed()
    await backupToDrive({ tap: true })
    resetDriveForTest() // ปิดแอปแล้วเปิดใหม่
    google.account = { permissionId: 'acc-2', emailAddress: 'other@example.com' }
    const before = google.backups[0].content
    const { user, backup } = setup()
    await act(() => newBean('Kenya'))
    await backup()
    expect(await screen.findByRole('alert')).toHaveTextContent('other@example.com')
    expect(google.popups.at(-1)).toEqual({ prompt: '', login_hint: 'me@example.com' })
    expect(google.backups.map((f) => f.content)).toEqual([before])

    await user.click(screen.getByRole('button', { name: 'ใช้บัญชีใหม่นี้แทน' }))
    expect(readDeviceState()).toMatchObject({ account: { email: 'other@example.com' } })
    expect(readDeviceState().backedUpAt).toBeUndefined()
    await backup()
    await done()
    expect(google.popups).toHaveLength(2) // ไม่ต้องเข้าใหม่
  })
})

describe('นำข้อมูลกลับจาก Drive', () => {
  it('เครื่องใหม่ที่ว่าง: เลือกไฟล์ → ยืนยัน → ได้ข้อมูลครบ ไม่สร้างไฟล์ว่าง', async () => {
    await seed()
    await backupToDrive({ tap: true })
    await Promise.all([db.beans.clear(), db.brews.clear()])
    localStorage.clear()
    resetDriveForTest()

    const { user, openList } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /1 บันทึกการชง/ }))
    const box = await screen.findByRole('group', { name: 'ยืนยันการนำข้อมูลกลับ' })
    expect(await db.beans.count()).toBe(0) // ยังไม่ยืนยัน = ยังไม่แตะ
    await user.click(within(box).getByRole('button', { name: 'ยืนยัน แทนที่ข้อมูล' }))
    expect(await screen.findByText(/นำข้อมูลกลับเรียบร้อย: 1 เมล็ด/)).toBeInTheDocument()
    expect(await names()).toEqual(['Guji'])
    expect(await db.brews.count()).toBe(1)
    expect(google.backups).toHaveLength(1)
    expect(getDriveView().dirty).toBe(false)
  })

  it('เครื่องที่มีแต่แก้วจากเมนู: สำรองได้ และเครื่องใหม่นำกลับได้ครบทุกค่า', async () => {
    await newDrink()
    const before = await listDrinks()
    const first = setup()
    await first.backup()
    await done()
    expect(google.backups).toHaveLength(1)
    expect(google.backups[0].appProperties.n_drinks).toBe('1')
    cleanup()

    await db.drinks.clear()
    localStorage.clear()
    resetDriveForTest()
    const { user, openList } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /1 แก้วจากเมนู/ }))
    const box = await screen.findByRole('group', { name: 'ยืนยันการนำข้อมูลกลับ' })
    await user.click(within(box).getByRole('button', { name: 'ยืนยัน แทนที่ข้อมูล' }))
    expect(await screen.findByText(/นำข้อมูลกลับเรียบร้อย.*1 แก้วจากเมนู/)).toBeInTheDocument()
    expect(await listDrinks()).toEqual(before)
    expect(getDriveView().dirty).toBe(false)
  })

  it('มีแต่แก้วจากเมนูที่ยังไม่มีสำเนา → สำรองก่อนถูกแทนที่ด้วยไฟล์ที่ไม่มีแก้ว', async () => {
    await newDrink()
    const other = await fromOtherDevice('ของอีกเครื่อง')
    const old = JSON.parse(other.content) as BackupFile
    delete old.data.drinks // ไฟล์แบบก่อนมีเมนู
    other.content = JSON.stringify({ ...old, formatVersion: 1 })
    const { user, openList } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /iPhone/ }))
    await user.click(await screen.findByRole('button', { name: 'ยืนยัน แทนที่ข้อมูล' }))
    await screen.findByText(/นำข้อมูลกลับเรียบร้อย/)
    expect(await db.drinks.count()).toBe(0)
    const safety = google.backups.find((f) => f.id !== other.id)!
    expect(parse(safety.content).drinks).toHaveLength(1)
  })

  it('ข้อมูลในเครื่องยังไม่มีสำเนา → สำรองเป็นอีกไฟล์ก่อนแทนที่ และไฟล์นั้นไม่ถูกทับในวันเดียวกัน', async () => {
    await seed('ของเครื่องนี้')
    const other = await fromOtherDevice('ของอีกเครื่อง')
    const { user, openList, backup } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /iPhone/ }))
    await user.click(await screen.findByRole('button', { name: 'ยืนยัน แทนที่ข้อมูล' }))
    await screen.findByText(/นำข้อมูลกลับเรียบร้อย/)
    expect(await names()).toEqual(['ของอีกเครื่อง'])
    const safety = google.backups.find((f) => f.id !== other.id)!
    expect(beanNames(safety.content)).toEqual(['ของเครื่องนี้'])

    await act(async () => {
      await newBean('เพิ่มทีหลัง')
      await newBean('เพิ่มอีก')
      const bean = (await db.beans.toArray())[0]
      await addBrew({ brewedAt: '2026-12-31T01:00:00.000Z', method: 'v60', beanId: bean.id, doseG: 15, waterG: 240 })
    })
    await backup()
    await done()
    expect(beanNames(safety.content)).toEqual(['ของเครื่องนี้'])
    expect(beanNames(other.content)).toEqual(['ของอีกเครื่อง'])
    expect(google.backups).toHaveLength(3)
  })

  it('สำรองของเดิมไม่สำเร็จ → ไม่แทนที่ และบอกว่าข้อมูลยังอยู่', async () => {
    await seed('ของเครื่องนี้')
    await fromOtherDevice('ของอีกเครื่อง')
    const { user, openList } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /iPhone/ }))
    google.fail = (method) => (method === 'POST' ? FakeGoogle.error(403, 'storageQuotaExceeded') : undefined)
    await user.click(await screen.findByRole('button', { name: 'ยืนยัน แทนที่ข้อมูล' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/เต็ม.*ข้อมูลในเครื่องยังอยู่ครบ/)
    expect(await names()).toEqual(['ของเครื่องนี้'])
  })

  it('สำเนาที่เคยสำรองถูกลบจาก Drive ไปแล้ว → สำรองใหม่ก่อนแทนที่', async () => {
    await seed('ของเครื่องนี้')
    await backupToDrive({ tap: true })
    google.backups[0].trashed = true
    await fromOtherDevice('ของอีกเครื่อง')
    const { user, openList } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /iPhone/ }))
    await user.click(await screen.findByRole('button', { name: 'ยืนยัน แทนที่ข้อมูล' }))
    await screen.findByText(/นำข้อมูลกลับเรียบร้อย/)
    expect(google.backups.map((f) => beanNames(f.content)[0]).sort()).toEqual(['ของอีกเครื่อง', 'ของเครื่องนี้'])
  })

  it.each([
    ['{เสีย', /ไม่ใช่ไฟล์ JSON/],
    ['{"app":"brew-log","formatVersion":99,"exportedAt":"2026-12-31T00:00:00.000Z","data":{}}', /อัปเดตแอป/],
  ])('ไฟล์ใน Drive ใช้ไม่ได้ → แจ้งและไม่แตะข้อมูล', async (content, message) => {
    await seed()
    ;(await fromOtherDevice('เสีย')).content = content
    const { user, openList } = setup()
    await openList()
    await user.click(await screen.findByRole('button', { name: /iPhone/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(await names()).toEqual(['Guji'])
  })

  it('มีไฟล์ใหม่กว่าจากอีกเครื่อง → เตือนหลังสำรอง ไม่เขียนทับ · กดใช้เครื่องนี้ต่อแล้วไม่เตือนซ้ำ', async () => {
    await seed()
    const other = await fromOtherDevice('ของอีกเครื่อง')
    const { user, backup } = setup()
    await backup()
    expect(await screen.findByText(/ข้อมูลสำรองจากอีกเครื่อง \(iPhone\)/)).toBeInTheDocument()
    expect(beanNames(other.content)).toEqual(['ของอีกเครื่อง'])
    await user.click(screen.getByRole('button', { name: 'ใช้ข้อมูลเครื่องนี้ต่อ' }))
    expect(screen.queryByText(/ข้อมูลสำรองจากอีกเครื่อง/)).not.toBeInTheDocument()
    await backup()
    await done()
    expect(screen.queryByText(/ข้อมูลสำรองจากอีกเครื่อง/)).not.toBeInTheDocument()
  })

  it('นำไฟล์ในเครื่องกลับ → ครั้งหน้าเป็นไฟล์ใหม่ ไม่ทับไฟล์ของข้อมูลชุดเดิม', async () => {
    await seed()
    await backupToDrive({ tap: true })
    noteDataReplaced()
    await newBean('Kenya')
    await backupToDrive({ tap: true })
    expect(google.backups.map((f) => beanNames(f.content))).toEqual([['Guji'], ['Guji', 'Kenya']])
  })

  it('เลิกเชื่อมบัญชี → ลืมบัญชี แต่ไฟล์ใน Drive และข้อมูลในเครื่องอยู่ครบ', async () => {
    await seed()
    const { user, backup, card } = setup()
    await backup()
    await done()
    await user.click(screen.getByRole('button', { name: /เลิกเชื่อมบัญชี/ }))
    expect(within(card()).queryByText('me@example.com')).not.toBeInTheDocument()
    expect(localStorage.getItem(DRIVE_STATE_KEY)).not.toContain('me@example.com')
    expect(google.backups).toHaveLength(1)
    expect(await names()).toEqual(['Guji'])
  })
})

describe('สำรองอัตโนมัติ', () => {
  /** เดินเวลาเร็วขึ้นเฉพาะตัวจับเวลาของการสำรอง (IndexedDB จำลองยังทำงานตามจริง) */
  const fastTimers = () => {
    const real = globalThis.setTimeout
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number, ...a: unknown[]) =>
      real(fn, ms === AUTO_DELAY_MS ? 20 : ms, ...(a as []))) as typeof setTimeout)
  }
  const settle = () => act(() => new Promise((r) => setTimeout(r, 200)))

  it('เข้า Google อยู่และข้อมูลเปลี่ยน → สำรองเอง ไม่เปิดหน้าต่างใหม่', async () => {
    fastTimers()
    await seed()
    await backupToDrive({ tap: true })
    render(<App />)
    await act(() => newBean('Kenya'))
    await waitFor(() => expect(beanNames(google.backups[0].content)).toEqual(['Guji', 'Kenya']))
    expect(google.popups).toHaveLength(1)
  })

  it('บันทึกหรือลบแก้วจากเมนู → สำรองเอง · ลบแล้วเป็นไฟล์ใหม่ ไฟล์เดิมยังมีแก้ว', async () => {
    fastTimers()
    await seed()
    await backupToDrive({ tap: true })
    render(<App />)
    await act(() => newDrink())
    await waitFor(() => expect(parse(google.backups[0].content).drinks).toHaveLength(1))
    expect(google.backups).toHaveLength(1)
    await act(() => db.drinks.clear())
    await waitFor(() => expect(google.backups).toHaveLength(2))
    expect(google.backups.map((f) => parse(f.content).drinks?.length)).toEqual([1, 0])
  })

  it('ปิดสวิตช์ → ไม่สำรองเอง', async () => {
    fastTimers()
    await seed()
    await backupToDrive({ tap: true })
    writeDeviceState({ auto: false })
    render(<App />)
    await act(() => newBean('Kenya'))
    await settle()
    expect(beanNames(google.backups[0].content)).toEqual(['Guji'])
  })

  it('ล้มเหลว → ไม่วนยิงซ้ำเอง · เน็ตกลับมาแล้วลองใหม่', async () => {
    fastTimers()
    await seed()
    await backupToDrive({ tap: true })
    google.fail = () => new TypeError('offline')
    render(<App />)
    const n = google.requests.length
    await act(() => newBean('Kenya'))
    await settle()
    expect(google.requests.length - n).toBe(1)
    google.fail = () => undefined
    act(() => void window.dispatchEvent(new Event('online')))
    await waitFor(() => expect(beanNames(google.backups[0].content)).toEqual(['Guji', 'Kenya']))
  })

  it('เปิดแอปวันถัดไป (สิทธิ์หมดแล้ว) → ไม่เรียก Google เอง แต่ชวนแตะครั้งเดียว · ไม่ขึ้นในแท็บชง', async () => {
    await seed()
    await backupToDrive({ tap: true })
    resetDriveForTest()
    writeDeviceState({ backedUpAt: '2026-01-01T00:00:00.000Z' })
    await newBean('Kenya')
    const n = google.requests.length
    const user = userEvent.setup()
    render(<App />)
    expect(screen.queryByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'เมล็ด' }))
    expect(await screen.findByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')).toBeInTheDocument()
    expect(google.popups).toHaveLength(1)
    expect(google.requests).toHaveLength(n)

    await user.click(screen.getByRole('button', { name: /สำรองขึ้น Drive/ }))
    await waitFor(() => expect(google.popups).toHaveLength(2))
    await waitFor(() => expect(google.backups.map((f) => beanNames(f.content)).at(-1)).toEqual(['Guji', 'Kenya']))
    await waitFor(() => expect(getDriveView()).toMatchObject({ dirty: false, job: undefined }))
    expect(screen.queryByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')).not.toBeInTheDocument()
  })

  it('แตะแถบแล้วเข้า Google ได้ แต่ส่งไฟล์ไม่สำเร็จ → แถบบอกสาเหตุ ไม่หายไปเงียบ ๆ · ลองใหม่แล้วสำเร็จ', async () => {
    await seed()
    await backupToDrive({ tap: true })
    resetDriveForTest()
    writeDeviceState({ backedUpAt: '2026-01-01T00:00:00.000Z' })
    await newBean('Kenya')
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'เมล็ด' }))
    await screen.findByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')
    google.fail = (method) => (method === 'GET' ? undefined : FakeGoogle.error(403, 'storageQuotaExceeded'))
    await user.click(screen.getByRole('button', { name: /สำรองขึ้น Drive/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/เต็ม/)
    expect(screen.getByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')).toBeInTheDocument()

    google.fail = () => undefined
    await user.click(screen.getByRole('button', { name: /สำรองขึ้น Drive/ }))
    await waitFor(() => expect(google.backups.map((f) => beanNames(f.content)).at(-1)).toEqual(['Guji', 'Kenya']))
    await waitFor(() => expect(screen.queryByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')).not.toBeInTheDocument())
    expect(google.popups).toHaveLength(2)
  })

  it('"ไว้ทีหลัง" → เงียบทั้งวัน', async () => {
    await seed()
    await backupToDrive({ tap: true })
    resetDriveForTest()
    writeDeviceState({ backedUpAt: '2026-01-01T00:00:00.000Z' })
    await newBean('Kenya')
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'เมล็ด' }))
    await screen.findByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')
    await user.click(screen.getByRole('button', { name: 'ไว้ทีหลัง' }))
    expect(screen.queryByText('มีข้อมูลใหม่ที่ยังไม่ได้ขึ้น Drive')).not.toBeInTheDocument()
  })
})
