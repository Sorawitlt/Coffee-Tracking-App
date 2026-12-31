import { useMemo } from 'react'
import type { Language } from '../../domain/types'
import { translate, type MessageParams } from '../../i18n'
import { useI18n } from '../../i18n/I18nProvider'
import en from './text/en.json'
import th from './text/th.json'

/**
 * ข้อความของคู่มือ แยกจากพจนานุกรมหลัก เพราะยาวและใช้เฉพาะหน้านี้
 * → โหลดพร้อมก้อนของหน้าคู่มือ ไม่ถ่วงการเปิดแอป (กติกาคีย์ th/en ตรงกันบังคับด้วย `guideText.test.ts`)
 */
export type GuideKey = keyof typeof th
export type GuideT = (key: GuideKey, params?: MessageParams) => string

const DICTS: Record<Language, Record<string, string>> = { th, en }

export const createGuideT = (lang: Language): GuideT => (key, params) => translate(DICTS[lang], th, key, params)

export function useGuideT(): GuideT {
  const { lang } = useI18n()
  return useMemo(() => createGuideT(lang), [lang])
}

/** ข้อความแบบรายการ `prefix.1`, `prefix.2`, … จนกว่าจะหมด */
export function guideList(prefix: string, gt: GuideT): string[] {
  const out: string[] = []
  for (let i = 1; Object.hasOwn(th, `${prefix}.${i}`); i++) out.push(gt(`${prefix}.${i}` as GuideKey))
  return out
}
