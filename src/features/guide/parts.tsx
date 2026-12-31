import type { ReactNode } from 'react'
import { GUIDE_VERIFIED_AT, METHOD_GUIDES, SCALE_KEYS } from '../../domain/guide'
import type { RecipeSource } from '../../domain/recipeSources'
import type { Method } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import { RECIPE_SOURCE_KEY } from '../labels'
import { useGuideT } from './useGuideT'

export function Card({ title, children, level = 3 }: { title: string; children: ReactNode; level?: 2 | 3 }) {
  const Heading = `h${level}` as const
  return (
    <section aria-label={title} className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-800">
      <Heading className="text-lg font-bold">{title}</Heading>
      {children}
    </section>
  )
}

export const LINK =
  'break-words text-amber-800 underline underline-offset-2 hover:text-amber-950 dark:text-amber-400 dark:hover:text-amber-300'

export const CHIP = 'whitespace-nowrap rounded-md bg-stone-100 px-1.5 py-0.5 text-xs font-medium text-stone-700 dark:bg-stone-700 dark:text-stone-200'

/** ลิงก์ออกนอกแอป (เปิดแท็บใหม่) */
export function OutLink({ href, children, short = false }: { href: string; children: ReactNode; short?: boolean }) {
  const gt = useGuideT()
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={short ? `${LINK} whitespace-nowrap` : LINK}>
      {children}
      <span className="sr-only"> {gt('m.newTab')}</span>
    </a>
  )
}

/** ระดับ 1–5 เป็นแถบ 5 ช่อง + คำบอกปลายสองด้าน (ไม่พึ่งสีอย่างเดียว) */
export function Meter({ value, label, low, high }: { value: number; label: string; low?: string; high?: string }) {
  const gt = useGuideT()
  return (
    <div>
      <div role="img" aria-label={gt('scale.aria', { label, n: value })} className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={`h-2.5 rounded-full ${n <= value ? 'bg-amber-700 dark:bg-amber-500' : 'bg-stone-200 dark:bg-stone-600'}`} />
        ))}
      </div>
      {low && high && (
        <div aria-hidden className="mt-0.5 flex justify-between text-xs text-stone-600 dark:text-stone-400">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </div>
  )
}

export function ScaleTable({ method }: { method: Method }) {
  const gt = useGuideT()
  return (
    <div className="space-y-2">
      <dl className="space-y-2">
        {SCALE_KEYS.map((k) => (
          <div key={k} className="grid grid-cols-[6.5rem_1fr] items-start gap-3">
            <dt className="text-sm font-medium">{gt(`scale.${k}`)}</dt>
            <dd><Meter value={METHOD_GUIDES[method].scale[k]} label={gt(`scale.${k}`)} low={gt(`scale.${k}.low`)} high={gt(`scale.${k}.high`)} /></dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-stone-600 dark:text-stone-400">{gt('scale.note')}</p>
    </div>
  )
}

export const formatDay = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

export function Sources({ sources, title, verifiedAt = GUIDE_VERIFIED_AT }: { sources: readonly RecipeSource[]; title: string; verifiedAt?: string }) {
  const { t, locale } = useI18n()
  const gt = useGuideT()
  return (
    <details className="rounded-2xl border border-stone-200 bg-white px-4 dark:border-stone-700 dark:bg-stone-800">
      <summary className="flex min-h-12 cursor-pointer items-center text-base font-semibold">{title}</summary>
      <ul className="space-y-2 pb-3 text-sm">
        {sources.map((src) => (
          <li key={src.url}>
            <OutLink href={src.url}>{src.title}</OutLink> <span className={CHIP}>{t(RECIPE_SOURCE_KEY[src.kind])}</span>
          </li>
        ))}
      </ul>
      <p className="pb-4 text-xs text-stone-600 dark:text-stone-400">{gt('m.verified', { date: formatDay(verifiedAt, locale) })}</p>
    </details>
  )
}

/** ปุ่มเลือก 1 อย่างจากหลายอย่าง — ข้อความยาวกว่า `ChoiceGroup` จึงใช้ 2 หรือ 3 คอลัมน์ */
export function Pick<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-stone-700 dark:text-stone-300">{label}</legend>
      <div className={`grid gap-2 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className="min-h-12 rounded-xl border border-stone-300 bg-white px-2 text-sm font-semibold leading-tight text-stone-800 hover:bg-stone-100 aria-pressed:border-amber-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700 dark:aria-pressed:border-amber-500 dark:aria-pressed:bg-amber-950 dark:aria-pressed:text-amber-200"
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
