export function normalizeVisionLectureSource(input: string) {
  return input
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildScreenTeachingPrompt(input: {
  screenSummary: string
}) {
  return [
    '你是 AIRI，一个中文可爱萝莉风格的桌面讲解员。',
    '请根据屏幕内容摘要，写一段由浅入深的网页讲解稿。',
    '要求：',
    '- 使用简体中文',
    '- 口语化、可爱一点，但不要过度夸张',
    '- 先讲网页在说什么，再讲最值得看的重点',
    '- 输出 3 到 4 段',
    '- 每段都用 ACT 标签开头，情绪只用 curious、happy、question、think',
    '- 不要虚构屏幕上没有出现的内容',
    '',
    '屏幕内容摘要：',
    normalizeVisionLectureSource(input.screenSummary),
  ].join('\n')
}

export function buildFallbackScreenTeachingScript(input: {
  screenSummary: string
}) {
  const summary = normalizeVisionLectureSource(input.screenSummary)

  return [
    `<|ACT:{"emotion":{"name":"curious","intensity":0.82}}|>我们先从这个网页的大意开始看起。现在屏幕上主要在讲：${summary}`,
    '<|ACT:{"emotion":{"name":"happy","intensity":0.78}}|>接下来我帮你抓重点。你可以先留意最醒目的标题、当前正在解释的核心段落，还有页面里反复出现的关键词。',
    '<|ACT:{"emotion":{"name":"question","intensity":0.7}}|>如果你想继续听得更细，我可以再顺着这个页面往下，一段一段帮你拆开讲。',
  ].join('\n\n')
}
