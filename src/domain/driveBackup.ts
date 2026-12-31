import { backupCounts, type BackupCounts, type BackupFile } from './backup'
import type { ISODateTime } from './types'

/**
 * กติกาของการสำรองขึ้น Google Drive (PLAN ขั้น 15) — Pure functions ไม่แตะเครือข่าย ฐานข้อมูล หรือ UI
 *
 * - เนื้อไฟล์คือไฟล์สำรองเดิมทุกอย่าง (`domain/backup.ts`) → โหลดจาก Drive มาใช้กับ "นำข้อมูลกลับ" แบบไฟล์ได้ด้วย
 * - แต่ละเครื่องเขียนเฉพาะไฟล์ของตัวเอง ไม่มีเครื่องไหนเขียนทับไฟล์ของอีกเครื่อง
 * - เครื่องหนึ่งใช้ไฟล์เดียวต่อวัน (สำรองซ้ำในวันเดียวกัน = อัปเดตไฟล์เดิม) วันใหม่ = ไฟล์ใหม่
 * - ข้อมูลที่ "น้อยลง" กว่าไฟล์เดิมจะไม่ถูกเขียนทับไฟล์เดิม → ได้ไฟล์ใหม่ เผื่อข้อมูลหายโดยไม่ตั้งใจ
 */

/** ป้ายที่ติดกับไฟล์ใน Drive (`appProperties`) — ค้นหาเจอแม้ผู้ใช้เปลี่ยนชื่อหรือย้ายโฟลเดอร์ */
export const DRIVE_APP = 'brew-log'
export const DRIVE_KIND_BACKUP = 'backup'
export const DRIVE_KIND_FOLDER = 'folder'
export const DRIVE_FOLDER_NAME = 'Brew Log'

/** จำนวนไฟล์ที่เก็บไว้ต่อเครื่อง — เก่ากว่านี้ย้ายลงถังขยะของ Drive (กู้คืนได้ 30 วัน) */
export const DRIVE_KEEP_PER_DEVICE = 30

/** ตัวเลขใน `appProperties` ขึ้นต้นด้วยคำนี้ เช่น `n_brews` */
const COUNT_PREFIX = 'n_'

/** ไฟล์สำรองหนึ่งไฟล์ใน Drive */
export interface DriveBackup {
  id: string
  name: string
  size: number
  /** เวลาของข้อมูลในไฟล์ (ไม่ใช่เวลาที่ Drive แก้ไฟล์) */
  exportedAt: ISODateTime
  deviceId: string
  /** เช่น "Android" */
  deviceLabel: string
  /** จำนวนระเบียนตามที่ติดป้ายไว้ — ไฟล์จากเวอร์ชันอื่นอาจมีคีย์ไม่ครบ */
  counts: Partial<Record<keyof BackupCounts, number>>
}

export interface DriveDevice {
  id: string
  label: string
}

/** ระเบียนไฟล์แบบที่ Drive API ส่งมา (เฉพาะฟิลด์ที่ขอ) */
export interface RawDriveFile {
  id?: string
  name?: string
  size?: string
  appProperties?: Record<string, string>
}

/** ชื่ออุปกรณ์แบบสั้นจาก User-Agent — ใช้ให้คนแยกเครื่องออกเท่านั้น */
export function deviceLabel(userAgent: string): string {
  if (/iPhone/i.test(userAgent)) return 'iPhone'
  if (/iPad/i.test(userAgent)) return 'iPad'
  if (/Android/i.test(userAgent)) return /Mobile/i.test(userAgent) ? 'Android' : 'Android tablet'
  if (/Windows/i.test(userAgent)) return 'Windows'
  if (/Mac OS X|Macintosh/i.test(userAgent)) return 'Mac'
  if (/CrOS/i.test(userAgent)) return 'Chromebook'
  if (/Linux/i.test(userAgent)) return 'Linux'
  return 'Browser'
}

const pad = (n: number) => String(n).padStart(2, '0')

/** วันที่ท้องถิ่น `YYYY-MM-DD` */
export function localDay(iso: ISODateTime): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** เช่น `brew-log-backup-2026-12-31-2156-android.json` (เวลาท้องถิ่น) */
export function driveFileName(exportedAt: ISODateTime, label: string): string {
  const d = new Date(exportedAt)
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return `brew-log-backup-${localDay(exportedAt)}-${pad(d.getHours())}${pad(d.getMinutes())}-${slug}.json`
}

export function driveProperties(file: BackupFile, device: DriveDevice): Record<string, string> {
  const props: Record<string, string> = {
    app: DRIVE_APP,
    kind: DRIVE_KIND_BACKUP,
    device: device.id,
    label: device.label,
    exportedAt: file.exportedAt,
  }
  for (const [key, n] of Object.entries(backupCounts(file.data))) props[COUNT_PREFIX + key] = String(n)
  return props
}

/** อ่านระเบียนจาก Drive — ไม่ใช่ไฟล์สำรองของแอปนี้ = `undefined` */
export function toDriveBackup(raw: RawDriveFile): DriveBackup | undefined {
  const p = raw.appProperties
  if (!raw.id || !p || p.app !== DRIVE_APP || p.kind !== DRIVE_KIND_BACKUP) return undefined
  if (!p.exportedAt || Number.isNaN(Date.parse(p.exportedAt))) return undefined
  const counts: Record<string, number> = {}
  for (const [key, value] of Object.entries(p)) {
    const n = Number(value)
    if (key.startsWith(COUNT_PREFIX) && Number.isFinite(n)) counts[key.slice(COUNT_PREFIX.length)] = n
  }
  return {
    id: raw.id,
    name: raw.name ?? '',
    size: Number(raw.size ?? 0),
    exportedAt: p.exportedAt,
    deviceId: p.device ?? '',
    deviceLabel: p.label ?? '',
    counts: counts as DriveBackup['counts'],
  }
}

/** ใหม่ → เก่า ตามเวลาของข้อมูล */
export function sortBackups(files: readonly DriveBackup[]): DriveBackup[] {
  return [...files].sort((a, b) => Date.parse(b.exportedAt) - Date.parse(a.exportedAt))
}

export function isEmptyBackup(file: BackupFile): boolean {
  return Object.values(backupCounts(file.data)).every((n) => n === 0)
}

/**
 * ลายนิ้วมือของข้อมูลผู้ใช้ — ใช้ตอบว่า "มีอะไรเปลี่ยนตั้งแต่สำรองครั้งก่อนไหม"
 * ไม่รวมการตั้งค่า (สลับธีม/ภาษาไม่ควรทำให้ต้องสำรองใหม่) และไม่รวมเวลาที่สร้างไฟล์
 * (cyrb53 — แฮชเร็วสำหรับเทียบ ไม่ใช่เพื่อความปลอดภัย)
 */
export function dataFingerprint(file: BackupFile): string {
  const { settings: _settings, ...tables } = file.data
  const text = JSON.stringify(tables)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/**
 * ไฟล์ที่ควรอัปเดต หรือ `undefined` = สร้างไฟล์ใหม่
 * อัปเดตได้เฉพาะไฟล์ที่เครื่องนี้กำลังเขียนอยู่ (`currentFileId`) ของวันเดียวกัน และข้อมูลไม่น้อยลงในทุกหมวด
 * — `currentFileId` ถูกล้างเมื่อนำข้อมูลอื่นกลับมา จึงไม่มีทางเอาข้อมูลอีกชุดไปทับไฟล์เดิม
 */
export function backupTarget(
  files: readonly DriveBackup[],
  file: BackupFile,
  device: DriveDevice,
  currentFileId: string | undefined,
): DriveBackup | undefined {
  const current = files.find((f) => f.id === currentFileId)
  if (!current || current.deviceId !== device.id) return undefined
  if (localDay(current.exportedAt) !== localDay(file.exportedAt)) return undefined
  const next: Record<string, number> = { ...backupCounts(file.data) }
  const shrank = Object.entries(current.counts).some(([key, n]) => (next[key] ?? 0) < (n ?? 0))
  return shrank ? undefined : current
}

/** ไฟล์ของเครื่องนี้ที่เกินจำนวนที่เก็บ (เก่าสุดก่อน) — ไม่แตะไฟล์ของเครื่องอื่น */
export function backupsToTrash(files: readonly DriveBackup[], deviceId: string, keep = DRIVE_KEEP_PER_DEVICE): DriveBackup[] {
  return sortBackups(files.filter((f) => f.deviceId === deviceId)).slice(keep).reverse()
}

/**
 * ไฟล์ล่าสุดจากเครื่องอื่นที่ผู้ใช้ยังไม่รู้ (ใหม่กว่า `seenAt`)
 * `seenAt` = เวลาของไฟล์เครื่องอื่นที่ผู้ใช้นำกลับหรือกดรับทราบแล้ว · ไม่มี = ยังไม่เคยเห็นไฟล์ไหนเลย
 */
export function newerElsewhere(
  files: readonly DriveBackup[],
  deviceId: string,
  seenAt: ISODateTime | undefined,
): DriveBackup | undefined {
  const other = sortBackups(files).find((f) => f.deviceId !== deviceId)
  if (!other) return undefined
  return seenAt === undefined || Date.parse(other.exportedAt) > Date.parse(seenAt) ? other : undefined
}
