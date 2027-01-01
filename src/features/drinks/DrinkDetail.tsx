import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../components/Button'
import { NumberStepper } from '../../components/NumberStepper'
import { StarPicker, StarRow } from '../../components/Stars'
import { Summary } from '../../components/Summary'
import { SelectField, TextField } from '../../components/fields'
import { addDrink, deleteCup, detachDrink, updateDrink, type DrinkInput } from '../../db'
import {
  BASE_METHOD, DRINK_SOURCES_VERIFIED_AT, SUGAR_LIMIT_TSP, SUGAR_PER_TSP,
  adviseDrink, baseFromBrew, coffeeContext, coffeeReady, cupAmounts, getDrink, hasIce, isBatch, isCoffeeDrink, isRated, pickable, planDrink, planSteps, sizesOf,
  startingPoint, suggestBrew, withShot, withSize, withTea,
  type BaseTaste, type DrinkFix, type DrinkId, type DrinkLog, type DrinkPlan, type DrinkSettings, type DrinkSpec, type DrinkTaste, type PartId,
} from '../../domain/drinks'
import { defaultRecipeId, recipeIdOf } from '../../domain/recipes'
import type { Bean, Brew, Gear, Rating, Recipe } from '../../domain/types'
import type { MessageKey } from '../../i18n'
import { useI18n } from '../../i18n/I18nProvider'
import type { BrewRequest } from '../brew/brewRequest'
import { numberToText, parseNumber } from '../formUtil'
import { formatDateTime, formatDuration, formatGrams } from '../format'
import { Card, Sources } from '../guide/parts'
import { BALANCE_OPTIONS, BODY_OPTIONS } from '../labels'
import { CupDrawing, partColor } from './CupDrawing'
import { DrinkHistory } from './DrinkHistory'
import { Options } from './Options'
import { TasteCard } from './TasteCard'
import { partName, stepParams } from './drinkText'
import { useDrinkT } from './useDrinkT'

interface Props {
  id: DrinkId
  /** ถุงที่เลือกมาจากหน้าอื่น — ไม่ส่ง = ถุงล่าสุด */
  beanId?: string
  beans: readonly Bean[]
  brews: readonly Brew[]
  gear: readonly Gear[]
  recipes: readonly Recipe[]
  logs: readonly DrinkLog[]
  onBack: () => void
  onBrew?: (request: BrewRequest) => void
  /** เปิดแก้วที่บันทึกไว้ในแท็บบันทึก */
  onOpenCup?: (id: string) => void
  /** แก้วที่บันทึกไว้แล้ว — ไม่ส่ง = เริ่มแก้วใหม่จากหน้าเมนู */
  log?: DrinkLog
  /** เปิดมาเพื่อให้คะแนนหรือดูย้อนหลัง → ผลชิมกับคำแนะนำขึ้นก่อน สูตรพับไว้ */
  rateFirst?: boolean
  /** บันทึกหรือลบแก้วนี้แล้ว */
  onSaved?: (what: CupOutcome) => void
  onEditBrew?: () => void
}

export type CupOutcome = 'saved' | 'later' | 'skipped' | 'deleted' | 'detached'
type Notice = 'v.saved' | 'v.savedLater' | 'v.failed'

const LEVELS = [-2, -1, 0, 1, 2] as const
const ICE_LEVELS = [-1, 0, 1] as const
const SWEET_LEVELS = [0, 1, 2, 3] as const

export function DrinkDetail({ id, beanId: initialBean, beans, brews, gear, recipes, logs, onBack, onBrew, onOpenCup, log, rateFirst = false, onSaved, onEditBrew }: Props) {
  const dt = useDrinkT()
  const { t, locale } = useI18n()
  const spec = getDrink(id)
  const coffee = isCoffeeDrink(spec)
  const heading = useRef<HTMLHeadingElement>(null)
  const [beanId, setBeanId] = useState(log ? log.beanId : coffee ? initialBean : undefined)
  const [start, setStart] = useState(() => startingPoint(spec, logs, brews, beanId))
  const [chosen, setChosen] = useState<DrinkSettings>(log?.settings ?? start.settings)
  /** ช็อตของแก้วนี้ — แก้วใหม่เดาจากช็อตที่เพิ่งชงด้วยถุงเดียวกัน เปลี่ยนเองได้ */
  const [brewId, setBrewId] = useState(() => (log ? log.brewId : suggestBrew(spec, brews, logs, beanId, new Date().toISOString())?.id))
  const linked = brewId ? brews.find((b) => b.id === brewId) : undefined
  const settings = useMemo(() => withShot(spec, chosen, linked), [spec, chosen, linked])

  const [taste, setTaste] = useState<DrinkTaste | undefined>(log?.taste)
  const [rating, setRating] = useState<Rating | undefined>(log?.rating)
  const [asked, setAsked] = useState<BaseTaste>(log?.baseTaste ?? 'unknown')
  /** ทางเลือกสำรองที่ผู้ใช้หยิบมาแทนคำแนะนำหลัก */
  const [pickedKind, setPickedKind] = useState(log?.advice?.kind)
  const [notes, setNotes] = useState(log?.notes ?? '')
  const [notice, setNotice] = useState<Notice>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    window.scrollTo?.(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [id])

  const plan = useMemo(() => planDrink(spec, settings), [spec, settings])
  const steps = useMemo(() => planSteps(spec, plan, settings, coffeeReady(spec, settings, linked)), [spec, plan, settings, linked])
  const params = stepParams(spec, plan, settings, dt)

  const { brew, context } = coffeeContext(spec, linked, { brews, beanId, before: log?.madeAt, gear, recipes })
  // เคยชิมช็อตนี้เปล่า ๆ แล้ว → ใช้คำตอบเดิม ไม่ถามซ้ำ
  const known = baseFromBrew(linked, taste)
  const baseTaste = known ?? asked
  const computed = taste && adviseDrink(spec, settings, taste, baseTaste, context)
  const picked: DrinkFix | undefined = computed && pickedKind !== computed.kind ? computed.alternatives.find((f) => f.kind === pickedKind) : undefined
  const advice = computed && (picked ? { ...computed, coffee: undefined, next: undefined, ...picked, tasteBaseNext: false, alternatives: [computed as DrinkFix, ...computed.alternatives].filter((f) => f.kind !== picked.kind) } : computed)

  const clearTaste = () => {
    setTaste(undefined)
    setRating(undefined)
    setAsked('unknown')
    setPickedKind(undefined)
  }
  const fail = () => setNotice('v.failed')
  /** เปลี่ยนค่าของแก้ว: แก้วใหม่ล้างผลชิมของแก้วเดิม · แก้วที่บันทึกแล้วคือการแก้ตัวเลข ผลชิมยังเป็นของแก้วนี้ */
  const change = (next: DrinkSettings) => {
    setChosen(next)
    setNotice(undefined)
    if (!log) return clearTaste()
    // กำลังทำอยู่: จำค่าที่เลือกไว้ทันที ปิดแอปแล้วกลับมาให้คะแนนต้องเป็นแก้วเดียวกัน
    if (log.needsRating) updateDrink(log.id, { settings: withShot(spec, next, linked), amounts: amountsOf(next, linked) }).catch(fail)
  }
  const amountsOf = (s: DrinkSettings, from?: Brew) => cupAmounts(spec, planDrink(spec, withShot(spec, s, from)), from)
  const set = (patch: Partial<DrinkSettings>) => change({ ...settings, ...patch })
  const onBean = (next: string) => {
    const nextId = next || undefined
    setBeanId(nextId)
    if (log) {
      setBrewId(undefined)
      return
    }
    const point = startingPoint(spec, logs, brews, nextId)
    setBrewId(suggestBrew(spec, brews, logs, nextId, new Date().toISOString())?.id)
    setStart(point)
    change(point.settings)
  }
  const onRating = (next?: Rating) => {
    setRating(next)
    setNotice(undefined)
    // 4–5 ดาวโดยไม่ได้บอกอาการ = อร่อยแล้ว
    if (next && next >= 4 && !taste) setTaste('good')
  }

  const record = (): Omit<DrinkInput, 'madeAt'> => ({
    drink: id, beanId: linked?.beanId ?? beanId, brewId: linked?.id, settings, amounts: amountsOf(settings, linked), rating, taste,
    baseTaste: taste && baseTaste !== 'unknown' ? baseTaste : undefined,
    advice: advice && { part: advice.part, kind: advice.kind }, next: advice?.next, notes: notes.trim() || undefined, needsRating: undefined,
  })
  async function run(action: () => Promise<unknown>, done: () => void) {
    setSaving(true)
    try {
      await action()
      done()
    } catch {
      fail()
    } finally {
      setSaving(false)
    }
  }
  const save = () => void run(
    () => (log ? updateDrink(log.id, record()) : addDrink({ madeAt: new Date().toISOString(), ...record() })),
    () => {
      if (log) return onSaved?.('saved')
      const next = advice?.next ?? settings
      setBrewId(undefined)
      change(next)
      setNotes('')
      setNotice('v.saved')
    },
  )
  const saveLater = () => {
    if (log) return onSaved?.('later')
    void run(() => addDrink({ madeAt: new Date().toISOString(), ...record(), needsRating: true }), () => {
      setBrewId(undefined)
      clearTaste()
      setNotice('v.savedLater')
    })
  }

  const method = BASE_METHOD[spec.base]
  const goBrew = method && onBrew && !log && (() => onBrew({
    method,
    recipeId: spec.base === 'filter' ? 'v60-iced' : brew ? recipeIdOf(brew) : defaultRecipeId(method),
    beanId,
    ...(spec.base === 'espresso' ? { amounts: { doseG: settings.shotDoseG, waterG: settings.shotYieldG } } : {}),
    ...(spec.base === 'filter' ? { amounts: { doseG: plan.amounts.coffee!, waterG: plan.amounts.hotWater!, iceG: plan.amounts.brewIce } } : {}),
    forDrink: { id, settings },
  }))

  const from = start.from
  const steamed = spec.growth !== undefined
  const bean = beans.find((b) => b.id === (linked?.beanId ?? beanId))
  const shotOptions = log?.brewId ? [] : pickable(spec, brews, logs, beanId, log?.madeAt ?? new Date().toISOString(), log?.id)
  const shotText = (b: Brew) => [
    formatDateTime(b.brewedAt, new Date(), locale), `${formatGrams(b.doseG)} → ${formatGrams(b.yieldG || b.waterG)}\u00a0g`, b.totalTimeSec !== undefined && formatDuration(b.totalTimeSec),
  ].filter(Boolean).join(' · ')

  const shot = coffee && (linked || shotOptions.length > 0) && (
    <div className="space-y-2 rounded-xl bg-stone-100 p-3 text-sm dark:bg-stone-900">
      {shotOptions.length > 0 ? (
        <SelectField label={dt(`x.use.${spec.base}` as 'x.use.espresso')} value={linked?.id ?? ''} onChange={(e) => { setBrewId(e.target.value || undefined); setNotice(undefined) }}>
          <option value="">{dt('x.none')}</option>
          {shotOptions.map((b) => <option key={b.id} value={b.id}>{shotText(b)}</option>)}
        </SelectField>
      ) : linked && (
        <p><span className="font-semibold">{dt(`x.use.${spec.base}` as 'x.use.espresso')}:</span> {bean && `${bean.name} · `}{shotText(linked)}</p>
      )}
      {linked && isRated(linked) && <p>{dt('x.rated', { what: shotTaste(linked) })}{linked.rating && <> <StarRow rating={linked.rating} /></>}</p>}
      {log && linked && onEditBrew && <Button className="w-full text-sm" onClick={onEditBrew}>{dt(`x.edit.${spec.base}` as 'x.edit.espresso')}</Button>}
    </div>
  )
  /** รสที่เคยบอกไว้ตอนชิมช็อตเปล่า ๆ */
  function shotTaste(b: Brew): string {
    const label = (options: readonly { value: number; labelKey: MessageKey }[], value?: number) => {
      const key = options.find((o) => o.value === value)?.labelKey
      return key && t(key)
    }
    return [b.sourAndBitter ? dt('x.both') : label(BALANCE_OPTIONS, b.balance), label(BODY_OPTIONS, b.body)].filter(Boolean).join(' · ')
  }

  const setup = (
    <>
      {coffee && beans.length > 0 && !log?.brewId && (
        <SelectField label={dt('c.bean')} value={beanId ?? ''} onChange={(e) => onBean(e.target.value)}>
          {beans.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value="">{dt('c.beanNone')}</option>
        </SelectField>
      )}
      {!rateFirst && shot}
      {spec.tea && (
        <Options label={dt('c.serveAs')} value={settings.iced} onChange={(iced) => change(withTea(settings, { iced }))}
          options={[{ value: false, label: dt('serve.hot') }, { value: true, label: dt('serve.iced') }]} />
      )}
      {spec.tea?.small && !settings.iced && (
        <Options label={dt('c.style')} value={settings.style} onChange={(style) => change(withTea(settings, { style }))}
          options={[{ value: 'big', label: dt('style.big') }, { value: 'small', label: dt(id === 'greenTea' ? 'style.smallGreen' : 'style.small') }]} />
      )}
      <Options label={dt(spec.tea ? 'c.pot' : spec.build === 'whisk' ? 'c.serve' : 'c.size')} value={settings.sizeMl} onChange={(ml) => change(withSize(spec, settings, ml))}
        options={sizesOf(spec, settings).map((value) => ({ value, label: String(value) }))} />
      <Options label={dt('c.strength')} value={settings.liquidG === undefined ? settings.strength : undefined} onChange={(strength) => set({ strength, liquidG: undefined })}
        options={LEVELS.map((value) => ({ value, label: dt(`strength.${value}`) }))} />
      {spec.base === 'espresso' && (
        <Options label={dt('c.shots')} value={settings.shots} onChange={(shots) => set({ shots, liquidG: undefined })}
          options={[1, 2, 3].map((value) => ({ value, label: String(value) }))} />
      )}
      {hasIce(spec, settings) && (
        <Options label={dt('c.ice')} value={settings.iceG === undefined ? settings.ice : undefined} onChange={(ice) => set({ ice, iceG: undefined })}
          options={ICE_LEVELS.map((value) => ({ value, label: dt(`ice.${value}`) }))} />
      )}
      {spec.liquid === 'water' && spec.build !== 'icedMatcha' && (
        <Options label={dt('c.water')} value={settings.chilled} onChange={(chilled) => set({ chilled })}
          options={[{ value: true, label: dt('water.cold') }, { value: false, label: dt('water.room') }]} />
      )}
      <Options label={dt('c.sweet')} value={settings.sweet} onChange={(sweet) => set({ sweet })}
        options={SWEET_LEVELS.map((value) => ({ value, label: dt(`sweet.${value}`) }))} />
      <Manual spec={spec} settings={settings} plan={plan} set={set} shotFixed={linked !== undefined} />
    </>
  )

  const amounts = (
    <Card title={dt('r.title')}>
      <div className="flex items-start gap-3">
        <AmountList spec={spec} plan={log ? { ...plan, amounts: amountsOf(settings, linked) } : plan} settings={settings} />
        <CupDrawing spec={spec} plan={plan} settings={settings} className="h-32 w-28 shrink-0 text-stone-600 dark:text-stone-300" />
      </div>
      {plan.flags.map((flag) => (
        <p key={flag} role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900 dark:bg-orange-950/40 dark:text-orange-200">{dt(`f.${flag}`)}</p>
      ))}
      <ul className="space-y-1 text-sm text-stone-700 dark:text-stone-300">
        {!spec.tea && spec.build !== 'whisk' && <li>{dt('r.fill', { ml: plan.volumeMl, pct: Math.round(plan.fill * 100) })}</li>}
        {spec.tea && settings.iced && <li>{dt('r.fillPot', { ml: Math.ceil((plan.volumeMl * 1.1) / 50) * 50 })}</li>}
        {(spec.base === 'matcha' || spec.base === 'tea') && plan.tempC !== undefined && <li>{dt('r.temp', { c: formatGrams(plan.tempC) })}</li>}
        {steamed && <li>{dt('r.milkTemp')}</li>}
        {plan.steeps && <li>{plan.steeps.length > 1 ? dt('r.steeps', { list: plan.steeps.join(', ') }) : dt('r.steep', { time: formatDuration(plan.steeps[0]) })}</li>}
        {plan.milkRatio !== undefined && <li>{dt('r.milkRatio', { x: formatGrams(plan.milkRatio) })}</li>}
        {plan.ratioFirst !== undefined && plan.ratioFull !== undefined && <li>{dt('r.ratio', { a: plan.ratioFirst, b: plan.ratioFull })}</li>}
        {plan.ratioFirst === undefined && plan.ratioFull !== undefined && <li>{dt('r.ratioFilter', { b: plan.ratioFull })}</li>}
        {plan.meltG !== undefined && <li>{dt('r.melt', { g: plan.meltG })}</li>}
        {plan.sugarG > 0 && <li>{dt('r.sugar', { g: formatGrams(plan.sugarG), tsp: formatGrams(plan.sugarG / SUGAR_PER_TSP), max: SUGAR_LIMIT_TSP })}</li>}
      </ul>
    </Card>
  )

  const stepList = (
    <>
      {steps.some((x) => x.scaleG !== undefined) && <p className="text-sm text-stone-600 dark:text-stone-400">{dt(spec.build === 'icedFilter' ? 's.scaleHintJug' : 's.scaleHint')}</p>}
      <ol className="space-y-2">
        {steps.map((x, i) => (
          <li key={x.key} className="flex gap-3">
            <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-stone-200 text-sm font-bold dark:bg-stone-700">{i + 1}</span>
            <span className="min-w-0 flex-1 pt-0.5">{dt(`st.${x.key}`, params)}</span>
            {x.scaleG !== undefined && <span className="shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-amber-800 dark:text-amber-400">{dt('s.scale', { g: formatGrams(x.scaleG) })}</span>}
          </li>
        ))}
      </ol>
      {goBrew && beans.length > 0 && (
        <div>
          <Button className="w-full" onClick={goBrew}>{dt(spec.base === 'espresso' ? 's.brewShot' : spec.base === 'filter' ? 's.brewDrip' : 's.brewCold')}</Button>
          <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">{dt('s.brewNote')}</p>
        </div>
      )}
    </>
  )

  const tasting = (
    <TasteCard
      spec={spec} settings={settings} taste={taste} baseTaste={baseTaste} baseKnown={known !== undefined} advice={advice || undefined} hasBrew={brew !== undefined} linked={linked !== undefined}
      top={<StarPicker label={dt('t.stars')} value={rating} onChange={onRating} />}
      onTaste={(next) => { setTaste(next); setAsked('unknown'); setPickedKind(undefined); setNotice(undefined) }}
      onBaseTaste={(next) => { setAsked(next); setPickedKind(undefined) }}
      onPickAlternative={(fix) => setPickedKind(fix.kind)}
      onGoBrew={beans.length > 0 && goBrew ? goBrew : undefined}
    >
      {(taste || rating || log) && <TextField label={dt('v.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      {(taste || rating) && (
        <Button variant="primary" className="w-full" disabled={saving} onClick={save}>{dt(log && !log.needsRating ? 'v.saveEdit' : advice?.next ? 'v.saveNext' : 'v.save')}</Button>
      )}
      {(!log || log.needsRating) && !taste && !rating && (
        <Button className="w-full" disabled={saving} onClick={saveLater}>{dt('v.later')}</Button>
      )}
      {log?.needsRating && rateFirst && (
        <Button variant="ghost" className="w-full" disabled={saving} onClick={() => void run(() => updateDrink(log.id, { needsRating: undefined }), () => onSaved?.('skipped'))}>{dt('v.skip')}</Button>
      )}
    </TasteCard>
  )

  return (
    <article className="space-y-4">
      <Button variant="ghost" className="-ml-4" onClick={onBack}>{dt(log ? 'backLog' : 'back')}</Button>
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold focus:outline-none">{dt(`d.${id}.name`)}</h2>
        {log
          ? <p className="text-sm text-stone-600 dark:text-stone-400">{formatDateTime(log.madeAt, new Date(), locale)}{bean && ` · ${bean.name}`}</p>
          : <p className="text-base text-stone-700 dark:text-stone-300">{dt(`d.${id}.one`)}</p>}
      </div>
      {notice && (
        <p role={notice === 'v.failed' ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm font-medium ${notice === 'v.failed' ? 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'}`}>
          {dt(notice)}
        </p>
      )}
      {!log && !notice && from !== 'menu' && chosen === start.settings && (
        <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-700 dark:bg-stone-800 dark:text-stone-300">
          {from === 'adjusted' && start.log?.advice
            ? dt('from.adjusted', { what: dt(`a.${start.log.advice.kind}.do`) })
            : from === 'shot'
              ? dt('from.shot', { dose: formatGrams(settings.shotDoseG), yield: formatGrams(settings.shotYieldG) })
              : dt('from.last')}
        </p>
      )}

      {rateFirst ? (
        <>
          {tasting}
          {shot}
          {amounts}
          <Fold title={dt('c.fix')}>{setup}</Fold>
          <Fold title={dt('s.title')}>{stepList}</Fold>
        </>
      ) : (
        <>
          <Card title={dt('c.setup')}>{setup}</Card>
          {amounts}
          <Card title={dt('s.title')}>{stepList}</Card>
          {tasting}
        </>
      )}

      {log ? (
        <CupActions log={log} ownBrew={linked && !isBatch(linked) && !logs.some((l) => l.brewId === linked.id && l.id !== log.id) ? linked : undefined} espresso={spec.base === 'espresso'} saving={saving}
          onDetach={() => void run(() => detachDrink(log.id), () => onSaved?.('detached'))}
          onDelete={() => void run(() => deleteCup(log.id), () => onSaved?.('deleted'))} />
      ) : (
        <>
          <DrinkHistory spec={spec} logs={logs.filter((l) => l.drink === id)} beans={beans} onUse={(s) => { change(s); window.scrollTo?.(0, 0) }} onOpen={onOpenCup} />
          <Card title={dt('n.need')}>
            <p>{dt(`d.${id}.need`)}</p>
            {steamed && <p className="text-sm">{dt('n.noWand')}</p>}
          </Card>
          <section aria-label={dt('n.uncertain')} className="space-y-1 rounded-2xl bg-stone-100 p-4 text-sm dark:bg-stone-800">
            <h3 className="font-semibold">{dt('n.uncertain')}</h3>
            {dt(`d.${id}.unc`).split(' · ').map((line) => <p key={line}>{line}</p>)}
            <p>{dt(spec.tea ? 'n.rulesTea' : 'n.rules')}</p>
          </section>
          <Sources sources={spec.sources} title={dt('n.sources')} verifiedAt={DRINK_SOURCES_VERIFIED_AT} />
        </>
      )}
    </article>
  )
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-2xl border border-stone-200 bg-white px-4 py-1 dark:border-stone-700 dark:bg-stone-800">
      <Summary>{title}</Summary>
      <div className="space-y-3 pb-3">{children}</div>
    </details>
  )
}

/** ลบทั้งแก้ว หรือเก็บไว้แต่ช็อต */
function CupActions({ log, ownBrew, espresso, saving, onDetach, onDelete }: { log: DrinkLog; ownBrew?: Brew; espresso: boolean; saving: boolean; onDetach: () => void; onDelete: () => void }) {
  const dt = useDrinkT()
  const [confirm, setConfirm] = useState(false)
  const question = ownBrew ? dt('h.confirmCup', { g: formatGrams(ownBrew.doseG) }) : dt('h.confirm')
  return (
    <div className="space-y-2 border-t border-stone-200 pt-4 dark:border-stone-700">
      {log.needsRating && ownBrew && <Button className="w-full" disabled={saving} onClick={onDetach}>{dt(espresso ? 'x.detachShot' : 'x.detach')}</Button>}
      {!confirm ? (
        <Button variant="ghost" className="w-full text-red-700 dark:text-red-400" disabled={saving} onClick={() => setConfirm(true)}>{dt('h.deleteCup')}</Button>
      ) : (
        <div role="alertdialog" aria-label={question} className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950">
          <p className="text-sm font-medium">{question}</p>
          <div className="flex gap-3">
            <Button className="flex-1" onClick={() => setConfirm(false)}>{dt('h.no')}</Button>
            <Button variant="danger" className="flex-1" disabled={saving} onClick={onDelete}>{dt('h.yes')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

const ORDER: readonly PartId[] = ['shot', 'concentrate', 'coffee', 'matcha', 'leaf', 'hotWater', 'brewIce', 'water', 'milk', 'evaporated', 'condensed', 'ice', 'sugar']

function AmountList({ spec, plan, settings }: { spec: DrinkSpec; plan: DrinkPlan; settings: DrinkSettings }) {
  const dt = useDrinkT()
  const { amounts } = plan
  const note = (part: PartId): string | undefined => {
    if (part === 'shot') return settings.shots > 1 ? dt('r.fromCoffeeShots', { g: formatGrams(amounts.coffee ?? 0), n: settings.shots }) : dt('r.fromCoffee', { g: formatGrams(amounts.coffee ?? 0) })
    if (part === 'brewIce') return dt('r.brewIce')
    if (part === 'ice' && spec.build === 'icedFilter') return dt('r.ice')
    if (part === 'milk' && spec.growth) return dt('r.milkHot')
    return undefined
  }
  return (
    <dl aria-live="polite" className="min-w-0 flex-1 space-y-2">
      {ORDER.filter((p) => amounts[p] && !(p === 'coffee' && amounts.shot)).map((part) => (
        <div key={part} className="flex items-baseline gap-2">
          <span aria-hidden className="size-3.5 shrink-0 translate-y-0.5 rounded border border-stone-500" style={{ background: partColor(part, spec) }} />
          <dt className="min-w-0 flex-1 text-sm leading-tight">
            {partName(part, settings, dt)}
            {note(part) && <span className="block text-xs text-stone-600 dark:text-stone-400">{note(part)}</span>}
          </dt>
          <dd className="whitespace-nowrap text-xl font-bold tabular-nums">{formatGrams(amounts[part]!)} <span className="text-sm font-semibold">g</span></dd>
        </div>
      ))}
    </dl>
  )
}

/** ปรับเป็นกรัมเอง — ใส่ได้เฉพาะส่วนที่เมนูนั้นมีจริง */
function Manual({ spec, settings, plan, set, shotFixed }: { spec: DrinkSpec; settings: DrinkSettings; plan: DrinkPlan; shotFixed: boolean; set: (patch: Partial<DrinkSettings>) => void }) {
  const dt = useDrinkT()
  // ผูกกับช็อตจริงแล้ว ตัวเลขของช็อตแก้ที่ช็อต
  const espresso = spec.base === 'espresso' && !shotFixed
  const canIce = hasIce(spec, settings) && spec.build !== 'icedFilter'
  const brewed = spec.base === 'matcha' || spec.base === 'tea'
  if (spec.build === 'icedFilter') return null
  const num = (key: 'shotDoseG' | 'shotYieldG' | 'iceG' | 'liquidG' | 'tempC' | 'steepSec', label: string, value: number, step: number, min: number, max: number) => (
    <GramStepper key={key} label={label} value={value} step={step} min={min} max={max} onChange={(v) => set({ [key]: v })} />
  )
  const touched = settings.iceG !== undefined || settings.liquidG !== undefined || settings.tempC !== undefined || settings.steepSec !== undefined
  return (
    <details className="group rounded-xl bg-stone-100 px-3 dark:bg-stone-900">
      <Summary>{dt('c.manual')}</Summary>
      <div className="space-y-3 pb-3">
        <p className="text-sm text-stone-600 dark:text-stone-400">{dt('c.manualHint')}</p>
        {espresso && num('shotDoseG', dt('c.shotDose'), settings.shotDoseG, 0.5, 5, 30)}
        {espresso && num('shotYieldG', dt('c.shotYield'), settings.shotYieldG, 1, 5, 120)}
        {spec.liquid && num('liquidG', dt('c.partG', { part: partName(spec.liquid, settings, dt) }), plan.amounts[spec.liquid] ?? 0, 5, 0, 1000)}
        {canIce && num('iceG', dt('c.partG', { part: dt('p.ice') }), plan.amounts.ice ?? 0, 5, 0, 1500)}
        {brewed && num('tempC', dt('c.temp'), plan.tempC ?? 80, 1, 40, 100)}
        {plan.steeps && num('steepSec', dt('c.steep'), plan.steeps[0], 5, 5, 1200)}
        {touched && <Button className="w-full" onClick={() => set({ iceG: undefined, liquidG: undefined, tempC: undefined, steepSec: undefined })}>{dt('c.auto')}</Button>}
      </div>
    </details>
  )
}

/** ช่องตัวเลขที่เก็บข้อความระหว่างพิมพ์ และส่งค่าเฉพาะเมื่อเป็นตัวเลขในช่วง */
function GramStepper({ label, value, step, min, max, onChange }: { label: string; value: number; step: number; min: number; max: number; onChange: (value: number) => void }) {
  // ข้อความที่พิมพ์ค้างใช้ได้เฉพาะตราบที่ค่าจริงยังเป็นค่าเดิม — ค่าถูกคำนวณใหม่จากที่อื่นเมื่อไรให้แสดงค่าใหม่
  const [draft, setDraft] = useState<{ text: string; value: number }>()
  const shown = draft?.value === value ? draft.text : numberToText(value)
  return (
    <NumberStepper
      label={label} value={shown} step={step} min={min} max={max}
      onChange={(text) => {
        const n = parseNumber(text)
        const ok = n !== undefined && Number.isFinite(n) && n >= min && n <= max
        setDraft({ text, value: ok ? n : value })
        if (ok) onChange(n)
      }}
    />
  )
}
