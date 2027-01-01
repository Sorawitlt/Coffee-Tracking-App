import type { BrewPlan, PlanStep } from '../../domain/brewPlan'
import { buildPlan } from '../../domain/brewPlan'
import { isDrinkSettings } from '../../domain/backup'
import type { BrewDraft } from '../../domain/brewDraft'
import { DRINK_IDS, type DrinkId } from '../../domain/drinks'
import { METHOD_PROFILES } from '../../domain/methods'
import { READY, elapsedMs, type TimerState } from '../../domain/timer'
import { METHODS, type Method, type Recipe, type StepAction } from '../../domain/types'
import { numberToText } from '../formUtil'
import type { PlannedDrink } from '../brew/brewRequest'
import { draftToForm, toDateTimeLocal, type BrewFormValues } from '../brew/brewForm'

/**
 * เซสชันการชงที่กำลังทำอยู่ — เก็บลง localStorage ทุกครั้งที่สถานะเปลี่ยน (เริ่ม/พัก/ต่อ/จบ)
 * เพื่อให้ปิด-เปิดแอปหรือเบราว์เซอร์ล้างหน้าระหว่างชงแล้ว "กลับมาชงต่อ" ได้ (โดยเฉพาะ Cold brew ที่ใช้เวลาเป็นชั่วโมง)
 *
 * เก็บ "แผนที่ปรับแล้ว" ไว้ในเซสชันเลย ไม่อ้างสูตรในฐานข้อมูลซ้ำ → แก้สูตรกลางทางไม่กระทบการชงที่กำลังทำ
 * ข้อมูลใน storage ไม่น่าเชื่อถือเสมอ (เวอร์ชันเก่า/ถูกแก้) → ตรวจรูปแบบทุกครั้ง ผิดรูปแบบ = ทิ้ง
 */

export const SESSION_KEY = 'brewlog.assistant.session'
export const SESSION_VERSION = 1

/** ค่าตั้งของการชงครั้งนี้ (ย่อจาก BrewInput) */
export interface SessionInput {
  method: Method
  beanId: string
  recipeId?: string
  grinderId?: string
  brewerId?: string
  grindSetting?: number
  doseG: number
  waterG: number
  /** น้ำแข็งในเหยือก (g) — เฉพาะสูตรเย็น */
  iceG?: number
  tempC?: number
}

export interface AssistantSession {
  version: typeof SESSION_VERSION
  input: SessionInput
  plan: BrewPlan
  /** ชื่อสูตรของผู้ใช้ (สูตรของแอปหาชื่อจาก `recipeId` ตามภาษาที่เลือก) — เซสชันเก่าไม่มี */
  recipeName?: string
  timer: TimerState
  /** เวลาที่กดเริ่มจับเวลาครั้งแรก (epoch ms) — ใช้เป็นเวลาที่ชงตอนบันทึก */
  startedAtMs?: number
  /** รหัสของบันทึกที่เก็บให้เองเมื่อชงเสร็จ — จองก่อนบันทึก จึงไม่บันทึกหรือหักเมล็ดซ้ำแม้แอปถูกปิดกลางทาง */
  brewId?: string
  /** บันทึกนั้นลงฐานข้อมูลแล้ว */
  stored?: boolean
  /** มาจากหน้าเมนู: ชงเสร็จแล้วทำแก้วนี้ต่อ */
  forDrink?: PlannedDrink
}

export function newSession(
  input: SessionInput,
  recipe: Pick<Recipe, 'waterG' | 'steps' | 'totalTimeSec' | 'timeRangeSec'> & Partial<Pick<Recipe, 'name' | 'isDefault'>>,
  forDrink?: PlannedDrink,
): AssistantSession {
  return {
    version: SESSION_VERSION,
    input,
    plan: buildPlan(recipe, { waterG: input.waterG }),
    ...(recipe.isDefault === false && recipe.name ? { recipeName: recipe.name } : {}),
    timer: READY,
    ...(forDrink ? { forDrink } : {}),
  }
}

// ---------- เก็บ / อ่าน ----------

export function saveSession(session: AssistantSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // เก็บไม่ได้ (เต็ม/ถูกบล็อก) → ยังชงต่อได้ แต่กู้คืนหลังปิดแอปไม่ได้
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // ไม่มีอะไรต้องทำ
  }
}

export function loadSession(): AssistantSession | undefined {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (raw === null) return undefined
    const session = parseSession(JSON.parse(raw))
    if (!session) clearSession() // ข้อมูลเสีย — ล้างทิ้งไม่ให้ค้างทุกครั้งที่เปิดแอป
    return session
  } catch {
    clearSession()
    return undefined
  }
}

// ---------- ตรวจรูปแบบ ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isPositive = (v: unknown): v is number => isNum(v) && v > 0
const isOptional = (v: unknown, check: (x: unknown) => boolean): boolean => v === undefined || check(v)
const isStr = (v: unknown): v is string => typeof v === 'string'

const STEP_ACTIONS: readonly StepAction[] = [
  'bloom', 'pour', 'stir', 'swirl', 'steep', 'press', 'preinfuse', 'soak', 'ramp', 'extract', 'decline', 'drawdown', 'heat', 'removeFromHeat', 'filter', 'custom',
]

const isTimeRange = (v: unknown): v is readonly [number, number] =>
  Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && v[0] >= 0 && v[0] <= v[1]

function parseStep(v: unknown, index: number): PlanStep | undefined {
  if (!isObject(v)) return undefined
  const ok =
    v.index === index &&
    STEP_ACTIONS.includes(v.action as StepAction) &&
    isNum(v.startSec) && v.startSec >= 0 &&
    isOptional(v.endSec, isNum) &&
    isOptional(v.targetWaterG, isNum) &&
    isOptional(v.pourG, isNum) &&
    isOptional(v.pressureBar, isNum) &&
    isOptional(v.pressureFromBar, isNum) &&
    isOptional(v.label, isStr)
  return ok ? (v as unknown as PlanStep) : undefined
}

function parseTimer(v: unknown): TimerState | undefined {
  if (!isObject(v)) return undefined
  switch (v.status) {
    case 'ready':
      return READY
    case 'running':
      return isNum(v.startedAtMs) && isNum(v.offsetMs) && v.offsetMs >= 0
        ? { status: 'running', startedAtMs: v.startedAtMs, offsetMs: v.offsetMs }
        : undefined
    case 'paused':
    case 'finished':
      return isNum(v.elapsedMs) && v.elapsedMs >= 0 ? { status: v.status, elapsedMs: v.elapsedMs } : undefined
    default:
      return undefined
  }
}

/** เมนูที่จำไว้ผิดรูปแบบ → แค่ลืมเมนู ไม่ทิ้งการชง */
function parsePlanned(v: unknown): PlannedDrink | undefined {
  return isObject(v) && DRINK_IDS.includes(v.id as DrinkId) && isDrinkSettings(v.settings) ? { id: v.id as DrinkId, settings: v.settings } : undefined
}

/** ตรวจ JSON ที่อ่านจาก storage — ผิดรูปแบบข้อใดข้อหนึ่ง = `undefined` */
export function parseSession(value: unknown): AssistantSession | undefined {
  if (!isObject(value) || value.version !== SESSION_VERSION) return undefined
  const { input, plan } = value
  if (!isObject(input) || !isObject(plan)) return undefined

  const inputOk =
    METHODS.includes(input.method as Method) &&
    isStr(input.beanId) && input.beanId !== '' &&
    isPositive(input.doseG) && isPositive(input.waterG) &&
    isOptional(input.tempC, isNum) &&
    isOptional(input.iceG, isPositive) &&
    isOptional(input.grindSetting, isNum) &&
    isOptional(input.recipeId, isStr) && isOptional(input.grinderId, isStr) && isOptional(input.brewerId, isStr)
  if (!inputOk || !isPositive(plan.totalTimeSec) || !Array.isArray(plan.steps)) return undefined
  if (!isOptional(plan.timeRangeSec, isTimeRange) || !isOptional(value.recipeName, isStr)) return undefined

  const steps = plan.steps.map(parseStep)
  if (steps.some((s) => s === undefined)) return undefined

  const timer = parseTimer(value.timer)
  if (!timer || !isOptional(value.startedAtMs, isNum)) return undefined
  // เริ่มจับเวลาแล้วต้องมีเวลาเริ่ม (ใช้เป็น brewedAt)
  if (timer.status !== 'ready' && value.startedAtMs === undefined) return undefined

  const forDrink = parsePlanned(value.forDrink)
  const brewId = isStr(value.brewId) && value.brewId !== '' ? value.brewId : undefined

  return {
    version: SESSION_VERSION,
    input: input as unknown as SessionInput,
    plan: {
      totalTimeSec: plan.totalTimeSec,
      ...(plan.timeRangeSec === undefined ? {} : { timeRangeSec: plan.timeRangeSec as readonly [number, number] }),
      steps: steps as PlanStep[],
    },
    ...(value.recipeName === undefined ? {} : { recipeName: value.recipeName as string }),
    timer,
    ...(value.startedAtMs === undefined ? {} : { startedAtMs: value.startedAtMs as number }),
    ...(brewId ? { brewId, ...(value.stored === true ? { stored: true } : {}) } : {}),
    ...(forDrink ? { forDrink } : {}),
  }
}

// ---------- แปลงเป็นค่าในฟอร์ม ----------

const toDraft = (input: SessionInput): BrewDraft => ({
  method: input.method,
  doseG: input.doseG,
  waterG: input.waterG,
  iceG: input.iceG,
  tempC: input.tempC,
  grindSetting: input.grindSetting,
  grinderId: input.grinderId,
  brewerId: input.brewerId,
  recipeId: input.recipeId,
})

/** ค่าในฟอร์มตั้งค่าก่อนชง — ใช้ตอนกด "แก้ไขค่า" ย้อนกลับจากหน้าพร้อมชง */
export function sessionToSetupValues(session: AssistantSession, at: Date = new Date()): BrewFormValues {
  return draftToForm(toDraft(session.input), session.input.beanId, at)
}

/** ช่วงเวลาเป้าหมาย — เซสชันเก่าที่ไม่มีช่วงของสูตรใช้ช่วงของวิธีชง */
export function sessionTimeRange(session: AssistantSession): readonly [number, number] {
  return session.plan.timeRangeSec ?? METHOD_PROFILES[session.input.method].timeRangeSec
}

/** เวลาที่ชงจริงเป็นวินาทีเต็ม (ไม่มี = 0) */
export function sessionDurationSec(session: AssistantSession, now: number): number {
  return Math.round(elapsedMs(session.timer, now) / 1000)
}

/**
 * ค่าในฟอร์มบันทึกหลังชงเสร็จ: ค่าที่ตั้งไว้ + เวลาชงจริงจากตัวจับเวลา + เวลาเริ่มชง
 * ที่เหลือ (น้ำหนักช็อตจริง, TDS) ผู้ใช้เติมในฟอร์มได้
 */
export function sessionToSaveValues(session: AssistantSession, now: number): BrewFormValues {
  const startedAt = new Date(session.startedAtMs ?? now)
  const seconds = sessionDurationSec(session, now)
  return {
    ...draftToForm(toDraft(session.input), session.input.beanId, startedAt),
    totalTimeSec: seconds > 0 ? numberToText(seconds) : '',
    brewedAt: toDateTimeLocal(startedAt),
  }
}
