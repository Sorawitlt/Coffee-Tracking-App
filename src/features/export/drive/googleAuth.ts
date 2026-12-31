import { DRIVE_SCOPE, googleClientId } from './config'
import { DriveError } from './errors'

/**
 * เข้า Google ด้วย Google Identity Services แบบ token (เว็บไม่มีเซิร์ฟเวอร์)
 *
 * - Google ให้สิทธิ์ใช้งานอายุสั้น (ราว 1 ชั่วโมง) และ **ไม่ให้ตัวต่ออายุ** แก่เว็บแบบนี้ → หมดแล้วผู้ใช้ต้องแตะเพื่อขอใหม่
 * - **เก็บสิทธิ์ไว้ในหน่วยความจำเท่านั้น** ห้ามใส่ localStorage / IndexedDB: เว็บอื่นใต้ sorawitlt.github.io
 *   อยู่ origin เดียวกันและอ่านที่เก็บเหล่านั้นได้
 * - สคริปต์ของ Google โหลดเฉพาะเมื่อผู้ใช้เปิดส่วน Drive ไม่โหลดตอนเปิดแอป
 */

const GIS_SRC = 'https://accounts.google.com/gsi/client'
/** ถือว่าหมดอายุก่อนจริงเล็กน้อย กันหมดกลางการอัปโหลด */
const EXPIRY_MARGIN_MS = 60_000

interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}
interface TokenClient {
  requestAccessToken: (override?: { prompt?: string; login_hint?: string }) => void
}
interface GoogleOAuth2 {
  initTokenClient: (config: {
    client_id: string
    scope: string
    prompt?: string
    login_hint?: string
    callback: (res: TokenResponse) => void
    error_callback?: (err: { type?: string; message?: string }) => void
  }) => TokenClient
}
declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } }
  }
}

export interface GoogleToken {
  value: string
  /** ms */
  expiresAt: number
}

let token: GoogleToken | undefined
let loading: Promise<GoogleOAuth2> | undefined

const loaded = () => window.google?.accounts?.oauth2

/** โหลดสคริปต์ของ Google (ครั้งเดียว) — เรียกล่วงหน้าตอนเปิดหน้า เพื่อให้หน้าต่างเปิดได้ทันทีที่แตะ */
export function loadGoogle(): Promise<GoogleOAuth2> {
  const ready = loaded()
  if (ready) return Promise.resolve(ready)
  loading ??= new Promise<GoogleOAuth2>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.onload = () => {
      const api = loaded()
      if (api) resolve(api)
      else reject(new DriveError('unknown', 'gsi client missing'))
    }
    script.onerror = () => {
      script.remove()
      reject(new DriveError('offline', 'gsi client not loaded'))
    }
    document.head.append(script)
  }).catch((err: unknown) => {
    loading = undefined // ลองโหลดใหม่ได้เมื่อกลับมาออนไลน์
    throw err
  })
  return loading
}

export function currentToken(now = Date.now()): string | undefined {
  return token && token.expiresAt > now ? token.value : undefined
}

/** เวลาที่สิทธิ์จะหมด (ms) — ใช้ตั้งเวลาอัปเดตหน้าจอ */
export const tokenExpiresAt = (): number | undefined => (currentToken() ? token?.expiresAt : undefined)

export function holdToken(next: GoogleToken): void {
  token = next
}

export function forgetToken(): void {
  token = undefined
}

/**
 * ขอสิทธิ์จาก Google — **ต้องเรียกจากการแตะของผู้ใช้** (เปิดหน้าต่างใหม่)
 * @param email บัญชีที่ใช้ครั้งก่อน: ข้ามหน้าเลือกบัญชีถ้ายังเข้าอยู่ · ไม่ใส่ = ให้เลือกบัญชี
 * @param onClosed Google แจ้งว่าหน้าต่างปิดแล้ว — **ยังไม่ใช่จุดจบ**: สคริปต์ของ Google แจ้งทั้งที่หน้าต่างยังเปิดอยู่ได้
 *   (เบราว์เซอร์ตัดการติดต่อระหว่างหน้าต่าง) แล้วคำตอบจริงตามมาทีหลัง จึงรอต่อไป ไม่ทิ้งคำตอบนั้น
 */
export async function requestToken(email: string | undefined, onClosed: () => void): Promise<GoogleToken> {
  const api = loaded() ?? (await loadGoogle())
  const res = await new Promise<TokenResponse>((resolve, reject) => {
    const client = api.initTokenClient({
      client_id: googleClientId(),
      scope: DRIVE_SCOPE,
      prompt: email ? '' : 'select_account',
      ...(email ? { login_hint: email } : {}),
      callback: resolve,
      error_callback: (err) => {
        if (err.type === 'popup_failed_to_open') reject(new DriveError('popupBlocked'))
        else if (err.type === 'popup_closed') onClosed()
        else reject(new DriveError('unknown', err.type ?? err.message))
      },
    })
    client.requestAccessToken()
  })
  if (res.error === 'access_denied') throw new DriveError('denied')
  if (res.error || !res.access_token) throw new DriveError('notSetUp', res.error)
  // ผู้ใช้เอาเครื่องหมายถูกออกได้ในหน้าของ Google → เข้าได้แต่ไม่มีสิทธิ์ไฟล์
  if (!(res.scope ?? '').split(' ').includes(DRIVE_SCOPE)) throw new DriveError('scopeMissing')
  const seconds = Number(res.expires_in)
  return {
    value: res.access_token,
    expiresAt: Date.now() + (Number.isFinite(seconds) ? seconds : 0) * 1000 - EXPIRY_MARGIN_MS,
  }
}
