import { Button } from '../../components/Button'
import { StarRow } from '../../components/Stars'
import type { DrinkLog, DrinkSettings, DrinkSpec } from '../../domain/drinks'
import type { Bean } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDateTime, formatGrams } from '../format'
import { Card } from '../guide/parts'
import { SUMMARY_PARTS, partName, tasteLabel } from './drinkText'
import { useDrinkT } from './useDrinkT'

const SHOWN = 5

/** แก้วที่ผ่านมาของเมนูนี้ (ทุกถุง) ล่าสุดก่อน */
export function DrinkHistory({ spec, logs, beans, onUse, onOpen }: {
  spec: DrinkSpec
  logs: readonly DrinkLog[]
  beans: readonly Bean[]
  onUse: (settings: DrinkSettings) => void
  /** เปิดแก้วนี้ในแท็บบันทึก */
  onOpen?: (id: string) => void
}) {
  const { locale } = useI18n()
  const dt = useDrinkT()
  if (!logs.length) return null
  return (
    <Card title={dt('h.title')}>
      <ul className="divide-y divide-stone-200 dark:divide-stone-700">
        {logs.slice(0, SHOWN).map((log) => {
          const when = formatDateTime(log.madeAt, new Date(), locale)
          const bean = log.beanId && beans.find((b) => b.id === log.beanId)?.name
          return (
            <li key={log.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <p className="text-sm text-stone-600 dark:text-stone-400">{when}{bean && ` · ${bean}`} · {log.settings.sizeMl}{'\u00a0'}ml</p>
              <p className="text-sm tabular-nums">
                {SUMMARY_PARTS.filter((p) => log.amounts[p] && !(p === 'coffee' && log.amounts.shot)).map((p) => `${partName(p, log.settings, dt)} ${formatGrams(log.amounts[p]!)}\u00a0g`).join(' · ')}
              </p>
              {log.rating && <p><StarRow rating={log.rating} /></p>}
              {log.taste && (
                <p className="font-medium">
                  {tasteLabel(log.taste, spec, dt)}
                  {log.advice && log.advice.kind !== 'keep' && <span className="font-normal"> · {dt('h.fixed', { what: dt(`a.${log.advice.kind}.do`) })}</span>}
                </p>
              )}
              {log.notes && <p className="break-words text-sm">{log.notes}</p>}
              <div className="flex gap-2">
                <Button className="px-3 text-sm" aria-label={dt('h.useAria', { when })} onClick={() => onUse(log.settings)}>{dt('h.use')}</Button>
                {onOpen && <Button variant="ghost" className="px-3 text-sm" aria-label={dt('h.openAria', { when })} onClick={() => onOpen(log.id)}>{dt('h.open')}</Button>}
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
