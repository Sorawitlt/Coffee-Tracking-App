import { newId } from '../../../domain/id'
import type { ISODateTime } from '../../../domain/types'
import type { DriveAccount } from './driveApi'

/**
 * สถานะการสำรองขึ้น Drive ของ "เครื่องนี้" (localStorage) — ไม่ใช่ข้อมูลการชง จึงไม่อยู่ในไฟล์สำรอง
 * **ห้ามเก็บสิทธิ์เข้า Google (token) ที่นี่** ดู `googleAuth.ts`
 */
export interface DeviceState {
  deviceId: string
  /** บัญชีที่ใช้สำรอง — ไม่มี = ยังไม่เคยเชื่อม */
  account?: DriveAccount
  /** ไฟล์ที่เครื่องนี้กำลังเขียนอยู่ (อัปเดตซ้ำได้ในวันเดียวกัน) */
  writingId?: string
  /** ลายนิ้วมือของข้อมูลที่มีสำเนาอยู่ใน Drive แล้ว และไฟล์ที่เก็บสำเนานั้น */
  savedFingerprint?: string
  savedId?: string
  /** เวลาที่เครื่องนี้สำรองขึ้น Drive สำเร็จล่าสุด */
  backedUpAt?: ISODateTime
  /** เวลาของไฟล์จากเครื่องอื่นที่ผู้ใช้รู้แล้ว */
  seenElsewhereAt?: ISODateTime
  auto: boolean
  /** วันที่กด "ไว้ทีหลัง" บนแถบเตือน (`YYYY-MM-DD`) */
  snoozedDay?: string
}

export const DRIVE_STATE_KEY = 'brewlog.drive'

/** ใช้เฉพาะเมื่อเขียน localStorage ไม่ได้ (โหมดส่วนตัว/พื้นที่เต็ม) — อยู่จนกว่าจะปิดหน้า */
let memory: DeviceState | undefined
/** สภาพของเครื่องที่ยังไม่เคยใช้ Drive — ยังไม่เขียนลงเครื่องจนกว่าจะใช้จริง */
let fresh: DeviceState | undefined

export function readDeviceState(): DeviceState {
  if (memory) return memory
  try {
    const saved = JSON.parse(localStorage.getItem(DRIVE_STATE_KEY) ?? 'null') as Partial<DeviceState> | null
    if (saved && typeof saved.deviceId === 'string') return { ...saved, deviceId: saved.deviceId, auto: saved.auto !== false }
  } catch {
    // อ่านไม่ได้หรือค่าเสีย → เริ่มใหม่
  }
  return (fresh ??= { deviceId: newId(), auto: true })
}

export function writeDeviceState(changes: Partial<DeviceState>): DeviceState {
  const next = { ...readDeviceState(), ...changes }
  try {
    localStorage.setItem(DRIVE_STATE_KEY, JSON.stringify(next)) // คีย์ที่เป็น undefined ถูกตัดทิ้งเอง
    memory = undefined
  } catch {
    memory = next
  }
  return next
}

/** ลืมบัญชีและประวัติกับบัญชีนั้น — คงรหัสเครื่องและสวิตช์ไว้ */
export function forgetAccount(): DeviceState {
  return writeDeviceState({
    account: undefined, writingId: undefined, savedFingerprint: undefined, savedId: undefined,
    backedUpAt: undefined, seenElsewhereAt: undefined, snoozedDay: undefined,
  })
}
