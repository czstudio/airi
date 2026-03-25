/**
 * Tests for config/narration-adapter.ts
 *
 * Verifies:
 * - NARRATION_INTEGRATION_ENABLED defaults to false (dormant by default)
 * - The module exports the expected shape
 * - The guard constant is a boolean primitive (not a ref/computed)
 */

import { describe, expect, it } from 'vitest'

import { NARRATION_INTEGRATION_ENABLED } from './narration-adapter'

// ---------------------------------------------------------------------------
// Guard default value
// ---------------------------------------------------------------------------

describe('nARRATION_INTEGRATION_ENABLED', () => {
  it('defaults to false — fully dormant by default', () => {
    expect(NARRATION_INTEGRATION_ENABLED).toBe(false)
  })

  it('is a boolean primitive (not a ref or computed)', () => {
    expect(typeof NARRATION_INTEGRATION_ENABLED).toBe('boolean')
  })
})
