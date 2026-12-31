import { BED_SHAPES, bedDepthCm, CONE_HALF_ANGLE_DEG, BASKET_MM, FLAT_BASE_MM, type BedShape } from '../../domain/guide'

/**
 * เครื่องวาด 3 มิติจิ๋วสำหรับภาพ "เบดกาแฟ" — ทุกชิ้นเป็นทรงหมุนรอบแกน (surface of revolution) ผ่าเปิดหนึ่งเสี้ยว
 *
 * เขียนเองแทนไลบรารี 3D (เช่น three.js) เพราะมีแค่ 3 ทรงนี้: ไม่เพิ่มน้ำหนักแอป ไม่กินแบต และใช้ออฟไลน์ได้
 * หน่วยเป็นเซนติเมตร ทุกทรงใช้สเกลเดียวกัน ความลึกที่เห็นจึงเทียบกันได้จริง
 */

type Vec = readonly [number, number, number]
type Rgb = readonly [number, number, number]
interface Face {
  points: Vec[]
  color: Rgb
  alpha: number
  normal: Vec
}

const SEGMENTS = 30
/** เสี้ยวที่ผ่าเปิด (เรเดียน) หันเข้าหาคนดูเมื่อ yaw = 0 */
const CUT = (100 * Math.PI) / 180
const FROM = -Math.PI / 2 + CUT / 2
const SWEEP = Math.PI * 2 - CUT

const COFFEE: Rgb = [150, 94, 54]
const CUT_FACE: Rgb = [118, 68, 36]
const GLASS: Rgb = [130, 165, 190]

interface Shape {
  /** ผนัง: รัศมีที่ความสูง z */
  radius: (z: number) => number
  height: number
  depth: number
}

function shapeOf(kind: BedShape): Shape {
  const depth = bedDepthCm(kind)
  if (kind === 'cone') return { radius: (z) => 0.3 + z * Math.tan((CONE_HALF_ANGLE_DEG * Math.PI) / 180), height: 7.6, depth }
  if (kind === 'flat') return { radius: (z) => FLAT_BASE_MM / 20 + z * 0.3, height: 5.6, depth }
  return { radius: () => BASKET_MM / 20, height: 2.6, depth }
}

const at = (r: number, a: number, z: number): Vec => [r * Math.cos(a), r * Math.sin(a), z]

function facesOf({ radius, height, depth }: Shape): Face[] {
  const faces: Face[] = []
  const angle = (i: number) => FROM + (SWEEP * i) / SEGMENTS
  const slope = Math.atan2(radius(height) - radius(0), height)
  for (let i = 0; i < SEGMENTS; i++) {
    const [a, b] = [angle(i), angle(i + 1)]
    const mid = (a + b) / 2
    const out: Vec = [Math.cos(mid) * Math.cos(slope), Math.sin(mid) * Math.cos(slope), -Math.sin(slope)]
    faces.push({ points: [at(radius(0), a, 0), at(radius(0), b, 0), at(radius(depth), b, depth), at(radius(depth), a, depth)], color: COFFEE, alpha: 1, normal: out })
    faces.push({ points: [at(0, a, depth), at(radius(depth), a, depth), at(radius(depth), b, depth)], color: COFFEE, alpha: 1, normal: [0, 0, 1] })
    faces.push({ points: [at(radius(depth), a, depth), at(radius(depth), b, depth), at(radius(height), b, height), at(radius(height), a, height)], color: GLASS, alpha: 0.28, normal: out })
  }
  for (const [a, side] of [[FROM, -1], [FROM + SWEEP, 1]] as const) {
    const normal: Vec = [-Math.sin(a) * side, Math.cos(a) * side, 0]
    faces.push({ points: [at(0, a, 0), at(radius(0), a, 0), at(radius(depth), a, depth), at(0, a, depth)], color: CUT_FACE, alpha: 1, normal })
  }
  return faces
}

const SHAPES = BED_SHAPES.map((kind) => {
  const shape = shapeOf(kind)
  return { shape, faces: facesOf(shape) }
})

/** มุมก้มของกล้อง */
const PITCH = (24 * Math.PI) / 180
const LIGHT: Vec = [-0.35, -0.75, 0.56]

/** ความกว้างที่ต้องใช้ทั้งฉาก (ซม.) */
const SLOT_CM = 9.8
const HEIGHT_CM = 11

export const bedSceneHeight = (width: number) => (width / (SLOT_CM * SHAPES.length)) * HEIGHT_CM

export function drawBeds(ctx: CanvasRenderingContext2D, width: number, height: number, yaw: number): void {
  ctx.clearRect(0, 0, width, height)
  const scale = width / (SLOT_CM * SHAPES.length)
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)]
  const [cp, sp] = [Math.cos(PITCH), Math.sin(PITCH)]
  const turn = ([x, y, z]: Vec): Vec => [x * cos - y * sin, x * sin + y * cos, z]

  SHAPES.forEach(({ shape, faces }, i) => {
    const cx = scale * SLOT_CM * (i + 0.5)
    const cy = height - scale * 1.7
    const project = (v: Vec) => {
      const [x, y, z] = turn(v)
      return { x: cx + x * scale, y: cy - (z * cp + y * sp) * scale, depth: y * cp - z * sp }
    }
    const visible = faces
      .map((f) => ({ f, pts: f.points.map(project) }))
      .map((v) => ({ ...v, depth: v.pts.reduce((sum, p) => sum + p.depth, 0) / v.pts.length }))
      // วาดจากไกลมาใกล้ (painter's algorithm) — ทรงเรียบง่ายพอที่จะไม่ต้องมี z-buffer
      .sort((a, b) => b.depth - a.depth)
    ctx.lineJoin = 'round'
    for (const { f, pts } of visible) {
      const n = turn(f.normal)
      const lit = Math.abs(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
      const k = f.alpha < 1 ? 1 : 0.62 + 0.55 * lit
      ctx.beginPath()
      pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      ctx.fillStyle = `rgba(${f.color.map((c) => Math.min(255, Math.round(c * k))).join(',')},${f.alpha})`
      ctx.fill()
      // ปิดรอยต่อระหว่างแผ่น
      if (f.alpha === 1) {
        ctx.strokeStyle = ctx.fillStyle
        ctx.lineWidth = 0.8
        ctx.stroke()
      }
    }
    // เส้นบอกความลึกบนแกนกลาง
    const top = project([0, 0, shape.depth])
    const bottom = project([0, 0, 0])
    ctx.strokeStyle = '#fbbf24'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(top.x, top.y)
    ctx.lineTo(bottom.x, bottom.y)
    for (const p of [top, bottom]) {
      ctx.moveTo(p.x - 5, p.y)
      ctx.lineTo(p.x + 5, p.y)
    }
    ctx.stroke()
  })
}
