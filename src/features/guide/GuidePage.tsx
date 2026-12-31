import { useState } from 'react'
import { listBeans, listBrews, listGear, useLive } from '../../db'
import { pickDefaultBeanId } from '../../domain/brewDraft'
import { ownedMethods } from '../../domain/guide'
import type { Method } from '../../domain/types'
import type { BrewRequest } from '../brew/brewRequest'
import { ChooserSection, DEFAULT_ANSWERS, type Answers } from './ChooserSection'
import { GearSection } from './GearSection'
import { MethodDetail, MethodList } from './MethodsSection'
import { useGuideT } from './useGuideT'

const SECTIONS = ['choose', 'methods', 'gear'] as const
type Section = (typeof SECTIONS)[number]

/**
 * แท็บ "คู่มือ" (PLAN ขั้น 14): เลือกวิธีให้เหมาะกับถุง · อ่านแต่ละวิธี · เซตและซื้ออุปกรณ์
 * อ่านข้อมูลของผู้ใช้อย่างเดียว ไม่เขียนอะไรลงฐานข้อมูล
 */
export default function GuidePage({ beanId, onBrew }: { beanId?: string; onBrew: (request: BrewRequest) => void }) {
  const gt = useGuideT()
  const [section, setSection] = useState<Section>('choose')
  const [method, setMethod] = useState<Method>()
  const [answers, setAnswers] = useState<Answers>(() => ({ ...DEFAULT_ANSWERS, beanId }))
  const beans = useLive(() => listBeans())
  const gear = useLive(() => listGear())
  const brews = useLive(() => listBrews())
  if (!beans || !gear || !brews) return null

  const open = (m: Method) => {
    setSection('methods')
    setMethod(m)
  }
  const go = (next: Section) => {
    setSection(next)
    setMethod(undefined)
    window.scrollTo?.(0, 0)
  }

  return (
    <div className="space-y-4">
      {!method && <h2 className="text-xl font-bold">{gt('title')}</h2>}
      <div role="group" aria-label={gt('sections')} className="grid grid-cols-3 gap-1 rounded-xl bg-stone-200 p-1 dark:bg-stone-800">
        {SECTIONS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === section}
            onClick={() => go(id)}
            className="min-h-12 rounded-lg text-base font-semibold text-stone-700 aria-pressed:bg-white aria-pressed:text-amber-900 aria-pressed:shadow-sm dark:text-stone-300 dark:aria-pressed:bg-stone-600 dark:aria-pressed:text-white"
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
          defaultBeanId={pickDefaultBeanId(beans, brews)}
          onRead={open}
          onBrew={onBrew}
        />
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
