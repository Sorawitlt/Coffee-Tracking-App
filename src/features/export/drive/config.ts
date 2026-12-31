/**
 * รหัสไคลเอนต์ Google (OAuth client ID ชนิด Web application)
 *
 * เป็นค่าสาธารณะตามการออกแบบของ Google (ทุกเว็บที่มีปุ่ม Google เปิดเผยค่านี้) — ความปลอดภัยอยู่ที่รายชื่อเว็บที่อนุญาต
 * ใน Google Cloud · **ห้ามใส่ Client secret** แอปแบบไม่มีเซิร์ฟเวอร์ไม่ใช้และเก็บเป็นความลับไม่ได้
 *
 * ค่ามาจาก `VITE_GOOGLE_CLIENT_ID` (ไฟล์ `.env` ใน repo) · ว่าง = ซ่อนส่วน Google Drive ทั้งหมด แอปทำงานเหมือนเดิม
 */
export const googleClientId = (): string => (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

export const driveConfigured = (): boolean => googleClientId() !== ''

/**
 * สิทธิ์แคบที่สุดที่ทำงานนี้ได้: เห็นและแก้ได้เฉพาะไฟล์ที่แอปนี้สร้างเอง ไม่เห็นไฟล์อื่นใน Drive
 * (Google จัดเป็น non-sensitive) — ไม่ใช้ `drive.appdata` เพราะเป็นโฟลเดอร์ซ่อน ผู้ใช้เปิดดูหรือโหลดไฟล์เองไม่ได้
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
