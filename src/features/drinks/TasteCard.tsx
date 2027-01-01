import type { ReactNode } from 'react'
import { Button } from '../../components/Button'
import {
  BASE_METHOD, BASE_TASTES, asksBase, isCoffeeDrink, tasteOptions,
  type BaseTaste, type DrinkAdvice, type DrinkFix, type DrinkSettings, type DrinkSpec, type DrinkTaste,
} from '../../domain/drinks'
import { useI18n } from '../../i18n/I18nProvider'
import { describeAdvice } from '../brew/adviceText'
import { CHIP, Card, OutLink } from '../guide/parts'
import { Options } from './Options'
import { adviceSource, changesBetween, tasteLabel } from './drinkText'
import { useDrinkT } from './useDrinkT'

interface Props {
  spec: DrinkSpec
  settings: DrinkSettings
  taste?: DrinkTaste
  baseTaste: BaseTaste
  /** เคยชิมช็อตเปล่า ๆ และบอกไว้แล้ว → ไม่ถามซ้ำ */
  baseKnown?: boolean
  advice?: DrinkAdvice
  /** ตัวเลขของช็อต/ดริปมาจากการชงที่บันทึกไว้ */
  hasBrew: boolean
  /** ผูกกับช็อตของแก้วนี้จริง ไม่ใช่เดาจากช็อตล่าสุด */
  linked?: boolean
  /** แสดงเหนือตัวเลือกรส (ดาว) */
  top?: ReactNode
  onTaste: (taste: DrinkTaste | undefined) => void
  onBaseTaste: (base: BaseTaste) => void
  /** ใช้ทางเลือกสำรองแทนคำแนะนำหลัก */
  onPickAlternative: (fix: DrinkFix) => void
  onGoBrew?: () => void
  children: ReactNode
}

/** ชิม → บอกว่าแก้ส่วนไหนก่อน ทีละ 1 อย่าง */
export function TasteCard({ spec, settings, taste, baseTaste, baseKnown, advice, hasBrew, linked, top, onTaste, onBaseTaste, onPickAlternative, onGoBrew, children }: Props) {
  const dt = useDrinkT()
  const symptom = taste === 'sour' || taste === 'bitter' || taste === 'weak' ? taste : undefined
  return (
    <Card title={dt('t.title')}>
      {top}
      <p className="text-sm text-stone-700 dark:text-stone-300">{dt('t.hint')}</p>
      <div role="group" aria-label={dt('t.title')} className="flex flex-wrap gap-2">
        {tasteOptions(spec, settings).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === taste}
            onClick={() => onTaste(id === taste ? undefined : id)}
            className="min-h-12 rounded-xl border border-stone-300 px-3 text-sm font-semibold hover:bg-stone-100 aria-pressed:border-amber-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:border-stone-600 dark:hover:bg-stone-700 dark:aria-pressed:border-amber-500 dark:aria-pressed:bg-amber-950 dark:aria-pressed:text-amber-200"
          >
            {tasteLabel(id, spec, dt)}
          </button>
        ))}
      </div>
      {symptom && asksBase(spec, taste) && !baseKnown && (
        <Options
          label={dt('b.title')}
          value={baseTaste}
          onChange={onBaseTaste}
          options={BASE_TASTES.map((value) => ({ value, label: value === 'same' ? dt(`b.same.${symptom}`) : dt(`b.${value}`) }))}
        />
      )}
      {advice && <AdviceBox {...{ spec, settings, taste, baseTaste, advice, hasBrew, linked, onPickAlternative, onGoBrew }} />}
      {children}
    </Card>
  )
}

function AdviceBox({ spec, settings, taste, baseTaste, advice, hasBrew, linked, onPickAlternative, onGoBrew }: Pick<Props, 'spec' | 'settings' | 'taste' | 'baseTaste' | 'hasBrew' | 'linked' | 'onPickAlternative' | 'onGoBrew'> & { advice: DrinkAdvice }) {
  const { t } = useI18n()
  const dt = useDrinkT()
  const good = advice.kind === 'keep'
  const method = BASE_METHOD[spec.base]
  const coffee = advice.coffee && method ? describeAdvice(advice.coffee, method, t) : undefined
  const changes = advice.next ? changesBetween(spec, settings, advice.next, dt) : []
  const source = adviceSource(advice.kind, spec.id)
  return (
    <div role="status" className={`space-y-3 rounded-xl p-3 ${good ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100' : 'bg-amber-50 text-stone-900 dark:bg-amber-950/40 dark:text-stone-100'}`}>
      <div>
        {!good && advice.kind !== 'limit' && <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">{dt('a.first', { part: dt(`part.${advice.part}`) })}</p>}
        <p className="text-lg font-bold">{coffee?.action ?? dt(`a.${advice.kind}.do`)}</p>
        {coffee?.action && hasBrew && <p className="text-sm">{dt(linked ? 'a.coffeeThis' : 'a.coffeeFrom')}</p>}
      </div>
      {changes.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold">{dt('a.change')}</h4>
          <ul className="mt-1 space-y-0.5 text-base tabular-nums">
            {changes.map((c) => (
              <li key={c.label}>{c.label} {c.from && <>{c.from} <span aria-hidden>→</span><span className="sr-only">:</span> </>}<strong>{c.to}</strong></li>
            ))}
          </ul>
        </div>
      )}
      {isCoffeeDrink(spec) && (
        <dl className="space-y-1 rounded-lg bg-white/70 p-2 text-sm dark:bg-stone-900/60">
          {(['coffee', 'mix'] as const).map((side) => (
            <div key={side} className="flex gap-2">
              <dt className="w-20 shrink-0 font-semibold">{dt(side === 'mix' ? 'w.mix' : `w.${spec.base}` as 'w.espresso')}</dt>
              <dd className="min-w-0 flex-1">{dt(sideStatus(advice, side, good || (side === 'coffee' && baseTaste === 'fine' && taste !== undefined)))}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-sm">
        {!good && advice.kind !== 'limit' && <strong>{dt('a.why')}: </strong>}
        {dt(`a.${advice.kind}.why`)}{' '}
        {!good && advice.kind !== 'limit' && (source ? <OutLink href={source.url} short>{dt('a.basisSource')}</OutLink> : <span className={CHIP}>{dt('a.basisRule')}</span>)}
      </p>
      {advice.tasteBaseNext && <p className="text-sm">{dt('b.next')}</p>}
      {advice.kind === 'fixCoffee' && onGoBrew && <Button className="w-full" onClick={onGoBrew}>{dt('a.goBrew')}</Button>}
      {advice.alternatives.length > 0 && (
        <div className="border-t border-amber-200 pt-3 dark:border-amber-900">
          <h4 className="text-sm font-semibold">{dt('a.alts')}</h4>
          <ul className="mt-1 space-y-1">
            {advice.alternatives.map((f) => (
              <li key={f.kind} className="flex items-center justify-between gap-2 text-sm">
                <span>{dt(`part.${f.part}`)}: {dt(`a.${f.kind}.do`)}</span>
                <Button className="shrink-0 whitespace-nowrap px-3 text-sm" aria-label={`${dt('a.useAlt')}: ${dt(`a.${f.kind}.do`)}`} onClick={() => onPickAlternative(f)}>{dt('a.useAlt')}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** ทั้งแก้วต้องแก้ฝั่งไหน: กาแฟ หรือส่วนผสม — แก้ทีละฝั่ง อีกฝั่งใช้ค่าเดิมไปก่อน */
function sideStatus(advice: DrinkAdvice, side: 'coffee' | 'mix', good: boolean) {
  if (advice.kind === 'limit') return 'w.keep'
  const fixing = advice.part !== 'none' && (advice.part === 'coffee') === (side === 'coffee')
  return fixing ? 'w.fix' : good ? 'w.good' : 'w.keep'
}
