/** ข้อผิดพลาดของ Google Drive เป็น "รหัส" ไม่ใช่ข้อความ → UI แปลภาษาเอง (`drive.err.*`) */
export type DriveErrorCode =
  /** ไม่มีอินเทอร์เน็ต หรือติดต่อ Google ไม่ได้ */
  | 'offline'
  /** เบราว์เซอร์บล็อกหน้าต่าง Google */
  | 'popupBlocked'
  /** ผู้ใช้ปิดหน้าต่างก่อนเสร็จ */
  | 'popupClosed'
  /** ผู้ใช้กดไม่อนุญาต */
  | 'denied'
  /** เข้าได้ แต่ไม่ได้ให้สิทธิ์ไฟล์ใน Drive */
  | 'scopeMissing'
  /** สิทธิ์ที่ถือไว้หมดอายุ ต้องแตะเพื่อเข้าใหม่ */
  | 'signInNeeded'
  | 'driveFull'
  /** ยังไม่ได้เปิด Google Drive API หรือตั้งค่าไคลเอนต์ไม่ถูก */
  | 'notSetUp'
  /** ผู้ดูแลองค์กรปิดไม่ให้แอปอื่นใช้ Drive */
  | 'adminBlocked'
  | 'fileGone'
  | 'tooLarge'
  /** เครื่องนี้ยังไม่มีข้อมูล — ไม่ส่งไฟล์ว่างขึ้นไปเป็นไฟล์ล่าสุด */
  | 'nothingToBackUp'
  /** เข้าด้วยบัญชีที่ไม่ใช่บัญชีเดิม — รอผู้ใช้เลือก */
  | 'otherAccount'
  /** Google ตอบช้าหรือจำกัดจำนวนครั้งชั่วคราว */
  | 'busy'
  | 'unknown'

export class DriveError extends Error {
  readonly code: DriveErrorCode
  constructor(code: DriveErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'DriveError'
    this.code = code
  }
}

export const driveErrorCode = (err: unknown): DriveErrorCode => (err instanceof DriveError ? err.code : 'unknown')
