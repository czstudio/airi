#!/bin/zsh
cd "$(dirname "$0")/../../.." || exit 1
pnpm -F @proj-airi/stage-tamagotchi dev
