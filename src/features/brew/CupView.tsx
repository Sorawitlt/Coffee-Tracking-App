import { Suspense, lazy, useEffect, useState } from 'react'
import { getBrew, useLive } from '../../db'
import type { MessageKey } from '../../i18n'
import { DrinkChoices } from '../drinks/DrinkChoices'
import type { CupOutcome } from '../drinks/DrinkDetail'
import { BrewForm } from './BrewForm'
import { BrewResult } from './BrewResult'

// หน้าเมนูโหลดเมื่อเปิดครั้งแรก (ใช้ก้อนเดียวกับคู่มือ)
const DrinkCup = lazy(() => import('../drinks/DrinkCup'))

/** แก้วที่จะเปิด */
export interface CupRef {
  kind: 'brew' | 'drink'
  id: string
  /** เปิดมาเพื่อให้คะแนน */
  rate?: boolean
  /** เพิ่งเลือกเมนู กำลังลงมือทำ */
  making?: boolean
}

interface Props {
  cup: CupRef
  /** จบ — `messageKey` = ข้อความยืนยัน (ไม่มี = กดกลับ) */
  onDone: (messageKey?: MessageKey) => void
  onGoToBeans: () => void
}

const OUTCOME_KEY: Record<CupOutcome, MessageKey> = {
  saved: 'cup.msg.saved', later: 'cup.msg.later', skipped: 'rate.skipped', deleted: 'cup.msg.deleted', detached: 'cup.msg.detached',
}

/** เปิดแก้ว 1 แก้ว ไม่ว่าเป็นกาแฟเปล่าหรือเมนู — ใช้ทั้งแท็บบันทึกและหลังชงเสร็จ */
export function CupView({ cup, onDone, onGoToBeans }: Props) {
  const [current, setCurrent] = useState(cup)
  const [result, setResult] = useState<MessageKey>()
  const show = (next: CupRef) => {
    setCurrent(next)
    window.scrollTo?.(0, 0)
  }
  // `null` = ไม่พบ (เช่น ถูกลบไปแล้ว), `undefined` = กำลังโหลด
  const brew = useLive(() => (current.kind === 'brew' ? getBrew(current.id).then((b) => b ?? null) : undefined), [current])
  useEffect(() => {
    if (brew === null) onDone()
  }, [brew, onDone])

  if (current.kind === 'drink') {
    return (
      <Suspense fallback={null}>
        <DrinkCup key={current.id} id={current.id} making={current.making} onDone={(outcome) => onDone(outcome && OUTCOME_KEY[outcome])} onGoToBeans={onGoToBeans} />
      </Suspense>
    )
  }
  if (result) return <BrewResult brewId={current.id} messageKey={result} onDone={() => onDone(result)} />
  if (!brew) return null
  return (
    <BrewForm
      mode="edit"
      brew={brew}
      toRate={current.rate}
      lead={<DrinkChoices folded brew={brew} onStarted={(id) => show({ kind: 'drink', id })} />}
      onDone={(messageKey, adviceBrewId) => (messageKey && adviceBrewId ? setResult(messageKey) : onDone(messageKey))}
      onGoToBeans={onGoToBeans}
    />
  )
}
