import type { MaybeRefOrGetter } from 'vue'

import { useModelStore } from '@proj-airi/stage-ui-three'
import { useLive2d } from '@proj-airi/stage-ui/stores/live2d'
import { useSettingsSceneDirector } from '@proj-airi/stage-ui/stores/settings'
import { storeToRefs } from 'pinia'
import { computed, onUnmounted, shallowRef, toValue, watch } from 'vue'

interface UseStagePetDirectManipulationOptions {
  disabled?: MaybeRefOrGetter<boolean>
  renderer: MaybeRefOrGetter<'disabled' | 'live2d' | 'vrm' | undefined>
  stageElement: MaybeRefOrGetter<HTMLElement | undefined>
  viewportHeight: MaybeRefOrGetter<number>
  viewportWidth: MaybeRefOrGetter<number>
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function useStagePetDirectManipulation(options: UseStagePetDirectManipulationOptions) {
  const live2dStore = useLive2d()
  const sceneDirectorStore = useSettingsSceneDirector()
  const modelStore = useModelStore()

  const { position, scale: live2dScale } = storeToRefs(live2dStore)
  const { modelOffset, modelSize, cameraDistance } = storeToRefs(modelStore)
  const { petDirectManipulationEnabled, petWheelScaleEnabled } = storeToRefs(sceneDirectorStore)

  const interactionArmed = shallowRef(false)
  const dragging = shallowRef(false)
  const pointerId = shallowRef<number | null>(null)
  const lastPoint = shallowRef<{ x: number, y: number } | null>(null)

  function canManipulate() {
    return petDirectManipulationEnabled.value && !toValue(options.disabled)
  }

  function applyDrag(deltaX: number, deltaY: number) {
    const renderer = toValue(options.renderer)
    const width = Math.max(1, toValue(options.viewportWidth))
    const height = Math.max(1, toValue(options.viewportHeight))

    if (renderer === 'live2d') {
      position.value = {
        x: clamp(position.value.x + (deltaX / width) * 100, -3000, 3000),
        y: clamp(position.value.y + (deltaY / height) * 100, -3000, 3000),
      }
      return
    }

    if (renderer === 'vrm') {
      const widthUnit = Math.max(modelSize.value.x || 1, 1)
      const heightUnit = Math.max(modelSize.value.y || 1, 1)
      modelOffset.value = {
        ...modelOffset.value,
        x: modelOffset.value.x + (deltaX / width) * widthUnit * 2.4,
        y: modelOffset.value.y - (deltaY / height) * heightUnit * 2.4,
      }
    }
  }

  function applyWheel(deltaY: number) {
    if (!petWheelScaleEnabled.value)
      return

    const renderer = toValue(options.renderer)

    if (renderer === 'live2d') {
      live2dScale.value = clamp(live2dScale.value - deltaY * 0.0015, 0.1, 3)
      return
    }

    if (renderer === 'vrm') {
      const baseDistance = Math.max(cameraDistance.value || modelSize.value.z || 1, 0.4)
      const nextDistance = cameraDistance.value + (deltaY / 300) * baseDistance * 0.2
      cameraDistance.value = clamp(nextDistance, Math.max(modelSize.value.z || 0.4, 0.4), Math.max((modelSize.value.z || 1) * 20, 4))
    }
  }

  function resetPointerState() {
    dragging.value = false
    pointerId.value = null
    lastPoint.value = null
  }

  function handlePointerDown(event: PointerEvent) {
    if (!interactionArmed.value || !canManipulate())
      return

    if (event.button !== 0)
      return

    dragging.value = true
    pointerId.value = event.pointerId
    lastPoint.value = { x: event.clientX, y: event.clientY }
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragging.value || pointerId.value !== event.pointerId || !lastPoint.value)
      return

    const deltaX = event.clientX - lastPoint.value.x
    const deltaY = event.clientY - lastPoint.value.y
    lastPoint.value = { x: event.clientX, y: event.clientY }
    applyDrag(deltaX, deltaY)
  }

  function handlePointerUp(event: PointerEvent) {
    if (pointerId.value !== event.pointerId)
      return

    resetPointerState()
  }

  function handleWheel(event: WheelEvent) {
    if (!interactionArmed.value || !canManipulate())
      return

    event.preventDefault()
    applyWheel(event.deltaY)
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.altKey)
      interactionArmed.value = true
  }

  function handleKeyUp(event: KeyboardEvent) {
    if (!event.altKey) {
      interactionArmed.value = false
      resetPointerState()
    }
  }

  function handleWindowBlur() {
    interactionArmed.value = false
    resetPointerState()
  }

  function attach(target: HTMLElement) {
    target.addEventListener('pointerdown', handlePointerDown)
    target.addEventListener('pointermove', handlePointerMove)
    target.addEventListener('pointerup', handlePointerUp)
    target.addEventListener('pointercancel', handlePointerUp)
    target.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      target.removeEventListener('pointerdown', handlePointerDown)
      target.removeEventListener('pointermove', handlePointerMove)
      target.removeEventListener('pointerup', handlePointerUp)
      target.removeEventListener('pointercancel', handlePointerUp)
      target.removeEventListener('wheel', handleWheel)
    }
  }

  let cleanupTarget: (() => void) | undefined

  watch(
    () => toValue(options.stageElement),
    (target) => {
      cleanupTarget?.()
      cleanupTarget = undefined

      if (!target)
        return

      cleanupTarget = attach(target)
    },
    { immediate: true },
  )

  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('blur', handleWindowBlur)

  onUnmounted(() => {
    cleanupTarget?.()
    window.removeEventListener('keydown', handleKeyDown)
    window.removeEventListener('keyup', handleKeyUp)
    window.removeEventListener('blur', handleWindowBlur)
  })

  return {
    dragging: computed(() => dragging.value),
    interactionArmed: computed(() => interactionArmed.value),
  }
}
