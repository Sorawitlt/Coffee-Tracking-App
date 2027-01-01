import { useCallback, useEffect, useState } from 'react'
import { addBrew, deleteBrew, getBean, getBrew, getRecipe, listGear, listRecipes, useLive, type BrewInput } from '../../db'
import { adviceToStore } from '../../domain/dialIn'
import { newId } from '../../domain/id'
import { getDefaultRecipe, recipeTimeRange, resolveRecipe } from '../../domain/recipes'
import { reopenTimer } from '../../domain/timer'
import type { MessageKey } from '../../i18n'
import { useT } from '../../i18n/I18nProvider'
import { BrewForm, type BrewFormPrefill } from '../brew/BrewForm'
import { CupView, type CupRef } from '../brew/CupView'
import { RatePrompt } from '../brew/RatePrompt'
import { validateBrewForm } from '../brew/brewForm'
import type { BrewRequest, PlannedDrink } from '../brew/brewRequest'
import { BrewingScreen } from './BrewingScreen'
import { FinishedScreen } from './FinishedScreen'
import {
  clearSession, loadSession, newSession, saveSession, sessionToSaveValues, sessionToSetupValues,
  type AssistantSession,
} from './session'

interface Props {
  /** แท็บ "ชง" กำลังแสดงอยู่ไหม — ถ้าไม่ และกำลังจับเวลา จะยังทำงานอยู่เบื้องหลัง (เสียงเตือนไม่หยุดเมื่อแอบสลับแท็บ) */
  active?: boolean
  /** พาไปแท็บเมล็ดเมื่อยังไม่มีเมล็ดให้เลือก */
  onGoToBeans: () => void
  /** "ชงสูตรนี้" จากคู่มือ — object ใหม่ทุกครั้งที่กด */
  request?: BrewRequest
  /** เปิดคู่มือให้ช่วยเลือกวิธีสำหรับถุงที่เลือกอยู่ */
  onAskGuide?: (beanId?: string) => void
  onAskMenu?: (beanId?: string) => void
  /** ดูทุกแก้วที่ยังไม่ได้ให้คะแนนในแท็บบันทึก */
  onSeeUnrated?: () => void
}

interface Notice {
  messageKey: MessageKey
  tone: 'ok' | 'warn'
}

const noop = () => undefined

/** บันทึกการชงที่เพิ่งเสร็จ พร้อมตั้งให้เตือนว่ายังไม่ได้ให้คะแนน */
async function storeBrew(session: AssistantSession, id: string): Promise<void> {
  const checked = validateBrewForm(sessionToSaveValues(session, Date.now()))
  if (!checked.ok) throw new Error('invalid brew')
  const input = checked.value
  const [bean, gear, recipes] = await Promise.all([getBean(input.beanId), listGear(), listRecipes()])
  const advice = adviceToStore(input, { bean, grinder: gear.find((g) => g.id === input.grinderId), recipe: resolveRecipe(recipes, input.method, input.recipeId) })
  await addBrew({ ...input, advice, needsRating: true }, id)
}

/**
 * แท็บ "ชง": เตรียมชง → พร้อมชง (ดูขั้นตอน) → จับเวลา + ขั้นตอน → ชงเสร็จ เก็บให้เอง → ให้คะแนน หรือทำเมนูต่อ
 *
 * ตัวเซสชันเก็บใน localStorage ทุกครั้งที่เปลี่ยน → ปิด/เปิดแอปกลางคันแล้วกลับมาชงต่อได้
 * ชงเสร็จแล้วบันทึกและหักเมล็ดทันที (ครั้งเดียว ด้วยรหัสที่จองไว้ในเซสชัน) ที่เหลือคือให้คะแนนแก้วที่ดื่มจริง 1 รอบ (ขั้น 17)
 */
export default function AssistantPage({ active = true, onGoToBeans, request, onAskGuide, onAskMenu, onSeeUnrated }: Props) {
  const t = useT()
  const [session, setSession] = useState<AssistantSession | undefined>(loadSession)
  const [storeFailed, setStoreFailed] = useState(false)
  const [notice, setNotice] = useState<Notice>()
  /** ค่าตั้งที่กรอกไว้ตอนย้อนกลับจากหน้าพร้อมชงมาแก้ไข */
  const [setupPrefill, setSetupPrefill] = useState<BrewFormPrefill>()
  /** แก้วที่กำลังให้คะแนนหรือกำลังทำต่อ (เซสชันถูกล้างไปแล้ว) */
  const [cup, setCup] = useState<CupRef>()
  /** มาจากหน้าเมนู: ชงเสร็จแล้วกลับไปทำแก้วนี้ต่อ */
  const [forDrink, setForDrink] = useState<PlannedDrink>()

  /** สูตรที่เลือกมาจากคู่มือ ใช้ตั้งต้นฟอร์มเตรียมชง (นับ `id` เพื่อเปิดฟอร์มใหม่ทุกครั้งที่กด) */
  const [picked, setPicked] = useState<{ id: number; request: BrewRequest }>()
  const [handled, setHandled] = useState<BrewRequest>()
  if (request && request !== handled) {
    setHandled(request)
    // มีการชงค้างอยู่ (กำลังจับเวลาหรือยังไม่บันทึก) → ห้ามทับ บอกให้จบก่อน
    if (session) setNotice({ messageKey: 'assistant.busy', tone: 'warn' })
    else {
      setPicked((p) => ({ id: (p?.id ?? 0) + 1, request }))
      setSetupPrefill(undefined)
      setCup(undefined)
      setForDrink(request.forDrink)
    }
  }

  // ข้อความยืนยันหายเองหลังไม่กี่วินาที
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(undefined), 4000)
    return () => clearTimeout(timeout)
  }, [notice])

  const beanId = session?.input.beanId
  // ผลลัพธ์ผูกกับ ID ที่ขอ — กันค่าค้างของเซสชันก่อนหน้า (เช่น "ไม่พบ") ไปกระทบเซสชันใหม่
  // bean: `null` = ไม่พบเมล็ด (ถูกลบไปแล้ว), `undefined` = กำลังโหลด
  const beanResult = useLive(async () => (beanId ? { id: beanId, bean: (await getBean(beanId)) ?? null } : undefined), [beanId])
  const bean = beanResult && beanResult.id === beanId ? beanResult.bean : undefined

  function commit(next: AssistantSession | undefined) {
    if (next) saveSession(next)
    else clearSession()
    setSession(next)
  }

  // เมล็ดของการชงที่ค้างอยู่ถูกลบไปแล้ว (เช่น เซสชันเก่าที่ลืมทิ้ง) → ทิ้งเซสชัน ไม่งั้นบันทึกไม่ได้
  useEffect(() => {
    if (session && bean === null) {
      commit(undefined)
      setNotice({ messageKey: 'assistant.beanDeleted', tone: 'warn' })
    }
  }, [session, bean])

  async function start(input: BrewInput) {
    // ใช้สูตรที่ผูกกับการชงนี้ (ถ้ามี) ไม่งั้นสูตรตั้งต้นของวิธีนั้น — ปรับเป้าน้ำหนักตามน้ำที่ตั้ง
    let recipe = input.recipeId ? await getRecipe(input.recipeId).catch(() => undefined) : undefined
    if (!recipe || recipe.method !== input.method) recipe = getDefaultRecipe(input.method)
    setSetupPrefill(undefined)
    setPicked(undefined)
    setNotice(undefined)
    commit(
      newSession(
        {
          method: input.method,
          beanId: input.beanId,
          recipeId: recipe.id,
          grinderId: input.grinderId,
          brewerId: input.brewerId,
          grindSetting: input.grindSetting,
          doseG: input.doseG,
          waterG: input.waterG,
          iceG: input.iceG,
          tempC: input.tempC,
        },
        { ...recipe, timeRangeSec: recipeTimeRange(recipe) },
        forDrink,
      ),
    )
    setForDrink(undefined)
  }

  const finished = session?.timer.status === 'finished'
  const pendingStore = finished && !session.stored ? session : undefined
  // ชงเสร็จ → เก็บลงบันทึกทันที: จองรหัสลงเซสชันก่อน แล้วค่อยบันทึก (บันทึกซ้ำด้วยรหัสเดิมไม่มีผล)
  useEffect(() => {
    if (!pendingStore || storeFailed) return
    if (!pendingStore.brewId) {
      commit({ ...pendingStore, brewId: newId() })
      return
    }
    let current = true
    storeBrew(pendingStore, pendingStore.brewId).then(
      () => current && commit({ ...pendingStore, stored: true }),
      () => current && setStoreFailed(true),
    )
    return () => { current = false }
  }, [pendingStore, storeFailed])

  const storedId = finished && session.stored ? session.brewId : undefined
  const storedResult = useLive(async () => (storedId ? { id: storedId, brew: (await getBrew(storedId)) ?? null } : undefined), [storedId])
  const storedBrew = storedResult && storedResult.id === storedId ? storedResult.brew : undefined
  // ถูกลบ ให้คะแนน หรือเอาไปทำเมนูจากแท็บบันทึกไปแล้ว → ไม่มีอะไรค้างที่หน้านี้
  useEffect(() => {
    if (storedBrew === null || (storedBrew && !storedBrew.needsRating)) commit(undefined)
  }, [storedBrew])

  function editSetup() {
    if (!session) return
    setSetupPrefill({ values: sessionToSetupValues(session) })
    setForDrink(session.forDrink)
    commit(undefined)
  }

  /** เปิดแก้วต่อจากหน้าชงเสร็จ — ล้างเซสชันก่อน ปิดแอปแล้วกลับมาต้องไม่เห็นหน้าชงเสร็จของแก้วที่ไปต่อแล้ว */
  function openCup(next: CupRef | undefined | '') {
    if (!next) return
    commit(undefined)
    setNotice(undefined)
    setCup(next)
    window.scrollTo?.(0, 0)
  }

  /** กลับไปจับเวลาต่อ หรือทิ้งผล → ลบบันทึกที่เก็บให้ไว้และคืนเมล็ดก่อน */
  async function unstore(then: () => void) {
    try {
      if (session?.brewId) await deleteBrew(session.brewId)
      setStoreFailed(false)
      then()
    } catch {
      setNotice({ messageKey: 'common.errorRetry', tone: 'warn' })
    }
  }

  const closeCup = useCallback((messageKey?: MessageKey) => {
    setCup(undefined)
    if (messageKey) setNotice({ messageKey, tone: 'ok' })
    window.scrollTo?.(0, 0)
  }, [])

  // กำลังจับเวลาอยู่ต้องคงอยู่เบื้องหลังเสมอ (เสียงเตือน + กันจอดับ) แม้ผู้ใช้สลับไปแท็บอื่น
  const timing = session !== undefined && !finished
  if (!active && !timing) return null

  return (
    <div hidden={!active}>
      {notice && (
        <p
          role="status"
          className={`mb-3 rounded-xl p-3 text-center text-sm font-medium ${
            notice.tone === 'ok'
              ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'bg-orange-50 text-orange-900 dark:bg-orange-950/40 dark:text-orange-200'
          }`}
        >
          {notice.tone === 'ok' ? '✓ ' : ''}{t(notice.messageKey)}
        </p>
      )}

      {/* key แยกฟอร์มเตรียมชงกับฟอร์มบันทึก — เป็นคอมโพเนนต์เดียวกัน ถ้าไม่แยก React จะใช้ state เดิมต่อ */}
      {!session && !cup && onSeeUnrated && <RatePrompt onRate={openCup} onSeeAll={onSeeUnrated} />}
      {!session && cup ? (
        <CupView key={`${cup.kind}-${cup.id}`} cup={cup} onDone={closeCup} onGoToBeans={onGoToBeans} />
      ) : !session ? (
        <BrewForm
          key={`setup-${picked?.id ?? 0}`}
          mode="start"
          prefill={setupPrefill}
          initial={picked?.request}
          onStart={(input) => void start(input)}
          onDone={noop}
          onGoToBeans={onGoToBeans}
          onAskGuide={onAskGuide}
          onAskMenu={onAskMenu}
        />
      ) : finished ? (
        <FinishedScreen
          session={session}
          bean={bean}
          brew={storedBrew ?? undefined}
          storeFailed={storeFailed}
          onRetryStore={() => setStoreFailed(false)}
          onRate={() => openCup(storedId && { kind: 'brew', id: storedId, rate: true })}
          onDrink={(id) => openCup({ kind: 'drink', id, making: true })}
          onLater={() => { commit(undefined); setNotice({ messageKey: 'assistant.savedLater', tone: 'ok' }) }}
          onReopen={() => void unstore(() => {
            const { brewId: _, stored: __, ...rest } = session
            commit({ ...rest, timer: reopenTimer(session.timer) })
          })}
          onDiscard={() => void unstore(() => commit(undefined))}
        />
      ) : (
        <BrewingScreen
          session={session}
          bean={bean}
          onChange={commit}
          onCancel={() => commit(undefined)}
          onEdit={editSetup}
        />
      )}
    </div>
  )
}
