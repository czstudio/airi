import { describe, expect, it } from 'vitest'

import { buildFallbackScreenTeachingScript, buildScreenTeachingPrompt, normalizeVisionLectureSource } from './screen-teaching-script'

describe('screen teaching script helpers', () => {
  it('normalizes whitespace in vision summaries', () => {
    expect(normalizeVisionLectureSource(' A\n\nB   C ')).toBe('A B C')
  })

  it('builds a prompt that asks for shallow-to-deep chinese lecture copy', () => {
    const prompt = buildScreenTeachingPrompt({
      screenSummary: '一篇关于智能体工程的 OpenAI 文章。',
    })

    expect(prompt).toContain('由浅入深')
    expect(prompt).toContain('中文可爱萝莉风格')
    expect(prompt).toContain('一篇关于智能体工程的 OpenAI 文章。')
  })

  it('builds a fallback script with ACT emotion tags', () => {
    const script = buildFallbackScreenTeachingScript({
      screenSummary: '页面正在讲智能体工程和 Codex 的使用方式。',
    })

    expect(script).toContain('<|ACT:')
    expect(script).toContain('页面正在讲智能体工程和 Codex 的使用方式。')
    expect(script).toContain('抓重点')
  })
})
