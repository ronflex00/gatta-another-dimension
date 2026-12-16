import type { ElementType } from 'react'
import { ransomPicks } from './menuModel'

interface Props {
  text: string
  as?: ElementType
  className?: string
  id?: string
  tabIndex?: number
}

/** Words with their offset in the string (letter indices stay those of ransomPicks). */
function words(text: string): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = []
  let at = 0
  for (const part of text.split(' ')) {
    if (part) out.push({ text: part, start: at })
    at += [...part].length + 1
  }
  return out
}

/**
 * A massive display title with one or two letters cut out as collage blocks. Screen readers get
 * the plain text; the styled letters are decorative (aria-hidden).
 */
export function RansomTitle({ text, as: Tag = 'h2', className = '', id, tabIndex }: Props) {
  const upper = text.toUpperCase()
  const picks = ransomPicks(upper)
  return (
    <Tag className={`ransom ${className}`} id={id} tabIndex={tabIndex}>
      <span className="sr-only-text">{text}</span>
      <span aria-hidden="true" className="ransom__glyphs">
        {words(upper).map((w) => (
          <span key={w.start} className="ransom__word">
            {[...w.text].map((c, k) => {
              const i = w.start + k
              const pick = picks.indexOf(i)
              if (pick >= 0) return <span key={i} className={`ransom__block ransom__block--${pick % 2 ? 'red' : 'cream'}`}>{c}</span>
              return <span key={i} className="ransom__ch">{c}</span>
            })}
          </span>
        ))}
      </span>
    </Tag>
  )
}
