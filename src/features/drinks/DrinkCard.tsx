import { Button } from '../../components/Button'
import { StarRow } from '../../components/Stars'
import { getDrink, type DrinkLog } from '../../domain/drinks'
import type { Bean, Brew } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDateTime, formatDuration, formatGrams } from '../format'
import { partName, tasteLabel, SUMMARY_PARTS } from './drinkText'
import { useDrinkT } from './useDrinkT'

interface Props {
  drink: DrinkLog
  /** ช็อต/ดริปของแก้วนี้ (แก้วเก่าไม่ได้ผูกไว้) */
  brew?: Brew
  bean?: Bean
  /** คำแนะนำของแก้วหน้า บรรทัดเดียว */
  advice?: string
  onOpen: () => void
  onRate: () => void
  onAgain: () => void
}

/** การ์ดแก้วเมนูในแท็บบันทึก — หน้าตาเดียวกับการ์ดการชง */
export function DrinkCard({ drink, brew, bean, advice, onOpen, onRate, onAgain }: Props) {
  const { t, locale } = useI18n()
  const dt = useDrinkT()
  const spec = getDrink(drink.drink)
  const name = dt(`d.${drink.drink}.name`)
  const shot = brew && [
    `${dt(`w.${spec.base}` as 'w.espresso')} ${formatGrams(brew.doseG)} → ${formatGrams(brew.yieldG || brew.waterG)}\u00a0g`,
    brew.totalTimeSec !== undefined && formatDuration(brew.totalTimeSec),
    brew.grindSetting !== undefined && t('brew.card.grind', { value: formatGrams(brew.grindSetting) }),
  ].filter(Boolean).join(' · ')
  return (
    <article className="rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-700 dark:bg-stone-800">
      <button type="button" onClick={onOpen} className="block w-full rounded-t-2xl p-4 text-left hover:bg-stone-50 dark:hover:bg-stone-700/50">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 truncate text-lg font-semibold">
            <span className="sr-only">{t('cup.open')}</span> {name}{bean && ` · ${bean.name}`}
          </h3>
          <time dateTime={drink.madeAt} className="shrink-0 text-sm text-stone-500 dark:text-stone-400">{formatDateTime(drink.madeAt, new Date(), locale)}</time>
        </div>
        {(drink.rating || brew?.isBest) && (
          <p className="mt-1 text-base">
            {drink.rating && <StarRow rating={drink.rating} />}
            {brew?.isBest && <span className="ml-2 font-semibold text-amber-800 dark:text-amber-300">{t('brew.card.best')}</span>}
          </p>
        )}
        <p className="mt-1 text-base tabular-nums">
          {SUMMARY_PARTS.filter((p) => drink.amounts[p] && !(p === 'coffee' && drink.amounts.shot)).map((p) => `${partName(p, drink.settings, dt)} ${formatGrams(drink.amounts[p]!)}\u00a0g`).join(' · ')}
        </p>
        {shot && <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{shot}</p>}
        {drink.taste && <p className="mt-1 text-sm font-medium">{tasteLabel(drink.taste, spec, dt)}</p>}
        {advice && <p className="mt-1 text-sm font-medium text-amber-900 dark:text-amber-300">{t('advice.cardLine', { what: advice })}</p>}
      </button>
      <div className="border-t border-stone-100 p-2 dark:border-stone-700">
        {drink.needsRating
          ? <Button variant="primary" className="w-full" onClick={onRate}>{t('rate.now')}</Button>
          : <Button variant="ghost" className="w-full" onClick={onAgain} aria-label={t('cup.againAria', { name })}>{t('cup.again')}</Button>}
      </div>
    </article>
  )
}
