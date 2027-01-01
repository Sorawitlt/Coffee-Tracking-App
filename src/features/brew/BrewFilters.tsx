import { SelectField, TextField } from '../../components/fields'
import { Button } from '../../components/Button'
import { isCupFilterActive, type CupFilter } from '../../domain/drinks'
import { METHODS, type Bean, type Method } from '../../domain/types'
import { useT } from '../../i18n/I18nProvider'
import { METHOD_LABEL } from '../labels'

interface Props {
  filter: CupFilter
  onChange: (next: CupFilter) => void
  beans: readonly Bean[]
  /** จำนวนที่แสดง / ทั้งหมด */
  shown: number
  total: number
  /** มีแก้วจากเมนูแล้ว → ให้เลือกดูแยกได้ */
  hasDrinks: boolean
  /** จำนวนแก้วที่ยังไม่ได้ให้คะแนน */
  unrated: number
}

const KINDS = [undefined, 'brew', 'drink'] as const

/** ค้นหา + ตัวกรองของรายการบันทึก — ช่องค้นหาเห็นตลอด ตัวกรองอื่นพับไว้ (ลดความรก) */
export function BrewFilters({ filter, onChange, beans, shown, total, hasDrinks, unrated }: Props) {
  const t = useT()
  const active = isCupFilterActive(filter)
  const set = (changes: Partial<CupFilter>) => onChange({ ...filter, ...changes })
  // ตัวกรองซ่อนอยู่ในส่วนที่พับ → บอกจำนวนที่ใช้อยู่ที่หัวข้อ
  const hiddenActive = [filter.method, filter.beanId, filter.minRating !== undefined, filter.bestOnly].filter(Boolean).length

  return (
    <div className="space-y-2" role="search" aria-label={t('filter.searchAria')}>
      <TextField
        label={t('filter.search')}
        type="search"
        value={filter.text ?? ''}
        placeholder={t('filter.searchPlaceholder')}
        autoComplete="off"
        onChange={(e) => set({ text: e.target.value })}
      />
      {hasDrinks && (
        <div role="group" aria-label={t('cup.kindAria')} className="grid grid-cols-3 gap-1 rounded-xl bg-stone-200 p-1 dark:bg-stone-800">
          {KINDS.map((kind) => (
            <button
              key={kind ?? 'all'}
              type="button"
              aria-pressed={filter.kind === kind}
              onClick={() => set({ kind })}
              className="min-h-12 rounded-lg px-1 text-base font-semibold text-stone-700 aria-pressed:bg-white aria-pressed:text-amber-900 aria-pressed:shadow-sm dark:text-stone-300 dark:aria-pressed:bg-stone-600 dark:aria-pressed:text-white"
            >
              {t(`cup.kind.${kind ?? 'all'}`)}
            </button>
          ))}
        </div>
      )}
      {(unrated > 0 || filter.unrated) && (
        <Button className="w-full text-sm aria-pressed:border-amber-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:aria-pressed:border-amber-500 dark:aria-pressed:bg-amber-950 dark:aria-pressed:text-amber-200" aria-pressed={filter.unrated === true} onClick={() => set({ unrated: filter.unrated ? undefined : true })}>
          ⭐ {t('cup.unratedOnly')} ({unrated})
        </Button>
      )}
      <details className="rounded-2xl border border-stone-200 px-3 dark:border-stone-700" open={hiddenActive > 0 ? true : undefined}>
        <summary className="flex min-h-12 cursor-pointer items-center text-base font-semibold">
          {t('filter.filters')}{hiddenActive > 0 ? ` (${hiddenActive})` : ''}
        </summary>
        <div className="space-y-3 pb-3">
          <div className="grid grid-cols-2 gap-3">
            <SelectField label={t('common.method')} value={filter.method ?? ''} onChange={(e) => set({ method: (e.target.value || undefined) as Method | undefined })}>
              <option value="">{t('common.allMethods')}</option>
              {METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </SelectField>
            <SelectField label={t('common.bean')} value={filter.beanId ?? ''} onChange={(e) => set({ beanId: e.target.value || undefined })}>
              <option value="">{t('common.allBeans')}</option>
              {beans.map((b) => <option key={b.id} value={b.id}>{b.name}{b.archived ? ` (${t('bean.archive')})` : ''}</option>)}
            </SelectField>
          </div>
          <SelectField
            label={t('filter.minRating')}
            value={filter.minRating === undefined ? '' : String(filter.minRating)}
            onChange={(e) => set({ minRating: e.target.value ? Number(e.target.value) : undefined })}
          >
            <option value="">{t('filter.anyRating')}</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{t('filter.ratingOption', { stars: '★'.repeat(n), n })}</option>)}
          </SelectField>
          <label className="flex min-h-12 items-center gap-3 text-base">
            <input type="checkbox" checked={filter.bestOnly ?? false} onChange={(e) => set({ bestOnly: e.target.checked || undefined })} className="size-6 accent-amber-700" />
            {t('filter.bestOnly')}
          </label>
        </div>
      </details>
      {active && (
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="text-sm text-stone-600 dark:text-stone-400">{t('filter.shown', { shown, total })}</p>
          <Button variant="ghost" onClick={() => onChange({})}>{t('filter.clear')}</Button>
        </div>
      )}
    </div>
  )
}
