/**
 * Tests for parameter-id.ts
 *
 * Covers:
 * - toCubismId: friendly name -> Cubism ID
 * - toFriendlyName: Cubism ID -> friendly name
 * - toCubismParameterPatch: patch with friendly keys -> patch with Cubism keys
 * - toFriendlyParameterPatch: patch with Cubism keys -> patch with friendly keys
 * - allFriendlyNames / allCubismIds
 * - isFriendlyName / isCubismId
 */

import { describe, expect, it } from 'vitest'

import {
  allCubismIds,
  allFriendlyNames,
  isCubismId,
  isFriendlyName,
  toCubismId,
  toCubismParameterPatch,
  toFriendlyName,
  toFriendlyParameterPatch,
} from './parameter-id'

// ---------------------------------------------------------------------------
// toCubismId
// ---------------------------------------------------------------------------

describe('toCubismId', () => {
  it('converts known friendly names to Cubism IDs', () => {
    expect(toCubismId('angleX')).toBe('ParamAngleX')
    expect(toCubismId('angleY')).toBe('ParamAngleY')
    expect(toCubismId('angleZ')).toBe('ParamAngleZ')
    expect(toCubismId('leftEyeOpen')).toBe('ParamEyeLOpen')
    expect(toCubismId('rightEyeOpen')).toBe('ParamEyeROpen')
    expect(toCubismId('leftEyeSmile')).toBe('ParamEyeLSmile')
    expect(toCubismId('rightEyeSmile')).toBe('ParamEyeRSmile')
    expect(toCubismId('mouthOpen')).toBe('ParamMouthOpenY')
    expect(toCubismId('mouthForm')).toBe('ParamMouthForm')
    expect(toCubismId('cheek')).toBe('ParamCheek')
    expect(toCubismId('breath')).toBe('ParamBreath')
    expect(toCubismId('bodyAngleX')).toBe('ParamBodyAngleX')
    expect(toCubismId('bodyAngleY')).toBe('ParamBodyAngleY')
    expect(toCubismId('bodyAngleZ')).toBe('ParamBodyAngleZ')
  })

  it('converts eyebrow friendly names', () => {
    expect(toCubismId('leftEyebrowLR')).toBe('ParamBrowLX')
    expect(toCubismId('rightEyebrowLR')).toBe('ParamBrowRX')
    expect(toCubismId('leftEyebrowY')).toBe('ParamBrowLY')
    expect(toCubismId('rightEyebrowY')).toBe('ParamBrowRY')
    expect(toCubismId('leftEyebrowAngle')).toBe('ParamBrowLAngle')
    expect(toCubismId('rightEyebrowAngle')).toBe('ParamBrowRAngle')
    expect(toCubismId('leftEyebrowForm')).toBe('ParamBrowLForm')
    expect(toCubismId('rightEyebrowForm')).toBe('ParamBrowRForm')
  })

  it('passes through unknown keys unchanged', () => {
    expect(toCubismId('ParamSomeCustom')).toBe('ParamSomeCustom')
    expect(toCubismId('unknown')).toBe('unknown')
    expect(toCubismId('')).toBe('')
  })
})

// ---------------------------------------------------------------------------
// toFriendlyName
// ---------------------------------------------------------------------------

describe('toFriendlyName', () => {
  it('converts known Cubism IDs to friendly names', () => {
    expect(toFriendlyName('ParamAngleX')).toBe('angleX')
    expect(toFriendlyName('ParamEyeLOpen')).toBe('leftEyeOpen')
    expect(toFriendlyName('ParamMouthOpenY')).toBe('mouthOpen')
    expect(toFriendlyName('ParamCheek')).toBe('cheek')
    expect(toFriendlyName('ParamBreath')).toBe('breath')
    expect(toFriendlyName('ParamBrowLX')).toBe('leftEyebrowLR')
    expect(toFriendlyName('ParamBrowLY')).toBe('leftEyebrowY')
    expect(toFriendlyName('ParamBodyAngleX')).toBe('bodyAngleX')
  })

  it('passes through unknown keys unchanged', () => {
    expect(toFriendlyName('leftEyeOpen')).toBe('leftEyeOpen')
    expect(toFriendlyName('ParamSomeCustom')).toBe('ParamSomeCustom')
    expect(toFriendlyName('unknown')).toBe('unknown')
  })
})

// ---------------------------------------------------------------------------
// Bidirectional round-trip
// ---------------------------------------------------------------------------

describe('bidirectional round-trip', () => {
  it('round-trip friendly -> Cubism -> friendly returns original', () => {
    const friendlyNames = ['angleX', 'leftEyeOpen', 'mouthOpen', 'cheek', 'breath']
    for (const name of friendlyNames) {
      expect(toFriendlyName(toCubismId(name))).toBe(name)
    }
  })

  it('round-trip Cubism -> friendly -> Cubism returns original', () => {
    const cubismIds = ['ParamAngleX', 'ParamEyeLOpen', 'ParamMouthOpenY', 'ParamCheek']
    for (const id of cubismIds) {
      expect(toCubismId(toFriendlyName(id))).toBe(id)
    }
  })
})

// ---------------------------------------------------------------------------
// toCubismParameterPatch
// ---------------------------------------------------------------------------

describe('toCubismParameterPatch', () => {
  it('converts all friendly keys to Cubism keys', () => {
    const patch = {
      angleX: 0.1,
      leftEyeOpen: 0.5,
      mouthOpen: 0.3,
      cheek: 0.2,
    }

    const result = toCubismParameterPatch(patch)

    expect(result).toEqual({
      ParamAngleX: 0.1,
      ParamEyeLOpen: 0.5,
      ParamMouthOpenY: 0.3,
      ParamCheek: 0.2,
    })
  })

  it('passes through unmapped keys unchanged', () => {
    const patch = {
      angleX: 0.1,
      ParamSomeCustom: 0.9,
    }

    const result = toCubismParameterPatch(patch)

    expect(result.ParamAngleX).toBe(0.1)
    expect(result.ParamSomeCustom).toBe(0.9)
  })

  it('handles empty object', () => {
    expect(toCubismParameterPatch({})).toEqual({})
  })

  it('handles partial eyebrow mappings', () => {
    const patch = {
      leftEyebrowLR: 0.5,
      rightEyebrowY: 0.7,
      leftEyebrowAngle: 0.3,
    }

    const result = toCubismParameterPatch(patch)

    expect(result.ParamBrowLX).toBe(0.5)
    expect(result.ParamBrowRY).toBe(0.7)
    expect(result.ParamBrowLAngle).toBe(0.3)
  })
})

// ---------------------------------------------------------------------------
// toFriendlyParameterPatch
// ---------------------------------------------------------------------------

describe('toFriendlyParameterPatch', () => {
  it('converts Cubism keys to friendly keys', () => {
    const patch = {
      ParamAngleX: 0.1,
      ParamEyeLOpen: 0.5,
      ParamMouthOpenY: 0.3,
      ParamCheek: 0.2,
    }

    const result = toFriendlyParameterPatch(patch)

    expect(result.angleX).toBe(0.1)
    expect(result.leftEyeOpen).toBe(0.5)
    expect(result.mouthOpen).toBe(0.3)
    expect(result.cheek).toBe(0.2)
  })

  it('passes through unmapped keys unchanged', () => {
    const patch = {
      ParamAngleX: 0.1,
      ParamSomeCustom: 0.9,
    }

    const result = toFriendlyParameterPatch(patch)

    expect(result.angleX).toBe(0.1)
    expect((result as any).ParamSomeCustom).toBe(0.9)
  })
})

// ---------------------------------------------------------------------------
// allFriendlyNames / allCubismIds
// ---------------------------------------------------------------------------

describe('allFriendlyNames / allCubismIds', () => {
  it('allFriendlyNames returns all known friendly names', () => {
    const names = allFriendlyNames()
    expect(names).toContain('angleX')
    expect(names).toContain('leftEyeOpen')
    expect(names).toContain('mouthOpen')
    expect(names).toContain('cheek')
    expect(names).toContain('breath')
    expect(names.length).toBeGreaterThan(15)
  })

  it('allCubismIds returns all known Cubism IDs', () => {
    const ids = allCubismIds()
    expect(ids).toContain('ParamAngleX')
    expect(ids).toContain('ParamEyeLOpen')
    expect(ids).toContain('ParamMouthOpenY')
    expect(ids).toContain('ParamCheek')
    expect(ids.length).toBeGreaterThan(15)
  })

  it('allFriendlyNames and allCubismIds have same length', () => {
    expect(allFriendlyNames().length).toBe(allCubismIds().length)
  })
})

// ---------------------------------------------------------------------------
// isFriendlyName / isCubismId
// ---------------------------------------------------------------------------

describe('isFriendlyName / isCubismId', () => {
  it('isFriendlyName returns true for known friendly names', () => {
    expect(isFriendlyName('angleX')).toBe(true)
    expect(isFriendlyName('leftEyeOpen')).toBe(true)
    expect(isFriendlyName('mouthOpen')).toBe(true)
  })

  it('isFriendlyName returns false for unknown names', () => {
    expect(isFriendlyName('ParamAngleX')).toBe(false)
    expect(isFriendlyName('someRandomKey')).toBe(false)
  })

  it('isCubismId returns true for known Cubism IDs', () => {
    expect(isCubismId('ParamAngleX')).toBe(true)
    expect(isCubismId('ParamEyeLOpen')).toBe(true)
    expect(isCubismId('ParamMouthOpenY')).toBe(true)
  })

  it('isCubismId returns false for unknown IDs', () => {
    expect(isCubismId('angleX')).toBe(false)
    expect(isCubismId('leftEyeOpen')).toBe(false)
    expect(isCubismId('ParamSomeCustom')).toBe(false)
  })
})
