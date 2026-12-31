import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { COMPARE_KEYS, METHOD_GUIDES, RECIPE_FITS, TASTES, compareValue, type CompareKey } from '../../domain/guide'
import { BUILT_IN_RECIPES } from '../../domain/recipes'
import { METHODS, type Method } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import type { BrewRequest } from '../brew/brewRequest'
import { formatDuration } from '../format'
import { METHOD_LABEL, ROAST_LEVEL_KEY } from '../labels'
import { recipeName } from '../recipe/recipeText'
import { Bed3D } from './Bed3D'
import { BrewAnimation } from './BrewAnimation'
import { BrewerDrawing } from './BrewerDrawing'
import { Card, CHIP, OutLink, ScaleTable, Sources } from './parts'
import { portraitState } from './scenes'
import { guideList, useGuideT, type GuideKey, type GuideT } from './useGuideT'

function minutesText([lo, hi]: readonly [number, number], gt: GuideT): string {
  return lo >= 60 ? gt('methods.hours', { lo: lo / 60, hi: hi / 60 }) : gt('methods.minutes', { lo, hi })
}

const cupsText = ([lo, hi]: readonly [number, number], gt: GuideT) => (hi === 1 ? gt('methods.cupsOne') : gt('methods.cups', { lo, hi }))

export function MethodList({ owned, onOpen }: { owned: ReadonlySet<Method>; onOpen: (method: Method) => void }) {
  const gt = useGuideT()
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {METHODS.map((m) => (
          <li key={m}>
            <button
              type="button"
              onClick={() => onOpen(m)}
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3 text-left hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:hover:bg-stone-700"
            >
              <BrewerDrawing method={m} state={portraitState(m)} className="h-20 w-22 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold">{METHOD_LABEL[m]}</span>
                  {owned.has(m) && <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{gt('methods.have')}</span>}
                </span>
                <span className="block text-base">{gt(`${m}.one`)}</span>
                <span className="block text-sm text-stone-600 dark:text-stone-400">
                  {minutesText(METHOD_GUIDES[m].minutes, gt)} · {cupsText(METHOD_GUIDES[m].cups, gt)}
                </span>
              </span>
              <span aria-hidden className="text-xl text-stone-500 dark:text-stone-400">›</span>
            </button>
          </li>
        ))}
      </ul>
      <Compare />
      <Bed3D />
    </div>
  )
}

/** เทียบทุกวิธีทีละเรื่อง เรียงมากไปน้อย — กราฟแท่งนอนอ่านง่ายกว่าตาราง 9 × 5 บนจอแคบ */
function Compare() {
  const gt = useGuideT()
  const [key, setKey] = useState<CompareKey>('body')
  const rows = METHODS.map((m) => ({ m, value: compareValue(METHOD_GUIDES[m], key) })).sort((a, b) => b.value - a.value)
  const label = gt(`scale.${key}`)
  return (
    <Card title={gt('methods.compare')}>
      <p className="text-sm text-stone-700 dark:text-stone-300">{gt('methods.compareHint')}</p>
      <div role="group" aria-label={gt('methods.compare')} className="flex flex-wrap gap-2">
        {COMPARE_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === key}
            onClick={() => setKey(k)}
            className="min-h-12 rounded-xl border border-stone-300 px-3 text-sm font-semibold hover:bg-stone-100 aria-pressed:border-amber-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:border-stone-600 dark:hover:bg-stone-700 dark:aria-pressed:border-amber-500 dark:aria-pressed:bg-amber-950 dark:aria-pressed:text-amber-200"
          >
            {gt(`scale.${k}`)}
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {rows.map(({ m, value }) => (
          <li key={m} className="grid grid-cols-[7.5rem_1fr_1rem] items-center gap-2 text-sm">
            <span>{METHOD_LABEL[m]}</span>
            <span role="img" aria-label={gt('scale.aria', { label, n: value })} className="h-4 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-600">
              <span className="block h-full rounded-full bg-amber-700 dark:bg-amber-500" style={{ width: `${value * 20}%` }} />
            </span>
            <span aria-hidden className="text-right font-semibold tabular-nums">{value}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-stone-600 dark:text-stone-400">{gt('scale.note')}</p>
    </Card>
  )
}

const ONLINE_EVENTS = ['online', 'offline'] as const

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    ONLINE_EVENTS.forEach((e) => window.addEventListener(e, update))
    return () => ONLINE_EVENTS.forEach((e) => window.removeEventListener(e, update))
  }, [])
  return online
}

export function MethodDetail({ method, onBack, onBrew }: { method: Method; onBack: () => void; onBrew: (request: BrewRequest) => void }) {
  const gt = useGuideT()
  const online = useOnline()
  const guide = METHOD_GUIDES[method]
  const heading = useRef<HTMLHeadingElement>(null)
  const list = (part: 'pro' | 'con' | 'tip') => guideList(`${method}.${part}`, gt)
  const uncertain = `${method}.unc` as GuideKey

  // เปิดหน้าใหม่ในแท็บเดิม: เลื่อนขึ้นบนและย้ายโฟกัสมาที่หัวเรื่อง
  useEffect(() => {
    window.scrollTo?.(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [method])

  return (
    <article className="space-y-4">
      <Button variant="ghost" className="-ml-4" onClick={onBack}>{gt('back')}</Button>
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold focus:outline-none">{METHOD_LABEL[method]}</h2>
        <p className="text-lg">{gt(`${method}.one`)}</p>
        <p className="text-sm text-stone-600 dark:text-stone-400">{minutesText(guide.minutes, gt)} · {cupsText(guide.cups, gt)}</p>
      </div>

      <BrewAnimation key={method} method={method} />

      <Card title={gt('m.taste')}>
        <p>{gt(`${method}.taste`)}</p>
        <ScaleTable method={method} />
        <p className="text-sm"><strong>{gt('m.good')}</strong> {gt(`${method}.good`)}</p>
      </Card>

      <Card title={`${gt('m.pros')} / ${gt('m.cons')}`}>
        <h4 className="font-semibold text-emerald-800 dark:text-emerald-400">{gt('m.pros')}</h4>
        <Marked items={list('pro')} mark="+" className="text-emerald-700 dark:text-emerald-400" />
        <h4 className="font-semibold text-orange-800 dark:text-orange-400">{gt('m.cons')}</h4>
        <Marked items={list('con')} mark="−" className="text-orange-700 dark:text-orange-400" />
      </Card>

      <Card title={gt('m.tips')}>
        <ol className="list-decimal space-y-1.5 pl-5">
          {list('tip').map((tip) => <li key={tip}>{tip}</li>)}
        </ol>
      </Card>

      <Recipes method={method} onBrew={onBrew} />

      <Card title={gt('m.videos')}>
        <ul className="space-y-3">
          {guide.videos.map((v) => (
            <li key={v.url}>
              <OutLink href={v.url}>{v.title}</OutLink>
              <span className="mt-0.5 block text-sm text-stone-600 dark:text-stone-400">
                {[v.channel, gt(v.lang === 'th' ? 'm.langTh' : 'm.langEn'), v.lengthSec && formatDuration(v.lengthSec)].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
        <p role={online ? undefined : 'status'} className="text-xs text-stone-600 dark:text-stone-400">{gt(online ? 'm.videosNote' : 'm.offline')}</p>
      </Card>

      <section aria-label={gt('m.uncertain')} className="rounded-2xl bg-stone-100 p-4 text-sm dark:bg-stone-800">
        <h3 className="font-semibold">{gt('m.uncertain')}</h3>
        <p className="mt-1">{gt(uncertain)}</p>
      </section>
      <Sources sources={guide.sources} title={gt('m.sources')} />
    </article>
  )
}

function Marked({ items, mark, className }: { items: string[]; mark: string; className: string }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span aria-hidden className={`w-3 shrink-0 font-bold ${className}`}>{mark}</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Recipes({ method, onBrew }: { method: Method; onBrew: (request: BrewRequest) => void }) {
  const { t } = useI18n()
  const gt = useGuideT()
  return (
    <Card title={gt('m.recipes')}>
      <ul className="divide-y divide-stone-200 dark:divide-stone-700">
        {BUILT_IN_RECIPES.filter((r) => r.method === method).map((r) => {
          const { roast, taste } = RECIPE_FITS[r.id]
          const name = recipeName(r, t)
          const tastes = TASTES.filter((k) => taste[k] === 2)
          const shown = tastes.length ? tastes : TASTES.filter((k) => taste[k])
          return (
            <li key={r.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{name}</p>
                <p className="text-sm text-stone-700 dark:text-stone-300">
                  {gt('m.recipeRoast', { lo: t(ROAST_LEVEL_KEY[roast[0]]), hi: t(ROAST_LEVEL_KEY[roast[1]]) })}
                </p>
                <p className="mt-1 flex flex-wrap gap-1">{shown.map((k) => <span key={k} className={CHIP}>{gt(`taste.${k}`)}</span>)}</p>
              </div>
              <Button aria-label={gt('m.brewAria', { name })} className="shrink-0 whitespace-nowrap text-sm" onClick={() => onBrew({ method, recipeId: r.id })}>{gt('m.brew')}</Button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
