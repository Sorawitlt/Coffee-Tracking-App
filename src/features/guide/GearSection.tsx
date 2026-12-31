import { GRIND_CHARTS, adviceFor, gearModelOf, grindStarts, ownedMethods, type GearAdvice, type RoastGroup } from '../../domain/guide'
import { METHODS, type Brew, type Gear, type GearType, type Method, type RoastLevel } from '../../domain/types'
import { useI18n } from '../../i18n/I18nProvider'
import { GEAR_TYPE_ICON, GEAR_TYPE_KEY, METHOD_LABEL } from '../labels'
import { Card, OutLink, formatDay } from './parts'
import { useGuideT } from './useGuideT'

const GROUPS: readonly { id: RoastGroup; roast: RoastLevel }[] = [
  { id: 'light', roast: 'light' },
  { id: 'medium', roast: 'medium' },
  { id: 'dark', roast: 'dark' },
]
/** ชิ้นที่ทุกวิธีได้ประโยชน์ — ไม่เห็นในรายการจะเตือนให้เพิ่ม */
const BASICS: readonly GearType[] = ['grinder', 'scale', 'kettle']

const VERDICT_STYLE = {
  worth: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  check: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  maybe: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  skip: 'bg-stone-200 text-stone-800 dark:bg-stone-700 dark:text-stone-200',
  have: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
} as const

export function GearSection({ gear, brews }: { gear: readonly Gear[]; brews: readonly Brew[] }) {
  const { t } = useI18n()
  const gt = useGuideT()
  const owned = ownedMethods(gear, brews)
  const list = METHODS.filter((m) => owned.methods.has(m))
  const missing = BASICS.filter((type) => !gear.some((g) => g.type === type))
  const models = gear.map((g) => gearModelOf(g)?.id)
  const advice = adviceFor(gear, owned.methods)

  return (
    <div className="space-y-4">
      <Card title={gt('g.have')}>
        {gear.length === 0 ? (
          <p>{gt('g.haveNone')}</p>
        ) : (
          <>
            <ul className="space-y-1.5">
              {gear.map((g) => (
                <li key={g.id} className="flex gap-2">
                  <span aria-hidden>{GEAR_TYPE_ICON[g.type]}</span>
                  <span><span className="sr-only">{t(GEAR_TYPE_KEY[g.type])}: </span>{g.name}</span>
                </li>
              ))}
            </ul>
            {list.length > 0 && (
              <p className="text-sm font-medium">
                {gt('g.canDo', { n: list.length, list: list.map((m) => METHOD_LABEL[m]).join(', ') })}
              </p>
            )}
            {missing.length > 0 && (
              <p className="text-sm text-stone-600 dark:text-stone-400">
                {gt('g.missing', { list: missing.map((m) => gt(`g.type.${m as 'grinder' | 'scale' | 'kettle'}`)).join(', ') })}
              </p>
            )}
            {models.includes('flair-58-plus-2') && <p className="text-sm">{gt('g.flair')}</p>}
          </>
        )}
      </Card>

      {gear.some((g) => g.type === 'grinder') && <GrindTables gear={gear} methods={list} />}

      <Card title={gt('g.buy')}>
        <p className="text-sm text-stone-600 dark:text-stone-400">{gt('g.buyHint')}</p>
        <ul className="divide-y divide-stone-200 dark:divide-stone-700">
          {advice.map((a) => <AdviceItem key={a.id} advice={a} />)}
        </ul>
      </Card>
    </div>
  )
}

function GrindTables({ gear, methods }: { gear: readonly Gear[]; methods: readonly Method[] }) {
  const gt = useGuideT()
  const grinders = gear.filter((g) => g.type === 'grinder' && GRIND_CHARTS[gearModelOf(g)?.id ?? ''])
  const cell = (g: Gear, m: Method, roast: RoastLevel) => grindStarts([g], m, roast)[0]?.range.join('–')
  return (
    <Card title={gt('g.grind')}>
      {grinders.length === 0 ? <p className="text-sm">{gt('g.grindNone')}</p> : <p className="text-sm text-stone-600 dark:text-stone-400">{gt('g.grindHint')}</p>}
      {grinders.map((g) => {
        const id = gearModelOf(g)!.id
        const chart = GRIND_CHARTS[id]
        const rows = methods.filter((m) => chart.methods[m])
        const byRoast = rows.some((m) => 'light' in chart.methods[m]!)
        return (
          <div key={g.id} className="space-y-2">
            <h4 className="font-semibold">{g.name}</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-300 text-left dark:border-stone-600">
                  <th scope="col" className="py-1.5 pr-2 font-medium">{gt('g.method')}</th>
                  {byRoast
                    ? GROUPS.map((group) => <th key={group.id} scope="col" className="py-1.5 text-right font-medium">{gt(`g.${group.id}Col`)}</th>)
                    : <th scope="col" className="py-1.5 text-right font-medium">{gt('g.clicks')}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m} className="border-b border-stone-200 last:border-0 dark:border-stone-700">
                    <th scope="row" className="py-1.5 pr-2 text-left font-normal">{METHOD_LABEL[m]}</th>
                    {(byRoast ? GROUPS : GROUPS.slice(1, 2)).map((group) => (
                      <td key={group.id} className="whitespace-nowrap py-1.5 text-right font-semibold tabular-nums">{cell(g, m, group.roast)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {id === 'df-grinders-df64-gen-2' && <p className="text-sm">{gt('g.zero')}</p>}
            {id === 'timemore-chestnut-s3' && <p className="text-sm">{gt('g.s3')}</p>}
            <p className="text-sm"><OutLink href={chart.source.url}>{chart.source.title}</OutLink></p>
          </div>
        )
      })}
    </Card>
  )
}

function AdviceItem({ advice: a }: { advice: GearAdvice & { have: boolean } }) {
  const { locale } = useI18n()
  const gt = useGuideT()
  const verdict = a.have ? 'have' : a.verdict
  return (
    <li className="space-y-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-semibold">{gt(`ga.${a.id}.name`)}</h4>
        <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium ${VERDICT_STYLE[verdict]}`}>{gt(`v.${verdict}`)}</span>
      </div>
      <p className="text-sm">{gt(`ga.${a.id}.why`)}</p>
      {!a.have && a.prices.map((p) => (
        <p key={p.url} className="text-sm">
          <strong>{gt('g.price', { price: [...new Set(p.thb)].map((n) => n.toLocaleString('en-US')).join('–') })}</strong>{' '}
          <OutLink href={p.url}>{p.shop}</OutLink>
          <span className="block text-xs text-stone-600 dark:text-stone-400">
            {gt('g.seen', { date: formatDay(p.seenAt, locale) })}{p.soldOut ? ` · ${gt('g.soldOut')}` : ''}
          </span>
        </p>
      ))}
      {!a.have && a.prices.length === 0 && a.verdict !== 'skip' && <p className="text-xs text-stone-600 dark:text-stone-400">{gt('g.noPrice')}</p>}
      {a.sources?.map((src) => <p key={src.url} className="text-xs"><OutLink href={src.url}>{src.title}</OutLink></p>)}
    </li>
  )
}
