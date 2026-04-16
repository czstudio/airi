import type { Live2DControlIntent, WebpageNarrationPlan } from '@proj-airi/stage-ui-live2d/adapters/webpage-narration'

import { mapNarrationPlanToLive2DIntent } from '@proj-airi/stage-ui-live2d/adapters/webpage-narration'

export interface ScenePreviewRequest {
  emotion?: string
  id?: string
  intensity?: number
  muted?: boolean
  prompt?: string
  requestedAt?: number
  text: string
}

export interface DirectTtsSceneRequest {
  emotion?: string
  id?: string
  intensity?: number
  muted?: boolean
  requestedAt?: number
  text: string
}

export type StageNarrationOwner = 'scene-preview' | 'direct-tts'

export interface StageNarrationRequest extends ScenePreviewRequest {
  ownerId: StageNarrationOwner
}

export type ScenePreviewSegment
  = | { type: 'literal', value: string }
    | { type: 'special', value: string }
    | { type: 'flush' }

const ACT_TOKEN_PREFIX = '<|ACT:'
const ACT_TOKEN_SUFFIX = '|>'

const SUPPORTED_PRESETS = new Set([
  'angry',
  'awkward',
  'curious',
  'happy',
  'neutral',
  'question',
  'sad',
  'surprised',
  'think',
])

function normalizeEmotion(value: string | undefined) {
  const normalized = value?.trim().toLowerCase()
  if (!normalized || !SUPPORTED_PRESETS.has(normalized))
    return 'curious'
  return normalized
}

function normalizeText(input: string) {
  return input
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function createStageNarrationPayload(
  payload: ScenePreviewRequest | DirectTtsSceneRequest,
  options: {
    ownerId?: StageNarrationOwner
    prompt?: string
  } = {},
): StageNarrationRequest {
  const prompt = 'prompt' in payload ? payload.prompt : undefined

  return {
    emotion: payload.emotion,
    id: payload.id,
    intensity: payload.intensity,
    muted: payload.muted,
    ownerId: options.ownerId ?? 'scene-preview',
    prompt: options.prompt ?? prompt ?? '',
    requestedAt: payload.requestedAt,
    text: payload.text,
  }
}

export function buildDirectTtsScenePreviewRequest(payload: DirectTtsSceneRequest): StageNarrationRequest {
  return createStageNarrationPayload(payload, { ownerId: 'direct-tts' })
}

export function isStageNarrationOwner(ownerId: string | undefined): ownerId is StageNarrationOwner {
  return ownerId === 'scene-preview' || ownerId === 'direct-tts'
}

export function buildScenePreviewActToken(payload: ScenePreviewRequest) {
  const emotion = normalizeEmotion(payload.emotion)
  const intensity = clamp(payload.intensity ?? 0.72, 0, 1)

  return `${ACT_TOKEN_PREFIX}${JSON.stringify({
    emotion: {
      name: emotion,
      intensity,
    },
  })}${ACT_TOKEN_SUFFIX}`
}

export function buildScenePreviewSegments(payload: ScenePreviewRequest): ScenePreviewSegment[] {
  const lines = normalizeText(payload.text)

  if (lines.length === 0)
    return []

  const segments: ScenePreviewSegment[] = [{
    type: 'special',
    value: buildScenePreviewActToken(payload),
  }]

  for (const line of lines) {
    segments.push({ type: 'literal', value: line })
    segments.push({ type: 'flush' })
  }

  return segments
}

export function buildDirectTtsSegments(payload: ScenePreviewRequest): ScenePreviewSegment[] {
  const lines = normalizeText(payload.text)

  if (lines.length === 0)
    return []

  return [
    {
      type: 'special',
      value: buildScenePreviewActToken(payload),
    },
    {
      type: 'literal',
      value: lines.join('\n'),
    },
    {
      type: 'flush',
    },
  ]
}

function buildMicroTriggers(emotion: string): WebpageNarrationPlan['microTriggers'] {
  switch (emotion) {
    case 'happy':
      return [{ type: 'mouthSmile' }, { type: 'browRaise' }]
    case 'question':
      return [{ type: 'headNod' }, { type: 'browRaise' }]
    case 'surprised':
      return [{ type: 'eyeWide' }]
    case 'angry':
      return [{ type: 'headShake' }]
    case 'think':
      return [{ type: 'headNod' }]
    default:
      return [{ type: 'blink' }]
  }
}

export function buildScenePreviewNarrationIntent(payload: ScenePreviewRequest): Live2DControlIntent {
  const emotion = normalizeEmotion(payload.emotion)
  const intensity = clamp(payload.intensity ?? 0.72, 0, 1)

  return mapNarrationPlanToLive2DIntent({
    facialPreset: emotion,
    microTriggers: buildMicroTriggers(emotion),
    mouthOpen: 0.38 + intensity * 0.22,
    motionPreset: 'Idle',
    timing: {
      duration: 2200,
      transitionIn: 180,
      transitionOut: 260,
    },
  })
}
