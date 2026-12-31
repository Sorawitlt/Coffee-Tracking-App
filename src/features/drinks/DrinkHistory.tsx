import { useState } from 'react'
import { Button } from '../../components/Button'
import { deleteDrink } from '../../db'
import type { DrinkLog, DrinkSettings, DrinkSpec, PartId } from '../../domain/drinks'
import type { Bean } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDateTime, formatGrams } from '../format'
import { Card } from '../guide/parts'
import { partName, tasteLabel } from './drinkText'
import { useDrinkT } from './useDrinkT'

const SHOWN = 5
const SUMMARY_PARTS: readonly PartId[] = ['shot', 'concentrate', 'coffee', 'matcha', 'leaf', 'hotWater', 'water', 'milk', 'ice']

/** แก้วที่ผ่านมาของเมนูนี้ (ทุกถุง) ล่าสุดก่อน */
export function DrinkHistory({ spec, logs, beans, onUse }: {
  spec: DrinkSpec
  logs: readonly DrinkLog[]
  beans: readonly Bean[]
  onUse: (settings: DrinkSettings) => void
}) {
  const { locale } = useI18n()
  const dt = useDrinkT()
  const [confirm, setConfirm] = useState<string>()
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
              {log.taste && (
                <p className="font-medium">
                  {tasteLabel(log.taste, spec, dt)}
                  {log.advice && log.advice.kind !== 'keep' && <span className="font-normal"> · {dt('h.fixed', { what: dt(`a.${log.advice.kind}.do`) })}</span>}
                </p>
              )}
              {log.notes && <p className="break-words text-sm">{log.notes}</p>}
              {confirm === log.id ? (
                <div role="alertdialog" aria-label={dt('h.confirm')} className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{dt('h.confirm')}</span>
                  <Button variant="danger" onClick={() => void deleteDrink(log.id)}>{dt('h.yes')}</Button>
                  <Button onClick={() => setConfirm(undefined)}>{dt('h.no')}</Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button className="px-3 text-sm" aria-label={dt('h.useAria', { when })} onClick={() => onUse(log.settings)}>{dt('h.use')}</Button>
                  <Button variant="ghost" className="px-3 text-sm" aria-label={dt('h.deleteAria', { when })} onClick={() => setConfirm(log.id)}>{dt('h.delete')}</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
