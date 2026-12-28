# 安裝指南

照你平常用 Claude 的方式，挑一種就好。裝完直接跟 Claude 說「幫我排台南三天兩夜」。

- [Claude 網頁版、桌面版](#claude-網頁版桌面版)：上傳一個檔案，不用碰終端機
- [Claude Code](#claude-code)：兩行指令
- [其他 AI 工具](#其他-ai-工具)

## Claude 網頁版、桌面版

1. 到[下載頁](https://github.com/sychen6192/travel-plan-tw/releases/latest)抓 `travel-plan-tw.zip`，不要解壓縮。
2. 打開 [claude.ai 的 Skills 設定](https://claude.ai/customize/skills/yours)，按新增，選「上傳 skill」，把剛剛的檔案丟進去。
3. 確認「程式碼執行與檔案建立」有打開，這個 skill 要靠它產生網頁。

做好的 HTML 會出現在對話裡，下載下來就能用。

這個環境預設連不到 Wikimedia，所以頁面不會有照片，其他功能都一樣。想要照片，看下面的[常見問題](#常見問題)。

## Claude Code

要先有 Node.js 18 以上。在終端機輸入 `node --version`，看得到版本號就可以；沒有的話到 [nodejs.org](https://nodejs.org/) 下載 LTS 版安裝。

打開 Claude Code，輸入這兩行：

```
/plugin marketplace add sychen6192/travel-plan-tw
/plugin install travel-plan-tw@travel-plan-tw
```

看到提示要你跑 `/reload-plugins` 就照做。之後要更新，跑 `/plugin marketplace update travel-plan-tw`。

### 不用 plugin 的裝法

想自己改內容，或想固定在某個版本，把資料夾放進 skills 目錄也可以。

Mac、Linux：

```bash
git clone https://github.com/sychen6192/travel-plan-tw.git
mkdir -p ~/.claude/skills
ln -s "$(pwd)/travel-plan-tw/travel-plan-tw" ~/.claude/skills/travel-plan-tw
```

Windows（PowerShell）：

```powershell
git clone https://github.com/sychen6192/travel-plan-tw.git
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills" | Out-Null
Copy-Item -Recurse travel-plan-tw\travel-plan-tw "$env:USERPROFILE\.claude\skills\"
```

Windows 這種裝法是複製一份，更新時先刪掉舊的資料夾再複製一次。

## 其他 AI 工具

支援 Agent Skills 格式的工具（例如 Codex）都裝得起來，做法見[移植說明](travel-plan-tw/references/porting.md)。

## 常見問題

**說了「幫我排行程」，Claude 沒有用這個 skill。**
重開一次對話。還是沒有的話，在 Claude Code 輸入 `/travel-plan-tw:travel-plan-tw`（自己放資料夾的是 `/travel-plan-tw`），或直接說「用 travel-plan-tw 幫我排」。

**出現 `node: command not found`。**
Node.js 沒裝好。裝完要關掉終端機重開。

**iPhone 打開檔案，地圖不會動、打卡按不了。**
iPhone 從「檔案」或 LINE 點開 HTML 只是預覽，不會執行程式。行程內容、導航連結、示意路線圖都看得到。想要完整功能，把檔案放到網路上用網址打開（網址公開的話，等於公開哪幾天不在家）。

**地圖一直是示意圖。**
沒連上網路，或圖資單位暫時連不上，頁面會留在示意圖。連上後重新整理就好。

**頁面上沒有照片。**
照片是到 Wikimedia Commons 找的，冷門的地方本來就可能沒有。另外，Claude 執行的環境要連得到 `commons.wikimedia.org`：

- 裝在自己電腦上：不用設定。
- Claude Code 雲端版：在環境設定的網路存取裡加上這個網域。雲端的網路位址很多人共用，加了也常被 Wikimedia 擋下。
- Claude 網頁版：團隊與企業方案請管理員在組織設定的 Capabilities 裡加；個人方案的官方說明沒有提到能不能加。

看到「暫時不給查」，就是同一個網路位址查太多次。過幾分鐘再請 Claude 補，或換到自己的電腦上跑。

**想移除。**
Claude Code 輸入 `/plugin uninstall travel-plan-tw@travel-plan-tw`。產生過的行程頁是獨立的檔案，不會受影響。
