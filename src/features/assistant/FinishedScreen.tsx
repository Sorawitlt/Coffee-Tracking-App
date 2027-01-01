import { useState } from 'react'
import { Button } from '../../components/Button'
import { formatRatio, ratio, totalWaterG } from '../../domain/calc'
import { drinksForBrew } from '../../domain/drinks'
import type { Bean, Brew } from '../../domain/types'
import { useT } from '../../i18n/I18nProvider'
import { DrinkChoices } from '../drinks/DrinkChoices'
import { formatDuration, formatGrams } from '../format'
import { METHOD_LABEL } from '../labels'
import { brewRecipeName, timeRangeText } from '../recipe/recipeText'
import { sessionDurationSec, sessionTimeRange, type AssistantSession } from './session'

interface Props {
  session: AssistantSession
  bean?: Bean | null
  /** บันทึกที่เก็บให้เองแล้ว — `undefined` = กำลังเก็บ */
  brew?: Brew
  storeFailed: boolean
  onRetryStore: () => void
  /** ดื่มเปล่า → ให้คะแนนเลย */
  onRate: () => void
  /** เอาไปทำเมนู → สร้างแก้วแล้ว */
  onDrink: (drinkLogId: string) => void
  onLater: () => void
  /** กดจบพลาด → กลับไปจับเวลาต่อ (ลบบันทึกที่เก็บไว้) */
  onReopen: () => void
  onDiscard: () => void
}

/** ชงเสร็จ: เก็บลงบันทึกให้แล้ว ถามแค่ว่าจะดื่มเปล่าหรือเอาไปทำเมนูต่อ (ปิดแอปแล้วกลับมายังอยู่) */
export function FinishedScreen({ session, bean, brew, storeFailed, onRetryStore, onRate, onDrink, onLater, onReopen, onDiscard }: Props) {
  const t = useT()
  const { input } = session
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const shot = input.method === 'espresso'
  const canMake = brew !== undefined && drinksForBrew(brew).length > 0
  const seconds = sessionDurationSec(session, 0)
  const recipeName = session.recipeName ?? brewRecipeName(input, t)

  return (
    <section aria-label={t('assistant.finished')} className="space-y-4">
      <header className="text-center">
        <p className="text-5xl" aria-hidden>☕</p>
        <h2 className="mt-2 text-xl font-bold">{t('assistant.finished')}</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          {METHOD_LABEL[input.method]} · {bean ? bean.name : t('common.bean')}
          {recipeName && ` · ${recipeName}`}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-800">
          <dt className="text-sm text-stone-600 dark:text-stone-400">{t('assistant.actualTime')}</dt>
          <dd className="text-4xl font-bold tabular-nums">{formatDuration(seconds)}</dd>
          <dd className="text-xs text-stone-500 dark:text-stone-400">
            {t('assistant.target', { range: timeRangeText(sessionTimeRange(session)) })}
          </dd>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-800">
          <dt className="text-sm text-stone-600 dark:text-stone-400">{t('assistant.ratioLabel')}</dt>
          <dd className="text-4xl font-bold tabular-nums">{formatRatio(ratio(input.doseG, totalWaterG(input)))}</dd>
          <dd className="text-xs text-stone-500 dark:text-stone-400">
            {formatGrams(input.doseG)} g : {formatGrams(input.waterG)} g
            {input.iceG !== undefined && t('assistant.iceShort', { g: formatGrams(input.iceG) })}
          </dd>
        </div>
      </dl>

      <div className="space-y-3">
        {storeFailed ? (
          <>
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">{t('assistant.storeFailed')}</p>
            <Button variant="primary" className="h-14 w-full text-lg" onClick={onRetryStore}>{t('assistant.storeRetry')}</Button>
          </>
        ) : !brew ? (
          <p role="status" className="text-center text-sm text-stone-600 dark:text-stone-400">{t('assistant.storing')}</p>
        ) : (
          <>
            <p role="status" className="rounded-xl bg-emerald-50 p-3 text-center text-sm font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              ✓ {t('assistant.stored', { g: formatGrams(brew.doseG) })}
            </p>
            {canMake && <p className="text-center text-lg font-semibold">{t(shot ? 'assistant.nextAsk.shot' : 'assistant.nextAsk.brew')}</p>}
            {session.forDrink && <DrinkChoices brew={brew} planned={session.forDrink} onStarted={onDrink} />}
            <Button variant={session.forDrink ? 'secondary' : 'primary'} className="h-14 w-full text-lg" onClick={onRate}>{t(shot ? 'assistant.plain.shot' : 'assistant.plain.brew')}</Button>
            {!session.forDrink && <DrinkChoices brew={brew} onStarted={onDrink} />}
            <Button className="w-full" onClick={onLater}>{t('assistant.rateLater')}</Button>
          </>
        )}
        {(brew || storeFailed) && (
          <>
            <Button variant="ghost" className="w-full" onClick={onReopen}>{t('assistant.reopen')}</Button>
            {!confirmDiscard ? (
              <Button variant="ghost" className="w-full text-red-700 dark:text-red-400" onClick={() => setConfirmDiscard(true)}>
                {t('assistant.discard')}
              </Button>
            ) : (
              <div role="alertdialog" aria-label={t('assistant.confirmDiscard')} className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950">
                <p className="text-sm font-medium">{t('assistant.discardWarning', { g: formatGrams(input.doseG) })}</p>
                <div className="flex gap-3">
                  <Button className="flex-1" onClick={() => setConfirmDiscard(false)}>{t('assistant.keepResult')}</Button>
                  <Button variant="danger" className="flex-1" onClick={onDiscard}>{t('assistant.confirmDiscardBtn')}</Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
