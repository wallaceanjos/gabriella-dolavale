'use client'

import { useSyncExternalStore } from 'react'
import { yearsOfPractice } from '@/lib/site'

const subscribe = () => () => {}

/**
 * Years dedicated to pediatrics, always current. The static HTML carries the value from build time (what
 * search engines read); the visitor's browser recomputes it with today's year, so the number goes up every
 * January 1st without a new deploy. useSyncExternalStore hydrates with the build value, then swaps in the
 * current one, with no hydration mismatch.
 */
export function YearsOfPractice({ builtValue }: { builtValue: number }) {
  return useSyncExternalStore(subscribe, () => yearsOfPractice(), () => builtValue)
}
