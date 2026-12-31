import type { ReactNode } from 'react'
import { countData, useLive } from '../../db'
import { backupCounts, type ParsedBackup } from '../../domain/backup'
import { Button } from '../../components/Button'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDateTime } from '../format'
import { countsText } from './backupText'

interface Props {
  sourceName: string
  backup: ParsedBackup
  /** ข้อความเตือนก่อนยืนยัน */
  warning: string
  onConfirm: () => void
  onCancel: () => void
  /** สถานะ/ข้อความเพิ่มก่อนแถวปุ่ม */
  note?: ReactNode
  /** ปุ่มเพิ่มระหว่าง "ยืนยัน" กับ "ยกเลิก" */
  extraAction?: ReactNode
  disabled?: boolean
}

/** กล่องยืนยันก่อนแทนที่ข้อมูลทั้งหมด: ในไฟล์มีอะไร เทียบกับในเครื่องตอนนี้ — ใช้ทั้งไฟล์ในเครื่องและไฟล์จาก Drive */
export function RestoreConfirm({ sourceName, backup, warning, onConfirm, onCancel, note, extraAction, disabled }: Props) {
  const { t, locale } = useI18n()
  const current = useLive(countData)

  return (
    <div role="group" aria-label={t('restore.confirmAria')} className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950">
      <p className="font-semibold text-red-900 dark:text-red-200">{t('restore.confirmTitle')}</p>
      <dl className="space-y-1 text-sm text-stone-900 dark:text-stone-100">
        <div>
          <dt className="font-medium break-words">{t('restore.inFile', { file: sourceName, when: formatDateTime(backup.exportedAt, new Date(), locale) })}</dt>
          <dd>{countsText(backupCounts(backup), t)}</dd>
        </div>
        <div>
          <dt className="font-medium">{t('restore.onDevice')}</dt>
          <dd>{current ? countsText(current, t) : '…'}</dd>
        </div>
      </dl>
      <p className="text-sm text-red-900 dark:text-red-200">{warning}</p>
      {note}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" disabled={disabled} onClick={onConfirm}>{t('restore.confirmBtn')}</Button>
        {extraAction}
        <Button variant="ghost" disabled={disabled} onClick={onCancel}>{t('common.cancel')}</Button>
      </div>
    </div>
  )
}
