import { useEffect, useState } from 'react'
import { listBeans, listBrews, listDrinks, listGear, listRecipes, useLive } from '../../db'
import { BrewForm } from '../brew/BrewForm'
import { DrinkDetail, type CupOutcome } from './DrinkDetail'

interface Props {
  id: string
  /** เพิ่งชงช็อตเสร็จ กำลังทำแก้วนี้ → สูตรขึ้นก่อน ไม่ใช่ช่องให้คะแนน */
  making?: boolean
  /** `undefined` = กดกลับ หรือแก้วนี้ถูกลบไปแล้ว */
  onDone: (outcome?: CupOutcome) => void
  onGoToBeans: () => void
}

/** แก้วเมนูที่บันทึกไว้ 1 แก้ว: ดู ให้คะแนน แก้ ลบ และแก้ค่าของช็อตที่ใช้ */
export default function DrinkCup({ id, making = false, onDone, onGoToBeans }: Props) {
  const beans = useLive(() => listBeans({ includeArchived: true }))
  const gear = useLive(() => listGear())
  const brews = useLive(() => listBrews())
  const recipes = useLive(() => listRecipes())
  const logs = useLive(() => listDrinks())
  const [editBrew, setEditBrew] = useState(false)
  const log = logs?.find((l) => l.id === id)
  const gone = logs !== undefined && !log
  useEffect(() => {
    if (gone) onDone()
  }, [gone, onDone])
  if (!beans || !gear || !brews || !recipes || !logs || !log) return null
  const brew = brews.find((b) => b.id === log.brewId)
  return (
    <>
      {editBrew && brew && (
        <BrewForm mode="edit" partOfDrink brew={brew} onDone={() => { setEditBrew(false); window.scrollTo?.(0, 0) }} onGoToBeans={onGoToBeans} />
      )}
      {/* คงหน้าแก้วไว้ระหว่างแก้ช็อต — รสที่เลือกค้างไว้ไม่หาย */}
      <div hidden={editBrew && brew !== undefined}>
        <DrinkDetail id={log.drink} log={log} rateFirst={!making} beans={beans} gear={gear} brews={brews} recipes={recipes} logs={logs}
          onBack={() => onDone(log.needsRating ? 'later' : undefined)} onSaved={onDone} onEditBrew={brew && (() => { setEditBrew(true); window.scrollTo?.(0, 0) })} />
      </div>
    </>
  )
}
