import type { DirectTtsRequest, ScenePreviewRequest } from '../../stores/settings/scene-director'
import type { StageNarrationOwner } from './teaching-preview'

export const STAGE_NARRATION_CHANNEL_NAME = 'airi-stage-narration'

export type StageNarrationChannelEvent
  = | {
    type: 'direct-tts-request'
    payload: DirectTtsRequest
  }
  | {
    type: 'scene-preview-request'
    payload: ScenePreviewRequest
  }
  | {
    type: 'playback-started'
    ownerId: StageNarrationOwner
  }
  | {
    type: 'playback-interrupted'
    ownerId: StageNarrationOwner
  }
  | {
    type: 'playback-failed'
    ownerId: StageNarrationOwner
    reason: string
  }
