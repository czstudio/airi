<script setup lang="ts">
import { Section } from '@proj-airi/stage-ui/components'
import { useSettingsSceneDirector } from '@proj-airi/stage-ui/stores/settings'
import { Button, Callout, FieldCheckbox, FieldInput, FieldRange, FieldSelect, FieldTextArea } from '@proj-airi/ui'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

const sceneDirector = useSettingsSceneDirector()
const {
  petDirectManipulationEnabled,
  petWheelScaleEnabled,
  teachingOverlayAutoOpen,
  teachingSilentPreviewMuted,
  teachingDraftTitle,
  teachingDraftSummary,
  teachingDraftScript,
  teachingDraftPrompt,
  teachingDraftEmotion,
  teachingDraftEmotionIntensity,
  teachingDraftAccent,
  teachingRecordingDurationMs,
  teachingRecordingFileStem,
  teachingRecordingIncludeOverlay,
  teachingDraftHighlight,
  teachingDraftCursor,
  teachingDraftLines,
  recordingStatus,
} = storeToRefs(sceneDirector)

const scriptLineCount = computed(() => teachingDraftLines.value.length)
const overlaySummary = computed(() => {
  const highlight = teachingDraftHighlight.value
  const cursor = teachingDraftCursor.value

  return [
    `${highlight.label || 'Highlight'} @ ${highlight.x}% / ${highlight.y}%`,
    `Highlight box ${highlight.width}% × ${highlight.height}%`,
    `Cursor path ${cursor.startX}%,${cursor.startY}% -> ${cursor.endX}%,${cursor.endY}%`,
  ].join(' · ')
})

const emotionOptions = computed(() => [
  { value: 'neutral', label: 'Neutral' },
  { value: 'curious', label: 'Curious' },
  { value: 'happy', label: 'Happy' },
  { value: 'question', label: 'Question' },
  { value: 'think', label: 'Think' },
  { value: 'surprised', label: 'Surprised' },
  { value: 'sad', label: 'Sad' },
  { value: 'angry', label: 'Angry' },
  { value: 'awkward', label: 'Awkward' },
])

function handlePreviewSpeech() {
  sceneDirector.requestSpeechPreview()
}

function handleRefreshOverlay() {
  sceneDirector.requestOverlayRefresh()
}

function handleStartRecording() {
  sceneDirector.requestRecordingStart()
}

function handleStopRecording() {
  sceneDirector.requestRecordingStop()
}
</script>

<template>
  <div :class="['flex flex-col gap-4 pb-10']">
    <Callout
      label="Scene Studio"
      theme="lime"
    >
      This page now acts as the control room for desktop pet manipulation, silent emotional speech preview, and teaching overlay drafts.
      Use it to tune the scene first, then let the stage window execute the request.
    </Callout>

    <Section
      title="Desktop Pet Controls"
      icon="i-solar:cursor-bold-duotone"
      :class="[
        'rounded-xl',
        'bg-white/80 dark:bg-black/75',
        'backdrop-blur-lg',
      ]"
      size="sm"
      :expand="true"
    >
      <div :class="['flex flex-col gap-3']">
        <FieldCheckbox
          v-model="petDirectManipulationEnabled"
          label="Enable direct pet manipulation"
          description="Allows the main stage window to arm model dragging and repositioning gestures."
        />
        <FieldCheckbox
          v-model="petWheelScaleEnabled"
          label="Enable wheel based zoom"
          description="Allows the stage window to scale Live2D or adjust VRM zoom with the pointer wheel."
        />
      </div>
    </Section>

    <Section
      title="Silent Emotional Speech Preview"
      icon="i-solar:user-speak-rounded-bold-duotone"
      :class="[
        'rounded-xl',
        'bg-white/80 dark:bg-black/75',
        'backdrop-blur-lg',
      ]"
      size="sm"
      :expand="true"
    >
      <div :class="['flex flex-col gap-3']">
        <FieldInput
          v-model="teachingDraftTitle"
          label="Preview title"
          description="Used as the teaching session title and overlay heading."
        />
        <FieldTextArea
          v-model="teachingDraftScript"
          label="Teaching script"
          description="One sentence per line works best for paced narration and caption updates."
          :rows="7"
        />
        <FieldTextArea
          v-model="teachingDraftPrompt"
          label="Guide prompt"
          description="This is the instruction layer for later webpage-reading orchestration."
          :rows="4"
        />
        <FieldSelect
          v-model="teachingDraftEmotion"
          label="Primary emotion"
          description="Pick one of the supported Volcengine/Doubao narration moods."
          :options="emotionOptions"
        />
        <FieldRange
          v-model="teachingDraftEmotionIntensity"
          label="Emotion intensity"
          :min="0"
          :max="1"
          :step="0.01"
        />
        <FieldCheckbox
          v-model="teachingSilentPreviewMuted"
          label="Mute preview output"
          description="Keeps the lip-sync and analyser pipeline running without sending audio to the speakers."
        />
        <div :class="['flex flex-wrap gap-2']">
          <Button variant="secondary" @click="handlePreviewSpeech">
            Trigger silent stage preview
          </Button>
        </div>
        <Callout label="Current preview footprint" theme="primary">
          {{ scriptLineCount }} lines will be collapsed into one guided preview request for the main stage runtime.
        </Callout>
      </div>
    </Section>

    <Section
      title="Teaching Overlay Draft"
      icon="i-solar:sidebar-code-bold-duotone"
      :class="[
        'rounded-xl',
        'bg-white/80 dark:bg-black/75',
        'backdrop-blur-lg',
      ]"
      size="sm"
      :expand="true"
    >
      <div :class="['flex flex-col gap-3']">
        <FieldInput
          v-model="teachingDraftSummary"
          label="Overlay summary"
          description="A compact teaching summary shown alongside the highlight choreography."
        />
        <FieldInput
          v-model="teachingDraftAccent"
          label="Overlay accent"
          description="Any CSS color string works here, for example #f59e0b."
        />
        <FieldCheckbox
          v-model="teachingOverlayAutoOpen"
          label="Auto-open overlay on request"
          description="The desktop runtime uses this to decide whether the teaching overlay should pop immediately."
        />

        <div :class="['grid gap-3 md:grid-cols-2']">
          <FieldInput
            v-model="teachingDraftHighlight.label"
            label="Highlight label"
            description="A short phrase shown near the highlighted area."
          />
          <FieldRange
            v-model="teachingDraftCursor.durationMs"
            label="Cursor animation duration"
            :min="400"
            :max="5000"
            :step="50"
          />
        </div>

        <div :class="['grid gap-3 md:grid-cols-2']">
          <FieldRange v-model="teachingDraftHighlight.x" label="Highlight X" :min="0" :max="100" :step="1" />
          <FieldRange v-model="teachingDraftHighlight.y" label="Highlight Y" :min="0" :max="100" :step="1" />
          <FieldRange v-model="teachingDraftHighlight.width" label="Highlight width" :min="5" :max="100" :step="1" />
          <FieldRange v-model="teachingDraftHighlight.height" label="Highlight height" :min="5" :max="100" :step="1" />
        </div>

        <div :class="['grid gap-3 md:grid-cols-2']">
          <FieldRange v-model="teachingDraftCursor.startX" label="Cursor start X" :min="0" :max="100" :step="1" />
          <FieldRange v-model="teachingDraftCursor.startY" label="Cursor start Y" :min="0" :max="100" :step="1" />
          <FieldRange v-model="teachingDraftCursor.endX" label="Cursor end X" :min="0" :max="100" :step="1" />
          <FieldRange v-model="teachingDraftCursor.endY" label="Cursor end Y" :min="0" :max="100" :step="1" />
        </div>

        <div :class="['flex flex-wrap gap-2']">
          <Button variant="secondary" @click="handleRefreshOverlay">
            Refresh teaching overlay
          </Button>
        </div>

        <Callout label="Overlay choreography" theme="orange">
          {{ overlaySummary }}
        </Callout>
      </div>
    </Section>

    <Section
      title="Teaching Recording"
      icon="i-solar:videocamera-record-bold-duotone"
      :class="[
        'rounded-xl',
        'bg-white/80 dark:bg-black/75',
        'backdrop-blur-lg',
      ]"
      size="sm"
      :expand="true"
    >
      <div :class="['flex flex-col gap-3']">
        <FieldInput
          v-model="teachingRecordingFileStem"
          label="Recording file stem"
          description="Used as the exported filename prefix for teaching demo captures."
        />
        <FieldRange
          v-model="teachingRecordingDurationMs"
          label="Recording duration"
          :min="5000"
          :max="180000"
          :step="1000"
        />
        <FieldCheckbox
          v-model="teachingRecordingIncludeOverlay"
          label="Keep teaching overlay visible"
          description="The current implementation records the selected screen and keeps the overlay choreography on top."
        />
        <div :class="['flex flex-wrap gap-2']">
          <Button variant="secondary" @click="handleStartRecording">
            Start recording
          </Button>
          <Button variant="ghost" @click="handleStopRecording">
            Stop recording
          </Button>
        </div>
        <Callout label="Recording status" :theme="recordingStatus.state === 'error' ? 'orange' : 'primary'">
          {{ recordingStatus.message || recordingStatus.fileName || recordingStatus.state }}
        </Callout>
      </div>
    </Section>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  titleKey: settings.pages.scene.title
  subtitleKey: settings.title
  descriptionKey: settings.pages.scene.description
  icon: i-solar:armchair-2-bold-duotone
  settingsEntry: true
  order: 3
  stageTransition:
    name: slide
    pageSpecificAvailable: true
</route>
