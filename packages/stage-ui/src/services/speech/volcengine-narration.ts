import type { UnVolcengineOptions } from 'unspeech'

const ACT_TOKEN_PATTERN = /^<\|ACT:(.+)\|>$/
const DEFAULT_SPEED_RATIO = 0.96
const DEFAULT_LOUDNESS_RATIO = 1
const DEFAULT_EXPLICIT_LANGUAGE = 'zh'

interface ActEmotionPayload {
  intensity?: number
  name: string
}

interface VolcengineEmotionPreset {
  emotion: NonNullable<NonNullable<UnVolcengineOptions['audio']>['emotion']>
  loudnessRatio: number
  maxScale: number
  minScale: number
  speedRatio: number
}

const volcengineEmotionPresets: Record<string, VolcengineEmotionPreset> = {
  angry: {
    emotion: 'angry',
    loudnessRatio: 1.08,
    maxScale: 5,
    minScale: 3,
    speedRatio: 1.01,
  },
  awkward: {
    emotion: 'neutral',
    loudnessRatio: 0.97,
    maxScale: 3,
    minScale: 1,
    speedRatio: 0.94,
  },
  curious: {
    emotion: 'happy',
    loudnessRatio: 1.04,
    maxScale: 4,
    minScale: 2,
    speedRatio: 0.97,
  },
  happy: {
    emotion: 'happy',
    loudnessRatio: 1.06,
    maxScale: 5,
    minScale: 2,
    speedRatio: 0.98,
  },
  neutral: {
    emotion: 'neutral',
    loudnessRatio: 1,
    maxScale: 3,
    minScale: 1,
    speedRatio: 0.96,
  },
  question: {
    emotion: 'surprised',
    loudnessRatio: 1.02,
    maxScale: 3,
    minScale: 2,
    speedRatio: 0.99,
  },
  sad: {
    emotion: 'sad',
    loudnessRatio: 0.92,
    maxScale: 4,
    minScale: 2,
    speedRatio: 0.9,
  },
  surprised: {
    emotion: 'surprised',
    loudnessRatio: 1.08,
    maxScale: 5,
    minScale: 3,
    speedRatio: 1.02,
  },
  think: {
    emotion: 'neutral',
    loudnessRatio: 0.94,
    maxScale: 3,
    minScale: 1,
    speedRatio: 0.92,
  },
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined

  return value as Record<string, unknown>
}

function normalizeEmotionName(value: unknown) {
  if (typeof value !== 'string')
    return undefined

  const normalized = value.trim().toLowerCase()
  return normalized.length > 0 ? normalized : undefined
}

function normalizeIntensity(value: unknown) {
  return typeof value === 'number' ? clamp(value, 0, 1) : 0.6
}

function resolveEmotionScale(intensity: number, preset: VolcengineEmotionPreset) {
  return clamp(Math.round(1 + intensity * 4), preset.minScale, preset.maxScale)
}

function resolvePlaybackRate(value: unknown) {
  return typeof value === 'number' ? clamp(value, 0.5, 2) : 1
}

function extractActPayload(special: string | null | undefined) {
  if (!special)
    return undefined

  const match = special.match(ACT_TOKEN_PATTERN)
  if (!match)
    return undefined

  try {
    return JSON.parse(match[1] ?? '{}') as Record<string, unknown>
  }
  catch {
    return undefined
  }
}

export function extractActEmotion(special: string | null | undefined): ActEmotionPayload | undefined {
  const payload = extractActPayload(special)
  if (!payload)
    return undefined

  const emotionValue = payload.emotion
  const fallbackIntensity = normalizeIntensity(payload.intensity)

  if (typeof emotionValue === 'string') {
    const name = normalizeEmotionName(emotionValue)
    if (!name)
      return undefined

    return {
      intensity: fallbackIntensity,
      name,
    }
  }

  const emotionObject = asRecord(emotionValue)
  const name = normalizeEmotionName(emotionObject?.name)
  if (!name)
    return undefined

  return {
    intensity: normalizeIntensity(emotionObject?.intensity),
    name,
  }
}

export function resolveVolcengineNarrationConfig(input: {
  playbackRate?: number
  providerConfig: unknown
  special: string | null | undefined
  useSsml: boolean
}): Record<string, unknown> {
  const providerConfig = asRecord(input.providerConfig) ?? {}
  const resolvedConfig: Record<string, unknown> = { ...providerConfig }
  const audioConfig = {
    ...asRecord(providerConfig.audio),
  }
  const requestConfig = {
    ...asRecord(providerConfig.request),
  }

  audioConfig.explicitLanguage ??= DEFAULT_EXPLICIT_LANGUAGE
  audioConfig.speedRatio ??= DEFAULT_SPEED_RATIO
  audioConfig.loudnessRatio ??= DEFAULT_LOUDNESS_RATIO

  const actEmotion = extractActEmotion(input.special)
  if (actEmotion) {
    const preset = volcengineEmotionPresets[actEmotion.name] ?? volcengineEmotionPresets.neutral

    audioConfig.enableEmotion = true
    audioConfig.emotion = preset.emotion
    audioConfig.emotionScale = resolveEmotionScale(actEmotion.intensity ?? 0.6, preset)

    if (providerConfig.audio == null || asRecord(providerConfig.audio)?.speedRatio == null)
      audioConfig.speedRatio = preset.speedRatio

    if (providerConfig.audio == null || asRecord(providerConfig.audio)?.loudnessRatio == null)
      audioConfig.loudnessRatio = preset.loudnessRatio
  }

  const playbackRate = resolvePlaybackRate(input.playbackRate)
  if (playbackRate !== 1) {
    audioConfig.speedRatio = clamp((typeof audioConfig.speedRatio === 'number' ? audioConfig.speedRatio : DEFAULT_SPEED_RATIO) * playbackRate, 0.5, 2)
  }

  if (input.useSsml && requestConfig.textType == null)
    requestConfig.textType = 'ssml'

  resolvedConfig.audio = audioConfig
  if (Object.keys(requestConfig).length > 0)
    resolvedConfig.request = requestConfig

  return resolvedConfig
}
