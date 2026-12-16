import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { CanvasTexture, DoubleSide, MeshBasicMaterial, MeshToonMaterial, SRGBColorSpace, type BufferGeometry } from 'three'
import { colors } from '../../design/tokens'
import { toonRamp } from '../render/toon'
import { drawCarPanel, drawGlyph, drawJourney, drawPainting, drawPoster, drawWax } from './artCanvas'
import { atlasQuads } from './atlasQuads'
import { NEON_GLSL } from './flicker'
import { atlasLayout, bladeLetterPx, fasciaLayout, signSpecs, type Pictogram, type SignSpec, type Slot } from './signs'
import { muralShapes, muralSpecs, type MuralSpec } from './streetArt'

const SIGN_ATLAS = 2048
const MURAL_ATLAS = 2048
const FONTS = ['800 italic 64px "Barlow Condensed"', '700 64px "Barlow Condensed"', '500 20px "IBM Plex Mono"']

function drawSign(ctx: CanvasRenderingContext2D, s: SignSpec, slot: Slot) {
  const { x, y, w, h } = slot
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = '#141018'
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = s.color
  ctx.lineWidth = 3
  ctx.shadowColor = s.color
  ctx.shadowBlur = 10
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10)
  const glowText = (text: string, font: string, tx: number, ty: number, align: CanvasTextAlign) => {
    ctx.font = font
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.shadowColor = s.color
    ctx.shadowBlur = 18
    ctx.fillStyle = s.color
    ctx.fillText(text, tx, ty)
    ctx.shadowBlur = 4
    ctx.fillStyle = '#fff6ea' // white-hot tube core
    ctx.globalAlpha = 0.85
    ctx.fillText(text, tx, ty)
    ctx.globalAlpha = 1
  }
  if (s.style === 'fascia') {
    const title = (n: number) => `800 italic ${n}px "Barlow Condensed"`
    const mono = (n: number) => `500 ${n}px "IBM Plex Mono"`
    const measureIn = (font: (n: number) => string) => (t: string, px: number) => {
      ctx.font = font(px)
      return ctx.measureText(t).width
    }
    const l = fasciaLayout(measureIn(title), measureIn(mono), w, h, s.text, s.sub)
    glowText(s.text, title(l.titleSize), x + l.titleX, y + h / 2 + 2, 'left')
    if (s.sub) {
      ctx.shadowBlur = 0
      ctx.font = mono(l.subSize)
      ctx.textAlign = 'right'
      ctx.fillStyle = colors.cream
      ctx.fillText(s.sub.toUpperCase(), x + l.subX, y + h / 2 + 2)
    }
  } else if (s.glyph) {
    ctx.shadowColor = s.color
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const [color, blur, width] of [[s.color, 18, 7], ['#fff6ea', 4, 2.5]] as const) {
      ctx.strokeStyle = color
      ctx.shadowBlur = blur
      ctx.lineWidth = width
      pictogram(ctx, s.glyph, x + w / 2, y + h / 2, w * 0.36)
    }
  } else {
    const letters = [...s.text]
    const step = (h - 30) / Math.max(letters.length, 4)
    const size = bladeLetterPx(s)
    letters.forEach((ch, i) => glowText(ch, `700 ${size}px "Barlow Condensed"`, x + w / 2, y + 15 + step * (i + 0.5) + (h - 30 - step * letters.length) / 2, 'center'))
  }
  ctx.restore()
}

/** Neon line pictograms for the shop blades (stroked with the current style), centred on (cx, cy). */
function pictogram(ctx: CanvasRenderingContext2D, g: Pictogram, cx: number, cy: number, r: number) {
  ctx.beginPath()
  switch (g) {
    case 'cup':
      ctx.moveTo(cx - r * 0.7, cy - r * 0.4); ctx.lineTo(cx - r * 0.55, cy + r * 0.6); ctx.lineTo(cx + r * 0.45, cy + r * 0.6); ctx.lineTo(cx + r * 0.6, cy - r * 0.4); ctx.closePath()
      ctx.moveTo(cx + r * 0.62, cy - r * 0.2); ctx.arc(cx + r * 0.7, cy + r * 0.05, r * 0.25, -Math.PI / 2, Math.PI / 2)
      for (const dx of [-0.3, 0, 0.3]) { ctx.moveTo(cx + r * dx, cy - r * 0.6); ctx.quadraticCurveTo(cx + r * (dx + 0.15), cy - r * 0.8, cx + r * dx, cy - r)}
      break
    case 'bowl':
      ctx.moveTo(cx - r, cy - r * 0.1); ctx.quadraticCurveTo(cx, cy + r * 1.3, cx + r, cy - r * 0.1); ctx.closePath()
      ctx.moveTo(cx - r * 0.2, cy - r * 0.2); ctx.lineTo(cx + r * 0.7, cy - r); ctx.moveTo(cx, cy - r * 0.2); ctx.lineTo(cx + r * 0.9, cy - r * 0.9)
      break
    case 'note':
      ctx.arc(cx - r * 0.45, cy + r * 0.55, r * 0.28, 0, Math.PI * 2)
      ctx.moveTo(cx - r * 0.17, cy + r * 0.55); ctx.lineTo(cx - r * 0.17, cy - r * 0.8); ctx.lineTo(cx + r * 0.6, cy - r * 0.45)
      break
    case 'scissors':
      ctx.arc(cx - r * 0.35, cy + r * 0.6, r * 0.25, 0, Math.PI * 2); ctx.moveTo(cx + r * 0.6, cy + r * 0.6); ctx.arc(cx + r * 0.35, cy + r * 0.6, r * 0.25, 0, Math.PI * 2)
      ctx.moveTo(cx - r * 0.25, cy + r * 0.38); ctx.lineTo(cx + r * 0.35, cy - r); ctx.moveTo(cx + r * 0.25, cy + r * 0.38); ctx.lineTo(cx - r * 0.35, cy - r)
      break
    case 'moon':
      ctx.arc(cx, cy, r * 0.8, Math.PI * 0.3, Math.PI * 1.7); ctx.quadraticCurveTo(cx - r * 0.1, cy, cx + r * 0.47, cy + r * 0.65)
      break
    case 'key':
      ctx.arc(cx, cy - r * 0.55, r * 0.35, 0, Math.PI * 2); ctx.moveTo(cx, cy - r * 0.2); ctx.lineTo(cx, cy + r)
      ctx.moveTo(cx, cy + r * 0.6); ctx.lineTo(cx + r * 0.35, cy + r * 0.6); ctx.moveTo(cx, cy + r * 0.85); ctx.lineTo(cx + r * 0.3, cy + r * 0.85)
      break
    case 'flame':
      ctx.moveTo(cx, cy + r); ctx.quadraticCurveTo(cx - r * 0.9, cy + r * 0.5, cx - r * 0.2, cy - r * 0.3); ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 0.7, cx, cy - r)
      ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 0.1, cx + r * 0.5, cy + r * 0.6); ctx.quadraticCurveTo(cx + r * 0.3, cy + r, cx, cy + r)
      break
    case 'drop':
      ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx + r * 0.8, cy + r * 0.1, cx + r * 0.55, cy + r * 0.55); ctx.arc(cx, cy + r * 0.4, r * 0.58, 0.2, Math.PI - 0.2); ctx.quadraticCurveTo(cx - r * 0.8, cy + r * 0.1, cx, cy - r)
      break
  }
  ctx.stroke()
}

const ART = { journey: drawJourney, glyph: drawGlyph, poster: drawPoster, car: drawCarPanel, canvas: drawPainting, wax: drawWax } as const

function drawMural(ctx: CanvasRenderingContext2D, m: MuralSpec, slot: Slot) {
  if (m.art && m.art !== 'auto') {
    ctx.save()
    ctx.beginPath()
    ctx.rect(slot.x, slot.y, slot.w, slot.h)
    ctx.clip()
    ART[m.art](ctx, m, slot)
    ctx.restore()
    return
  }
  const { x, y, w, h } = slot
  const px = (p: readonly [number, number]) => [x + p[0] * w, y + p[1] * h] as const
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const s of muralShapes(m)) {
    if (s.kind === 'poly') {
      ctx.beginPath()
      s.points.forEach((p, i) => (i ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))))
      ctx.closePath()
      ctx.fillStyle = s.color
      ctx.fill()
    } else if (s.kind === 'circle') {
      const [cx, cy] = px(s.points[0])
      const r = Math.abs(px(s.points[1])[0] - cx)
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fillStyle = s.color
      ctx.fill()
    } else if (s.kind === 'stroke') {
      ctx.beginPath()
      s.points.forEach((p, i) => (i ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))))
      ctx.strokeStyle = s.color
      ctx.lineWidth = s.width * h
      ctx.stroke()
    } else {
      const [tx, ty] = px(s.points[0])
      ctx.save()
      ctx.translate(tx, ty)
      ctx.rotate(s.tilt)
      let size = s.size * h
      ctx.font = `800 italic ${size}px "Barlow Condensed"`
      while (ctx.measureText(s.text).width > w * 0.9 && size > 10) ctx.font = `800 italic ${(size *= 0.92)}px "Barlow Condensed"`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = size * 0.16
      ctx.strokeStyle = s.outline
      ctx.strokeText(s.text, 0, 0)
      ctx.fillStyle = s.color
      ctx.fillText(s.text, 0, 0)
      ctx.lineWidth = size * 0.03
      ctx.strokeStyle = colors.cream
      ctx.strokeText(s.text, -size * 0.03, -size * 0.03)
      ctx.restore()
    }
  }
  ctx.restore()
}

function makeAtlas<T>(size: number, items: readonly T[], pixels: (t: T) => [number, number], draw: (ctx: CanvasRenderingContext2D, t: T, s: Slot) => void) {
  const slots = atlasLayout(items.map(pixels), size)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  items.forEach((t, i) => draw(ctx, t, slots[i]!))
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return { tex, slots }
}

interface Built { signs: { geo: BufferGeometry; mat: MeshBasicMaterial }; murals: { geo: BufferGeometry; mat: MeshToonMaterial } }

/** Neon signs (with flicker) and the street-art murals and decals, each from one canvas atlas: two draw calls. */
export function Decals() {
  const [built, setBuilt] = useState<Built | null>(null)
  const time = useMemo(() => ({ value: 0 }), [])

  useEffect(() => {
    let live = true
    let made: Built | null = null
    // fonts must be ready before drawing text into the canvases
    Promise.all(FONTS.map((f) => document.fonts.load(f))).catch(() => {}).then(() => {
      if (!live) return
      const signs = signSpecs()
      const s = makeAtlas(SIGN_ATLAS, signs, (x) => x.pixels, drawSign)
      const murals = muralSpecs()
      const m = makeAtlas(MURAL_ATLAS, murals, (x) => x.pixels, drawMural)
      const signMat = new MeshBasicMaterial({ map: s.tex, toneMapped: false, side: DoubleSide })
      signMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aFlicker;\nuniform float uTime;\nvarying float vNeon;\n' + NEON_GLSL)
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNeon = neonLevel(uTime, aFlicker);')
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vNeon;')
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vNeon;')
      }
      signMat.customProgramCacheKey = () => 'neon-signs'
      made = {
        signs: { geo: atlasQuads(signs.map((x, i) => ({ ...x, slot: s.slots[i]! })), SIGN_ATLAS), mat: signMat },
        murals: {
          geo: atlasQuads(murals.map((x, i) => ({ ...x, slot: m.slots[i]! })), MURAL_ATLAS),
          // alphaTest: tags are painted on a transparent background
          mat: new MeshToonMaterial({ map: m.tex, gradientMap: toonRamp, alphaTest: 0.5 }),
        },
      }
      setBuilt(made)
    })
    return () => {
      live = false
      if (made) for (const part of [made.signs, made.murals]) { part.geo.dispose(); part.mat.map?.dispose(); part.mat.dispose() }
    }
  }, [time])

  useFrame(({ clock }) => { time.value = clock.elapsedTime })
  if (!built) return null
  return (
    <group name="Decals">
      <mesh geometry={built.signs.geo} material={built.signs.mat} />
      <mesh geometry={built.murals.geo} material={built.murals.mat} receiveShadow />
    </group>
  )
}
