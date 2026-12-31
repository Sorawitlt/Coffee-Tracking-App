import { useMemo } from 'react'
import type { Language } from '../../domain/types'
import { translate, type MessageParams } from '../../i18n'
import { useI18n } from '../../i18n/I18nProvider'
import en from './text/en.json'
import th from './text/th.json'

/** ข้อความของเมนู — แยกพจนานุกรมและโหลดพร้อมหน้าคู่มือ เหมือน `useGuideT` */
export type DrinkKey = keyof typeof th
export type DrinkT = (key: DrinkKey, params?: MessageParams) => string

const DICTS: Record<Language, Record<string, string>> = { th, en }

/** ตัวเลขกับหน่วยติดกันเสมอ ไม่ให้ "g" ตกไปอยู่บรรทัดใหม่ตัวเดียว */
export const createDrinkT = (lang: Language): DrinkT =>
  (key, params) => translate(DICTS[lang], th, key, params).replace(/(\d) (?=(?:g|ml|°C)(?![a-z]))/g, '$1\u00a0')

export function useDrinkT(): DrinkT {
  const { lang } = useI18n()
  return useMemo(() => createDrinkT(lang), [lang])
}
