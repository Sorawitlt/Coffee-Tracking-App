import { lazy, Suspense, useState } from 'react'
import AssistantPage from '../features/assistant/AssistantPage'
import BeansPage from '../features/beans/BeansPage'
import LogPage from '../features/brew/LogPage'
import { BackupBanner, useBackupReminder } from '../features/export/BackupBanner'
import DataPage from '../features/export/DataPage'
import { DriveStrip } from '../features/export/drive/DriveStrip'
import { needsDriveTap, useDrive, useDriveWatch } from '../features/export/drive/useDrive'
import { I18nProvider, useT } from '../i18n/I18nProvider'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { ThemeProvider } from '../theme/ThemeProvider'
import type { BrewRequest } from '../features/brew/brewRequest'
import type { CupRef } from '../features/brew/CupView'
import { useUnrated } from '../features/brew/RatePrompt'
import type { DrinkId } from '../domain/drinks'
import type { MessageKey } from '../i18n'

// กราฟ (Recharts) แยกเป็นก้อนโหลดตอนเปิดแท็บ "สรุป" ครั้งแรก — ไม่ถ่วงการเปิดแอปและหน้าชง
const InsightsPage = lazy(() => import('../features/insights/InsightsPage'))
// คู่มือ (ข้อความยาว + ภาพเคลื่อนไหว) แยกก้อนเหมือนกัน — Service worker เก็บไว้ล่วงหน้า จึงเปิดออฟไลน์ได้
const GuidePage = lazy(() => import('../features/guide/GuidePage'))

const TABS = [
  { id: 'brew', icon: '☕', labelKey: 'app.tab.brew' },
  { id: 'log', icon: '📖', labelKey: 'app.tab.log' },
  { id: 'beans', icon: '🫘', labelKey: 'app.tab.beans' },
  { id: 'insights', icon: '📊', labelKey: 'app.tab.insights' },
  { id: 'guide', icon: '🧭', labelKey: 'app.tab.guide' },
] as const satisfies readonly { id: string; icon: string; labelKey: MessageKey }[]

type TabId = (typeof TABS)[number]['id']

function AppShell() {
  const t = useT()
  const [tab, setTab] = useState<TabId>('brew')
  // หน้า "ข้อมูลของฉัน" (สำรอง/นำกลับ/ส่งออก) เปิดจากปุ่มมุมบน — ไม่ใช่แท็บหลัก
  const [dataOpen, setDataOpen] = useState(false)
  /** สูตรที่กดเลือกจากคู่มือ — object ใหม่ทุกครั้งที่กด แม้เป็นสูตรเดิม */
  const [brewRequest, setBrewRequest] = useState<BrewRequest>()
  /** ถุงที่กำลังเลือกอยู่ในฟอร์มชงตอนกด "ให้แอปช่วยเลือก" */
  const [guideBeanId, setGuideBeanId] = useState<string>()
  /** เปิดคู่มือที่ส่วน "เมนู" เลย */
  const [guideMenu, setGuideMenu] = useState(false)
  /** เมนูที่กด "ทำอีกแก้ว" จากแท็บบันทึก */
  const [guideDrink, setGuideDrink] = useState<DrinkId>()
  /** แก้วที่ให้แท็บบันทึกเปิดทันที หรือให้กรองเฉพาะที่ยังไม่ได้ให้คะแนน */
  const [logStart, setLogStart] = useState<{ cup?: CupRef; unrated?: boolean }>()
  const unrated = useUnrated()?.length ?? 0
  const reminder = useBackupReminder()
  const drive = useDrive()
  useDriveWatch()
  const goTab = (id: TabId) => {
    setTab(id)
    setDataOpen(false)
    setGuideBeanId(undefined)
    setGuideMenu(false)
    setGuideDrink(undefined)
    setLogStart(undefined)
  }
  const openLog = (start: { cup?: CupRef; unrated?: boolean }) => {
    goTab('log')
    setLogStart(start)
    window.scrollTo?.(0, 0)
  }
  const askGuide = (beanId?: string) => {
    goTab('guide')
    setGuideBeanId(beanId)
  }
  const askMenu = (beanId?: string) => {
    askGuide(beanId)
    setGuideMenu(true)
    window.scrollTo?.(0, 0)
  }
  const makeAgain = (drink: DrinkId, beanId?: string) => {
    askMenu(beanId)
    setGuideDrink(drink)
  }
  const brewFromGuide = (request: BrewRequest) => {
    setBrewRequest({ ...request })
    goTab('brew')
    window.scrollTo?.(0, 0)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      {/* ลิงก์ข้าม (คีย์บอร์ด/โปรแกรมอ่านหน้าจอ): มองไม่เห็นจนกว่าจะได้โฟกัสด้วย Tab */}
      <a
        href="#main"
        className="sr-only z-50 rounded-xl bg-amber-800 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('app.skipToContent')}
      </a>
      <header className="flex items-center justify-between gap-1 px-4 pt-4">
        <h1 className="text-2xl font-bold">Brew Log</h1>
        <div className="flex items-center">
          <LanguageSwitch />
          <ThemeSwitch />
          <button
            type="button"
            onClick={() => setDataOpen(true)}
            aria-label={t('app.dataButton') + (reminder?.due ? t('app.dataButtonDue') : '')}
            className="relative flex min-h-12 min-w-12 items-center justify-center rounded-xl text-2xl hover:bg-stone-200 dark:hover:bg-stone-800"
          >
            <span aria-hidden>💾</span>
            {reminder?.due && <span aria-hidden className="absolute right-2 top-2 size-3 rounded-full bg-red-600" />}
          </button>
        </div>
      </header>
      {/* tabIndex -1: ให้ลิงก์ข้ามย้ายโฟกัสมาที่นี่ได้ (ไม่อยู่ในลำดับ Tab ปกติ) */}
      <main id="main" tabIndex={-1} className="flex-1 p-4 focus:outline-none">
        {/* ไม่แสดงบนแท็บ "ชง" เพื่อไม่ดันตัวจับเวลา — ที่นั่นเตือนด้วยจุดแดงที่ปุ่มข้อมูลแทน */}
        {/* ใช้ Drive อยู่และมีของค้าง = ชวนสำรองขึ้น Drive แทนแบนเนอร์ไฟล์ (ไม่แสดงซ้อนกัน) */}
        {!dataOpen && tab !== 'brew' && (needsDriveTap(drive) ? (
          <DriveStrip view={drive} onOpen={() => setDataOpen(true)} />
        ) : (
          <BackupBanner reminder={reminder} onOpen={() => setDataOpen(true)} />
        ))}
        {/* ติดตั้งไว้ตลอด: ถ้ากำลังจับเวลาอยู่ เสียงเตือนและกันจอดับต้องทำงานต่อแม้สลับไปแท็บอื่น */}
        <AssistantPage active={tab === 'brew' && !dataOpen} onGoToBeans={() => goTab('beans')} request={brewRequest} onAskGuide={askGuide} onAskMenu={askMenu} onSeeUnrated={() => openLog({ unrated: true })} />
        {dataOpen ? (
          <DataPage onClose={() => setDataOpen(false)} />
        ) : tab === 'beans' ? (
          <BeansPage />
        ) : tab === 'log' ? (
          <LogPage onGoToBeans={() => goTab('beans')} start={logStart} onMakeAgain={makeAgain} />
        ) : tab === 'insights' ? (
          <Suspense fallback={null}>
            <InsightsPage />
          </Suspense>
        ) : tab === 'guide' ? (
          <Suspense fallback={null}>
            <GuidePage beanId={guideBeanId} startAt={guideMenu ? 'menu' : undefined} startDrink={guideDrink} onBrew={brewFromGuide} onOpenCup={(id) => openLog({ cup: { kind: 'drink', id } })} />
          </Suspense>
        ) : null}
      </main>
      <nav aria-label={t('app.nav')} className="sticky bottom-0 grid grid-cols-5 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-stone-700 dark:bg-stone-800">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => goTab(item.id)}
            aria-current={!dataOpen && item.id === tab ? 'page' : undefined}
            className={`flex min-h-14 flex-col items-center justify-center text-sm ${!dataOpen && item.id === tab ? 'font-semibold text-amber-800 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'}`}
          >
            <span aria-hidden className="relative text-xl">
              {item.icon}
              {item.id === 'log' && unrated > 0 && <span className="absolute -right-3 -top-1 min-w-5 rounded-full bg-amber-800 px-1 text-center text-xs font-bold leading-5 text-white dark:bg-amber-500 dark:text-stone-950">{unrated > 9 ? '9+' : unrated}</span>}
            </span>
            {t(item.labelKey)}
            {item.id === 'log' && unrated > 0 && <span className="sr-only"> {t('app.tab.logPending', { n: unrated })}</span>}
          </button>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </I18nProvider>
  )
}
