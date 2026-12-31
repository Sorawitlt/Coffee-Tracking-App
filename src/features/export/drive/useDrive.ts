import { liveQuery } from 'dexie'
import { useEffect, useSyncExternalStore } from 'react'
import { createBackup } from '../../../db'
import { localDay } from '../../../domain/driveBackup'
import { driveConfigured } from './config'
import { backupToDrive, getDriveView, noteLocalData, subscribeDrive, type DriveView } from './driveStore'

export function useDrive(): DriveView {
  return useSyncExternalStore(subscribeDrive, getDriveView)
}

/** รอให้หยุดแก้ข้อมูลก่อนค่อยสำรองอัตโนมัติ (กรอกหลายช่องติดกัน = สำรองครั้งเดียว) */
export const AUTO_DELAY_MS = 15_000

const shouldAutoBackup = (v: DriveView) =>
  v.device.auto && v.device.account !== undefined && v.signedIn && v.dirty === true && !v.job && navigator.onLine

/**
 * เฝ้าดูข้อมูลและสำรองขึ้น Drive อัตโนมัติ — ติดตั้งครั้งเดียวที่ `AppShell`
 *
 * ทำได้เฉพาะ "ตอนเปิดแอปอยู่ มีเน็ต และยังถือสิทธิ์จาก Google" เท่านั้น: เบราว์เซอร์ไม่ให้เว็บทำงานหลังปิดแอป
 * และ Google ให้สิทธิ์ครั้งละราว 1 ชั่วโมงโดยไม่มีตัวต่ออายุ → หมดแล้วแสดง `DriveStrip` ให้แตะหนึ่งครั้ง
 */
export function useDriveWatch(): void {
  const linked = useDrive().device.account !== undefined

  useEffect(() => {
    if (!driveConfigured() || !linked) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      clearTimeout(timer)
      timer = undefined
      if (shouldAutoBackup(getDriveView())) void backupToDrive({ tap: false })
    }
    const schedule = () => {
      clearTimeout(timer)
      timer = shouldAutoBackup(getDriveView()) ? setTimeout(flush, AUTO_DELAY_MS) : undefined
    }
    // กำลังจะสลับแอป/ปิดจอ: ส่งทันทีถ้ามีของค้าง (พยายามให้ ไม่รับประกันว่าทัน)
    const onVisibility = () => (document.visibilityState === 'hidden' ? timer !== undefined && flush() : schedule())

    const sub = liveQuery(() => createBackup()).subscribe({
      next: (file) => {
        noteLocalData(file)
        schedule()
      },
      error: (err) => console.error('drive watch failed', err),
    })
    // สถานะที่เปลี่ยนแล้วควรเริ่มนับ: เพิ่งเข้า Google หรือเพิ่งเปิดสวิตช์
    let was = shouldAutoBackup(getDriveView())
    const unsubscribe = subscribeDrive(() => {
      const v = getDriveView()
      const now = shouldAutoBackup(v)
      // ครั้งก่อนล้มเหลว → รอเหตุการณ์จริง (ข้อมูลเปลี่ยน/เน็ตกลับมา/เปิดแอปกลับมา) ไม่วนลองเองถี่ ๆ
      if (now && !was && !v.error) schedule()
      was = now
    })
    window.addEventListener('online', schedule)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      sub.unsubscribe()
      unsubscribe()
      window.removeEventListener('online', schedule)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [linked])
}

/**
 * ควรชวนให้แตะเพื่อสำรองไหม: มีข้อมูลค้างข้ามวันและสิทธิ์จาก Google หมดแล้ว — ไม่เกินวันละครั้ง
 * เข้า Google แล้วแต่ส่งไม่สำเร็จ = ยังต้องแสดงพร้อมสาเหตุ ห้ามหายไปเงียบ ๆ จนเข้าใจว่าสำรองแล้ว
 */
export function needsDriveTap(v: DriveView, now: Date = new Date()): boolean {
  const { account, auto, backedUpAt, snoozedDay } = v.device
  if (!driveConfigured() || !account || !auto || !v.dirty || (v.signedIn && !v.error)) return false
  const today = localDay(now.toISOString())
  return snoozedDay !== today && (backedUpAt === undefined || localDay(backedUpAt) !== today)
}
