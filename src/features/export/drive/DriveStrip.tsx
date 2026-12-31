import { useEffect } from 'react'
import { Button } from '../../../components/Button'
import { localDay } from '../../../domain/driveBackup'
import { useT } from '../../../i18n/I18nProvider'
import { driveErrorText } from './driveText'
import { backupToDrive, snoozeDrive, type DriveView } from './driveStore'
import { loadGoogle } from './googleAuth'

/** แถบชวนแตะหนึ่งครั้งเพื่อสำรองของที่ค้าง (เมื่อ `needsDriveTap`) */
export function DriveStrip({ view, onOpen }: { view: DriveView; onOpen: () => void }) {
  const t = useT()
  // โหลดล่วงหน้า เพื่อให้หน้าต่าง Google เปิดได้ทันทีที่แตะ · โหลดไม่ได้ (ออฟไลน์) = ลองใหม่ตอนแตะ
  useEffect(() => {
    loadGoogle().catch(() => {})
  }, [])

  return (
    <section
      aria-label={t('drive.strip.aria')}
      className="mb-4 rounded-2xl border border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-800"
    >
      <p className="font-semibold">{t('drive.strip.title')}</p>
      <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">{t('drive.strip.body')}</p>
      {view.error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-800 dark:text-red-200">{driveErrorText(view.error, t)}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {view.error === 'otherAccount' ? (
          <Button variant="primary" onClick={onOpen}>{t('drive.strip.open')}</Button>
        ) : (
          <Button variant="primary" disabled={view.job !== undefined && view.job !== 'signIn'} onClick={() => void backupToDrive({ tap: true })}>
            {t(view.job ? 'drive.working' : 'drive.backup')}
          </Button>
        )}
        <Button variant="ghost" onClick={() => snoozeDrive(localDay(new Date().toISOString()))}>{t('banner.later')}</Button>
      </div>
    </section>
  )
}
