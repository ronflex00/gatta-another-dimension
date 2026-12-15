import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { CanvasTexture, DoubleSide, MeshBasicMaterial, MeshToonMaterial, SRGBColorSpace, type BufferGeometry } from 'three'
import { colors } from '../../design/tokens'
import { toonRamp } from '../render/toon'
import { drawCarPanel, drawJourney, drawPainting, drawPoster, drawTag, drawWax } from './artCanvas'
import { atlasQuads } from './atlasQuads'
import { NEON_GLSL } from './flicker'
import { atlasLayout, fasciaLayout, signSpecs, type SignSpec, type Slot } from './signs'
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
  } else {
    const letters = [...s.text]
    const step = (h - 30) / Math.max(letters.length, 4)
    const size = Math.floor(Math.min(step * 0.95, w * 0.7))
    letters.forEach((ch, i) => glowText(ch, `700 ${size}px "Barlow Condensed"`, x + w / 2, y + 15 + step * (i + 0.5) + (h - 30 - step * letters.length) / 2, 'center'))
  }
  ctx.restore()
}

const ART = { journey: drawJourney, tag: drawTag, poster: drawPoster, car: drawCarPanel, canvas: drawPainting, wax: drawWax } as const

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
