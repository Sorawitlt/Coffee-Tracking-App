import type { ReactNode } from 'react'
import { Button } from '../../components/Button'
import { SelectField } from '../../components/fields'
import { daysOffRoast } from '../../domain/calc'
import {
  CUPS, DRINKS, PACES, TASTES, chooseMethod, defaultTaste, flairPreheat, gearModelOf, grindStarts, maxShotG, ownedMethods, restStatus,
  startTempC, tradeOff, type Choice, type Cups, type Drink, type Pace, type Reason, type Taste,
} from '../../domain/guide'
import type { DrinkId } from '../../domain/drinks'
import { METHOD_PROFILES } from '../../domain/methods'
import { recipeTimeRange } from '../../domain/recipes'
import { METHODS, type Bean, type Brew, type Gear, type Method, type RoastLevel } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import type { BrewRequest } from '../brew/brewRequest'
import { formatGrams } from '../format'
import { GRIND_HINT_KEY, METHOD_LABEL, PROCESS_KEY, ROAST_LEVEL_KEY } from '../labels'
import { recipeName, timeRangeText } from '../recipe/recipeText'
import { BrewerDrawing } from './BrewerDrawing'
import { CHIP, OutLink, Pick } from './parts'
import { portraitState } from './scenes'
import { useDrinkT } from '../drinks/useDrinkT'
import { useGuideT } from './useGuideT'

export interface Answers {
  /** '' = ไม่เลือกถุง · undefined = ยังไม่แตะ ใช้ถุงล่าสุด */
  beanId?: string
  roast: RoastLevel
  /** undefined = ใช้ค่าที่เข้ากับระดับคั่ว */
  taste?: Taste
  drink: Drink
  pace: Pace
  cups: Cups
  scope: 'owned' | 'all'
}

export const DEFAULT_ANSWERS: Answers = { roast: 'medium', drink: 'hot', pace: 'relaxed', cups: 'one', scope: 'owned' }

interface Props {
  answers: Answers
  onAnswers: (next: Answers) => void
  beans: readonly Bean[]
  brews: readonly Brew[]
  gear: readonly Gear[]
  /** ถุงที่เลือกให้ก่อน (ถุงของการชงล่าสุด) */
  defaultBeanId?: string
  onRead: (method: Method) => void
  /** เปิดเมนูที่ทำจากวิธีที่แนะนำ */
  onDrink: (drink: DrinkId, beanId?: string) => void
  onBrew: (request: BrewRequest) => void
}

const ROASTS: readonly RoastLevel[] = ['light', 'mediumLight', 'medium', 'mediumDark', 'dark']

export function ChooserSection({ answers, onAnswers, beans, brews, gear, defaultBeanId, onRead, onDrink, onBrew }: Props) {
  const { t } = useI18n()
  const gt = useGuideT()
  const set = (patch: Partial<Answers>) => onAnswers({ ...answers, ...patch })

  const beanId = answers.beanId ?? defaultBeanId ?? ''
  const bean = beans.find((b) => b.id === beanId)
  const roast = bean?.roastLevel ?? answers.roast
  const taste = answers.taste ?? defaultTaste(roast)
  const days = bean ? daysOffRoast(bean.roastDate, new Date()) : undefined
  const owned = ownedMethods(gear, brews)
  const useOwned = owned.known && answers.scope === 'owned'

  const result = chooseMethod({
    roast,
    process: bean?.process,
    taste,
    drink: answers.drink,
    pace: answers.pace,
    cups: answers.cups,
    methods: useOwned ? owned.methods : undefined,
    maxShotG: maxShotG(gear),
    hasFlair: gear.some((g) => g.type === 'brewer' && gearModelOf(g)?.id.startsWith('flair')),
    history: bean ? brews.filter((b) => b.beanId === bean.id) : [],
  })
  const { pick, alternative, avoid } = result
  const shared = { roast, taste, bean, gear, onRead, onDrink, onBrew, drink: answers.drink }
  const trade = pick && alternative ? tradeOff(pick.method, alternative.method) : {}

  return (
    <div className="space-y-4">
      <p className="text-base text-stone-700 dark:text-stone-300">{gt('c.intro')}</p>

      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-800">
        {beans.length > 0 && (
          <div>
            <SelectField label={gt('c.bean')} value={bean?.id ?? ''} onChange={(e) => set({ beanId: e.target.value, taste: undefined })}>
              {beans.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              <option value="">{gt('c.beanNone')}</option>
            </SelectField>
            {bean && (
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                {bean.process
                  ? gt('c.beanFactsProcess', { roast: t(ROAST_LEVEL_KEY[roast]), process: t(PROCESS_KEY[bean.process]) })
                  : gt('c.beanFacts', { roast: t(ROAST_LEVEL_KEY[roast]) })}
                {days !== undefined && days >= 0 && gt('c.beanDays', { n: days })}
              </p>
            )}
          </div>
        )}
        {!bean && (
          <SelectField label={gt('c.roast')} value={answers.roast} onChange={(e) => set({ roast: e.target.value as RoastLevel, taste: undefined })}>
            {ROASTS.map((r) => <option key={r} value={r}>{t(ROAST_LEVEL_KEY[r])}</option>)}
          </SelectField>
        )}
        <Pick label={gt('c.drink')} value={answers.drink} onChange={(drink) => set({ drink })} options={DRINKS.map((value) => ({ value, label: gt(`drink.${value}`) }))} />
        <Pick label={gt('c.taste')} value={taste} onChange={(next) => set({ taste: next })} options={TASTES.map((value) => ({ value, label: gt(`taste.${value}`) }))} />
        <Pick label={gt('c.pace')} value={answers.pace} onChange={(pace) => set({ pace })} options={PACES.map((value) => ({ value, label: gt(`pace.${value}`) }))} />
        <Pick label={gt('c.cups')} value={answers.cups} onChange={(cups) => set({ cups })} options={CUPS.map((value) => ({ value, label: gt(`cups.${value}`) }))} />
        {owned.known ? (
          <div>
            <Pick label={gt('c.scope')} value={answers.scope} onChange={(scope) => set({ scope })} options={(['owned', 'all'] as const).map((value) => ({ value, label: gt(`scope.${value}`) }))} />
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
              {gt('c.owned', { list: METHODS.filter((m) => owned.methods.has(m)).map((m) => METHOD_LABEL[m]).join(', ') })}
            </p>
          </div>
        ) : (
          <p className="text-sm text-stone-600 dark:text-stone-400">{gt('c.noGear')}</p>
        )}
      </div>

      {/* บอกโปรแกรมอ่านหน้าจอเมื่อคำแนะนำเปลี่ยน โดยไม่อ่านทั้งการ์ดซ้ำ */}
      <p role="status" className="sr-only">
        {pick ? `${gt('c.pick')}: ${METHOD_LABEL[pick.method]}, ${recipeName(pick.recipe, t)}` : gt('c.none')}
      </p>

      {pick ? (
        <>
          <ChoiceCard {...shared} choice={pick} heading={gt('c.pick')} main />
          {alternative && (
            <ChoiceCard {...shared} choice={alternative} heading={gt('c.alt')} skipRest={bean && restStatus(bean, pick.method)?.status === 'tooFresh'}>
              {(trade.more || trade.less) && (
                <p className="text-sm font-medium">
                  {trade.more && trade.less
                    ? gt('c.trade', { more: gt(`scale.${trade.more}`), less: gt(`scale.${trade.less}`) })
                    : trade.more
                      ? gt('c.tradeMore', { more: gt(`scale.${trade.more}`) })
                      : gt('c.tradeLess', { less: gt(`scale.${trade.less!}`) })}
                </p>
              )}
            </ChoiceCard>
          )}
          {avoid && (
            <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900 dark:bg-orange-950/40 dark:text-orange-200">
              {gt('c.avoid', { name: recipeName(avoid, t) })}
            </p>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center dark:border-stone-600">
          <p className="font-medium">{gt('c.none')}</p>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{gt('c.noneHint')}</p>
        </div>
      )}
      <p className="text-xs text-stone-600 dark:text-stone-400">{gt('c.rules')}</p>
    </div>
  )
}

/** วิธีที่แนะนำ → เมนูที่บอกปริมาณน้ำ น้ำแข็ง และนมให้ */
const DRINK_OF: Partial<Record<Drink, Partial<Record<Method, DrinkId>>>> = {
  iced: { espresso: 'icedAmericano', v60: 'icedFilter', coldBrew: 'coldBrewIced' },
  milk: { espresso: 'icedLatte' },
}

interface CardProps {
  choice: Choice
  heading: string
  /** การ์ดหลัก: เด่นกว่า และแสดงค่าเริ่มต้นเลย */
  main?: boolean
  roast: RoastLevel
  taste: Taste
  bean?: Bean
  gear: readonly Gear[]
  drink: Drink
  onRead: (method: Method) => void
  onDrink: (drink: DrinkId, beanId?: string) => void
  onBrew: (request: BrewRequest) => void
  /** การ์ดหลักเตือนเรื่องเมล็ดสดไปแล้ว ไม่ต้องเตือนซ้ำ */
  skipRest?: boolean
  children?: ReactNode
}

function ChoiceCard({ choice, heading, main = false, skipRest = false, roast, taste, bean, gear, drink, onRead, onDrink, onBrew, children }: CardProps) {
  const { t } = useI18n()
  const gt = useGuideT()
  const { recipe, method } = choice
  const name = recipeName(recipe, t)
  const rest = bean && restStatus(bean, method)
  const params = { roast: t(ROAST_LEVEL_KEY[roast]), taste: gt(`taste.${taste}`) }
  const tempC = startTempC(recipe, roast)
  const dt = useDrinkT()
  const menu = DRINK_OF[drink]?.[method]

  return (
    <section
      aria-label={`${heading}: ${METHOD_LABEL[method]}`}
      className={`space-y-3 rounded-2xl border bg-white p-4 dark:bg-stone-800 ${main ? 'border-2 border-amber-700 dark:border-amber-500' : 'border-stone-200 dark:border-stone-700'}`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-400">{heading}</p>
          <h3 className={`font-bold ${main ? 'text-2xl' : 'text-lg'}`}>{METHOD_LABEL[method]}</h3>
          <p className="text-base">{name}</p>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{gt(`${method}.one`)}</p>
        </div>
        <BrewerDrawing method={method} state={portraitState(method)} className={main ? 'h-28 w-32 shrink-0' : 'h-20 w-24 shrink-0'} />
      </div>
      {children}

      <div>
        <h4 className="text-sm font-semibold">{gt('c.why')}</h4>
        <ul className="mt-1 space-y-1.5 text-sm">
          {choice.reasons.map((r) => (
            <li key={r.kind} className="flex gap-2">
              <span aria-hidden className="text-emerald-700 dark:text-emerald-400">✓</span>
              <span><ReasonText reason={r} method={method} roast={params.roast} /></span>
            </li>
          ))}
          {choice.cautions.map((c) => (
            <li key={c} className="flex gap-2">
              <span aria-hidden className="font-bold text-orange-700 dark:text-orange-400">!</span>
              <span>{gt(`x.${c}`, params)}</span>
            </li>
          ))}
        </ul>
      </div>

      {rest?.status === 'tooFresh' && !skipRest && (
        <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900 dark:bg-orange-950/40 dark:text-orange-200">
          {gt('c.tooFresh', { n: rest.days, min: rest.min })}
        </p>
      )}
      {main && <StartValues choice={choice} roast={roast} gear={gear} tempC={tempC} />}

      {menu && <Button className="w-full" onClick={() => onDrink(menu, bean?.id)}>{gt('c.toMenu', { name: dt(`d.${menu}.name`) })}</Button>}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => onRead(method)}>{gt('c.read')}</Button>
        <Button
          variant={main ? 'primary' : 'secondary'}
          className="flex-1"
          onClick={() => onBrew({ method, recipeId: recipe.id, beanId: bean?.id, tempC })}
        >
          {gt('c.brew')}
        </Button>
      </div>
    </section>
  )
}

/** เหตุผล 1 ข้อ + ที่มา (แหล่งอ้างอิง / หลักจำง่าย / บันทึกของผู้ใช้) — บอกทุกข้อที่เป็นความรู้ ไม่ใช่แค่ผลของคำตอบ */
function ReasonText({ reason: r, method, roast }: { reason: Reason; method: Method; roast: string }) {
  const gt = useGuideT()
  const sourced = (text: string, source?: { url: string }) => (
    <>
      {text}{' '}
      {source ? <OutLink href={source.url} short>{gt('basis.source')}</OutLink> : <span className={CHIP}>{gt('basis.rule')}</span>}
    </>
  )
  switch (r.kind) {
    case 'roast':
      return sourced(gt('r.roast', { roast }), r.source)
    case 'taste':
      return sourced(gt(r.strong ? 'r.taste' : 'r.tasteSome', { taste: gt(`taste.${r.taste}`) }))
    case 'drink':
      return <>{gt(r.drink === 'milk' ? 'r.drink.milk' : method === 'espresso' ? 'r.drink.iced.espresso' : method === 'v60' ? 'r.drink.iced.v60' : 'r.drink.iced.other')}</>
    case 'process':
      return sourced(gt(`r.process.${r.process}`), r.source)
    case 'maker':
      return sourced(gt('r.maker'), r.source)
    case 'history':
      return <>{gt('r.history', { n: r.rating })} <span className={CHIP}>{gt('basis.you')}</span></>
    default:
      return <>{gt(`r.${r.kind}`)}</>
  }
}

/** ค่าเริ่มต้นที่ใช้ได้ทันที: น้ำหนัก อุณหภูมิ เวลา เบอร์บดของเครื่องที่ผู้ใช้มี */
function StartValues({ choice: { recipe, method }, roast, gear, tempC }: { choice: Choice; roast: RoastLevel; gear: readonly Gear[]; tempC?: number }) {
  const { t } = useI18n()
  const gt = useGuideT()
  const espresso = METHOD_PROFILES[method].style === 'espresso'
  const long = METHOD_PROFILES[method].style === 'coldBrew'
  const grinds = grindStarts(gear, method, roast)
  const hasFlair58 = gear.some((g) => g.type === 'brewer' && gearModelOf(g)?.id.startsWith('flair-58'))
  const lines: ReactNode[] = [
    gt(espresso ? 'c.doseShot' : 'c.dose', { dose: formatGrams(recipe.doseG), water: formatGrams(recipe.waterG) }) +
      (recipe.iceG ? gt('c.ice', { ice: formatGrams(recipe.iceG) }) : ''),
    ...(tempC === undefined ? [] : [gt('c.temp', { c: formatGrams(tempC) })]),
    long ? gt('c.timeLong', { h: Math.round(recipe.totalTimeSec / 3600) }) : gt('c.time', { time: timeRangeText(recipeTimeRange(recipe)) }),
    gt('c.grind', { grind: t(GRIND_HINT_KEY[recipe.grindHint]) }),
    ...grinds.map((g) => (
      <>
        {gt(g.unit === 'dial' ? 'c.grindDial' : 'c.grindClicks', { name: g.grinder, lo: g.range[0], hi: g.range[1] })}{' '}
        <OutLink href={g.source.url} short>{gt('basis.source')}</OutLink>
      </>
    )),
    ...(espresso && hasFlair58 ? [gt('c.preheat', { level: gt(`preheat.${flairPreheat(roast)}`) })] : []),
  ]
  return (
    <div className="rounded-xl bg-stone-100 p-3 dark:bg-stone-900">
      <h4 className="text-sm font-semibold">{gt('c.start')}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
        {lines.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
    </div>
  )
}
