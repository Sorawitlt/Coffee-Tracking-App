import type { Advice, Method } from '../../domain/types'
import { useT } from '../../i18n/I18nProvider'
import { describeAdvice } from './adviceText'

/** กล่องคำแนะนำของการชง — ใช้ทั้งหลังบันทึกและตอนเปิดบันทึกเดิม */
export function AdviceCard({ advice, method, heading }: { advice: Advice; method: Method; heading?: string }) {
  const t = useT()
  const view = describeAdvice(advice, method, t)
  return (
    <div className="space-y-4">
      <div
        className={`rounded-2xl border p-4 ${
          view.positive
            ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
            : 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40'
        }`}
      >
        {heading && <p className="text-sm text-stone-600 dark:text-stone-400">{heading}</p>}
        <p className="mt-1 font-medium">{view.diagnosis}</p>
        {view.action ? (
          <>
            <p className="mt-3 text-sm font-medium text-stone-600 dark:text-stone-400">{t('advice.nextTry')}</p>
            <p className="text-xl font-bold">{view.action}</p>
          </>
        ) : (
          view.fallback && <p className="mt-3 text-base font-semibold">{view.fallback}</p>
        )}
        {view.alternatives.length > 0 && (
          <div className="mt-3">
            <p className="text-sm font-medium text-stone-600 dark:text-stone-400">{t('advice.alternatives')}</p>
            <ul className="list-disc pl-5">
              {view.alternatives.map((a) => <li key={a}>{a}</li>)}
            </ul>
          </div>
        )}
      </div>
      {view.notes.map((n) => (
        <p key={n} className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-700 dark:bg-stone-800 dark:text-stone-300">
          💡 {n}
        </p>
      ))}
    </div>
  )
}
