'use client'

import { Children, useEffect, useRef, useState } from 'react'

type CarouselProps = {
  label: string
  /** Width of each slide, e.g. "w-[85%] md:w-[calc((100%-28px)/3)]" (the calc subtracts the gaps). */
  slideClassName: string
  /** Gap between slides; must match the gap subtracted in slideClassName. */
  gapClassName: string
  children: React.ReactNode
}

/**
 * Horizontal scroll-snap carousel: native swipe on touch screens, prev/next arrows from md up.
 * Arrows only show when the slides overflow, and each one scrolls by exactly one slide.
 */
export function Carousel({ label, slideClassName, gapClassName, children }: CarouselProps) {
  const trackRef = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ canPrev: false, canNext: false })

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const update = () =>
      setEdges({
        canPrev: track.scrollLeft > 1,
        canNext: track.scrollLeft + track.clientWidth < track.scrollWidth - 1,
      })
    const observer = new ResizeObserver(update)
    observer.observe(track)
    track.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      track.removeEventListener('scroll', update)
    }
  }, [])

  function scrollBySlide(direction: 1 | -1) {
    const track = trackRef.current
    const slide = track?.firstElementChild as HTMLElement | null
    if (!track || !slide) return
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0
    track.scrollBy({ left: direction * (slide.offsetWidth + gap), behavior: 'smooth' })
  }

  const arrowClass =
    'grid size-11 place-items-center rounded-full border border-ink/30 text-lg transition hover:border-ink disabled:opacity-30'

  return (
    <div role="region" aria-roledescription="carrossel" aria-label={label}>
      <ul
        ref={trackRef}
        tabIndex={0}
        className={`flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${gapClassName}`}
      >
        {Children.map(children, (child) => (
          <li className={`flex shrink-0 snap-start ${slideClassName}`}>{child}</li>
        ))}
      </ul>
      {(edges.canPrev || edges.canNext) && (
        <div className="mt-6 hidden justify-end gap-3 md:flex">
          <button type="button" className={arrowClass} aria-label="Anterior" disabled={!edges.canPrev} onClick={() => scrollBySlide(-1)}>
            <span aria-hidden="true">←</span>
          </button>
          <button type="button" className={arrowClass} aria-label="Próximo" disabled={!edges.canNext} onClick={() => scrollBySlide(1)}>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </div>
  )
}
