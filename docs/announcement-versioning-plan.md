# 招標／決標分流與歷史查詢架構提案

> 狀態：第一階段已依使用者提供的決標查詢參數實作；目前先沿用既有 `tenders` 表，以最小變更完成公告分流與版本保存。

## 1. 現況判讀

- 爬蟲會依序查詢招標公告與決標公告；決標來源為 `/prkms/tender/common/agent/readTenderAgent`、表格 `#atm`、分頁參數 `d-16396-p`。
- API 已支援用 `fetched_date` 查「哪一天抓到的資料」，但這不是公告的正式刊登日期。
- 目前唯一索引是 `(tender_id, title)`，同案號、同標題的後續決標公告或內容更新會被 `INSERT OR IGNORE` 略過，因此不能可靠保存更新歷程。
- 前端目前先查今天的 `fetched_date`，無資料時才取資料庫最新資料；尚未提供日期選擇器或招標／決標分頁。

## 2. 建議資料模型

不要把「標案」和「公告」視為同一筆資料。建議保留兩層：

### `tenders`：標案主檔

每個採購案一筆，存放跨公告共用資料：

- `id`：系統內部 ID
- `agency_id`、`tender_id`：來源機關與案號
- `title`、`agency`
- `latest_announcement_id`
- `created_at`、`updated_at`

建議業務唯一鍵為 `(agency_id, tender_id)`；若來源沒有穩定的 `agency_id`，替代鍵需先以實際招標與決標頁面樣本驗證，**需確認**，不可只用案號。

### `announcements`：公告與版本

每次招標、決標、更正、流標或廢標公告各存一筆：

- `id`
- `tender_fk`
- `announcement_type`：`tender`、`award`、`correction`、`no_award` 等內部固定值
- `source_announcement_id`：來源公告識別值（若來源提供）
- `published_date`：公告正式刊登日期
- `fetched_at`：系統實際抓取時間
- `source_url`、`source_hash`
- `payload_json`：尚未穩定結構化的原始欄位，避免來源資訊遺失
- 招標或決標常用查詢欄位，例如預算、截止日、決標金額與得標廠商

唯一鍵優先使用來源公告 ID；來源沒有公告 ID 時，才使用 `(tender_fk, announcement_type, published_date, source_hash)`。這樣相同標案後續出現決標公告或更正內容時會新增版本，而不是覆蓋或忽略。

## 3. 爬蟲分流

沿用現有 Worker、D1、Hono 與 parser，不新增大型框架：

1. 把查詢類型由寫死常數改成 `crawlSource.type` 設定。
2. 排程內依序執行「招標公告來源」與「決標公告來源」。
3. 每個來源保留獨立 diagnostics，單一來源失敗不應把另一來源已成功解析的結果丟棄。
4. parser 先產出共用公告欄位，再依類型解析招標或決標欄位。
5. 寫入時使用真正的公告唯一鍵做 upsert；`source_hash` 不變就略過，改變就新增版本或更新 `latest_announcement_id`。

決標查詢參數已依使用者提供的可運作程式設定；招標公告與決標公告是否提供穩定公告 ID，仍必須用實際 HTML 樣本確認，標記為 **需確認**。

## 4. 日期查詢語意

API 必須分清楚兩種日期：

- `publishedFrom` / `publishedTo`：使用者要查公告刊登日期，這應是畫面日期篩選的預設。
- `fetchedFrom` / `fetchedTo`：維運人員查系統何時抓到資料，只供除錯或補資料使用。

建議向後相容保留現有 API 名稱，擴充為：

```text
GET /api/tenders?announcementType=tender&publishedFrom=2026-07-01&publishedTo=2026-07-20&page=1&pageSize=20
GET /api/tenders?announcementType=award&publishedFrom=2026-07-01&publishedTo=2026-07-20&page=1&pageSize=20
GET /api/tenders/:tenderId/announcements
```

現有 `date=YYYY-MM-DD` 先繼續代表 `fetched_date`，標記為相容參數；不要直接改變它的語意，以免既有前端查不到資料。回應應增加 `total`、`hasNextPage`，讓日期範圍超過 100 筆時可以正確分頁。

## 5. 最小實作順序

1. 先保存招標與決標各 2～3 份去識別化 HTML fixture，確認欄位、公告 ID 與分頁參數（需確認）。
2. 新增 D1 migration 建立 `announcements`，先不刪除既有 `tenders` 欄位。
3. 為 `buildSearchUrl` 與 parser 加 fixture 測試，再加入第二種公告來源。
4. 寫入新表並做筆數／雜湊比對；短期可雙寫舊表，讓既有前端不受影響。
5. 擴充既有 `/api/tenders` query，不更名 API；新增單一標案公告歷程 endpoint。
6. 前端加入「招標公告／決標公告」切換與刊登日期區間；最後才停用舊表讀取。

## 6. 風險與回滾

- **來源頁改版**：fixture 測試會先暴露欄位或分頁變更；保留原始 payload 供重跑。
- **同案號跨機關碰撞**：上線前必須確認來源機關 ID，否則不能建立主檔唯一鍵。
- **資料重複或漏更新**：新舊表雙寫期間每日比對公告數、不同 `source_hash` 數及失敗數。
- **D1 migration 問題**：現有 `0001` 已包含部分延伸欄位，而 `0002` 又執行相同 `ADD COLUMN`；全新資料庫套 migration 前需先驗證並修正，不能直接部署。
- **回滾方式**：前端切回現有 `/api/tenders?date=...`；Worker 停止讀取新表但保留資料，不執行破壞性 `DROP TABLE`，待問題修復後再恢復。
