# TenderGo Worker（Codespaces 專用、零基礎版）

> 這份文件只寫「必須做」的步驟。  
> 按順序做，不要跳步，就能完成最小可執行部署。

---

## A. 先講清楚要準備哪兩種 Token

本專案不使用 `npx wrangler login`，改用 Cloudflare API Token，避免 Codespaces 的瀏覽器授權回呼失敗。

兩種 Token 用途不同，不可混用：

1. `CLOUDFLARE_API_TOKEN`：讓 Wrangler 部署 Worker、操作 D1；在 Cloudflare Dashboard 建立。
2. `ADMIN_RUN_TOKEN`：部署後呼叫 `/api/admin/run-crawl` 的管理密碼；由你自己產生，再存成 Worker secret。

---

## B. 必填設定（先填再跑指令）

請先打開 `worker/wrangler.toml`，確認以下欄位：

1. `name`：你的 Worker 名稱（可沿用 `tendergo-worker`）
2. `database_name`：資料庫名稱（預設 `tendergo-db`）
3. `database_id`：**必須是你 Cloudflare D1 的真實 ID**，不能是 `CHANGE_ME_DATABASE_ID`
4. `ADMIN_RUN_TOKEN` 不要寫進 `wrangler.toml`；正式環境要在下方 Step 7 使用 Cloudflare secret 設定

> 如果你目前「只有 DB，還沒有 Worker」，沒關係。第一次 `wrangler deploy` 會自動建立 Worker。

---

## C. 唯一正確順序（照抄即可）

以下全部在 Codespaces 終端機執行：

### Step 1) 進入 worker 目錄

```bash
cd /workspace/TenderGo-Taiwan/worker
```

### Step 2) 安裝套件

```bash
npm install
```

### Step 3) 在 Cloudflare Dashboard 建立 API Token

1. 瀏覽器開啟 [Cloudflare Dashboard](https://dash.cloudflare.com/)，登入管理這個 Worker/D1 的帳號。
2. 點右上角個人圖示 → **My Profile** → **API Tokens** → **Create Token** → **Create Custom Token**。
3. Token name 填 `TenderGo Wrangler`。
4. Permissions 依序加入：
   - `Account` / `Workers Scripts` / `Edit`
   - `Account` / `D1` / `Edit`
   - `Account` / `Account Settings` / `Read`
   - `User` / `User Details` / `Read`
5. Account Resources 選 `Include` / `Specific account`，再選擇實際放置 TenderGo 的 Cloudflare 帳號。
6. Client IP Address Filtering 和 TTL 若沒有公司資安要求就保持空白；若有要求，請依公司規範設定（需確認）。
7. 按 **Continue to summary**，確認後按 **Create Token**。
8. 立刻複製畫面顯示的 Token；Cloudflare 關閉頁面後不會再顯示完整值。

### Step 4) 把 Cloudflare API Token 放入目前終端機

回到 Codespaces 終端機，執行：

```bash
read -rsp "請貼上 CLOUDFLARE_API_TOKEN：" CLOUDFLARE_API_TOKEN; echo
export CLOUDFLARE_API_TOKEN
```

輸入時畫面不會顯示字元，貼完直接按 Enter。這只對目前終端機有效；關閉終端機後要重新執行。

驗證 Token：

```bash
npx wrangler whoami
```

- 有顯示你的 Cloudflare 使用者資訊 = 成功
- 顯示權限不足 = 回 Cloudflare Dashboard 檢查 Step 3 的四項權限與 Account Resources
- 顯示沒有 Token = 確認變數存在：`test -n "$CLOUDFLARE_API_TOKEN" && echo "Token 已載入"`
- 驗證失敗就不要往下做

> 不要把 Cloudflare API Token 寫入 `wrangler.toml`、README、Git commit 或聊天訊息。

### Step 5) 檢查你填的 `database_id`

```bash
cat wrangler.toml
```

確認 `database_id` 不是 `CHANGE_ME_DATABASE_ID`。

### Step 6) 套用 D1 migration（遠端正式 DB）

```bash
npx wrangler d1 migrations apply tendergo-db --remote
```

> 這行成功，代表資料表已建立在 Cloudflare D1。

### Step 7) 設定正式 secret `ADMIN_RUN_TOKEN`

先在終端機產生一組隨機 token：

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

1. 複製終端機顯示的完整 64 字元字串，暫時貼到你自己的密碼管理工具。
2. 執行以下指令：

```bash
npx wrangler secret put ADMIN_RUN_TOKEN
```

3. 看到輸入提示後，貼上剛才的 64 字元字串並按 Enter。
4. 這個值不會顯示在 `wrangler.toml`，也不能從 Cloudflare 讀回；遺失時請重新設定一組。

### Step 8) 部署 Worker（若不存在會自動建立）

```bash
npm run deploy
```

部署成功後，終端機會顯示類似：

```text
https://tendergo-worker.<你的-workers.dev 子網域>.workers.dev
```

請複製終端機實際顯示的完整網址；不要直接照抄上面的示意網址。

### Step 9) 驗證正式 API

```bash
curl "<Step 8 顯示的完整網址>/api/health"
```

看到包含 `"ok":true` 的 JSON 才繼續下一步。如果不知道網址，也可以到 **Cloudflare Dashboard → Workers & Pages → tendergo-worker → Settings → Domains & Routes** 查看 `workers.dev` 網址。

### Step 10) 手動觸發一次爬蟲

先在同一個終端機執行下面兩行。第一行輸入 Step 7 保存的 token 時，畫面不會顯示字元，貼完直接按 Enter：

```bash
read -rsp "請貼上 ADMIN_RUN_TOKEN：" ADMIN_RUN_TOKEN; echo
curl --get "<Step 8 顯示的完整網址>/api/admin/run-crawl" \
  --data-urlencode "token=$ADMIN_RUN_TOKEN" \
  --data-urlencode "announcementType=tender"
```

上面會先抓「招標」。確認成功後，把最後一個參數改成
`announcementType=award` 再執行一次，即可抓「決標」。兩類資料刻意分開
執行，避免單次 Worker 超過 Cloudflare CPU 時間限制（錯誤 1102）。若省略
`announcementType`，為了相容舊指令且避免單次負載過高，預設只抓招標。

> `--data-urlencode` 會安全處理 token 內的特殊字元；不要把尖括號 `< >` 留在實際指令中。

成功時會回傳 `"ok":true`，並包含：

- `stats.inserted`：本次新增筆數
- `stats.ignored`：資料庫已有、因此略過的筆數
- `stats.failed`：寫入失敗筆數
- `diagnostics`：每頁的 HTTP 狀態、回應長度與解析筆數

常見結果：

- 回傳 `401` / `Invalid token`：你輸入的值和 Cloudflare secret 不一致。重新執行 Step 7、Step 8，再試 Step 10。
- 回傳 `"ok":true` 但 `inserted: 0`：不一定是失敗，可能資料已存在；接著執行 Step 11 與下方狀態查詢。
- 回傳 `Fetch failed`：來源採購網拒絕或逾時。請保存完整 JSON/錯誤內容供除錯，此項需確認實際 HTTP 狀態。

### Step 11) 查詢是否有資料

```bash
curl --get "<Step 8 顯示的完整網址>/api/tenders" \
  --data-urlencode "page=1" \
  --data-urlencode "pageSize=5"
```

再確認最近一次成功寫入的日期、筆數與三筆樣本：

```bash
curl --get "<Step 8 顯示的完整網址>/api/admin/crawl-status" \
  --data-urlencode "token=$ADMIN_RUN_TOKEN"
```

看到 `"hasData":true` 且 `"latestCount"` 大於 `0`，才代表爬蟲已成功寫入 D1。完成後清除終端機中的 token 變數：

```bash
unset ADMIN_RUN_TOKEN CLOUDFLARE_API_TOKEN
```

---

## D. 如果你還沒有 D1 database_id（才做這段）

只有在「你沒有 D1 ID」時才執行：

```bash
npx wrangler d1 create tendergo-db
```

執行後把回傳的 `database_id` 貼回 `wrangler.toml`，再回到 Step 6。

---

## E. 嚴格防呆（最常出錯 5 件事）

1. **還沒 `whoami` 成功就 deploy** → 會報登入相關錯誤
2. `database_id` 還是 placeholder → migration/deploy 失敗
3. 在 repo 根目錄跑 deploy（不是 `worker/`）→ 用錯設定
4. `worker name` 和你測試網址不一致 → health URL 打錯
5. 忘了設定 secret 就打 admin API → 401

---

## F. 一次貼上版（已完成 Step 3 且已有 database_id）

先準備 Cloudflare Dashboard 建立的 API Token，再貼上以下指令。過程中會分別要求輸入 `CLOUDFLARE_API_TOKEN` 與 `ADMIN_RUN_TOKEN`：

```bash
cd /workspace/TenderGo-Taiwan/worker
npm install
read -rsp "請貼上 CLOUDFLARE_API_TOKEN：" CLOUDFLARE_API_TOKEN; echo
export CLOUDFLARE_API_TOKEN
npx wrangler whoami
cat wrangler.toml
npx wrangler d1 migrations apply tendergo-db --remote
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npx wrangler secret put ADMIN_RUN_TOKEN
npm run deploy
```

部署後的 API 呼叫請依 Step 9～11 操作，避免把 token 明文留在 shell history。

---

## G. 版本一致性（本專案）

- Worker 專案 deploy 指令：`wrangler deploy`（由 `npm run deploy` 呼叫）
- Worker 專案 dev 指令：`wrangler dev`
- `worker/package.json` 宣告 wrangler `^4.15.2`，目前 `package-lock.json` 實際鎖定 `4.90.1`

---

## 快速指令總表（可直接複製）

> 僅適用於已依 Step 3 建立 Cloudflare API Token、且 `wrangler.toml` 已填入真實 `database_id` 的情況。

```bash
cd /workspace/TenderGo-Taiwan/worker
npm install
read -rsp "請貼上 CLOUDFLARE_API_TOKEN：" CLOUDFLARE_API_TOKEN; echo
export CLOUDFLARE_API_TOKEN
npx wrangler whoami
npx wrangler d1 migrations apply tendergo-db --remote
npx wrangler secret put ADMIN_RUN_TOKEN
npm run deploy
```

接著依 Step 9～11 使用部署輸出的真實網址驗證、觸發爬蟲及查詢 D1。

## H. 如何確認「有抓到結構化資料」

完成 deploy 後，請依序執行：

```bash
read -rp "請貼上部署後的完整 Worker 網址（不要加結尾 /）：" WORKER_URL
read -rsp "請貼上 ADMIN_RUN_TOKEN：" ADMIN_RUN_TOKEN; echo

# 1) 分別觸發招標與決標爬蟲
curl --get "$WORKER_URL/api/admin/run-crawl" \
  --data-urlencode "token=$ADMIN_RUN_TOKEN" \
  --data-urlencode "announcementType=tender"
curl --get "$WORKER_URL/api/admin/run-crawl" \
  --data-urlencode "token=$ADMIN_RUN_TOKEN" \
  --data-urlencode "announcementType=award"

# 2) 查最近一次抓取狀態（含筆數 + 範例欄位）
curl --get "$WORKER_URL/api/admin/crawl-status" \
  --data-urlencode "token=$ADMIN_RUN_TOKEN"
```

`crawl-status` 會回傳：
- `hasData`: 是否已有資料
- `latestFetchedDate`: 最近抓取日期
- `latestCount`: 當天筆數
- `sampleRows`: 3 筆結構化資料樣本（`tender_id`, `title`, `agency`, `amount_value`, `start_date`, `end_date`）

若 `hasData=true` 且 `latestCount>0`，代表後端已成功抓到並寫入結構化資料。


## I. 目前會抓到哪些欄位？（對應 DB 制式欄位）

爬蟲解析後，會寫入 `tenders` 這些欄位：
- `announcement_type`（`tender` 招標公告／`award` 決標公告）
- `tender_id`
- `title`
- `agency`
- `serial_no`
- `bidding_method`
- `amount_text`
- `amount_value`
- `tender_type`
- `start_date`
- `end_date`
- `award_status`
- `award_amount_text`
- `award_amount_value`
- `winning_vendor`
- `source_url`
- `source_hash`
- `fetched_date`

> `id` 是 DB 自動產生；`created_at` 由 worker 寫入 **Asia/Taipei** 時間。

### 這個需要先設定嗎？
**需要。** 你一定要先套用 migration，DB 才會有這些制式欄位。

```bash
cd /workspace/TenderGo-Taiwan/worker
npx wrangler d1 migrations apply tendergo-db --remote
```

### 怎麼確認 DB 欄位真的存在？
```bash
npx wrangler d1 execute tendergo-db --remote --command "PRAGMA table_info(tenders);"
```

看到上面欄位名稱就代表 schema 已建立完成，這時候才可以正常使用 `run-crawl` / `crawl-status`。

## J. 爬蟲現在怎麼跑？（實際程式行為）

### 1) 觸發方式
- **排程自動跑**：由 `wrangler.toml` 的兩組 cron 錯開觸發；招標與決標各每天 2 次。
- **手動觸發**：呼叫 `/api/admin/run-crawl?token=...&announcementType=tender` 或把類型改為 `award`。

### 2) 抓取流程
1. 使用 `CRAWL_TIMEZONE` 計算抓取日期；預設為 **Asia/Taipei（台北時區）**。
2. 使用 `CRAWL_DAYS_WINDOW` 組搜尋區間；目前預設抓「今天往前推 7 天」的日期區間，包含今天。
3. 用瀏覽器相容 header 抓 HTML，遇到暫時性錯誤最多重試 5 次。
4. 每次執行只查詢一類：招標結果表格 `#tpam` 或決標結果表格 `#atm`。
5. 每解析完一頁就立即寫入 D1（`INSERT OR IGNORE`，重複資料會忽略）；即使後續頁失敗，已完成頁面也不會遺失。

### 3) 分頁方式
- 招標公告採用 `d-49738-p`，決標公告採用 `d-16396-p`，兩者各自從第 1 頁開始逐頁抓取。
- 第一頁送出 `firstSearch=true`，後續頁送出 `firstSearch=false`。
- 抓到空頁或來源站重複回傳已抓過的頁面時停止，避免漏掉不足 100 筆的有效頁面或無限翻頁。

### 4) 是否已抓到「所有當日公告」
- 目前策略是依 `CRAWL_DAYS_WINDOW` 抓日期區間；預設 `7` 天，且結束日為今天。
- 若來源網站分頁規則不變，理論上可覆蓋該日期區間內的分頁資料。
- **需確認**：來源站是否有額外隱藏條件/反爬驗證導致漏頁。

### 5) 防爬機制的實務處理
- 本專案目前有基本請求 header（`user-agent`、`accept-language`），並在分頁查詢間加入隨機短延遲。
- 建議採用**合法且低風險**做法：
  - 降低抓取頻率、加上隨機延遲。
  - 明確重試與退避（429/5xx）。
  - 實作分頁與增量抓取，減少單次壓力。
  - 遵守網站服務條款與 robots 規範。
- 不建議也不提供繞過驗證/封鎖的手法。


### 6) 去重規則
- DB 以 `tender_id + title + announcement_type + source_hash` 識別一個公告版本。
- 同一公告內容未改變時，`INSERT OR IGNORE` 會略過；內容改變時會保留新的 `source_hash` 版本。
- 招標與決標公告使用不同 `announcement_type`，因此相同案號與標題不會互相覆蓋。

### 7) 查不同刊登日期與公告類型

以下指令要在已完成本文件 Step 1～9、且手上已有實際 Worker 網址後執行：

```bash
read -rp "請貼上部署後的完整 Worker 網址（不要加結尾 /）：" WORKER_URL

# 查 2026-07-01 到 2026-07-20 的招標公告
curl --get "$WORKER_URL/api/tenders" \
  --data-urlencode "announcementType=tender" \
  --data-urlencode "publishedFrom=2026-07-01" \
  --data-urlencode "publishedTo=2026-07-20" \
  --data-urlencode "page=1" \
  --data-urlencode "pageSize=20"

# 查同一日期區間的決標公告
curl --get "$WORKER_URL/api/tenders" \
  --data-urlencode "announcementType=award" \
  --data-urlencode "publishedFrom=2026-07-01" \
  --data-urlencode "publishedTo=2026-07-20" \
  --data-urlencode "page=1" \
  --data-urlencode "pageSize=20"
```

`publishedFrom`、`publishedTo` 是採購網公告日期；既有 `date=YYYY-MM-DD` 仍代表系統抓取日期，兩者不可混用。
