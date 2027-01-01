import { useState } from 'react'
import { listBeans, listBrews, listDrinks, listGear, listRecipes, useLive } from '../../db'
import { pickDefaultBeanId } from '../../domain/brewDraft'
import type { DrinkId } from '../../domain/drinks'
import { ownedMethods } from '../../domain/guide'
import type { Method } from '../../domain/types'
import type { BrewRequest } from '../brew/brewRequest'
import { DrinkDetail } from '../drinks/DrinkDetail'
import { MenuSection } from '../drinks/MenuSection'
import { ChooserSection, DEFAULT_ANSWERS, type Answers } from './ChooserSection'
import { GearSection } from './GearSection'
import { MethodDetail, MethodList } from './MethodsSection'
import { useGuideT } from './useGuideT'

const SECTIONS = ['choose', 'menu', 'methods', 'gear'] as const
type Section = (typeof SECTIONS)[number]

/**
 * แท็บ "คู่มือ" (PLAN ขั้น 14–15): เลือกวิธีให้เหมาะกับถุง · เมนูเย็น/นม/มัทฉะ/ชา · อ่านแต่ละวิธี · เซตและซื้ออุปกรณ์
 * เขียนฐานข้อมูลที่เดียวคือ "บันทึกแก้วนี้" ในเมนู
 */
interface Props {
  beanId?: string
  startAt?: Section
  /** เปิดเมนูนี้เลย ("ทำอีกแก้ว" จากแท็บบันทึก) */
  startDrink?: DrinkId
  onBrew: (request: BrewRequest) => void
  /** เปิดแก้วที่บันทึกไว้ในแท็บบันทึก */
  onOpenCup?: (drinkLogId: string) => void
}

export default function GuidePage({ beanId, startAt, startDrink, onBrew, onOpenCup }: Props) {
  const gt = useGuideT()
  const [section, setSection] = useState<Section>(startAt ?? 'choose')
  const [method, setMethod] = useState<Method>()
  const [drink, setDrink] = useState<{ id: DrinkId; beanId?: string } | undefined>(startDrink && { id: startDrink, beanId })
  const [answers, setAnswers] = useState<Answers>(() => ({ ...DEFAULT_ANSWERS, beanId }))
  const beans = useLive(() => listBeans())
  const gear = useLive(() => listGear())
  const brews = useLive(() => listBrews())
  const drinks = useLive(() => listDrinks())
  const recipes = useLive(() => listRecipes())
  if (!beans || !gear || !brews || !drinks || !recipes) return null

  const open = (m: Method) => {
    setSection('methods')
    setMethod(m)
  }
  const go = (next: Section) => {
    setSection(next)
    setMethod(undefined)
    setDrink(undefined)
    window.scrollTo?.(0, 0)
  }

  const defaultBeanId = pickDefaultBeanId(beans, brews)
  const openDrink = (id: DrinkId, forBean?: string) => {
    setSection('menu')
    setDrink({ id, beanId: forBean ?? answers.beanId ?? defaultBeanId })
  }

  return (
    <div className="space-y-4">
      {!method && !drink && <h2 className="text-xl font-bold">{gt('title')}</h2>}
      <div role="group" aria-label={gt('sections')} className="grid grid-cols-4 gap-1 rounded-xl bg-stone-200 p-1 dark:bg-stone-800">
        {SECTIONS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === section}
            onClick={() => go(id)}
            className="min-h-12 rounded-lg px-0.5 text-base font-semibold text-stone-700 aria-pressed:bg-white aria-pressed:text-amber-900 aria-pressed:shadow-sm dark:text-stone-300 dark:aria-pressed:bg-stone-600 dark:aria-pressed:text-white"
          >
            {gt(`seg.${id}`)}
          </button>
        ))}
      </div>
      {section === 'choose' ? (
        <ChooserSection
          answers={answers}
          onAnswers={setAnswers}
          beans={beans}
          brews={brews}
          gear={gear}
          defaultBeanId={defaultBeanId}
          onRead={open}
          onDrink={openDrink}
          onBrew={onBrew}
        />
      ) : section === 'menu' ? (
        drink ? (
          <DrinkDetail key={drink.id} id={drink.id} beanId={drink.beanId} beans={beans} brews={brews} gear={gear} recipes={recipes} logs={drinks} onBack={() => go('menu')} onBrew={onBrew} onOpenCup={onOpenCup} />
        ) : (
          <MenuSection onOpen={(id) => openDrink(id)} />
        )
      ) : section === 'gear' ? (
        <GearSection gear={gear} brews={brews} />
      ) : method ? (
        <MethodDetail method={method} onBack={() => go('methods')} onBrew={onBrew} />
      ) : (
        <MethodList owned={ownedMethods(gear, brews).methods} onOpen={open} />
      )}
    </div>
  )
}
