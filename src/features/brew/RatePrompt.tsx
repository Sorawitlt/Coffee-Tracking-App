import { useState } from 'react'
import { listBeans, listBrews, listDrinks, updateBrew, updateDrink, useLive } from '../../db'
import { Button } from '../../components/Button'
import { cupNeedsRating, listCups, type Cup } from '../../domain/drinks'
import { useI18n } from '../../i18n/I18nProvider'
import { useDrinkT } from '../drinks/useDrinkT'
import { formatDateTime } from '../format'
import { METHOD_LABEL } from '../labels'
import type { CupRef } from './CupView'

/** แก้วที่ยังค้างให้คะแนน ล่าสุดก่อน (`undefined` = กำลังโหลด) */
export function useUnrated(): Cup[] | undefined {
  return useLive(async () => listCups(await listBrews(), await listDrinks()).filter(cupNeedsRating))
}

/** เลิกเตือนแก้วนี้ */
export const skipRating = (cup: Cup): Promise<unknown> =>
  cup.kind === 'drink' ? updateDrink(cup.id, { needsRating: undefined }) : updateBrew(cup.id, { needsRating: undefined })

interface Props {
  onRate: (cup: CupRef) => void
  onSeeAll: () => void
}

/** เตือนบนหน้าแรก: แก้วล่าสุดยังไม่ได้ให้คะแนน — แตะแล้วเปิดช่องให้คะแนนของแก้วนั้นเลย */
export function RatePrompt({ onRate, onSeeAll }: Props) {
  const { t, locale } = useI18n()
  const dt = useDrinkT()
  const cups = useUnrated()
  const beans = useLive(() => listBeans({ includeArchived: true }))
  const [failed, setFailed] = useState(false)
  if (!cups?.length || !beans) return null
  const [cup] = cups
  const name = cup.kind === 'drink' ? dt(`d.${cup.drink.drink}.name`) : METHOD_LABEL[cup.brew.method]
  const beanId = cup.brew?.beanId ?? (cup.kind === 'drink' ? cup.drink.beanId : undefined)
  const bean = beans.find((b) => b.id === beanId)?.name
  return (
    <section aria-label={t('rate.aria')} className="mb-4 space-y-3 rounded-2xl border border-amber-400 bg-amber-50 p-4 dark:border-amber-600 dark:bg-amber-950/40">
      <div>
        <p className="font-semibold">⭐ {t('rate.prompt', { name })}</p>
        <p className="text-sm text-stone-700 dark:text-stone-300">{formatDateTime(cup.at, new Date(), locale)}{bean && ` · ${bean}`}</p>
      </div>
      {failed && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-200">{t('common.errorRetry')}</p>}
      <div className="flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => onRate({ kind: cup.kind, id: cup.id, rate: true })}>{t('rate.now')}</Button>
        <Button aria-label={t('rate.skipAria')} onClick={() => { skipRating(cup).catch(() => setFailed(true)) }}>{t('rate.skipShort')}</Button>
      </div>
      {cups.length > 1 && <Button variant="ghost" className="w-full text-sm" onClick={onSeeAll}>{t('rate.more', { n: cups.length - 1 })}</Button>}
    </section>
  )
}
