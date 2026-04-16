# AIRI 桌宠版小白使用教程（macOS / Windows）

这份教程只解决一件事：让你把 **AIRI 桌宠** 跑起来，并且把 **聊天 / 网页解读 / 中文 TTS / 沉浸模式** 用顺。

## 1. 你将得到什么
- 一个可以悬浮在桌面的 AIRI 虚拟人物
- 支持中文长文本 TTS（推荐豆包 / 火山语音）
- 支持调节 TTS 播放速度
- 支持沉浸式舞台模式：只保留人物本体
- 支持桌面快捷启动

## 2. 你需要准备什么

### 通用
- Node.js 20+
- pnpm
- Git

### API（至少准备 2 类）
1. **聊天 / 解读模型 API**
   - 用于聊天、网页解读、讲解稿生成
2. **TTS API（推荐 Doubao / Volcengine）**
   - 用于中文语音播报

## 3. 第一次配置 API

### 第一步：复制配置模板
把下面这个文件复制一份：
- `apps/stage-tamagotchi/.env.example`

复制后改名为：
- `apps/stage-tamagotchi/.env.local`

> `*.local` 不会被提交到 GitHub，放心填你自己的真实密钥。

### 第二步：填写 2 组配置

#### A. 聊天 / 网页解读 API
```env
VITE_DEFAULT_CHAT_PROVIDER=openai-compatible
VITE_DEFAULT_CHAT_BASE_URL=https://your-openai-compatible-endpoint.example.com/v1/
VITE_DEFAULT_CHAT_MODEL=gpt-5.4
VITE_DEFAULT_CHAT_API_KEY=YOUR_CHAT_API_KEY
VITE_DEFAULT_VISION_MODEL=gpt-5.4
```

如果你用的是 OpenAI 兼容接口，只需要把：
- `VITE_DEFAULT_CHAT_BASE_URL`
- `VITE_DEFAULT_CHAT_API_KEY`
- `VITE_DEFAULT_CHAT_MODEL`
填成你自己的即可。

#### B. 中文 TTS（推荐豆包 / Volcengine）
```env
VITE_VOLCENGINE_APP_ID=YOUR_DOUBAO_APP_ID
VITE_VOLCENGINE_ACCESS_TOKEN=YOUR_DOUBAO_ACCESS_TOKEN
VITE_VOLCENGINE_BASE_URL=https://unspeech.hyp3r.link/v1/
VITE_VOLCENGINE_DEFAULT_MODEL=v1
VITE_VOLCENGINE_DEFAULT_VOICE=zh_female_yuanqinvyou_moon_bigtts
```

你至少要填：
- `VITE_VOLCENGINE_APP_ID`
- `VITE_VOLCENGINE_ACCESS_TOKEN`

## 4. 如何启动（适合小白）

### macOS
直接双击：
- `scripts/desktop-launchers/mac/启动AIRI桌宠.command`

如果你希望放到桌面，复制这个文件到桌面即可。

### Windows
直接双击：
- `scripts/desktop-launchers/windows/启动AIRI桌宠.bat`

如果你希望放到桌面，复制这个文件到桌面即可。

### 开发命令（通用备用）
```bash
pnpm -F @proj-airi/stage-tamagotchi dev
```

## 5. 怎么确认 API 配好了
启动 AIRI 后，先做这两个测试：

### 测试 1：聊天 / 解读是否可用
- 打开聊天窗口
- 发送一句简单文本
- 能正常回复，就说明聊天模型可用

### 测试 2：中文 TTS 是否可用
- 点 `开始 TTS`
- 输入一段中文
- 点击开始
- 能发出中文声音，就说明 TTS 配好了

## 6. 常用功能说明

### `开始 TTS`
适合：
- 长文本朗读
- 教学旁白
- 角色陪伴式播报

你可以设置：
- 文案
- 心情
- 情绪强度
- 播放速度
- 是否静音输出

### `播放速度`
- `1.00x`：默认自然语速
- `0.85x ~ 0.95x`：更沉浸、更柔和
- `1.10x ~ 1.25x`：更干脆、适合讲解

### `沉浸模式`
作用：
- 隐藏控制岛
- 隐藏 WebSocket 状态灯
- 隐藏舞台周围提示
- 只保留 AIRI 人物本体

进入方式：
- 点控制岛里的“眼睛”图标

退出方式：
- 右上角的 `退出沉浸`
- 或按 `Esc`

## 7. 推荐给小白的使用顺序
1. 先配好 `.env.local`
2. 先测聊天是否可用
3. 再测 `开始 TTS`
4. 确认有声音后，再开沉浸模式
5. 最后再试网页讲解、教学录制等进阶功能

## 8. 没声音时先检查什么
按顺序检查：
1. `apps/stage-tamagotchi/.env.local` 是否真的存在
2. `VITE_VOLCENGINE_APP_ID` / `VITE_VOLCENGINE_ACCESS_TOKEN` 是否正确
3. TTS 面板里是否打开了 `静音输出`
4. 是否重启过 AIRI 进程（改 `.env.local` 后必须重启）
5. 控制台或弹窗是否出现更具体的失败原因

## 9. 推荐的桌面使用方式

### 适合 macOS
- 把 `启动AIRI桌宠.command` 拷到桌面
- 登录后双击启动
- 先用 `始终置顶`
- 需要纯陪伴感时打开沉浸模式

### 适合 Windows
- 把 `启动AIRI桌宠.bat` 拷到桌面
- 双击启动
- 如果 PowerShell / CMD 一闪而过，说明依赖没装好，先检查 Node.js / pnpm

## 10. 适合演示 / 教学时的建议
- 讲解时先把播放速度调到 `0.9x ~ 1.0x`
- 打开沉浸模式
- 关闭周边杂项 UI
- 用 `开始 TTS` 先试听一遍再录屏

## 11. 给小白的最短版操作
如果你只想最快跑起来：
1. 复制 `apps/stage-tamagotchi/.env.example` 为 `apps/stage-tamagotchi/.env.local`
2. 填入你的聊天 API 和 Doubao / Volcengine TTS 配置
3. 双击启动脚本
4. 点 `开始 TTS`
5. 输入中文并测试声音

---

如果后续你准备做 GitHub 发布页、打包成 DMG / EXE，建议把这份文档一起放到 Release 说明里，用户就能真正做到开箱即用。
