import { createBackup, markBackedUp, restoreBackup } from '../../../db/backup'
import { parseBackup, type BackupCounts, type BackupError, type BackupFile, type ParsedBackup } from '../../../domain/backup'
import {
  backupsToTrash, backupTarget, dataFingerprint, deviceLabel, isEmptyBackup, newerElsewhere, sortBackups,
  type DriveBackup, type DriveDevice,
} from '../../../domain/driveBackup'
import { forgetAccount, readDeviceState, writeDeviceState, type DeviceState } from './deviceState'
import { downloadBackup, getAccount, listBackups, trashBackup, uploadBackup, type DriveAccount } from './driveApi'
import { DriveError, driveErrorCode, type DriveErrorCode } from './errors'
import { currentToken, forgetToken, holdToken, requestToken, tokenExpiresAt } from './googleAuth'

/**
 * ตัวประสานงานสำรอง/นำกลับกับ Google Drive — สถานะเดียวของทั้งแอป (หน้าข้อมูล แถบเตือน และการสำรองอัตโนมัติใช้ร่วมกัน)
 * งานทำทีละอย่าง: มีงานค้างอยู่แล้วการสำรองอัตโนมัติจะข้ามไป แล้วลองใหม่เมื่อมีเหตุการณ์ถัดไป
 */
export type DriveJob = 'signIn' | 'backup' | 'list' | 'download' | 'restore'

export interface DriveView {
  device: DeviceState
  /** ถือสิทธิ์เข้า Google ที่ยังไม่หมดอายุอยู่ */
  signedIn: boolean
  job?: DriveJob
  error?: DriveErrorCode
  /** ข้อมูลในเครื่องต่างจากสำเนาล่าสุดใน Drive (`undefined` = ยังไม่รู้) */
  dirty?: boolean
  /** รายการไฟล์ล่าสุดที่อ่านจาก Drive */
  files?: DriveBackup[]
  /** ไฟล์จากเครื่องอื่นที่ผู้ใช้ยังไม่รู้ */
  newer?: DriveBackup
  /** บัญชีที่เพิ่งเข้า ซึ่งไม่ใช่บัญชีเดิม — รอผู้ใช้เลือก */
  otherAccount?: DriveAccount
}

let view: DriveView = { device: readDeviceState(), signedIn: false }
let local: { fingerprint: string; empty: boolean } | undefined
/** บัญชีของสิทธิ์ที่ถืออยู่ถูกตรวจแล้วว่าตรงกับบัญชีที่เชื่อมไว้ */
let verified = false
let expiryTimer: ReturnType<typeof setTimeout> | undefined
/** เพิ่มทุกครั้งที่เริ่มเข้า Google ใหม่ — คำตอบของหน้าต่างเก่าที่ค้างอยู่ถูกทิ้ง */
let signInRound = 0
const listeners = new Set<() => void>()

export const getDriveView = (): DriveView => view

export function subscribeDrive(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function update(changes: Partial<DriveView> = {}): void {
  const device = readDeviceState()
  const signedIn = verified && currentToken() !== undefined
  const files = 'files' in changes ? changes.files : view.files
  view = {
    ...view,
    ...changes,
    device,
    signedIn,
    dirty: local === undefined ? undefined : !local.empty && local.fingerprint !== device.savedFingerprint,
    newer: files && newerElsewhere(files, device.deviceId, device.seenElsewhereAt),
  }
  listeners.forEach((l) => l())
}

const thisDevice = (): DriveDevice => ({ id: readDeviceState().deviceId, label: deviceLabel(navigator.userAgent) })

/** ให้มีสิทธิ์ของบัญชีที่ถูกต้องก่อนทำงาน — `tap` = มาจากการแตะ จึงเปิดหน้าต่าง Google ได้ */
async function ensureSession(tap: boolean): Promise<void> {
  if (verified && currentToken()) return
  if (!tap) throw new DriveError('signInNeeded')
  verified = false
  const round = ++signInRound
  const known = readDeviceState().account
  const isStale = () => round !== signInRound
  const token = await requestToken(known?.email, () => {
    // บอกผู้ใช้และคืนปุ่มให้ แต่ยังรอคำตอบอยู่ — ถ้าหน้าต่างยังเปิดจริงแล้วเข้าสำเร็จ งานนี้จะทำต่อเอง
    if (!isStale()) update({ job: undefined, error: 'popupClosed' })
  })
  if (isStale()) throw new DriveError('popupClosed')
  holdToken(token)
  const account = await getAccount()
  if (isStale()) throw new DriveError('popupClosed')
  if (known && known.id !== account.id) {
    update({ otherAccount: account })
    throw new DriveError('otherAccount')
  }
  acceptAccount(account)
}

function acceptAccount(account: DriveAccount): void {
  verified = true
  writeDeviceState({ account })
  clearTimeout(expiryTimer)
  const expiresAt = tokenExpiresAt()
  if (expiresAt) expiryTimer = setTimeout(() => update(), expiresAt - Date.now() + 50)
  update({ otherAccount: undefined })
}

/** รันงานหนึ่งอย่าง จับข้อผิดพลาดเป็นรหัส — คืน `undefined` เมื่อไม่สำเร็จหรือมีงานอื่นค้างอยู่ */
async function run<T>(job: DriveJob, tap: boolean, work: () => Promise<T>): Promise<T | undefined> {
  // หน้าต่าง Google อาจค้างโดยไม่ส่งสัญญาณกลับ (บางเครื่องในโหมดติดตั้งเป็นแอป) → แตะซ้ำเพื่อเริ่มใหม่ได้
  if (view.job && !(view.job === 'signIn' && tap)) return undefined
  const needsSignIn = !(verified && currentToken())
  update({ job: needsSignIn ? 'signIn' : job, error: undefined, ...(tap ? { otherAccount: undefined } : {}) })
  const round = signInRound + (needsSignIn && tap ? 1 : 0)
  try {
    await ensureSession(tap)
    update({ job, error: undefined })
    const result = await work()
    update({ job: undefined })
    return result
  } catch (err) {
    if (round !== signInRound) return undefined // มีการแตะรอบใหม่แล้ว ปล่อยให้รอบนั้นรายงานผล
    if (!(err instanceof DriveError)) console.error('drive job failed', err)
    if (!verified) forgetTokenUnlessChoosing(err)
    update({ job: undefined, error: driveErrorCode(err) })
    return undefined
  }
}

/** เข้าได้แต่ตรวจบัญชีไม่สำเร็จ = ไม่ใช้สิทธิ์นั้นต่อ (ยกเว้นกำลังรอผู้ใช้เลือกบัญชี) */
function forgetTokenUnlessChoosing(err: unknown): void {
  if (driveErrorCode(err) !== 'otherAccount') forgetToken()
}

/** ข้อมูลในเครื่องเปลี่ยน (เรียกจากตัวเฝ้าดูฐานข้อมูล) */
export function noteLocalData(file: BackupFile): void {
  local = { fingerprint: dataFingerprint(file), empty: isEmptyBackup(file) }
  update()
}

/** ข้อมูลทั้งชุดถูกแทนที่ (นำไฟล์กลับ) → ครั้งหน้าสร้างไฟล์ใหม่ ไม่เขียนทับไฟล์ของข้อมูลชุดเดิม */
export function noteDataReplaced(): void {
  writeDeviceState({ writingId: undefined })
  update()
}

async function save(file: BackupFile, files: readonly DriveBackup[], target: DriveBackup | undefined): Promise<DriveBackup[]> {
  const device = thisDevice()
  let saved: DriveBackup
  try {
    saved = await uploadBackup(file, device, target?.id)
  } catch (err) {
    if (!target || driveErrorCode(err) !== 'fileGone') throw err
    saved = await uploadBackup(file, device) // ไฟล์ของวันนี้เพิ่งถูกลบใน Drive → สร้างใหม่
  }
  writeDeviceState({
    writingId: saved.id, savedId: saved.id, savedFingerprint: dataFingerprint(file), backedUpAt: file.exportedAt,
  })
  await markBackedUp(file.exportedAt)
  return sortBackups([saved, ...files.filter((f) => f.id !== saved.id)])
}

/** สำรองข้อมูลปัจจุบันขึ้น Drive — คืนไฟล์ที่ได้ */
export function backupToDrive({ tap }: { tap: boolean }): Promise<BackupFile | undefined> {
  return run('backup', tap, async () => {
    const file = await createBackup()
    if (isEmptyBackup(file)) throw new DriveError('nothingToBackUp')
    const existing = await listBackups()
    const target = backupTarget(existing, file, thisDevice(), readDeviceState().writingId)
    let files = await save(file, existing, target)
    // เก็บกวาดไฟล์เก่าของเครื่องนี้ — ทำไม่สำเร็จไม่ถือว่าการสำรองล้มเหลว ครั้งหน้าทำต่อ
    for (const old of backupsToTrash(files, thisDevice().id)) {
      try {
        await trashBackup(old.id)
        files = files.filter((f) => f.id !== old.id)
      } catch {
        break
      }
    }
    noteLocalData(await createBackup())
    update({ files })
    return file
  })
}

/** อ่านรายการไฟล์สำรองใน Drive */
export function openDriveBackups(): Promise<DriveBackup[] | undefined> {
  return run('list', true, async () => {
    const files = await listBackups()
    update({ files })
    return files
  })
}

export type FetchedBackup = { ok: true; backup: ParsedBackup } | { ok: false; error: BackupError }

/** โหลดไฟล์มาตรวจ — ยังไม่แตะข้อมูลในเครื่อง */
export function fetchDriveBackup(file: DriveBackup): Promise<FetchedBackup | undefined> {
  return run('download', true, async () => parseBackup(await downloadBackup(file)))
}

/**
 * แทนที่ข้อมูลในเครื่องด้วยไฟล์จาก Drive
 * ถ้าข้อมูลในเครื่องยังไม่มีสำเนาใน Drive จะสำรองเป็นไฟล์แยกให้ก่อน — สำรองไม่สำเร็จ = ไม่แทนที่
 */
export function restoreFromDrive(source: DriveBackup, backup: ParsedBackup): Promise<BackupCounts | undefined> {
  return run('restore', true, async () => {
    const current = await createBackup()
    let files = await listBackups()
    if (!isEmptyBackup(current)) {
      const { savedFingerprint, savedId } = readDeviceState()
      const hasCopy = savedFingerprint === dataFingerprint(current) && files.some((f) => f.id === savedId)
      if (!hasCopy) files = await save(current, files, undefined)
    }
    const counts = await restoreBackup(backup)
    const restored = await createBackup()
    const newest = files.find((f) => f.deviceId !== readDeviceState().deviceId)
    writeDeviceState({
      writingId: undefined, savedId: source.id, savedFingerprint: dataFingerprint(restored), seenElsewhereAt: newest?.exportedAt,
    })
    noteLocalData(restored)
    update({ files })
    return counts
  })
}

/** ผู้ใช้รับทราบแล้วว่ามีไฟล์จากเครื่องอื่น */
export function dismissNewer(): void {
  if (view.newer) writeDeviceState({ seenElsewhereAt: view.newer.exportedAt })
  update()
}

/** ใช้บัญชีที่เพิ่งเข้าแทนบัญชีเดิม (ไฟล์ในบัญชีเดิมไม่ถูกแตะ) */
export function switchToOtherAccount(): void {
  const account = view.otherAccount
  if (!account) return
  forgetAccount()
  acceptAccount(account)
  update({ error: undefined, files: undefined })
}

/** เลิกเชื่อมบัญชีบนเครื่องนี้ — ไฟล์ใน Drive และข้อมูลในเครื่องอยู่ครบ */
export function disconnectDrive(): void {
  forgetToken()
  verified = false
  signInRound++
  forgetAccount()
  update({ job: undefined, error: undefined, files: undefined, otherAccount: undefined })
}

export function setAutoBackup(auto: boolean): void {
  writeDeviceState({ auto })
  update()
}

export function snoozeDrive(day: string): void {
  writeDeviceState({ snoozedDay: day })
  update()
}

/** สำหรับเทสต์: กลับสู่สภาพเพิ่งเปิดแอป (สิทธิ์ในหน่วยความจำหาย ที่เก็บในเครื่องอยู่) */
export function resetDriveForTest(): void {
  forgetToken()
  verified = false
  signInRound++
  local = undefined
  clearTimeout(expiryTimer)
  view = { device: readDeviceState(), signedIn: false }
  update()
}
