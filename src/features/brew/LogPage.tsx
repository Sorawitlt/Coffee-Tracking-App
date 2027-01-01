import { useEffect, useState } from 'react'
import { getBrew, listBeans, listBrews, listDrinks, listGear, listRecipes, useLive } from '../../db'
import { Button } from '../../components/Button'
import { cupNeedsRating, filterCups, isCupFilterActive, listCups, type CupFilter, type DrinkId, type DrinkLog } from '../../domain/drinks'
import type { MessageKey, TFunction } from '../../i18n'
import { useT } from '../../i18n/I18nProvider'
import { FLAVOR_TAG_KEY, METHOD_LABEL } from '../labels'
import type { Brew, Method, Recipe } from '../../domain/types'
import { isFlavorTag } from '../../domain/flavors'
import { DrinkCard } from '../drinks/DrinkCard'
import { adviceLine, tasteLabel } from '../drinks/drinkText'
import { useDrinkT, type DrinkT } from '../drinks/useDrinkT'
import { getDrink } from '../../domain/drinks'
import { brewRecipeName } from '../recipe/recipeText'
import { BrewFilters } from './BrewFilters'
import { BrewCard } from './BrewCard'
import { BrewForm } from './BrewForm'
import { BrewResult } from './BrewResult'
import { CupView, type CupRef } from './CupView'

const PAGE_SIZE = 50

/** ให้ค้นหาด้วยป้ายตามภาษาที่ใช้อยู่ เช่น พิมพ์ "ซิตรัส" (หรือ "citrus") แล้วเจอแท็ก citrus */
const searchLabels = (t: TFunction, dt: DrinkT, recipes: readonly Recipe[] | undefined) => ({
  method: (m: Method) => METHOD_LABEL[m],
  flavorTag: (code: string) => (isFlavorTag(code) ? t(FLAVOR_TAG_KEY[code]) : code),
  recipe: (brew: Brew) => brewRecipeName(brew, t, recipes),
  drink: (log: DrinkLog) => `${dt(`d.${log.drink}.name`)} ${log.taste ? tasteLabel(log.taste, getDrink(log.drink), dt) : ''}`,
})

type View =
  | { kind: 'list' }
  | { kind: 'new' }
  | { kind: 'repeat'; id: string }
  /** เปิดแก้วเดิม: ดู ให้คะแนน แก้ ลบ */
  | { kind: 'cup'; cup: CupRef }
  /** หลังบันทึก: หน้า "ครั้งหน้าลอง …" */
  | { kind: 'result'; id: string; messageKey: MessageKey }

interface Props {
  /** พาไปแท็บเมล็ดเมื่อยังไม่มีเมล็ดให้เลือก */
  onGoToBeans: () => void
  /** เปิดแท็บมาที่แก้วนี้ หรือเฉพาะแก้วที่ยังไม่ได้ให้คะแนน */
  start?: { cup?: CupRef; unrated?: boolean }
  /** ทำเมนูนี้อีกแก้ว */
  onMakeAgain?: (drink: DrinkId, beanId?: string) => void
}

/** แท็บ "บันทึก": ทุกแก้วที่ดื่ม (กาแฟเปล่าและเมนู + ฟอร์มบันทึกเร็ว / ชงซ้ำ / แก้ไข */
export default function LogPage({ onGoToBeans, start, onMakeAgain }: Props) {
  const [view, setView] = useState<View>(() => (start?.cup ? { kind: 'cup', cup: start.cup } : { kind: 'list' }))
  const [filter, setFilter] = useState<CupFilter>(() => (start?.unrated ? { unrated: true } : {}))
  const [notice, setNotice] = useState<MessageKey>()

  // ข้อความยืนยันหายเองหลังไม่กี่วินาที
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(undefined), 4000)
    return () => clearTimeout(timeout)
  }, [notice])

  const toList = (messageKey?: MessageKey) => {
    setNotice(messageKey)
    setView({ kind: 'list' })
  }
  // บันทึกแล้วมีคำแนะนำ → ไปหน้าคำแนะนำก่อน แล้วค่อยกลับรายการ
  const afterForm = (messageKey?: MessageKey, adviceBrewId?: string) => {
    if (messageKey && adviceBrewId) setView({ kind: 'result', id: adviceBrewId, messageKey })
    else toList(messageKey)
  }

  if (view.kind === 'new') return <BrewForm mode="new" onDone={afterForm} onGoToBeans={onGoToBeans} />
  if (view.kind === 'repeat') return <RepeatById key={view.id} id={view.id} onDone={afterForm} onGoToBeans={onGoToBeans} />
  if (view.kind === 'cup') return <CupView key={view.cup.id} cup={view.cup} onDone={toList} onGoToBeans={onGoToBeans} />
  if (view.kind === 'result') {
    return <BrewResult brewId={view.id} messageKey={view.messageKey} onDone={() => toList(view.messageKey)} />
  }
  return (
    <BrewList
      notice={notice}
      onAdd={() => { setNotice(undefined); setView({ kind: 'new' }) }}
      filter={filter}
      onFilter={setFilter}
      onOpen={(cup) => { setNotice(undefined); setView({ kind: 'cup', cup }); window.scrollTo?.(0, 0) }}
      onMakeAgain={onMakeAgain}
      onRepeat={(id) => { setNotice(undefined); setView({ kind: 'repeat', id }) }}
    />
  )
}

function RepeatById({ id, onDone, onGoToBeans }: { id: string; onDone: (messageKey?: MessageKey, adviceBrewId?: string) => void; onGoToBeans: () => void }) {
  // `null` = ไม่พบ (เช่น ถูกลบไปแล้ว), `undefined` = กำลังโหลด
  const brew = useLive(() => getBrew(id).then((b) => b ?? null), [id])
  useEffect(() => {
    if (brew === null) onDone()
  }, [brew, onDone])
  if (!brew) return null
  return <BrewForm mode="repeat" brew={brew} onDone={onDone} onGoToBeans={onGoToBeans} />
}

function BrewList({ notice, filter, onFilter, onAdd, onOpen, onRepeat, onMakeAgain }: {
  notice?: MessageKey
  filter: CupFilter
  onFilter: (next: CupFilter) => void
  onAdd: () => void
  onOpen: (cup: CupRef) => void
  onMakeAgain?: (drink: DrinkId, beanId?: string) => void
  onRepeat: (id: string) => void
}) {
  const t = useT()
  const [limit, setLimit] = useState(PAGE_SIZE)
  const dt = useDrinkT()
  const brews = useLive(() => listBrews())
  const drinks = useLive(() => listDrinks())
  const gear = useLive(() => listGear())
  const beanList = useLive(() => listBeans({ includeArchived: true }))
  const recipes = useLive(() => listRecipes())
  const beans = beanList && new Map(beanList.map((b) => [b.id, b]))
  const cups = brews && drinks ? listCups(brews, drinks) : undefined
  const visible = cups && beans ? filterCups(cups, filter, beans, searchLabels(t, dt, recipes)) : undefined
  const changeFilter = (next: CupFilter) => {
    onFilter(next)
    setLimit(PAGE_SIZE) // ผลลัพธ์เปลี่ยน → เริ่มนับหน้าใหม่
  }

  return (
    <section aria-label={t('log.title')} className="space-y-3">
      <Button variant="primary" className="w-full" onClick={onAdd}>
        {t('log.add')}
      </Button>

      {notice && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-center text-sm font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          ✓ {t(notice)}
        </p>
      )}

      {cups !== undefined && beanList !== undefined && cups.length > 0 && (
        <BrewFilters filter={filter} onChange={changeFilter} beans={beanList} shown={visible?.length ?? 0} total={cups.length}
          hasDrinks={cups.some((c) => c.kind === 'drink')} unrated={cups.filter(cupNeedsRating).length} />
      )}

      {brews === undefined || cups === undefined || beans === undefined || visible === undefined ? null : cups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center dark:border-stone-600">
          <p className="text-4xl" aria-hidden>📖</p>
          <p className="mt-2 font-medium">{t('log.empty')}</p>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            {t('log.emptyHint')}
          </p>
        </div>
      ) : visible.length === 0 ? (
        <p role="status" className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-600 dark:border-stone-600 dark:text-stone-400">
          {t(isCupFilterActive(filter) ? 'log.noMatchFilter' : 'log.noMatchSearch')}
        </p>
      ) : (
        <>
          <ul className="space-y-3">
            {visible.slice(0, limit).map((cup) => {
              const open = (rate?: boolean) => onOpen({ kind: cup.kind, id: cup.id, rate })
              if (cup.kind === 'brew') {
                const b = cup.brew
                return (
                  <li key={b.id}>
                    <BrewCard brew={b} bean={beans.get(b.beanId)} recipes={recipes} onOpen={() => open()} onRate={() => open(true)} onRepeat={() => onRepeat(b.id)} />
                  </li>
                )
              }
              const { drink, brew } = cup
              const beanId = brew?.beanId ?? drink.beanId
              return (
                <li key={drink.id}>
                  <DrinkCard drink={drink} brew={brew} bean={beanId ? beans.get(beanId) : undefined} advice={adviceLine(drink, brew, { brews, gear: gear ?? [], recipes }, t, dt)}
                    onOpen={() => open()} onRate={() => open(true)} onAgain={() => onMakeAgain?.(drink.drink, beanId)} />
                </li>
              )
            })}
          </ul>
          {visible.length > limit && (
            <Button className="w-full" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
              {t('log.showMore', { n: visible.length - limit })}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
