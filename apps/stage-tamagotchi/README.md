# AIRI Desktop Pet (Stage Tamagotchi)

Desktop AIRI focuses on an always-on-screen virtual companion experience:
- movable desktop pet
- Chinese emotional TTS powered by Doubao / Volcengine-compatible speech backends
- direct long-form TTS composer
- immersive stage mode that hides surrounding chrome
- teaching / overlay / recording foundations for future tutorial demos

## Use this app when
- you want AIRI floating on the desktop instead of inside a browser tab
- you want Chinese TTS with mouth movement and stage expressions
- you want a simpler launcher flow for macOS or Windows

## Do not use this app when
- you only want the browser-hosted narration demo (`apps/stage-web`)
- you need a production installer without building from source yet

## First-time setup
1. Copy `apps/stage-tamagotchi/.env.example` to `apps/stage-tamagotchi/.env.local`.
2. Fill in your chat / vision API and Doubao / Volcengine TTS credentials.
3. Start the desktop pet with one of the launcher scripts in `scripts/desktop-launchers/`.

For a complete beginner-friendly walkthrough, read:
- `docs/desktop-pet-quickstart.zh-CN.md`

## Launchers
- macOS: `scripts/desktop-launchers/mac/启动AIRI桌宠.command`
- Windows: `scripts/desktop-launchers/windows/启动AIRI桌宠.bat`

## Core workflows
- `开始 TTS`: long-form Chinese narration with adjustable speaking rate
- `沉浸模式`: hide the controls/status chrome and leave only AIRI on stage
- `开始讲课`: desktop webpage explanation pipeline (work in progress)

## Development commands
- `pnpm -F @proj-airi/stage-tamagotchi dev`
- `pnpm -F @proj-airi/stage-tamagotchi typecheck`
