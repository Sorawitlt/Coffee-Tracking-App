import { buildPlan } from '../../domain/brewPlan'
import { recipeSources, RECIPE_SOURCES_VERIFIED_AT } from '../../domain/recipeSources'
import { recipeTimeRange } from '../../domain/recipes'
import type { Recipe } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import { stepTarget, stepTitle } from '../assistant/stepText'
import { formatDuration, formatGrams } from '../format'
import { GRIND_HINT_KEY, RECIPE_SOURCE_KEY } from '../labels'
import { PressureChart } from './PressureChart'
import { recipeCaveats, recipeSummary, stepPressure, timeRangeText } from './recipeText'

const formatDate = (localDate: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${localDate}T00:00:00Z`))

/** รายละเอียดสูตรที่เลือก: คำอธิบาย ค่าหลัก กราฟแรงดัน และขั้นตอน/ที่มา (กางดูเมื่อต้องการ) */
export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { t, locale } = useI18n()
  const plan = buildPlan(recipe, { waterG: recipe.waterG })
  const summary = recipeSummary(recipe.id, t)
  const caveats = recipeCaveats(recipe.id, t)
  const sources = recipeSources(recipe.id)

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-800">
      {summary && <p className="text-sm">{summary}</p>}
      <p className="text-sm font-medium tabular-nums text-stone-700 dark:text-stone-300">
        {t('recipe.facts', { grind: t(GRIND_HINT_KEY[recipe.grindHint]), time: timeRangeText(recipeTimeRange(recipe)) })}
        {recipe.tempC !== undefined && t('recipe.factTemp', { c: formatGrams(recipe.tempC) })}
        {recipe.iceG !== undefined && t('recipe.factIce', { g: formatGrams(recipe.iceG) })}
      </p>
      <PressureChart plan={plan} />
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center text-sm font-semibold text-amber-800 dark:text-amber-400">
          {t('recipe.details')}
        </summary>
        <div className="space-y-3 text-sm">
          <ol className="divide-y divide-stone-200 dark:divide-stone-700">
            {plan.steps.map((s) => (
              <li key={s.index} className="flex items-baseline gap-3 py-1.5">
                <span className="w-12 shrink-0 tabular-nums">{formatDuration(s.startSec)}</span>
                <span className="flex-1">{stepTitle(s, t)}</span>
                <span className="text-right tabular-nums">{[stepPressure(s, t), stepTarget(s, t, recipe.method)].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ol>
          {caveats.length > 0 && (
            <div>
              <p className="font-semibold">{t('recipe.caveatTitle')}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-stone-700 dark:text-stone-300">
                {caveats.map((c) => <li key={c}>{c}</li>)}
              </ul>
            </div>
          )}
          {sources.length > 0 ? (
            <div>
              <p className="font-semibold">{t('recipe.sources')}</p>
              <ul className="mt-1 space-y-1">
                {sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-words text-amber-800 underline underline-offset-2 hover:text-amber-950 dark:text-amber-400 dark:hover:text-amber-300"
                    >
                      {src.title}
                      <span className="sr-only"> {t('catalog.newTab')}</span>
                    </a>{' '}
                    <span className="whitespace-nowrap rounded-md bg-stone-100 px-1.5 py-0.5 text-xs font-medium text-stone-700 dark:bg-stone-700 dark:text-stone-200">
                      {t(RECIPE_SOURCE_KEY[src.kind])}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">{t('recipe.verified', { date: formatDate(RECIPE_SOURCES_VERIFIED_AT, locale) })}</p>
            </div>
          ) : (
            <p className="text-stone-700 dark:text-stone-300">{t(recipe.isDefault ? 'recipe.appOwn' : 'recipe.own')}</p>
          )}
        </div>
      </details>
    </div>
  )
}
