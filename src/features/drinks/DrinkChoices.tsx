import { useState } from 'react'
import { Button } from '../../components/Button'
import { Summary } from '../../components/Summary'
import { drinksForBrew, type DrinkId, type DrinkSettings } from '../../domain/drinks'
import type { Brew } from '../../domain/types'
import { useT } from '../../i18n/I18nProvider'
import { startDrink } from './startDrink'
import { useDrinkT } from './useDrinkT'

interface Props {
  brew: Brew
  /** เมนูที่ตั้งใจทำอยู่แล้ว ขึ้นเป็นปุ่มหลัก */
  planned?: { id: DrinkId; settings: DrinkSettings }
  /** พับไว้ใต้หัวข้อ (หน้าแก้บันทึก) */
  folded?: boolean
  onStarted: (drinkLogId: string) => void
}

/** เอากาแฟที่ชงแล้วไปทำเมนูต่อ — แตะชื่อเมนูแล้วสร้างแก้วให้ทันที */
export function DrinkChoices({ brew, planned, folded = false, onStarted }: Props) {
  const t = useT()
  const dt = useDrinkT()
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const all = drinksForBrew(brew)
  if (!all.length) return null
  const main = planned && all.some((d) => d.id === planned.id) ? planned : undefined

  const pick = (id: DrinkId, settings?: DrinkSettings) => {
    setState('busy')
    startDrink(brew, id, settings).then((log) => onStarted(log.id)).catch(() => setState('failed'))
  }
  const list = (
    <ul className="grid grid-cols-2 gap-2">
      {all.filter((d) => d.id !== main?.id).map((d) => (
        <li key={d.id}>
          <Button className="h-full w-full px-2 leading-tight" disabled={state === 'busy'} onClick={() => pick(d.id)}>{dt(`d.${d.id}.name`)}</Button>
        </li>
      ))}
    </ul>
  )
  const body = (
    <div className="space-y-2">
      <p className="text-sm text-stone-700 dark:text-stone-300">{t('assistant.makeHint')}</p>
      {list}
      {state === 'failed' && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">{t('common.errorRetry')}</p>}
    </div>
  )
  if (folded) {
    return (
      <details className="group rounded-2xl border border-stone-200 px-3 dark:border-stone-700">
        <Summary>{t('cup.toDrink')}</Summary>
        <div className="pb-3">{body}</div>
      </details>
    )
  }
  return (
    <>
      {main && <Button variant="primary" className="h-14 w-full text-lg" disabled={state === 'busy'} onClick={() => pick(main.id, main.settings)}>{t('assistant.continue', { name: dt(`d.${main.id}.name`) })}</Button>}
      {(!main || all.length > 1) && (
        <section aria-label={t(main ? 'assistant.otherDrink' : 'assistant.makeDrink')} className="space-y-2 rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-800">
          <h3 className="font-semibold">{t(main ? 'assistant.otherDrink' : 'assistant.makeDrink')}</h3>
          {body}
        </section>
      )}
    </>
  )
}
