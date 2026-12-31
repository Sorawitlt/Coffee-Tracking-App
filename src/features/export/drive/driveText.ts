import type { DriveBackup } from '../../../domain/driveBackup'
import { tTh, type MessageKey, type TFunction } from '../../../i18n'
import type { DriveErrorCode } from './errors'

const ERROR_KEY: Record<DriveErrorCode, MessageKey> = {
  offline: 'drive.err.offline',
  popupBlocked: 'drive.err.popupBlocked',
  popupClosed: 'drive.err.popupClosed',
  denied: 'drive.err.denied',
  scopeMissing: 'drive.err.scopeMissing',
  signInNeeded: 'drive.err.signInNeeded',
  driveFull: 'drive.err.driveFull',
  notSetUp: 'drive.err.notSetUp',
  adminBlocked: 'drive.err.adminBlocked',
  fileGone: 'drive.err.fileGone',
  tooLarge: 'drive.err.tooLarge',
  nothingToBackUp: 'drive.err.nothingToBackUp',
  otherAccount: 'drive.err.otherAccount',
  busy: 'drive.err.busy',
  unknown: 'drive.err.unknown',
}

export const driveErrorText = (code: DriveErrorCode, t: TFunction = tTh): string => t(ERROR_KEY[code])

/** เช่น "42 บันทึกการชง · 3 เมล็ด · 5 แก้วจากเมนู" */
export const driveCountsText = (file: DriveBackup, t: TFunction = tTh): string =>
  t('drive.fileCounts', { brews: file.counts.brews ?? 0, beans: file.counts.beans ?? 0 }) +
  (file.counts.drinks ? t('backup.countsDrinks', { n: file.counts.drinks }) : '')
