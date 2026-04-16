import type { VowelKey } from '@proj-airi/model-driver-lipsync'

const MOUTH_FORM_TARGETS: Record<VowelKey, number> = {
  A: 0.45,
  E: 0.75,
  I: 0.88,
  O: 0.25,
  U: 0.1,
}

const NEUTRAL_MOUTH_FORM = 0.35

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function resolveLive2DMouthPose(weights: Partial<Record<VowelKey, number>>) {
  const clampedWeights = Object.fromEntries(
    Object.entries(MOUTH_FORM_TARGETS).map(([key]) => {
      const vowel = key as VowelKey
      return [vowel, clamp(weights[vowel] ?? 0, 0, 1)]
    }),
  ) as Record<VowelKey, number>

  const mouthOpen = Math.max(...Object.values(clampedWeights))
  const totalWeight = Object.values(clampedWeights).reduce((sum, value) => sum + value, 0)

  if (totalWeight <= 0) {
    return {
      mouthForm: NEUTRAL_MOUTH_FORM,
      mouthOpen,
    }
  }

  const mouthForm = (
    Object.entries(clampedWeights) as Array<[VowelKey, number]>
  ).reduce((sum, [vowel, value]) => sum + value * MOUTH_FORM_TARGETS[vowel], 0) / totalWeight

  return {
    mouthForm: clamp(mouthForm, 0, 1),
    mouthOpen,
  }
}
