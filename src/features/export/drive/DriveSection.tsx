import { useEffect, useState } from 'react'
import { Button } from '../../../components/Button'
import type { ParsedBackup } from '../../../domain/backup'
import type { DriveBackup } from '../../../domain/driveBackup'
import type { TFunction } from '../../../i18n'
import { useI18n } from '../../../i18n/I18nProvider'
import { formatDateTime } from '../../format'
import { backupErrorText, countsText, type Message } from '../backupText'
import { RestoreConfirm } from '../RestoreConfirm'
import { driveCountsText, driveErrorText } from './driveText'
import {
  backupToDrive, disconnectDrive, dismissNewer, fetchDriveBackup, openDriveBackups, restoreFromDrive, setAutoBackup, switchToOtherAccount,
} from './driveStore'
import { loadGoogle } from './googleAuth'
import { useDrive } from './useDrive'

/** จำนวนไฟล์ที่แสดงก่อนกด "ดูไฟล์เก่ากว่านี้" */
const FIRST_FILES = 5

const MUTED = 'text-sm text-stone-600 dark:text-stone-400'
const OK = 'rounded-xl bg-green-50 p-3 text-sm font-medium text-green-900 dark:bg-green-950 dark:text-green-200'
const ALERT = 'rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200'
const INFO = 'space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-stone-900 dark:border-amber-700 dark:bg-amber-950 dark:text-stone-100'

/** สำรองขึ้น Google Drive และนำกลับ — แสดงเฉพาะเมื่อตั้งค่ารหัสไคลเอนต์แล้ว (ดู `config.ts`) */
export function DriveSection() {
  const { t, locale } = useI18n()
  const view = useDrive()
  const { device, job, error } = view
  const [listOpen, setListOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [picked, setPicked] = useState<{ file: DriveBackup; backup: ParsedBackup }>()
  const [done, setDone] = useState<Message>()
  const [badFile, setBadFile] = useState<Message>()

  // โหลดสคริปต์ของ Google ล่วงหน้า เพื่อให้หน้าต่างเปิดได้ทันทีที่แตะ · ออฟไลน์ = ลองใหม่ตอนแตะ
  useEffect(() => {
    loadGoogle().catch(() => {})
  }, [])

  const when = (iso: string) => formatDateTime(iso, new Date(), locale)
  // ระหว่างรอหน้าต่าง Google ยังแตะซ้ำได้ เผื่อหน้าต่างหายไปโดยไม่ส่งสัญญาณ
  const blocked = job !== undefined && job !== 'signIn'
  const reset = () => {
    setDone(undefined)
    setBadFile(undefined)
    setPicked(undefined)
  }

  async function backUp() {
    reset()
    setListOpen(false)
    const file = await backupToDrive({ tap: true })
    if (file) setDone(() => (tt: TFunction) => tt('drive.backupDone'))
  }

  async function openList() {
    reset()
    setShowAll(false)
    if (await openDriveBackups()) setListOpen(true)
  }

  async function pick(file: DriveBackup) {
    reset()
    const result = await fetchDriveBackup(file)
    if (!result) return
    if (result.ok) setPicked({ file, backup: result.backup })
    else setBadFile(() => (tt: TFunction) => backupErrorText(result.error, tt))
  }

  async function confirm() {
    if (!picked) return
    const counts = await restoreFromDrive(picked.file, picked.backup)
    if (!counts) return // ข้อผิดพลาดแสดงจาก view.error · กล่องยืนยันยังอยู่ให้ลองใหม่
    setPicked(undefined)
    setListOpen(false)
    setDone(() => (tt: TFunction) => tt('restore.done', { counts: countsText(counts, tt) }))
  }

  const files = view.files ?? []
  const shown = showAll ? files : files.slice(0, FIRST_FILES)

  return (
    <div className="space-y-3">
      {!device.account ? (
        <p className={MUTED}>{t('drive.intro')}</p>
      ) : (
        <div className="space-y-1 text-sm">
          <p className="break-words">{t('drive.account')} <strong>{device.account.email}</strong></p>
          <p data-testid="drive-last">
            {t('drive.last')} <strong>{device.backedUpAt ? when(device.backedUpAt) : t('data.never')}</strong>
          </p>
          {view.dirty !== undefined && (
            <p data-testid="drive-status" className={view.dirty ? '' : 'text-green-800 dark:text-green-300'}>
              {t(view.dirty ? 'drive.dirty' : 'drive.clean')}
            </p>
          )}
        </div>
      )}

      {job && <p role="status" className={MUTED}>{t(`drive.job.${job}`)}</p>}
      {done && !job && <p role="status" className={OK}>{done(t)}</p>}
      {badFile && !job && <p role="alert" className={ALERT}>{badFile(t)}</p>}

      {error === 'otherAccount' && view.otherAccount && device.account ? (
        <div role="alert" className={INFO}>
          <p className="break-words">{t('drive.other.body', { now: view.otherAccount.email, before: device.account.email })}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void backUp()}>{t('drive.other.retry')}</Button>
            <Button variant="ghost" onClick={switchToOtherAccount}>{t('drive.other.use')}</Button>
          </div>
        </div>
      ) : (
        error && !job && <p role="alert" className={ALERT}>{driveErrorText(error, t)}{picked ? ` ${t('drive.nothingReplaced')}` : ''}</p>
      )}

      {view.newer && !listOpen && !picked && (
        <div className={INFO}>
          <p>{t('drive.newer', { device: view.newer.deviceLabel, when: when(view.newer.exportedAt) })}</p>
          <p>{t('drive.noMerge')}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={blocked} onClick={() => void openList()}>{t('drive.newerOpen')}</Button>
            <Button variant="ghost" onClick={dismissNewer}>{t('drive.newerKeep')}</Button>
          </div>
        </div>
      )}

      <Button variant="primary" className="w-full" disabled={blocked} onClick={() => void backUp()}>
        {t('drive.backup')}
      </Button>
      <Button className="w-full" disabled={blocked} aria-expanded={listOpen} onClick={() => (listOpen ? setListOpen(false) : void openList())}>
        {t(listOpen ? 'drive.closeList' : 'drive.openList')}
      </Button>

      {listOpen && !picked && (
        files.length === 0 ? (
          <p className={MUTED}>{t('drive.noFiles')}</p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('drive.pickFile')}</p>
            <ul className="space-y-2">
              {shown.map((file) => (
                <li key={file.id}>
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={() => void pick(file)}
                    className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 py-2 text-left hover:bg-stone-100 disabled:opacity-50 dark:border-stone-600 dark:bg-stone-800 dark:hover:bg-stone-700"
                  >
                    <span className="block font-semibold">{when(file.exportedAt)}</span>
                    <span className="block text-sm text-stone-600 dark:text-stone-400">
                      {file.deviceId === device.deviceId ? t('drive.thisDevice') : file.deviceLabel} · {driveCountsText(file, t)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {files.length > shown.length && (
              <Button variant="ghost" onClick={() => setShowAll(true)}>{t('drive.showAll', { n: files.length - shown.length })}</Button>
            )}
          </div>
        )
      )}

      {picked && (
        <RestoreConfirm
          sourceName={picked.file.name}
          backup={picked.backup}
          warning={t('drive.safeRestore')}
          disabled={blocked}
          onConfirm={() => void confirm()}
          onCancel={() => setPicked(undefined)}
        />
      )}

      {device.account && (
        <>
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              role="switch"
              checked={device.auto}
              onChange={(e) => setAutoBackup(e.currentTarget.checked)}
              className="size-6 shrink-0 accent-amber-800 dark:accent-amber-500"
            />
            <span className="font-medium">{t('drive.auto')}</span>
          </label>
          <p className={MUTED}>{t('drive.autoHint')}</p>
          <Button
            variant="ghost"
            onClick={() => {
              reset()
              setListOpen(false)
              disconnectDrive()
            }}
          >
            {t('drive.disconnect')}
          </Button>
        </>
      )}
    </div>
  )
}
