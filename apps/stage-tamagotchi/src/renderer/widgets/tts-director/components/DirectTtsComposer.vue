<script setup lang="ts">
import type { StageNarrationChannelEvent } from '@proj-airi/stage-ui/services/speech/stage-narration-channel'

import { STAGE_NARRATION_CHANNEL_NAME } from '@proj-airi/stage-ui/services/speech/stage-narration-channel'
import { useSpeechStore } from '@proj-airi/stage-ui/stores/modules/speech'
import { useSettingsSceneDirector } from '@proj-airi/stage-ui/stores/settings'
import { Button, FieldCheckbox, FieldRange, FieldSelect, FieldTextArea } from '@proj-airi/ui'
import { useBroadcastChannel } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed, watch } from 'vue'
import { toast } from 'vue-sonner'

import { ensureDesktopSpeechReady } from '../../../modules/ensure-desktop-speech-ready'
import { triggerDirectTtsPreview } from '../trigger-direct-tts-preview'
import { waitForDirectTtsStart } from '../wait-for-direct-tts-start'

const sceneDirectorStore = useSettingsSceneDirector()
const speechStore = useSpeechStore()

const {
  directTtsEmotion,
  directTtsEmotionIntensity,
  directTtsMuted,
  directTtsText,
} = storeToRefs(sceneDirectorStore)
const {
  activeSpeechModel,
  activeSpeechProvider,
  activeSpeechVoiceId,
  rate,
} = storeToRefs(speechStore)
const { data: stageNarrationEvent, post: postStageNarration } = useBroadcastChannel<StageNarrationChannelEvent, StageNarrationChannelEvent>({
  name: STAGE_NARRATION_CHANNEL_NAME,
})

const emotionOptions = computed(() => [
  { value: 'curious', label: '好奇' },
  { value: 'happy', label: '开心' },
  { value: 'question', label: '疑问' },
  { value: 'think', label: '思考' },
  { value: 'surprised', label: '惊讶' },
  { value: 'sad', label: '难过' },
  { value: 'angry', label: '生气' },
  { value: 'awkward', label: '害羞' },
  { value: 'neutral', label: '平静' },
])

async function handleStart() {
  const handled = await triggerDirectTtsPreview({
    text: directTtsText.value,
    beforeRequest: async () => {
      await ensureDesktopSpeechReady({
        activeSpeechModel,
        activeSpeechProvider,
        activeSpeechVoiceId,
        loadVoicesForProvider: provider => speechStore.loadVoicesForProvider(provider),
      })
    },
    requestDirectTtsPreview: () => {
      sceneDirectorStore.requestDirectTtsPreview()

      const payload = sceneDirectorStore.directTtsRequest
      if (!payload)
        return

      try {
        postStageNarration({
          type: 'direct-tts-request',
          payload,
        })
      }
      catch (error) {
        console.warn('[Direct TTS] Failed to broadcast stage narration request', error)
      }
    },
    onEmpty: () => toast.error('先输入一段想要朗读的文案。'),
    onError: error => toast.error(`AIRI 启动 TTS 失败：${error instanceof Error ? error.message : String(error)}`),
    onStarted: () => toast.success(directTtsMuted.value ? 'AIRI 正在静音排练这段 TTS。' : 'AIRI 正在开始 TTS 朗读。'),
  })

  if (!handled)
    return

  const started = await waitForDirectTtsStart({
    subscribe: (listener) => {
      return watch(stageNarrationEvent, (event) => {
        if (event)
          listener(event)
      })
    },
  })

  if (started.status === 'failed') {
    toast.error(`AIRI TTS 播放失败：${started.reason}`)
    return
  }

  if (started.status === 'timeout') {
    toast.error('AIRI 已收到 TTS 请求，但主舞台还没有真正开始播放。')
    return
  }

  globalThis.window?.close()
}
</script>

<template>
  <div :class="['h-full w-full flex flex-col gap-3 rounded-2xl border border-neutral-200/30 bg-[rgba(18,18,24,0.78)] p-4 text-neutral-100 backdrop-blur-md']">
    <div :class="['flex flex-col gap-1']">
      <div :class="['text-sm font-semibold tracking-[0.08em] uppercase text-neutral-100']">
        Direct TTS
      </div>
      <div :class="['text-xs text-neutral-400']">
        当前默认声线：{{ activeSpeechVoiceId || 'zh_female_yuanqinvyou_moon_bigtts' }}
      </div>
    </div>

    <FieldTextArea
      v-model="directTtsText"
      label="朗读文案"
      description="支持较长文本。建议分段换行，AIRI 会按段落口播。"
      textarea-class="text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 dark:placeholder:text-neutral-500"
      :rows="10"
    />

    <div :class="['grid gap-3 md:grid-cols-2']">
      <FieldSelect
        v-model="directTtsEmotion"
        label="心情"
        :options="emotionOptions"
      />
      <FieldRange
        v-model="directTtsEmotionIntensity"
        label="情绪强度"
        :min="0"
        :max="1"
        :step="0.01"
      />
    </div>

    <FieldRange
      v-model="rate"
      label="播放速度"
      :min="0.6"
      :max="1.6"
      :step="0.05"
    />
    <div :class="['text-xs text-neutral-400']">
      当前速度：{{ rate.toFixed(2) }}x
    </div>

    <FieldCheckbox
      v-model="directTtsMuted"
      label="静音输出"
      description="关闭后会真正发声；开启后只保留口型和动作联动。"
    />

    <div :class="['mt-auto flex items-center justify-end gap-2']">
      <Button variant="secondary" @click="handleStart">
        开始 TTS
      </Button>
    </div>
  </div>
</template>
