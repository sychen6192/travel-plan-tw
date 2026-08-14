# 安裝指南

給還不熟終端機的朋友，照著做就好。裝完你就能在 Claude Code 說「幫我排台南三天兩夜」。

## 需要準備

- **Claude Code**：Anthropic 的 AI 終端機工具，[官方安裝說明](https://code.claude.com/docs)。
- **Node.js**：組裝與檢核腳本要用（版本 18 以上即可）。到 [nodejs.org](https://nodejs.org/) 下載 LTS 版一路下一步。裝好後打開終端機輸入 `node --version`，有跳出版本號就成功。

## 最快的裝法（推薦）：plugin 兩行指令

打開 Claude Code，輸入這兩行（第二行會跳出安裝確認，選好範圍按下去就好；若提示 `Run /reload-plugins to activate.` 就照做）：

```
/plugin marketplace add sychen6192/travel-plan-tw
/plugin install travel-plan-tw@travel-plan-tw
```

之後有更新，跑 `/plugin marketplace update` 就會拉到最新版。不想用 plugin、或要裝到 Codex 等其他環境，才需要走下面的手動裝法。

## 手動裝法（Mac / Linux）

```bash
# 1. 下載這個專案
git clone https://github.com/sychen6192/travel-plan-tw.git

# 2. 把 skill 連進 Claude Code 的 skills 資料夾
mkdir -p ~/.claude/skills
ln -s "$(pwd)/travel-plan-tw/travel-plan-tw" ~/.claude/skills/travel-plan-tw
```

## 手動裝法（Windows）

用「以系統管理員身分執行」打開 PowerShell：

```powershell
git clone https://github.com/sychen6192/travel-plan-tw.git
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills" | Out-Null
New-Item -ItemType SymbolicLink `
  -Path "$env:USERPROFILE\.claude\skills\travel-plan-tw" `
  -Target "$PWD\travel-plan-tw\travel-plan-tw"
```

沒辦法建符號連結的話，直接把 `travel-plan-tw` 整個資料夾複製到 `C:\Users\你的名字\.claude\skills\` 底下也行（之後更新要重複製一次）。

## 裝完說哪句話

打開 Claude Code，輸入：

> 幫我排台南三天兩夜

它會先聯網查資料、在對話裡給你逐日計畫，跟你確認後才產出 HTML 檔。產出的檔案用瀏覽器打開、傳到手機都可以；想改行程就把檔案丟回去說要改哪裡。

## 裝到其他 Agent（例如 Codex）

這個 skill 的核心是指令（`SKILL.md`）加純 JS 腳本，沒有綁定特定平台。只要你的 Agent 支援 skills 資料夾（例如 OpenAI Codex 的 `~/.codex/skills`），用同樣的方式建連結即可；Agent 只需要有聯網搜尋和執行 `node` 指令的能力。

## 常見問題

- **說了觸發詞沒反應？** 確認 `~/.claude/skills/travel-plan-tw/SKILL.md` 這個路徑存在（連結有沒有建對），再重開 Claude Code。
- **build 或 validate 報 `node: command not found`？** Node.js 沒裝好或沒進 PATH，重裝 LTS 版再開新的終端機視窗。
- **產出的頁面地圖是空的？** 地圖圖磚要連線才會載入，文字行程離線照樣可讀；連上網重新整理就有。
