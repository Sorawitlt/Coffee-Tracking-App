import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { NumberStepper } from '../../components/NumberStepper'
import { Summary } from '../../components/Summary'
import { SelectField, TextField } from '../../components/fields'
import { addDrink } from '../../db'
import {
  BASE_METHOD, DRINK_SOURCES_VERIFIED_AT, SUGAR_LIMIT_TSP, SUGAR_PER_TSP,
  adviseDrink, getDrink, hasIce, isCoffeeDrink, lastCoffeeBrew, planDrink, planSteps, sizesOf, startingPoint, withSize, withTea,
  type BaseTaste, type DrinkFix, type DrinkId, type DrinkLog, type DrinkPlan, type DrinkSettings, type DrinkSpec, type DrinkTaste, type PartId,
} from '../../domain/drinks'
import { defaultRecipeId, recipeIdOf } from '../../domain/recipes'
import type { Bean, Brew, Gear } from '../../domain/types'
import type { BrewRequest } from '../brew/brewRequest'
import { numberToText, parseNumber } from '../formUtil'
import { formatDuration, formatGrams } from '../format'
import { Card, Sources } from '../guide/parts'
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
  logs: readonly DrinkLog[]
  onBack: () => void
  onBrew: (request: BrewRequest) => void
}

const LEVELS = [-2, -1, 0, 1, 2] as const
const ICE_LEVELS = [-1, 0, 1] as const
const SWEET_LEVELS = [0, 1, 2, 3] as const

export function DrinkDetail({ id, beanId: initialBean, beans, brews, gear, logs, onBack, onBrew }: Props) {
  const dt = useDrinkT()
  const spec = getDrink(id)
  const coffee = isCoffeeDrink(spec)
  const heading = useRef<HTMLHeadingElement>(null)
  const [beanId, setBeanId] = useState(coffee ? initialBean : undefined)
  const [start, setStart] = useState(() => startingPoint(spec, logs, brews, beanId))
  const [settings, setSettings] = useState<DrinkSettings>(start.settings)
  const [taste, setTaste] = useState<DrinkTaste>()
  const [baseTaste, setBaseTaste] = useState<BaseTaste>('unknown')
  /** ทางเลือกสำรองที่ผู้ใช้หยิบมาแทนคำแนะนำหลัก */
  const [picked, setPicked] = useState<DrinkFix>()
  const [notes, setNotes] = useState('')
  const [notice, setNotice] = useState<'v.saved' | 'v.failed'>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    window.scrollTo?.(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [id])

  const plan = useMemo(() => planDrink(spec, settings), [spec, settings])
  const steps = useMemo(() => planSteps(spec, plan, settings), [spec, plan, settings])
  const params = stepParams(spec, plan, settings, dt)

  const brew = coffee ? lastCoffeeBrew(spec, brews, beanId) : undefined
  const grinder = gear.find((g) => g.id === brew?.grinderId)
  const computed = taste && adviseDrink(spec, settings, taste, baseTaste, brew ? {
    grindSetting: brew.grindSetting, grindScale: grinder?.grindScale, tempC: brew.tempC,
    canAdjustGrind: brew.grinderId !== undefined || brew.grindSetting !== undefined,
  } : {})
  const advice = computed && (picked ? { ...computed, coffee: undefined, next: undefined, ...picked, tasteBaseNext: false, alternatives: [computed as DrinkFix, ...computed.alternatives].filter((f) => f.kind !== picked.kind) } : computed)

  const clearTaste = () => {
    setTaste(undefined)
    setBaseTaste('unknown')
    setPicked(undefined)
  }
  /** เปลี่ยนค่าของแก้ว → ผลชิมของแก้วเดิมใช้ต่อไม่ได้ */
  const change = (next: DrinkSettings) => {
    setSettings(next)
    clearTaste()
    setNotice(undefined)
  }
  const set = (patch: Partial<DrinkSettings>) => change({ ...settings, ...patch })
  const onBean = (next: string) => {
    const nextId = next || undefined
    const point = startingPoint(spec, logs, brews, nextId)
    setBeanId(nextId)
    setStart(point)
    change(point.settings)
  }

  async function save() {
    if (!taste || !advice) return
    setSaving(true)
    try {
      await addDrink({
        madeAt: new Date().toISOString(), drink: id, beanId, settings, amounts: plan.amounts, taste,
        baseTaste: baseTaste === 'unknown' ? undefined : baseTaste, advice: { part: advice.part, kind: advice.kind }, next: advice.next,
        notes: notes.trim() || undefined,
      })
      change(advice.next ?? settings)
      setNotes('')
      setNotice('v.saved')
    } catch {
      setNotice('v.failed')
    } finally {
      setSaving(false)
    }
  }

  const method = BASE_METHOD[spec.base]
  const goBrew = method && (() => onBrew({
    method,
    recipeId: spec.base === 'filter' ? 'v60-iced' : brew ? recipeIdOf(brew) : defaultRecipeId(method),
    beanId,
    ...(spec.base === 'espresso' ? { amounts: { doseG: settings.shotDoseG, waterG: settings.shotYieldG } } : {}),
    ...(spec.base === 'filter' ? { amounts: { doseG: plan.amounts.coffee!, waterG: plan.amounts.hotWater!, iceG: plan.amounts.brewIce } } : {}),
  }))

  const from = start.from
  const steamed = spec.growth !== undefined

  return (
    <article className="space-y-4">
      <Button variant="ghost" className="-ml-4" onClick={onBack}>{dt('back')}</Button>
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold focus:outline-none">{dt(`d.${id}.name`)}</h2>
        <p className="text-base text-stone-700 dark:text-stone-300">{dt(`d.${id}.one`)}</p>
      </div>
      {notice && (
        <p role={notice === 'v.failed' ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm font-medium ${notice === 'v.failed' ? 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'}`}>
          {dt(notice)}
        </p>
      )}
      {!notice && from !== 'menu' && settings === start.settings && (
        <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-700 dark:bg-stone-800 dark:text-stone-300">
          {from === 'adjusted' && start.log?.advice
            ? dt('from.adjusted', { what: dt(`a.${start.log.advice.kind}.do`) })
            : from === 'shot'
              ? dt('from.shot', { dose: formatGrams(settings.shotDoseG), yield: formatGrams(settings.shotYieldG) })
              : dt('from.last')}
        </p>
      )}

      <Card title={dt('c.setup')}>
        {coffee && beans.length > 0 && (
          <SelectField label={dt('c.bean')} value={beanId ?? ''} onChange={(e) => onBean(e.target.value)}>
            {beans.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value="">{dt('c.beanNone')}</option>
          </SelectField>
        )}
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
        <Manual spec={spec} settings={settings} plan={plan} set={set} />
      </Card>

      <Card title={dt('r.title')}>
        <div className="flex items-start gap-3">
          <AmountList spec={spec} plan={plan} settings={settings} />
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

      <Card title={dt('s.title')}>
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
      </Card>

      <TasteCard
        spec={spec} settings={settings} taste={taste} baseTaste={baseTaste} advice={advice || undefined} hasBrew={brew !== undefined}
        onTaste={(next) => { setTaste(next); setBaseTaste('unknown'); setPicked(undefined); setNotice(undefined) }}
        onBaseTaste={(next) => { setBaseTaste(next); setPicked(undefined) }}
        onPickAlternative={setPicked}
        onGoBrew={beans.length > 0 ? goBrew : undefined}
      >
        <TextField label={dt('v.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button variant="primary" className="w-full" disabled={saving} onClick={() => void save()}>{dt(advice?.next ? 'v.saveNext' : 'v.save')}</Button>
      </TasteCard>

      <DrinkHistory spec={spec} logs={logs.filter((l) => l.drink === id)} beans={beans} onUse={(s) => { change(s); window.scrollTo?.(0, 0) }} />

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
    </article>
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
function Manual({ spec, settings, plan, set }: { spec: DrinkSpec; settings: DrinkSettings; plan: DrinkPlan; set: (patch: Partial<DrinkSettings>) => void }) {
  const dt = useDrinkT()
  const espresso = spec.base === 'espresso'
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
