import {
  DRIVE_APP, DRIVE_FOLDER_NAME, DRIVE_KIND_BACKUP, DRIVE_KIND_FOLDER, driveFileName, driveProperties, sortBackups, toDriveBackup,
  type DriveBackup, type DriveDevice, type RawDriveFile,
} from '../../../domain/driveBackup'
import type { BackupFile } from '../../../domain/backup'
import { MAX_BACKUP_BYTES, MIME_JSON } from '../files'
import { DriveError, type DriveErrorCode } from './errors'
import { currentToken, forgetToken } from './googleAuth'

/** เรียก Google Drive API v3 เท่าที่ใช้ (fetch ตรง ๆ ไม่มีไลบรารี) — ข้อผิดพลาดทุกชนิดออกมาเป็น `DriveError` */

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const FILE_FIELDS = 'id,name,size,appProperties'
/** เพดานของการอัปโหลดแบบ multipart ครั้งเดียว (Google กำหนด 5 MB) — ราวหมื่นบันทึกการชง */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const TIMEOUT_MS = 30_000

/** 403 ของ Drive มีหลายความหมาย ต้องอ่านเหตุผลในเนื้อคำตอบ */
const REASONS: Record<string, DriveErrorCode> = {
  storageQuotaExceeded: 'driveFull',
  accessNotConfigured: 'notSetUp',
  SERVICE_DISABLED: 'notSetUp',
  domainPolicy: 'adminBlocked',
  rateLimitExceeded: 'busy',
  userRateLimitExceeded: 'busy',
  dailyLimitExceeded: 'busy',
  insufficientPermissions: 'scopeMissing',
  ACCESS_TOKEN_SCOPE_INSUFFICIENT: 'scopeMissing',
  appNotAuthorizedToFile: 'fileGone',
  insufficientFilePermissions: 'fileGone',
}

async function errorFrom(res: Response): Promise<DriveError> {
  if (res.status === 401) {
    forgetToken()
    return new DriveError('signInNeeded')
  }
  let reasons: string[] = []
  try {
    const { error } = (await res.json()) as {
      error?: { errors?: { reason?: string }[]; details?: { reason?: string }[] }
    }
    reasons = [...(error?.errors ?? []), ...(error?.details ?? [])].flatMap((e) => e.reason ?? [])
  } catch {
    // เนื้อคำตอบไม่ใช่ JSON → ใช้แค่รหัสสถานะ
  }
  const detail = `${res.status} ${reasons.join(',')}`
  const known = reasons.map((r) => REASONS[r]).find(Boolean)
  if (known) return new DriveError(known, detail)
  if (res.status === 404) return new DriveError('fileGone', detail)
  if (res.status === 429 || res.status >= 500) return new DriveError('busy', detail)
  return new DriveError('unknown', detail)
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const token = currentToken()
  if (!token) throw new DriveError('signInNeeded')
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(url, { ...init, signal: abort.signal, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
  } catch (err) {
    throw new DriveError(abort.signal.aborted ? 'busy' : 'offline', String(err))
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) throw await errorFrom(res)
  return res
}

const json = async <T>(url: string, init?: RequestInit): Promise<T> => (await call(url, init)).json() as Promise<T>

const withParams = (url: string, params: Record<string, string>) => `${url}?${new URLSearchParams(params)}`

export interface DriveAccount {
  /** รหัสบัญชีที่ไม่เปลี่ยนแม้เปลี่ยนอีเมล */
  id: string
  email: string
}

export async function getAccount(): Promise<DriveAccount> {
  const { user } = await json<{ user?: { permissionId?: string; emailAddress?: string } }>(
    withParams(`${API}/about`, { fields: 'user(permissionId,emailAddress)' }),
  )
  return { id: user?.permissionId ?? '', email: user?.emailAddress ?? '' }
}

const ours = (kind: string) =>
  `appProperties has { key='app' and value='${DRIVE_APP}' } and appProperties has { key='kind' and value='${kind}' } and trashed=false`

/** ไฟล์สำรองทั้งหมดของแอปนี้ใน Drive (ใหม่ → เก่า) */
export async function listBackups(): Promise<DriveBackup[]> {
  const files: RawDriveFile[] = []
  let pageToken: string | undefined
  do {
    const page = await json<{ files?: RawDriveFile[]; nextPageToken?: string }>(
      withParams(`${API}/files`, {
        q: ours(DRIVE_KIND_BACKUP),
        fields: `nextPageToken,files(${FILE_FIELDS})`,
        pageSize: '200',
        ...(pageToken ? { pageToken } : {}),
      }),
    )
    files.push(...(page.files ?? []))
    pageToken = page.nextPageToken
  } while (pageToken)
  return sortBackups(files.flatMap((f) => toDriveBackup(f) ?? []))
}

/** โฟลเดอร์ "Brew Log" ใน My Drive — ไม่มีก็สร้างใหม่ */
async function backupFolder(): Promise<string> {
  const { files } = await json<{ files?: { id: string }[] }>(
    withParams(`${API}/files`, { q: ours(DRIVE_KIND_FOLDER), fields: 'files(id)', pageSize: '1' }),
  )
  if (files?.[0]) return files[0].id
  const created = await json<{ id: string }>(withParams(`${API}/files`, { fields: 'id' }), {
    method: 'POST',
    headers: { 'Content-Type': MIME_JSON },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: FOLDER_MIME,
      appProperties: { app: DRIVE_APP, kind: DRIVE_KIND_FOLDER },
    }),
  })
  return created.id
}

/**
 * อัปโหลดไฟล์สำรอง — `replaceId` = อัปเดตไฟล์เดิม, ไม่ใส่ = สร้างไฟล์ใหม่
 * ข้อมูลกำกับและเนื้อไฟล์ไปในคำขอเดียว จึงไม่มีสภาพ "ป้ายใหม่ เนื้อเก่า" · ตรวจขนาดที่ Drive ได้รับก่อนถือว่าสำเร็จ
 */
export async function uploadBackup(file: BackupFile, device: DriveDevice, replaceId?: string): Promise<DriveBackup> {
  const content = new Blob([JSON.stringify(file)], { type: MIME_JSON })
  if (content.size > MAX_UPLOAD_BYTES) throw new DriveError('tooLarge')
  const meta = {
    name: driveFileName(file.exportedAt, device.label),
    mimeType: MIME_JSON,
    appProperties: driveProperties(file, device),
    ...(replaceId ? {} : { parents: [await backupFolder()] }),
  }
  const boundary = `brewlog${crypto.getRandomValues(new Uint32Array(4)).join('')}`
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
    `--${boundary}\r\nContent-Type: ${MIME_JSON}\r\n\r\n`,
    content,
    `\r\n--${boundary}--`,
  ])
  const raw = await json<RawDriveFile>(
    withParams(replaceId ? `${UPLOAD}/files/${encodeURIComponent(replaceId)}` : `${UPLOAD}/files`, {
      uploadType: 'multipart',
      fields: FILE_FIELDS,
    }),
    { method: replaceId ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body },
  )
  const saved = toDriveBackup(raw)
  if (!saved || saved.size !== content.size) throw new DriveError('unknown', 'upload incomplete')
  return saved
}

export async function downloadBackup(file: DriveBackup): Promise<string> {
  if (file.size > MAX_BACKUP_BYTES) throw new DriveError('tooLarge')
  return (await call(withParams(`${API}/files/${encodeURIComponent(file.id)}`, { alt: 'media' }))).text()
}

/** ย้ายลงถังขยะของ Drive (ไม่ลบถาวร) */
export async function trashBackup(id: string): Promise<void> {
  await call(withParams(`${API}/files/${encodeURIComponent(id)}`, { fields: 'id' }), {
    method: 'PATCH',
    headers: { 'Content-Type': MIME_JSON },
    body: JSON.stringify({ trashed: true }),
  })
}
