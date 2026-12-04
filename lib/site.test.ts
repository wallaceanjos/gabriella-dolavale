import { describe, expect, it } from 'vitest'
import { yearsOfPractice } from './site'

describe('yearsOfPractice', () => {
  it('counts from 2011, the year she started in pediatrics', () => {
    expect(yearsOfPractice(new Date('2026-12-04T12:00:00'))).toBe(15)
  })

  it('goes up on January 1st, not on a specific anniversary', () => {
    expect(yearsOfPractice(new Date('2026-12-31T23:00:00'))).toBe(15)
    expect(yearsOfPractice(new Date('2027-01-01T01:00:00'))).toBe(16)
  })
})
