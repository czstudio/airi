interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export interface ProviderBootstrapEnv {
  VITE_DEFAULT_CHAT_API_KEY?: string
  VITE_DEFAULT_CHAT_BASE_URL?: string
  VITE_DEFAULT_CHAT_MODEL?: string
  VITE_DEFAULT_CHAT_PROVIDER?: string
  VITE_DEFAULT_VISION_MODEL?: string
  VITE_VOLCENGINE_ACCESS_TOKEN?: string
  VITE_VOLCENGINE_APP_ID?: string
  VITE_VOLCENGINE_BASE_URL?: string
  VITE_VOLCENGINE_DEFAULT_MODEL?: string
  VITE_VOLCENGINE_DEFAULT_VOICE?: string
  [key: string]: unknown
}

const PROVIDER_CREDENTIALS_KEY = 'settings/credentials/providers'
const ADDED_PROVIDERS_KEY = 'settings/providers/added'
const ACTIVE_CHAT_PROVIDER_KEY = 'settings/consciousness/active-provider'
const ACTIVE_CHAT_MODEL_KEY = 'settings/consciousness/active-model'
const ACTIVE_VISION_PROVIDER_KEY = 'settings/vision/active-provider'
const ACTIVE_VISION_MODEL_KEY = 'settings/vision/active-model'
const ACTIVE_SPEECH_PROVIDER_KEY = 'settings/speech/active-provider'
const ACTIVE_SPEECH_MODEL_KEY = 'settings/speech/active-model'
const ACTIVE_SPEECH_VOICE_KEY = 'settings/speech/voice'
const OPENAI_COMPATIBLE_MARKER_KEY = 'airi/provider-bootstrap/openai-compatible-defaults'
const VOLCENGINE_MARKER_KEY = 'airi/provider-bootstrap/volcengine-defaults'

export const DEFAULT_DESKTOP_SPEECH_PROVIDER = 'volcengine'
const DEFAULT_CHAT_PROVIDER = 'openai-compatible'
const DEFAULT_CHAT_MODEL = 'gpt-5.4'
const DEFAULT_CHAT_BASE_URL = 'https://apikey.soxio.me/openai/'
export const DEFAULT_VOLCENGINE_BASE_URL = 'https://unspeech.hyp3r.link/v1/'
export const DEFAULT_VOLCENGINE_MODEL = 'v1'
export const DEFAULT_VOLCENGINE_VOICE = 'zh_female_yuanqinvyou_moon_bigtts'

function ensureTrailingSlash(input: string) {
  return input.endsWith('/') ? input : `${input}/`
}

function parseJsonRecord(storage: StorageLike, key: string) {
  try {
    return JSON.parse(storage.getItem(key) || '{}') as Record<string, any>
  }
  catch {
    return {}
  }
}

function shouldRestoreSpeechDefaults(storage: StorageLike) {
  const activeProvider = storage.getItem(ACTIVE_SPEECH_PROVIDER_KEY)?.trim()
  const activeModel = storage.getItem(ACTIVE_SPEECH_MODEL_KEY)?.trim()
  const activeVoiceId = storage.getItem(ACTIVE_SPEECH_VOICE_KEY)?.trim()

  return !activeProvider || activeProvider === 'speech-noop' || !activeModel || !activeVoiceId
}

function upsertOpenAICompatibleChat(storage: StorageLike, env: ProviderBootstrapEnv) {
  const apiKey = env.VITE_DEFAULT_CHAT_API_KEY?.trim()
  if (!apiKey)
    return

  const providerId = env.VITE_DEFAULT_CHAT_PROVIDER?.trim() || DEFAULT_CHAT_PROVIDER
  const baseUrl = ensureTrailingSlash(env.VITE_DEFAULT_CHAT_BASE_URL?.trim() || DEFAULT_CHAT_BASE_URL)
  const model = env.VITE_DEFAULT_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL
  const visionModel = env.VITE_DEFAULT_VISION_MODEL?.trim() || model

  const credentials = parseJsonRecord(storage, PROVIDER_CREDENTIALS_KEY)
  const addedProviders = parseJsonRecord(storage, ADDED_PROVIDERS_KEY)
  const markerValue = JSON.stringify({ providerId, baseUrl, model, visionModel })

  credentials[providerId] = {
    ...credentials[providerId],
    apiKey,
    baseUrl,
  }
  addedProviders[providerId] = true

  storage.setItem(PROVIDER_CREDENTIALS_KEY, JSON.stringify(credentials))
  storage.setItem(ADDED_PROVIDERS_KEY, JSON.stringify(addedProviders))

  if (storage.getItem(OPENAI_COMPATIBLE_MARKER_KEY) === markerValue)
    return

  storage.setItem(ACTIVE_CHAT_PROVIDER_KEY, providerId)
  storage.setItem(ACTIVE_CHAT_MODEL_KEY, model)
  storage.setItem(ACTIVE_VISION_PROVIDER_KEY, providerId)
  storage.setItem(ACTIVE_VISION_MODEL_KEY, visionModel)
  storage.setItem(OPENAI_COMPATIBLE_MARKER_KEY, markerValue)
}

function upsertVolcengineSpeech(storage: StorageLike, env: ProviderBootstrapEnv) {
  const apiKey = env.VITE_VOLCENGINE_ACCESS_TOKEN?.trim()
  const appId = env.VITE_VOLCENGINE_APP_ID?.trim()

  if (!apiKey || !appId)
    return

  const baseUrl = ensureTrailingSlash(env.VITE_VOLCENGINE_BASE_URL?.trim() || DEFAULT_VOLCENGINE_BASE_URL)
  const model = env.VITE_VOLCENGINE_DEFAULT_MODEL?.trim() || DEFAULT_VOLCENGINE_MODEL
  const voiceId = env.VITE_VOLCENGINE_DEFAULT_VOICE?.trim() || DEFAULT_VOLCENGINE_VOICE

  const credentials = parseJsonRecord(storage, PROVIDER_CREDENTIALS_KEY)
  const addedProviders = parseJsonRecord(storage, ADDED_PROVIDERS_KEY)
  const markerValue = JSON.stringify({ appId, baseUrl, model, voiceId })

  credentials.volcengine = {
    ...credentials.volcengine,
    apiKey,
    baseUrl,
    app: {
      ...(credentials.volcengine?.app as Record<string, any> | undefined),
      appId,
    },
    user: {
      ...(credentials.volcengine?.user as Record<string, any> | undefined),
      uid: 'airi-stage-tamagotchi',
    },
  }
  addedProviders.volcengine = true

  storage.setItem(PROVIDER_CREDENTIALS_KEY, JSON.stringify(credentials))
  storage.setItem(ADDED_PROVIDERS_KEY, JSON.stringify(addedProviders))

  if (shouldRestoreSpeechDefaults(storage) || storage.getItem(VOLCENGINE_MARKER_KEY) !== markerValue) {
    storage.setItem(ACTIVE_SPEECH_PROVIDER_KEY, DEFAULT_DESKTOP_SPEECH_PROVIDER)
    storage.setItem(ACTIVE_SPEECH_MODEL_KEY, model)
    storage.setItem(ACTIVE_SPEECH_VOICE_KEY, voiceId)
  }

  storage.setItem(VOLCENGINE_MARKER_KEY, markerValue)
}

export function configureDefaultProviders(storage: StorageLike, env: ProviderBootstrapEnv) {
  upsertOpenAICompatibleChat(storage, env)
  upsertVolcengineSpeech(storage, env)
}
