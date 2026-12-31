/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** รหัสไคลเอนต์ Google (สาธารณะ) — ว่าง = ปิดส่วน Google Drive ดู `src/features/export/drive/config.ts` */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}
