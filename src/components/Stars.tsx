import type { Rating } from '../domain/types'
import { useT } from '../i18n/I18nProvider'

const STARS: Rating[] = [1, 2, 3, 4, 5]

/** ปุ่มให้ดาว 1–5 — แตะดาวเดิมซ้ำ = ล้าง */
export function StarPicker({ label, value, onChange }: { label: string; value?: Rating; onChange: (next?: Rating) => void }) {
  const t = useT()
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-sm font-medium text-stone-700 dark:text-stone-300">{label}</p>
      <div className="flex gap-1">
        {STARS.map((n) => (
          <button
            key={n}
            type="button"
            aria-label={t('common.stars', { n })}
            aria-pressed={value === n}
            onClick={() => onChange(value === n ? undefined : n)}
            className={`min-h-12 flex-1 rounded-xl border text-2xl leading-none ${
              value !== undefined && n <= value
                ? 'border-amber-600 bg-amber-100 text-amber-700 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-300'
                : 'border-stone-300 bg-white text-stone-500 hover:bg-stone-100 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-400 dark:hover:bg-stone-700'
            }`}
          >
            <span aria-hidden>{value !== undefined && n <= value ? '★' : '☆'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** ดาวที่ให้ไว้ (อ่านอย่างเดียว) */
export function StarRow({ rating }: { rating: Rating }) {
  const t = useT()
  return (
    <span role="img" aria-label={t('common.stars', { n: rating })} className="text-amber-600 dark:text-amber-400">
      {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
    </span>
  )
}
