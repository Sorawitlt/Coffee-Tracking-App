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

export const createDrinkT = (lang: Language): DrinkT => (key, params) => translate(DICTS[lang], th, key, params)

export function useDrinkT(): DrinkT {
  const { lang } = useI18n()
  return useMemo(() => createDrinkT(lang), [lang])
}
