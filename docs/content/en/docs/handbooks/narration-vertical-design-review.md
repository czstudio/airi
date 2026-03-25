# Narration Vertical (9:16) Design Review

> Douyin-style portrait-mode AIRI webpage narration interface.
> Based on `apps/stage-web/src/pages/narration.vue` (current demo snapshot).

---

## 1. Target User Journey (Portrait Mode)

```text
[用户打开页面]
     │
     ▼
┌─────────────────────────────┐
│  状态栏: "待机" / "就绪"      │  ← 顶栏，小字，极简
└─────────────────────────────┘
     │
     ▼
┌─────────────────────────────┐
│                             │
│     9:16 网页预览区           │  ← 占据主要视觉空间 (≈ 60–65% 高度)
│     (iframe 或示例内容)       │
│                             │
│  ┌───────────────────────┐  │
│  │  AIRI 悬浮气泡          │  │  ← 右下角 / 右下 · 固定悬浮
│  │  可折叠的讲解头          │  │
│  └───────────────────────┘  │
│                             │
└─────────────────────────────┘
     │
     ▼
┌─────────────────────────────┐
│  [ URL 输入条 / 加载按钮 ]    │  ← 底栏 · 收起为单行
└─────────────────────────────┘
     │
     ▼ (点击"开始讲解"后)
┌─────────────────────────────┐
│  讲解字幕卡 → 从底部滑入       │  ← 覆盖在预览区下半部分
│  (AIRI 讲解稿 + 进度指示)     │
└─────────────────────────────┘
     │
     ▼ (讲解结束)
┌─────────────────────────────┐
│  字幕卡收起 · 显示完成状态     │  ← 气泡变为 happy 表情
└─────────────────────────────┘
```text

---

## 2. Recommended Screen Anatomy (9:16)

```text
┌────────────────────────┐  ← safe-area-top (status bar)
│  [≡] AIRI 网页讲解  [⟳] │  ← 顶栏 44px · 标题 + 刷新 · 菜单
├────────────────────────┤
│                        │
│   ┌──┐                │
│   │  │  iframe /       │  ← 主预览区 (flex-1)
│   │  │  示例内容         │
│                        │
│                   ┌────┐│
│                   │AIRI││  ← 固定右下角 · 宽≈36% · 高≈50%
│                   │    ││    可折叠头: 捏合收起 / 点击展开
│                   └────┘│
│                        │
├────────────────────────┤
│  🔗 https://... [加载]  │  ← 底栏 52px · 折叠时仅 URL chip
└────────────────────────┘

[抽屉层 · 下滑呼出]
┌────────────────────────┐
│  ───── 拖动条 ─────     │  ← 抽屉把柄
│  讲解正文 / 手动修正     │  ← 内容区 max-h = 45vh
└────────────────────────┘
```text

### 竖屏布局关键差异 vs 当前横屏版

| 区域 | 横屏 (当前) | 竖屏 (目标) |
|---|---|---|
| 布局 | `grid lg:cols-[1.25fr_0.9fr]` | 单列 `flex-col` |
| AIRI 尺寸 | `14rem×19rem / 18rem×24rem` | 固定 `min-w-[9rem] h-[12rem]` 气泡 |
| AIRI 位置 | `fixed bottom-right` (可拖动) | `fixed bottom-right` (可拖动 + 可折叠) |
| 控制区 | 顶栏大卡片含所有输入项 | 底栏单行 + 下滑抽屉 |
| 预览区 | 左侧 55% | 上半屏 ≈ 60–65% |
| 字幕卡 | 中间固定面板 | 底部滑入 overlay |

---

## 3. Always-Visible vs Collapsed Elements

### 始终可见
- **顶栏**: 页面标题（短），状态标签 (`就绪` / `讲解中`)
- **AIRI 气泡**: 模型渲染区 + 可折叠头（捏合手势）
- **预览区**: iframe / 示例内容

### 折叠至抽屉 / 卡片
- URL 输入框 → 底栏 chip，点击展开
- "加载页面" / "开始讲解" 按钮 → 底栏悬浮 FAB 或合并入 URL chip 栏
- 正文提取修正 textarea → 下滑抽屉
- 当前讲解正文（提取结果）→ 下滑抽屉（与手动修正同居一抽）
- AIRI 讲解稿（实时字幕）→ 底部滑入 overlay 字幕卡

### 折叠策略
- **输入相关**（URL、手动粘贴）→ 统一收至底部单行 + 下拉抽屉
- **内容展示**（提取正文、讲解稿）→ 讲解时以 overlay 字幕卡呈现；空闲时收至抽屉
- **状态信息**（来源标签、进度）→ 仅在顶栏状态标签或字幕卡内呈现

---

## 4. AIRI Placement Options & Recommendation

### 选项 A: 右下角悬浮气泡（推荐）
```text
位置: fixed, right: 12px, bottom: 底栏上方 12px
尺寸: min-w 9rem (≈屏幕宽 36%), height 12rem (按比例略小于宽度)
```text
- **优点**: 与 Douyin/TikTok 悬浮评论气泡体验一致；不遮挡主内容；拖动仅影响气泡本身
- **缺点**: 小屏幕可能挤压预览区
- **交互**: 点击气泡头折叠/展开；拖动头部移动位置；展开时底部出现快捷控制（暂停/静音）

### 选项 B: 底部固定条
```text
位置: fixed, bottom: 底栏上方, left: 12px, right: 12px
尺寸: h: 6rem, 全宽
```text
- **优点**: 触控目标大；始终有语音反馈感
- **缺点**: 严重遮挡预览区；竖屏下浪费宝贵高度

### 选项 C: 右边缘半覆盖
```text
位置: fixed, right: 0, top: 顶栏下方, bottom: 底栏上方
尺寸: w: 40%, 高度撑满
```text
- **优点**: 可显示更多模型细节
- **缺点**: 遮挡预览区过多；不符合 Douyin"气泡感"

### 推荐: 选项 A（右下角气泡）
实现方式: 复用当前 `stageFloatingRef` + `floatingStageStyle` 定位逻辑，增加:
- 捏合(pinch)或点击头部分折叠/展开气泡内容
- 折叠时仅显示模型 (h 压缩至 6rem，头部栏隐藏)
- 展开时恢复至 12rem，并显示迷你控制 (暂停/静音图标)

---

## 5. Transcript / Caption Treatment

### 当前状态
- 讲解稿在右侧面板静态展示，无高亮，无时间线
- 代码位置: `narration.vue:651–656` 的 `{{ contentForNarration.text }}` 和 `664–666` 的 `{{ assistantTranscript }}`

### 竖屏推荐: 底部滑入字幕卡

```text
┌─────────────────────────────┐
│  AIRI 正在讲解《标题》…    ⏸  │  ← 可点击暂停
│─────────────────────────────│
│  已提取 2/5 段落              │  ← 进度指示 (基于段落数)
│─────────────────────────────│
│  "人工智能是计算机科学的     │
│   一个重要分支，目标是让     │  ← 当前讲解句，卡片字体
│   机器执行通常需要人类       │     > 18sp，确保可读
│   智能的任务。"              │
│─────────────────────────────│
│  ████████░░░░░░░░░  40%     │  ← 进度条
└─────────────────────────────┘
```text

**关键规格**:
- 字幕卡高度: `max-h = 40dvh`，半透明背景 `bg-neutral-900/80 backdrop-blur`
- 字体: `text-lg / leading-relaxed`，确保 9:16 远距离可读
- 背景: 渐变遮罩 `bg-gradient-to-t from-neutral-950/95 to-transparent`
- 关闭手势: 下滑隐藏或点击收起按钮
- 高亮: 流式输出时最新字符以亮色（`text-white`）渲染，前序文字变暗（`text-neutral-400`），营造"正在说"感

### 与当前实现的关系
- `assistantTranscript` (实时流式文本) → 直接驱动字幕卡内容
- `narrationState` 控制字幕卡显示/隐藏
- 进度条: 基于 `contentForNarration.text` 总段落数 vs 当前 `assistantTranscript` 字符数估算

---

## 6. Control Density for Douyin-like Interaction

### 竖屏下的控件精简原则
Douyin 的核心交互范式是**极简单手操作**。当前 demo 有 4 个按钮 + 1 个输入框 + 2 个状态区，过于复杂。

### 推荐分层

#### Layer 0: 极简底栏（始终可见）
```text
[🌐 URL.chip ]──────────────────────────────[▶ 开始讲解]
```text
- URL 显示为可点击 chip（点开展开输入抽屉）
- "开始讲解" 为主 CTA（emerald 色），讲解中变为 "暂停"

#### Layer 1: 下拉抽屉（下滑呼出）
```text
├── 拖动条
├── URL 输入框 + "加载页面" 按钮
├── "用示例内容" 按钮
├── 手动正文粘贴 textarea
└── 提取来源标签
```text

#### Layer 2: AIRI 气泡迷你控制（展开时可见）
```text
[ AIRI 头栏: "AIRI 悬浮讲解" ][复位]
[      模型渲染区             ]
[  ⏸ 暂停  🔇 静音  ⛶ 复位  ]  ← 仅图标，hover/tap 显示
```text

#### Layer 3: 字幕卡控制（讲解中）
```text
[⏸ 暂停]  [🔇 静音]  [✕ 收起]   ← 字幕卡顶部右对齐图标
```text

### 当前控件对应处理

| 当前控件 (narration.vue) | 竖屏去向 |
|---|---|
| `urlInput` + `loadPage` button | 底栏 chip + 抽屉内输入框 |
| `useSampleArticle` button | 抽屉内，与加载合并或独立小按钮 |
| `startNarration` button | 底栏 CTA |
| `manualText` textarea | 抽屉内 |
| `iframe` + preview header | 主预览区 |
| `extractedPage` display | 抽屉内（空闲时）/ 字幕卡（讲解中）|
| `assistantTranscript` | 字幕卡（讲解中）|
| `stateLabel` badge | 顶栏 |
| `sourceLabel` | 抽屉内标签 |
| `extractionRunning` indicator | 顶栏临时 toast |
| `resetStagePosition` | AIRI 气泡控制 |

---

## 7. Visual Tone Suggestions

### 整体调性
深色沉浸式（`bg-neutral-950` base），配合微光渐变和玻璃态。
参考: Douyin/TikTok 短视频界面的深邃感 + Apple Vision Pro 透明层。

### 关键变量值（基于当前 demo）

| 元素 | 当前值 | 竖屏建议 |
|---|---|---|
| 背景 | `bg-neutral-950` + `gradient-to-br` | 维持深色；可加微粒子/柔光层 |
| 卡片背景 | `bg-neutral-900/80 backdrop-blur` | `bg-neutral-900/70` → 稍透明，减少遮挡 |
| 边框 | `border-1 neutral-800` | 细线或无边框；依赖背景对比 |
| AIRI 气泡 | `bg-neutral-950/35 backdrop-blur-sm` | `bg-neutral-900/50 backdrop-blur-md` 更沉稳 |
| CTA 按钮 | `bg-emerald-600` | 维持；竖屏下可加微动效 |
| 字幕卡 | 无专属样式 | 新增半透明深色玻璃态 |
| 顶栏 | `bg-neutral-900/80` | 更细: `h-12 bg-neutral-950/60` |

### 动效建议
- 字幕卡滑入: `translateY(100%) → 0`, `duration-300`, `ease-out`
- AIRI 气泡折叠: `height` 过渡，`duration-250`，配合轻微 scale
- 流式文字: 逐字高亮，无闪烁
- 状态切换: 微 crossfade，不做重排动画

---

## 8. Top 5 Pitfalls to Avoid

### 1. 把横屏布局直接缩放
**陷阱**: 将当前 grid 双栏布局直接放入 9:16 容器，等比压缩。
**后果**: 所有元素挤成一团，AIRI 巨大无比，输入框无法触控。
**对策**: 完全重新排列为单列流，控件按重要性重新分层。

### 2. AIRI 气泡尺寸不按屏幕比缩放
**陷阱**: 气泡宽度写死 `w-[14rem]`，竖屏下仍用此值。
**后果**: 气泡占屏幕宽度过大（竖屏 1rem ≈ 宽 1/9），遮挡主内容。
**对策**: 气泡宽度改为 `min(9rem, 36vw)`，高度对应调整。

### 3. 所有面板同时展开
**陷阱**: 抽屉 + 字幕卡 + 控制面板同时可见。
**后果**: 屏幕碎片化，用户迷失。
**对策**: 严格互斥：字幕卡 ↔ 抽屉 至多显示一个；AIRI 气泡控制常驻但低调。

### 4. 字幕卡遮挡 AIRI 气泡
**陷阱**: 字幕卡从底部滑入，完全盖住 AIRI 气泡。
**后果**: AIRI 表情不可见，讲解失去"人物陪伴感"。
**对策**: 字幕卡最大高度 `max-h = 40dvh`，保证 AIRI 气泡始终可见（至少顶部 30% 露出）。

### 5. 忽略触控热区大小
**陷阱**: 保留当前桌面端 32px 左右的小按钮。
**后果**: 竖屏触控目标难以点击。
**对策**: 所有可触控按钮 `min-h-44 min-w-44`（iOS HIG 标准 44pt），间距 ≥ 8px。

---

## 9. Prioritized Implementation Checklist

### P0 — 核心竖屏体验（上线最低要求）

- [ ] **响应式布局切换**: 媒体查询 `< 768px` 时，从 `grid lg:cols-[...]` 切换为单列 `flex-col`
- [ ] **AIRI 气泡尺寸重算**: 竖屏下 `w = min(9rem, 36vw)`，`h = 12rem`；横屏保持现状
- [ ] **底栏 URL chip**: 将 URL 输入 + 加载按钮收至底栏单行，折叠时仅显示 chip
- [ ] **下滑抽屉**: 实现正文提取 / 手动修正的抽屉化（可复用现有 `bottom-sheet` 组件或手写）
- [ ] **字幕卡**: 新建组件，讲解时从底部滑入，显示 `assistantTranscript` 流式文本

### P1 — 交互优化

- [ ] **AIRI 气泡折叠**: 捏合或点击头部折叠/展开；折叠时 `h ≈ 5rem` 仅显示模型
- [ ] **字幕卡进度条**: 基于 `contentForNarration.text` 段落数和 `assistantTranscript` 长度比值估算
- [ ] **顶栏精简**: 标题缩短为 "AIRI 网页讲解"；状态标签常驻；去除冗余描述文字
- [ ] **触控热区**: 所有按钮设置 `min-h-11 min-w-11`（对应 tailwind `min-h-11 min-w-11`）

### P2 — 细节打磨

- [ ] **字幕卡拉丝高亮**: 最新字符 `text-white`，前序 `text-neutral-400`，配合 `transition-colors duration-150`
- [ ] **AIRI 迷你控制**: 展开气泡底部显示 ⏸ 🔇 复位 图标行（仅图标，`opacity-0 group-hover:opacity-100`）
- [ ] **extractionRunning 提示**: 改为顶栏临时 toast 而非右下角 fixed 标签
- [ ] **流式输出体感**: 字幕卡文字使用 `font-mono text-lg` 减少重排抖动
- [ ] **竖屏引导**: 首次竖屏访问时显示轻量提示 "横向滑动可查看更多"，3s 后自动消失

### P3 — 进阶特性（可选）

- [ ] **手势支持**: 字幕卡支持上滑展开更多历史 /下滑收起
- [ ] **双语气切换**: 竖屏下 AIRI 支持轻声/标准声音模式切换（图标按钮）
- [ ] **进度戳**: 字幕卡支持点击跳回上一段落（基于标点断句估算）

---

## 10. Technical Reference: Key Code Locations

| 关注点 | 文件 | 行号 |
|---|---|---|
| 整体布局 | `apps/stage-web/src/pages/narration.vue` | 560–710 |
| 布局网格 | `narration.vue` | 613 (`grid ~ lg:cols-[1.25fr_0.9fr]`) |
| AIRI 气泡容器 | `narration.vue` | 672–705 |
| AIRI 气泡定位 | `narration.vue` | 335–338 (`floatingStageStyle`) |
| AIRI 尺寸 | `narration.vue` | 674 (`h-[19rem] w-[14rem] md:h-[24rem] md:w-[18rem]`) |
| 状态机 | `narration.vue` | 32 (`NarrationState`) |
| 讲解文字流 | `narration.vue` | 533–536 (`onAssistantMessage`) |
| 讲解结束 | `narration.vue` | 538–545 (`onAssistantResponseEnd`) |
| `webpageNarrationIntent` | `narration.vue` | 353–381 |
| 字幕内容 | `narration.vue` | 51 (`assistantTranscript`) |
| 提取正文 | `narration.vue` | 45–49 (`extractedPage`) |
| 拖动状态 | `narration.vue` | 60–64 (`dragState`) |
| 气泡拖动逻辑 | `narration.vue` | 310–333 (`startDraggingStage`) |
| WidgetStage 组件 | `packages/stage-ui/src/components/scenes/index.ts` | 导出 |
| webpage-narration 适配器 | `packages/stage-ui-live2d/src/adapters/webpage-narration` | README + mapper |
| `mapNarrationPlanToLive2DIntent` | `packages/stage-ui-live2d/src/adapters/webpage-narration/mapper.ts` | 核心函数 |

---

*Doc version: 2026-03-24 · 基于 narration.vue commit `f2e08ec`*
