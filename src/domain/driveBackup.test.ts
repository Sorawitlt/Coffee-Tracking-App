import type { BackupFile } from './backup'
import {
  backupsToTrash, backupTarget, dataFingerprint, deviceLabel, driveFileName, driveProperties, isEmptyBackup, localDay, newerElsewhere,
  sortBackups, toDriveBackup, type DriveBackup,
} from './driveBackup'
import type { DrinkLog } from './drinks'
import type { Bean, Brew } from './types'

const at = (d: number, h = 9, m = 5) => new Date(2026, 11, d, h, m).toISOString()
const bean = { id: 'b1', name: 'Guji' } as Bean
const brew = (id: string) => ({ id, beanId: 'b1' }) as Brew
const file = (exportedAt: string, brews: Brew[] = [brew('r1')], beans: Bean[] = [bean]): BackupFile => ({
  app: 'brew-log', formatVersion: 1, exportedAt,
  data: { beans, gear: [], recipes: [], brews, settings: { language: 'th', units: 'metric', theme: 'system', defaultMethod: 'v60' } },
})
const phone = { id: 'dev-a', label: 'Android' }
const onDrive = (id: string, exportedAt: string, deviceId = phone.id, brews = 1): DriveBackup => ({
  id, name: id, size: 1, exportedAt, deviceId, deviceLabel: 'Android', counts: { beans: 1, gear: 0, recipes: 0, brews },
})

describe('ชื่อไฟล์และป้ายกำกับ', () => {
  it('ชื่อไฟล์เป็นเวลาท้องถิ่น + ชื่อเครื่อง', () => {
    expect(driveFileName(at(31, 21, 6), 'Android tablet')).toBe('brew-log-backup-2026-12-31-2106-android-tablet.json')
  })

  it.each([
    ['Mozilla/5.0 (Linux; Android 16; Pixel) Chrome/150 Mobile Safari/537.36', 'Android'],
    ['Mozilla/5.0 (Linux; Android 16; SM-X710) Chrome/150 Safari/537.36', 'Android tablet'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 'iPhone'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Mac'],
    ['', 'Browser'],
  ])('เดาชื่อเครื่องจาก %s', (ua, label) => expect(deviceLabel(ua)).toBe(label))

  it('ป้ายที่เขียน อ่านกลับได้ครบ และแต่ละป้ายไม่เกินเพดาน 124 ไบต์ของ Drive', () => {
    const props = driveProperties(file(at(31)), { id: '3f0c9a52-7a55-4a37-9d0a-0d8a6f0e5a11', label: 'Android tablet' })
    for (const [k, v] of Object.entries(props)) expect(new TextEncoder().encode(k + v).length).toBeLessThanOrEqual(124)
    expect(toDriveBackup({ id: 'f1', name: 'x.json', size: '321', appProperties: props })).toEqual({
      id: 'f1', name: 'x.json', size: 321, exportedAt: at(31), deviceId: '3f0c9a52-7a55-4a37-9d0a-0d8a6f0e5a11',
      deviceLabel: 'Android tablet', counts: { beans: 1, gear: 0, recipes: 0, brews: 1, drinks: 0 },
    })
  })

  it('ไฟล์ที่ไม่ใช่ของแอปหรือป้ายเสีย → ข้าม', () => {
    const good = driveProperties(file(at(31)), phone)
    expect(toDriveBackup({ id: 'x' })).toBeUndefined()
    expect(toDriveBackup({ id: 'x', appProperties: { ...good, app: 'other' } })).toBeUndefined()
    expect(toDriveBackup({ id: 'x', appProperties: { ...good, kind: 'folder' } })).toBeUndefined()
    expect(toDriveBackup({ id: 'x', appProperties: { ...good, exportedAt: 'เมื่อวาน' } })).toBeUndefined()
  })
})

describe('ลายนิ้วมือของข้อมูล', () => {
  it('ข้อมูลเท่ากัน = เท่ากัน แม้เวลาส่งออกหรือธีม/ภาษาต่างกัน', () => {
    const a = file(at(30))
    const b = file(at(31))
    b.data.settings = { ...b.data.settings, theme: 'dark', language: 'en' }
    expect(dataFingerprint(a)).toBe(dataFingerprint(b))
  })
  it('แก้ข้อมูลแม้ตัวเดียว = เปลี่ยน', () => {
    expect(dataFingerprint(file(at(31), [{ ...brew('r1'), notes: 'หอม' }]))).not.toBe(dataFingerprint(file(at(31), [{ ...brew('r1'), notes: 'หอน' }])))
  })
  it('ตารางที่เพิ่มในอนาคตถูกนับด้วยโดยไม่ต้องแก้โค้ดนี้', () => {
    const more = file(at(31))
    Object.assign(more.data, { drinks: [{ id: 'd1' }] })
    expect(dataFingerprint(more)).not.toBe(dataFingerprint(file(at(31))))
  })
  it('ไม่มีข้อมูลผู้ใช้เลย = ว่าง', () => {
    expect(isEmptyBackup(file(at(31), [], []))).toBe(true)
    expect(isEmptyBackup(file(at(31), []))).toBe(false)
  })
  it('มีแต่แก้วจากเมนู = ไม่ว่าง', () => {
    const onlyDrinks = file(at(31), [], [])
    onlyDrinks.data.drinks = [{ id: 'd1' } as DrinkLog]
    expect(isEmptyBackup(onlyDrinks)).toBe(false)
    expect(driveProperties(onlyDrinks, phone).n_drinks).toBe('1')
  })
})

describe('เลือกไฟล์ที่จะเขียน — ไม่ทับของเดิมโดยไม่ตั้งใจ', () => {
  it('วันเดียวกัน ไฟล์ที่กำลังเขียนอยู่ ข้อมูลไม่น้อยลง → อัปเดตไฟล์เดิม', () => {
    const f = onDrive('f1', at(31, 8))
    expect(backupTarget([f], file(at(31, 20), [brew('r1'), brew('r2')]), phone, 'f1')).toBe(f)
  })
  it('ข้ามวัน → ไฟล์ใหม่', () => {
    expect(backupTarget([onDrive('f1', at(30, 23, 59))], file(at(31, 0, 1)), phone, 'f1')).toBeUndefined()
  })
  it('ข้อมูลน้อยลงแม้หมวดเดียว → ไฟล์ใหม่', () => {
    expect(backupTarget([onDrive('f1', at(31), phone.id, 5)], file(at(31, 20)), phone, 'f1')).toBeUndefined()
  })
  it('ไม่ใช่ไฟล์ที่กำลังเขียน / ไฟล์หายไปแล้ว / ไฟล์ของเครื่องอื่น → ไฟล์ใหม่', () => {
    const next = file(at(31, 20))
    expect(backupTarget([onDrive('f1', at(31))], next, phone, undefined)).toBeUndefined()
    expect(backupTarget([], next, phone, 'f1')).toBeUndefined()
    expect(backupTarget([onDrive('f1', at(31), 'dev-b')], next, phone, 'f1')).toBeUndefined()
  })
})

describe('เก็บกวาดและไฟล์จากเครื่องอื่น', () => {
  it('ทิ้งเฉพาะไฟล์เก่าของเครื่องนี้ที่เกินจำนวน', () => {
    const files = [onDrive('a1', at(1)), onDrive('a3', at(3)), onDrive('a2', at(2)), onDrive('b0', at(1, 1), 'dev-b')]
    expect(backupsToTrash(files, phone.id, 2).map((f) => f.id)).toEqual(['a1'])
    expect(backupsToTrash(files, phone.id, 3)).toEqual([])
  })
  it('เตือนเฉพาะไฟล์เครื่องอื่นที่ยังไม่เคยรับทราบ', () => {
    const files = [onDrive('a', at(31)), onDrive('b', at(30), 'dev-b')]
    expect(newerElsewhere(files, phone.id, undefined)?.id).toBe('b')
    expect(newerElsewhere(files, phone.id, at(30))).toBeUndefined()
    expect(newerElsewhere(files, phone.id, at(29))?.id).toBe('b')
    expect(newerElsewhere([files[0]], phone.id, undefined)).toBeUndefined()
  })
  it('เรียงใหม่ → เก่า', () => {
    expect(sortBackups([onDrive('x', at(1)), onDrive('y', at(9))]).map((f) => f.id)).toEqual(['y', 'x'])
    expect(localDay(at(9, 0, 0))).toBe('2026-12-09')
  })
})
