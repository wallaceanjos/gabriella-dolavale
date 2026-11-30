'use client'

import { Children, useCallback, useEffect, useRef, useState } from 'react'

type CarouselProps = {
  label: string
  /** Width of each slide, e.g. "w-[85%] md:w-[calc((100%-14px)/2)]" (the calc subtracts the gaps). */
  slideClassName: string
  /** Gap between slides; must match the gap subtracted in slideClassName. */
  gapClassName: string
  /** Dark section (white controls) or light section (ink controls). */
  tone?: 'light' | 'dark'
  children: React.ReactNode
}

/** Inertia after release: velocity is multiplied by this per millisecond. */
const FRICTION = 0.995
/** Below this speed (px/ms) the glide hands over to a short animation that aligns the nearest slide. */
const SNAP_VELOCITY = 0.3
/** How far ahead (ms of current speed) the snap looks, so it settles in the direction of motion. */
const SNAP_LOOKAHEAD_MS = 200
const SNAP_DURATION_MS = 350
/** Trackpad scrolling is considered finished after this pause. */
const WHEEL_IDLE_MS = 140
/** Pointer movement below this is a click, not a drag. */
const CLICK_SLOP = 6
/** Window used to measure the release velocity. */
const VELOCITY_WINDOW_MS = 100
const ARROW_DURATION_MS = 450

type Drag = { pointerId: number; startX: number; lastX: number; moved: boolean; samples: { x: number; t: number }[] }

/**
 * Infinite free-scroll carousel, identical on touch, mouse and trackpad: drag moves the strip with the
 * pointer, a release keeps gliding with inertia, and when it slows down the nearest slide is aligned to the grid. The slides are rendered three times and
 * the scroll position is kept inside the middle copy, so the strip loops without a visible jump, even when
 * every slide fits on screen. Arrows,
 * dots and keyboard arrows move exactly one slide. Copies are inert and hidden from assistive tech.
 */
export function Carousel({ label, slideClassName, gapClassName, tone = 'light', children }: CarouselProps) {
  const items = Children.toArray(children)
  const count = items.length
  /** Loops whenever there is more than one slide, even when they all fit on screen. */
  const loops = count > 1
  const trackRef = useRef<HTMLUListElement>(null)
  /** Virtual position: `set` means slide 0 at the left edge; rendered modulo one set. */
  const positionRef = useRef(0)
  const metricsRef = useRef({ step: 0, set: 0 })
  const frameRef = useRef(0)
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const dragRef = useRef<Drag | null>(null)
  const suppressClickRef = useRef(false)
  const activeRef = useRef(0)
  const [active, setActive] = useState(0)

  const paint = useCallback(() => {
    const track = trackRef.current
    const { step, set } = metricsRef.current
    if (!track || !step) return
    const low = set * 0.5
    track.scrollLeft = low + ((((positionRef.current - low) % set) + set) % set)
    const index = ((Math.round((positionRef.current - set) / step) % count) + count) % count
    if (index !== activeRef.current) {
      activeRef.current = index
      setActive(index)
    }
  }, [count])

  const animateTo = useCallback(
    (target: number, duration = ARROW_DURATION_MS) => {
      cancelAnimationFrame(frameRef.current)
      const from = positionRef.current
      const start = performance.now()
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration)
        positionRef.current = from + (target - from) * (1 - Math.pow(1 - progress, 3))
        paint()
        if (progress < 1) frameRef.current = requestAnimationFrame(tick)
      }
      frameRef.current = requestAnimationFrame(tick)
    },
    [paint],
  )

  /** Aligns the slide nearest to where the strip is heading with the left edge of the grid. */
  const snap = useCallback(
    (velocity: number) => {
      const { step } = metricsRef.current
      if (!step) return
      const heading = positionRef.current + velocity * SNAP_LOOKAHEAD_MS
      animateTo(Math.round(heading / step) * step, SNAP_DURATION_MS)
    },
    [animateTo],
  )

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const measure = () => {
      const slide = track.firstElementChild as HTMLElement | null
      if (!slide) return
      const step = slide.offsetWidth + (parseFloat(getComputedStyle(track).columnGap) || 0)
      metricsRef.current = { step, set: step * count }
      positionRef.current = step * count + activeRef.current * step
      paint()
    }
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      cancelAnimationFrame(frameRef.current)
      positionRef.current += event.deltaX
      paint()
      clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = setTimeout(() => snap(0), WHEEL_IDLE_MS)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    track.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      track.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(frameRef.current)
      clearTimeout(wheelTimerRef.current)
    }
  }, [count, paint, snap])

  function moveBy(slides: number) {
    const { step } = metricsRef.current
    if (step) animateTo(Math.round(positionRef.current / step) * step + slides * step)
  }

  function glide(velocity: number) {
    cancelAnimationFrame(frameRef.current)
    if (Math.abs(velocity) <= SNAP_VELOCITY) {
      snap(velocity)
      return
    }
    let speed = velocity
    let last = performance.now()
    const tick = (now: number) => {
      const elapsed = now - last
      last = now
      positionRef.current += speed * elapsed
      speed *= Math.pow(FRICTION, elapsed)
      paint()
      if (Math.abs(speed) > SNAP_VELOCITY) frameRef.current = requestAnimationFrame(tick)
      else snap(speed)
    }
    frameRef.current = requestAnimationFrame(tick)
  }

  function onPointerDown(event: React.PointerEvent<HTMLUListElement>) {
    if (!loops || (event.pointerType === 'mouse' && event.button !== 0)) return
    cancelAnimationFrame(frameRef.current)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      moved: false,
      samples: [{ x: event.clientX, t: performance.now() }],
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLUListElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (!drag.moved && Math.abs(event.clientX - drag.startX) < CLICK_SLOP) return
    if (!drag.moved) {
      drag.moved = true
      trackRef.current?.setPointerCapture(event.pointerId)
    }
    positionRef.current -= event.clientX - drag.lastX
    drag.lastX = event.clientX
    const now = performance.now()
    drag.samples.push({ x: event.clientX, t: now })
    drag.samples = drag.samples.filter((sample) => now - sample.t <= VELOCITY_WINDOW_MS)
    paint()
  }

  function onPointerEnd(event: React.PointerEvent<HTMLUListElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    if (!drag.moved) return
    suppressClickRef.current = true
    const now = performance.now()
    const first = drag.samples.find((sample) => now - sample.t <= VELOCITY_WINDOW_MS)
    glide(first && now > first.t ? -(drag.lastX - first.x) / (now - first.t) : 0)
  }

  function onClickCapture(event: React.MouseEvent) {
    if (!suppressClickRef.current) return
    suppressClickRef.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowRight') moveBy(1)
    else if (event.key === 'ArrowLeft') moveBy(-1)
    else return
    event.preventDefault()
  }

  const control = tone === 'dark' ? 'border-white/50 text-white hover:border-white' : 'border-ink/30 text-ink hover:border-ink'
  const dotOn = tone === 'dark' ? 'bg-white' : 'bg-ink'
  const dotOff = tone === 'dark' ? 'bg-white/35' : 'bg-ink/25'
  const copies = loops ? [0, 1, 2] : [1]

  return (
    <div role="region" aria-roledescription="carrossel" aria-label={label}>
      <ul
        ref={trackRef}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        onDragStart={(event) => event.preventDefault()}
        className={`flex touch-pan-y overflow-x-hidden select-none focus-visible:outline-offset-8 ${loops ? 'cursor-grab active:cursor-grabbing' : ''} ${gapClassName}`}
      >
        {copies.map((copy) =>
          items.map((item, index) => (
            <li
              key={`${copy}-${index}`}
              aria-hidden={copy !== 1 ? true : undefined}
              inert={copy !== 1 ? true : undefined}
              className={`flex shrink-0 ${slideClassName}`}
            >
              {item}
            </li>
          )),
        )}
      </ul>
      {loops && (
        <div className="mt-6 flex items-center justify-between gap-4">
          <div className="flex gap-1">
            {items.map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Ir para ${index + 1} de ${count}`}
                aria-current={index === active ? 'true' : undefined}
                onClick={() => moveBy(index - activeRef.current)}
                className="grid size-6 place-items-center"
              >
                <span className={`block h-2 rounded-full transition-all ${index === active ? `w-6 ${dotOn}` : `w-2 ${dotOff}`}`} />
              </button>
            ))}
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              aria-label="Anterior"
              onClick={() => moveBy(-1)}
              className={`grid size-11 place-items-center rounded-full border text-lg transition ${control}`}
            >
              <span aria-hidden="true">←</span>
            </button>
            <button
              type="button"
              aria-label="Próximo"
              onClick={() => moveBy(1)}
              className={`grid size-11 place-items-center rounded-full border text-lg transition ${control}`}
            >
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
