import { StarRow } from '../../components/Stars'
import { summarizeDrinks, type DrinkLog } from '../../domain/drinks'
import type { Rating } from '../../domain/types'
import { useT } from '../../i18n/I18nProvider'
import { useDrinkT } from '../drinks/useDrinkT'

/** เมนูที่ทำกี่แก้ว เฉลี่ยกี่ดาว — แยกจากกราฟของการชง เพราะคะแนนเป็นของทั้งแก้ว ไม่ใช่ของช็อต */
export function DrinksMade({ drinks }: { drinks: readonly DrinkLog[] }) {
  const t = useT()
  const dt = useDrinkT()
  const rows = summarizeDrinks(drinks)
  if (!rows.length) return null
  return (
    <section aria-label={t('insights.drinks')} className="space-y-3">
      <h3 className="text-lg font-semibold">{t('insights.drinks')}</h3>
      <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white px-4 dark:divide-stone-700 dark:border-stone-700 dark:bg-stone-800">
        {rows.map((r) => (
          <li key={r.drink} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block font-medium">{dt(`d.${r.drink}.name`)}</span>
              <span className="text-sm text-stone-600 dark:text-stone-400">{t('insights.drinks.line', { n: r.cups })}</span>
            </span>
            {r.average === undefined
              ? <span className="text-sm text-stone-600 dark:text-stone-400">{t('insights.drinks.unrated')}</span>
              : <span className="shrink-0 font-semibold tabular-nums"><StarRow rating={Math.round(r.average) as Rating} /> {r.average}</span>}
          </li>
        ))}
      </ul>
      <p className="text-sm text-stone-600 dark:text-stone-400">{t('insights.drinks.note')}</p>
    </section>
  )
}
