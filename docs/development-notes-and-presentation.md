# TenderGo Taiwan 專案開發筆記與完整簡報腳本

> 文件目的：提供非工程背景利害關係人、開發協作者、簡報製作者快速理解本專案。  
> 本文件不修改 `README.md`，僅整理目前程式碼實際狀態、開發流程、風險與後續規劃。  
> 最後更新日期：2026-06-29

---

## 1. 專案一句話摘要

TenderGo Taiwan（標案通）是一個「手機優先」的政府標案查詢 Web App MVP，前端以 React 呈現標案搜尋、篩選、收藏與詳情；後端以 Cloudflare Workers 定時爬取政府電子採購網資料，寫入 Cloudflare D1，再提供 API 給前端查詢。

---

## 2. 專案現況總覽

### 2.1 目前已存在的主要能力

| 類別 | 已實作內容 | 對應位置 |
|---|---|---|
| 前端 App | 手機版標案搜尋、收藏、詳情頁、探索頁、設定頁 | `src/App.tsx`, `src/components/*` |
| 前端資料來源 | 優先呼叫 Worker API；可透過環境變數開啟 mock fallback | `src/App.tsx` |
| 本地儲存 | 收藏標案、自訂篩選條件、通知開關、安裝提示狀態 | `src/App.tsx` |
| 後端 API | health、tenders list、tender detail、admin crawl trigger、crawl status | `worker/src/routes/*`, `worker/src/index.ts` |
| 爬蟲流程 | 建立政府採購網查詢 URL、抓 HTML、解析表格、寫入 D1 | `worker/src/crawler/*`, `worker/src/services/crawlAndStore.ts` |
| DB Schema | D1 tenders table 與索引 migration | `worker/migrations/*.sql` |
| 排程 | Cloudflare Workers cron 每日多次執行 | `worker/wrangler.toml` |

### 2.2 目前專案不是什麼

- 目前不是完整會員系統：登入與個人資訊畫面是 UI 雛形，尚未串接後端驗證。
- 目前不是正式通知系統：通知清單為前端本地狀態，尚未串 LINE、Email、Web Push。
- 目前不是完整 AI 分析產品：套件中有 `@google/genai`，但目前程式未看到完整 AI 摘要流程。
- 目前不是多資料源平台：主要資料源為政府電子採購網查詢頁，mock 僅作 UI 備援。

---

## 3. 技術架構

### 3.1 整體架構圖（文字版）

```text
使用者手機瀏覽器
  │
  ▼
React + Vite 前端
  │  GET /api/tenders
  ▼
Cloudflare Worker API
  │
  ├─ GET /api/health
  ├─ GET /api/tenders
  ├─ GET /api/tenders/:tenderId
  ├─ GET /api/admin/run-crawl?token=...
  └─ GET /api/admin/crawl-status?token=...
  │
  ▼
Cloudflare D1 SQLite 資料庫
  ▲
  │ 寫入 tenders
  │
Worker Scheduled Cron
  │
  ▼
政府電子採購網 HTML 查詢頁
```

### 3.2 前端技術

| 項目 | 實際使用 |
|---|---|
| Framework | React 19 |
| Build Tool | Vite 6 |
| Language | TypeScript |
| CSS | Tailwind CSS 4 + 一般 className |
| Icon | lucide-react |
| Animation | motion |
| 前端啟動 | `npm run dev` |
| 前端檢查 | `npm run lint`（實際執行 `tsc --noEmit`） |

### 3.3 Worker 技術

| 項目 | 實際使用 |
|---|---|
| Runtime | Cloudflare Workers |
| Router | Hono |
| DB | Cloudflare D1 |
| Validation | zod |
| HTML Parser | linkedom |
| Worker 啟動 | `cd worker && npm run dev` |
| Worker 型別檢查 | `cd worker && npm run check` |
| Worker 部署 | `cd worker && npm run deploy` |

---

## 4. 目錄結構開發筆記

```text
.
├── src/                         # 前端 React App
│   ├── App.tsx                   # 前端核心狀態、資料取得、篩選、頁面切換
│   ├── main.tsx                  # React 掛載入口
│   ├── index.css                 # 全域樣式
│   ├── types/tender.ts           # 前端 Tender 型別
│   ├── data/mockTenders.ts       # mock 標案資料
│   └── components/               # UI 元件
│       ├── SearchHeader.tsx
│       ├── TenderCard.tsx
│       ├── TenderDetail.tsx
│       ├── FilterOverlay.tsx
│       ├── CustomConditionOverlay.tsx
│       └── BottomNav.tsx
├── worker/                       # Cloudflare Worker 後端
│   ├── src/index.ts              # Hono app、admin API、scheduled handler
│   ├── src/routes/               # 一般 API routes
│   ├── src/services/             # crawlAndStore 主流程
│   ├── src/crawler/              # URL 建立、HTML 抓取、表格解析
│   ├── src/db/                   # D1 存取
│   ├── src/utils/                # 日期、hash、logger helper
│   ├── migrations/               # D1 migration SQL
│   └── wrangler.toml             # Worker、D1、Cron 設定
├── public/                       # PWA icon 與 manifest
├── package.json                  # 前端 scripts 與依賴
└── docs/                         # 本次新增開發筆記與簡報文件
```

---

## 5. 前端運作流程

### 5.1 App 初始化

1. `src/main.tsx` 掛載 React App。
2. `src/App.tsx` 建立主要 state：
   - `tenders`：目前標案清單。
   - `activeTab`：底部導覽目前頁籤。
   - `searchQuery`：搜尋框文字。
   - `advancedFilters`：進階篩選條件。
   - `savedConditions`：使用者自訂篩選標籤。
   - `trackingIds`：收藏標案 ID。
   - `dataSource`：目前資料是 API 或 mock。
3. App 啟動時會呼叫 API：
   - 先查今日台北日期：`/api/tenders?date=YYYY-MM-DD&page=1&pageSize=100`
   - 如果今日沒有資料，再查不指定日期的 `/api/tenders?page=1&pageSize=100`
   - 如果 API 失敗，且 `VITE_ENABLE_MOCK_FALLBACK=true`，才改用 mock。

### 5.2 前端篩選邏輯

目前篩選在前端記憶體完成，資料來自 `tenders` state：

- 搜尋框：比對標案名稱。
- 進階篩選：
  - 標案名稱關鍵字。
  - 招標機關。
  - 標案案號。
  - 最低預算。
  - 最高預算。
- 快速標籤：目前固定有「今日標案」。
- 自訂篩選標籤：使用者可自行建立並設為預設。

### 5.3 前端本地儲存項目

| localStorage key | 用途 |
|---|---|
| `tender_tracking_ids` | 收藏標案案號 |
| `saved_conditions` | 自訂篩選條件 |
| `saved_default_button_name` | 預設篩選標籤 |
| `notification_enabled` | 通知開關 |
| `notification_list` | 通知內容 |
| `install_prompt_state` | 手機加入主畫面提示狀態 |

---

## 6. 後端 Worker 運作流程

### 6.1 API Routes

| Method | Path | 用途 | 驗證 |
|---|---|---|---|
| GET | `/api/health` | 確認 Worker 存活，回傳台北時間 | 無 |
| GET | `/api/tenders` | 查詢標案列表，支援 date/page/pageSize/agency/keyword | 無 |
| GET | `/api/tenders/:tenderId` | 查詢單筆標案 | 無 |
| GET | `/api/admin/run-crawl?token=...` | 手動觸發爬蟲 | `ADMIN_RUN_TOKEN` |
| GET | `/api/admin/crawl-status?token=...` | 查最新抓取日期、筆數與樣本 | `ADMIN_RUN_TOKEN` |

### 6.2 爬蟲與入庫流程

1. Worker cron 或 admin API 觸發 `crawlAndStore(env)`。
2. 以台北時間取得今日日期。
3. 使用 `buildSearchUrl()` 產生政府電子採購網查詢 URL。
4. 使用 `fetchTenderHtml()` 抓 HTML，帶：
   - `user-agent: TenderGoBot/1.0`
   - `accept-language: zh-TW,zh;q=0.9`
5. 使用 `parseTenderTable()` 解析 table rows。
6. 每列轉成 `ParsedTender`。
7. 使用 `insertTenders()` 寫入 D1。
8. 回傳 inserted / ignored / failed 統計。

### 6.3 D1 資料表重點欄位

| 欄位 | 說明 |
|---|---|
| `tender_id` | 標案案號 |
| `title` | 標案名稱 |
| `agency` | 招標機關 |
| `serial_no` | 項次 |
| `bidding_method` | 招標方式 |
| `amount_text` | 原始金額文字 |
| `amount_value` | 數字化金額 |
| `tender_type` | 採購性質或類型 |
| `start_date` | 公告日期 |
| `end_date` | 截止投標日期 |
| `award_status` | 決標狀態 |
| `award_amount_value` | 決標金額數字 |
| `winning_vendor` | 得標廠商 |
| `source_url` | 來源 URL |
| `source_hash` | 來源列 hash |
| `fetched_date` | 系統抓取日期 |
| `created_at` | 建立時間 |

---

## 7. 實際開發與部署順序（給非工程背景使用者）

### 7.1 第一次在本機或 Codespaces 開前端

```bash
cd /workspace/TenderGo-Taiwan
npm install
npm run dev
```

開啟瀏覽器預覽 Vite 顯示的網址。若 API 還沒部署，畫面可能沒有資料；若需要 mock，請建立 `.env` 並設定：

```bash
VITE_ENABLE_MOCK_FALLBACK=true
```

如前端 API 不在同網域，另需設定：

```bash
VITE_API_BASE_URL=https://<你的-worker-name>.workers.dev
```

### 7.2 第一次設定 Cloudflare Worker 與 D1

操作平台：Cloudflare + 終端機。

1. 先建立或登入 Cloudflare 帳號。
2. 在終端機進入 worker：

```bash
cd /workspace/TenderGo-Taiwan/worker
npm install
```

3. 登入 Cloudflare Wrangler：

```bash
npx wrangler login --browser=false --callback-host 0.0.0.0 --callback-port 8976
npx wrangler whoami
```

4. 若尚未有 D1 database ID，建立資料庫：

```bash
npx wrangler d1 create tendergo-db
```

5. 將 Cloudflare 回傳的 `database_id` 填入 `worker/wrangler.toml`。
6. 套用 migration：

```bash
npx wrangler d1 migrations apply tendergo-db --remote
```

7. 設定正式 admin token：

```bash
npx wrangler secret put ADMIN_RUN_TOKEN
```

8. 部署 Worker：

```bash
npm run deploy
```

9. 驗證 API：

```bash
curl "https://<你的-worker-name>.workers.dev/api/health"
curl "https://<你的-worker-name>.workers.dev/api/admin/run-crawl?token=<你的ADMIN_RUN_TOKEN>"
curl "https://<你的-worker-name>.workers.dev/api/tenders?page=1&pageSize=5"
```

---

## 8. 已知風險與需確認事項

### 8.1 已知風險

| 風險 | 影響 | 建議處理 |
|---|---|---|
| 政府採購網 HTML 結構改版 | parser 可能抓不到資料 | 保留 parser 單元測試樣本 HTML，改版時只修 `parseTenderTable.ts` |
| admin token 放在 query string | URL logs 可能留下 token | 後續改用 `Authorization: Bearer` header |
| CORS 目前允許 `*` | 任何網域可呼叫公開 API | 正式 production 可改為限定前端網域 |
| 前端登入 UI 尚未實作驗證 | 使用者可能誤以為可登入 | 上線前需標示「開發中」或接真正 auth |
| cron 每日多次爬取 | 可能增加對來源站請求 | 確認頻率符合需求與來源網站使用規範 |
| migration 歷史含欄位重複風險 | 新 DB 從 0001 到 0002 可能遇到 duplicate column，需實測 | 需確認 D1 migration 實際套用結果 |

### 8.2 需確認事項

- 需確認正式 Cloudflare Pages 網域與 Worker API 網域是否同網域。
- 需確認是否要保留 `database_id` 在 repo 中，或改用部署文件引導使用者自行填入。
- 需確認政府電子採購網查詢頁的使用條款與可接受爬取頻率。
- 需確認「今日標案」是否應使用 `fetched_date`、`start_date`，或兩者皆可。
- 需確認正式會員系統要使用 Cloudflare Access、Supabase Auth、Firebase Auth，或自建 auth。

---

## 9. 後續開發建議 Roadmap

### Phase 1：穩定資料管線

- 補 parser fixtures 與測試。
- 後台 admin API 改用 Authorization header。
- crawl log 寫入 D1 或 Workers Analytics。
- 確認 migration 可從空 DB 一次成功套用。

### Phase 2：提升前端查詢能力

- 將篩選條件逐步移到 API query，避免前端只篩目前載入的 100 筆。
- 加入分頁或無限滾動。
- 詳情頁改呼叫 `/api/tenders/:tenderId` 取得更完整資料。

### Phase 3：帳號與通知

- 實作登入。
- 收藏條件同步到後端。
- 推播或 LINE 通知。

### Phase 4：AI 標案助理

- 標案摘要。
- 依公司條件評估適合度。
- 產生投標準備 checklist。

---

# 10. 完整簡報大綱與逐頁 Copilot 提示詞

> 使用方式：在 PowerPoint Copilot 或 Microsoft 365 Copilot 中，逐頁貼上「Copilot 提示詞」。  
> 建議簡報風格：深藍 `#003366`、白底、橘色重點，手機 App 截圖感、商務簡潔、非工程背景也能看懂。

---

## Slide 1｜封面

### 頁面內容
- 標題：標案通 TenderGo Taiwan
- 副標：政府標案查詢手機 Web App MVP 開發筆記
- 日期：2026-06-29
- 角色定位：給工程顧問公司與商務開發使用的標案追蹤工具

### Copilot 提示詞
```text
請建立一頁商務科技風封面投影片。主標題為「標案通 TenderGo Taiwan」，副標題為「政府標案查詢手機 Web App MVP 開發筆記」。使用深藍色 #003366 作為主色，白色背景，加入手機 App 與政府採購資料流的抽象圖示。版面要簡潔、專業，適合對非工程背景主管簡報。
```

---

## Slide 2｜專案一句話

### 頁面內容
- TenderGo 是手機優先的政府標案查詢工具。
- 前端提供搜尋、篩選、收藏、詳情。
- 後端自動爬取政府電子採購網並存入 D1。
- 目標是讓商務開發更快找到可投標商機。

### Copilot 提示詞
```text
請建立一頁「專案一句話」投影片。用一個大句子呈現：TenderGo 是手機優先的政府標案查詢工具，整合搜尋、篩選、收藏與自動資料更新，協助商務開發快速找到可投標商機。下方用 4 個 icon 卡片呈現：搜尋、篩選、收藏、自動更新。風格維持深藍與白色。
```

---

## Slide 3｜使用者痛點

### 頁面內容
- 政府標案資料多，但手機閱讀體驗差。
- 商務開發需要每天重複查詢。
- 重要標案容易漏看。
- 標案資料不易依條件快速篩選。

### Copilot 提示詞
```text
請建立一頁「使用者痛點」投影片。左側用插圖呈現使用者拿手機查標案很辛苦，右側列出四個痛點：手機閱讀體驗差、每天重複查詢、重要標案容易漏看、條件篩選不直覺。每個痛點搭配簡單 icon，文字要短，適合主管快速閱讀。
```

---

## Slide 4｜產品解法

### 頁面內容
- 把標案資料轉成手機卡片。
- 支援關鍵字、機關、案號、金額區間篩選。
- 可收藏追蹤標案。
- 後端定時更新資料。

### Copilot 提示詞
```text
請建立一頁「產品解法」投影片。使用左右對比版面：左邊是傳統政府採購網表格資料，右邊是 TenderGo 手機卡片式介面。重點列出：手機卡片化、進階篩選、收藏追蹤、後端定時更新。視覺要像產品提案簡報。
```

---

## Slide 5｜目前 MVP 功能

### 頁面內容
- 搜尋頁：標案清單、快速搜尋。
- 進階篩選：標案名稱、機關、案號、預算。
- 自訂篩選標籤：可建立、設預設、編輯。
- 收藏追蹤：localStorage 保存。
- 詳情頁：顯示基本資訊並連到官方網站。
- 探索與設定頁：目前為功能入口雛形。

### Copilot 提示詞
```text
請建立一頁「目前 MVP 功能」投影片。用 2x3 功能卡片排版，每張卡片包含標題、簡短說明與 icon。功能包含：搜尋頁、進階篩選、自訂篩選標籤、收藏追蹤、標案詳情、探索與設定。卡片風格要像 SaaS 產品功能總覽。
```

---

## Slide 6｜系統架構總覽

### 頁面內容
```text
使用者手機 → React/Vite 前端 → Cloudflare Worker API → Cloudflare D1
                                              ↑
                                   Scheduled Cron + Crawler
                                              ↑
                                      政府電子採購網
```

### Copilot 提示詞
```text
請建立一頁「系統架構總覽」投影片。用流程圖呈現：使用者手機瀏覽器 → React/Vite 前端 → Cloudflare Worker API → Cloudflare D1 資料庫；另一路從 Cloudflare Scheduled Cron 觸發 Crawler 去抓政府電子採購網，再寫入 D1。請用箭頭清楚表示資料流，避免太工程化，讓非工程背景也看得懂。
```

---

## Slide 7｜前端架構

### 頁面內容
- `src/App.tsx`：核心狀態、API fetch、篩選、頁籤。
- `src/components`：畫面元件。
- `src/types/tender.ts`：前端資料格式。
- `src/data/mockTenders.ts`：API 失敗時可選擇啟用 mock。

### Copilot 提示詞
```text
請建立一頁「前端架構」投影片。以資料夾樹狀圖方式呈現 src/App.tsx、src/components、src/types/tender.ts、src/data/mockTenders.ts 的角色。右側放一張手機 App wireframe，標示搜尋列、標案卡片、底部導覽。文字使用繁體中文，重點清楚。
```

---

## Slide 8｜後端架構

### 頁面內容
- `worker/src/index.ts`：Hono app、API routes、cron handler。
- `routes`：health 與 tenders API。
- `crawler`：建 URL、抓 HTML、解析 table。
- `services/crawlAndStore.ts`：爬取與入庫主流程。
- `db/tenderRepo.ts`：D1 寫入。

### Copilot 提示詞
```text
請建立一頁「後端架構」投影片。使用模組方塊圖呈現 Cloudflare Worker 內部：index.ts、routes、crawler、services、db。用簡短箭頭表示從排程觸發到抓 HTML、解析、寫入 D1、提供 API 的流程。配色使用深藍、淺灰與橘色重點。
```

---

## Slide 9｜資料流程

### 頁面內容
1. Cron 或 admin API 觸發爬蟲。
2. 建立政府採購網查詢 URL。
3. 抓取 HTML。
4. 解析表格列。
5. 寫入 D1。
6. 前端呼叫 `/api/tenders` 顯示。

### Copilot 提示詞
```text
請建立一頁「資料流程」投影片。用 6 步驟水平流程圖呈現：觸發爬蟲、建立查詢 URL、抓取 HTML、解析表格、寫入 D1、前端顯示。每一步加一個簡單圖示。請避免程式碼細節，讓業務與 PM 也能理解。
```

---

## Slide 10｜API 設計

### 頁面內容
| API | 用途 |
|---|---|
| `GET /api/health` | 健康檢查 |
| `GET /api/tenders` | 查標案列表 |
| `GET /api/tenders/:tenderId` | 查單筆標案 |
| `GET /api/admin/run-crawl` | 手動觸發爬蟲 |
| `GET /api/admin/crawl-status` | 查最近爬取狀態 |

### Copilot 提示詞
```text
請建立一頁「API 設計」投影片。使用表格呈現 5 個 API：/api/health、/api/tenders、/api/tenders/:tenderId、/api/admin/run-crawl、/api/admin/crawl-status。表格欄位包含 API、用途、是否需要 token。admin API 請用橘色標示需要 token。
```

---

## Slide 11｜資料庫設計

### 頁面內容
- 主要資料表：`tenders`
- 核心欄位：案號、名稱、機關、金額、公告日、截止日、決標狀態、來源 URL、抓取日期。
- 去重策略：目前 migration 最終索引為 `tender_id + title`。
- 用途：支援列表查詢、詳情查詢、未來統計與通知。

### Copilot 提示詞
```text
請建立一頁「資料庫設計」投影片。用資料表卡片呈現 tenders table，列出核心欄位：tender_id、title、agency、amount_value、start_date、end_date、award_status、source_url、fetched_date。旁邊用小圖示說明：去重、查詢、統計、通知。請加註「去重策略需持續確認是否符合業務需求」。
```

---

## Slide 12｜部署與環境

### 頁面內容
- 前端：Vite，可部署到 Cloudflare Pages。
- 後端：Cloudflare Workers。
- DB：Cloudflare D1。
- 必填設定：`VITE_API_BASE_URL`、`VITE_ENABLE_MOCK_FALLBACK`、`ADMIN_RUN_TOKEN`、D1 `database_id`。
- 驗證指令：health、run-crawl、tenders。

### Copilot 提示詞
```text
請建立一頁「部署與環境」投影片。用三層架構卡片呈現：Cloudflare Pages 前端、Cloudflare Workers API、Cloudflare D1 資料庫。右側列出必填設定：VITE_API_BASE_URL、VITE_ENABLE_MOCK_FALLBACK、ADMIN_RUN_TOKEN、database_id。請用 checklist 視覺呈現。
```

---

## Slide 13｜開發與測試方式

### 頁面內容
- 前端安裝：`npm install`
- 前端啟動：`npm run dev`
- 前端檢查：`npm run lint`
- Worker 安裝：`cd worker && npm install`
- Worker 檢查：`npm run check`
- Worker 部署：`npm run deploy`

### Copilot 提示詞
```text
請建立一頁「開發與測試方式」投影片。用終端機樣式區塊呈現常用指令：npm install、npm run dev、npm run lint、cd worker && npm install、npm run check、npm run deploy。旁邊用簡短中文說明每個指令用途。視覺要像工程交接文件，但保持易讀。
```

---

## Slide 14｜已知風險

### 頁面內容
- 政府採購網 HTML 改版會影響 parser。
- Admin token 放 query string 有外洩風險。
- CORS 目前允許 `*`。
- 登入 UI 尚未串接真正 auth。
- migration 需確認空 DB 一次套用是否完全成功。

### Copilot 提示詞
```text
請建立一頁「已知風險」投影片。使用風險矩陣或警示卡片呈現 5 個風險：HTML 改版、admin token 在 query string、CORS 允許所有網域、登入尚未串 auth、migration 需確認。每個風險加上簡短建議處理方式。語氣務實，不要恐嚇。
```

---

## Slide 15｜後續 Roadmap

### 頁面內容
- Phase 1：穩定資料管線。
- Phase 2：API 篩選、分頁、詳情資料完善。
- Phase 3：帳號、收藏同步、通知。
- Phase 4：AI 標案摘要與適合度分析。

### Copilot 提示詞
```text
請建立一頁「後續 Roadmap」投影片。使用四階段時間軸：Phase 1 穩定資料管線、Phase 2 前端查詢能力、Phase 3 帳號與通知、Phase 4 AI 標案助理。每個階段用 2 到 3 個短 bullet。整體感覺要像產品開發路線圖。
```

---

## Slide 16｜決策與需確認事項

### 頁面內容
- 是否確認 Cloudflare 為正式部署平台？
- 是否將 Worker 與 Pages 放同網域？
- 是否保留目前 cron 頻率？
- 是否需要正式會員登入？
- 是否需要 AI 摘要作為下一階段核心功能？

### Copilot 提示詞
```text
請建立一頁「決策與需確認事項」投影片。用「待決策清單」形式呈現 5 個問題：Cloudflare 是否為正式平台、Worker 與 Pages 是否同網域、cron 頻率是否保留、是否需要正式會員登入、AI 摘要是否為下一階段核心。每個問題旁邊留一個空白決策欄位，方便會議中填寫。
```

---

## Slide 17｜結論

### 頁面內容
- TenderGo 已具備 MVP 產品雛形。
- 前端與 Worker 後端已有清楚分工。
- 下一步重點不是重構，而是穩定資料、補測試、補正式部署設定。
- 適合進入小範圍試用與資料品質驗證。

### Copilot 提示詞
```text
請建立一頁「結論」投影片。用三個大重點呈現：MVP 已成形、前後端分工清楚、下一步是穩定資料與小範圍試用。底部加一句收斂語：「先穩定資料管線，再擴充會員、通知與 AI。」風格要有收尾感，適合簡報最後一頁。
```

---

# 11. 本次文件修改說明

## 修改原因

使用者要求將整個專案整理成詳細開發筆記，且不要修改 `README.md`，並需要完整簡報與逐頁 Copilot 提示詞。

## 修改檔案

- 新增：`docs/development-notes-and-presentation.md`

## 可能風險

- 本文件依據目前 repo 程式碼整理，若後續程式改動，需同步更新本文件。
- 部署步驟中的 Cloudflare 操作仍需使用者持有實際帳號、權限與 token。
- 政府採購網行為與 HTML 結構屬外部系統，需持續驗證。

## 如何回滾

```bash
git revert <本次 commit hash>
```

或只移除文件：

```bash
rm docs/development-notes-and-presentation.md
git add docs/development-notes-and-presentation.md
git commit -m "Remove development notes and presentation document"
```
