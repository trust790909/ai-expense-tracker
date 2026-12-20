# AI Expense Tracker

手機版日常帳本：AI 文字記帳、滑動日期瀏覽帳目、編輯／刪除交易、按月份／年份／幣別查看分類花費。

底部導覽可切換「共同帳目」「花費統計」，中央「AI 記帳」開啟記帳視窗。首頁凸顯 AI 多筆辨識、自動分類與共用帳本入口。畫面不顯示資料庫紀錄編號或原始 JSON。使用前請先註冊／登入；所有登入成員查看同一份帳目，並顯示每筆記帳者。

## 本機啟動

需要 Node.js 22.6 以上（含原生 TypeScript 測試支援）。

1. `npm install`
2. 參考 `.env.example` 設定 `.env.local` 的 `OPENAI_API_KEY`、`MONGODB_URI`。
3. 可用 `OPENAI_MODEL` 指定支援 Responses API 與 Structured Outputs 的模型，預設 `gpt-6.1-terra`。
4. `npm run dev`，開啟 http://localhost:3000 。修改環境變數後請重新啟動。

MongoDB URI 請包含想使用的資料庫名稱；沒有指定時會採 MongoDB 預設資料庫。紀錄存於 `expense_analyses` collection。
金鑰及 MongoDB URI 僅在伺服器讀取，`.env.local` 不應提交版本控制。

## API

`POST /api/analyze`，`Content-Type: application/json`：

```json
{ "text": "今天午餐 120 元，搭捷運 35 元，都是新台幣。" }
```

文字上限 4,000 字，整個請求上限 32,000 bytes。資料庫連線失敗時不呼叫 OpenAI。
OpenAI 使用 `store: false`，本應用仍會將原文、分析、模型、OpenAI 回應 ID 與時間存入 MongoDB。

成功儲存後回傳 HTTP 201：

```json
{
  "saved": true,
  "data": {
    "id": "MongoDB document ID",
    "originalText": "原始文字",
    "analysis": {
      "summary": "分析摘要",
      "entries": [
        { "type": "expense", "description": "午餐", "amount": 120, "currency": "TWD", "category": "餐飲", "date": "2026-12-20" }
      ],
      "warnings": []
    },
    "model": "實際使用的模型",
    "createdAt": "ISO timestamp"
  }
}
```

AI 原始回傳缺漏的 `amount` 仍保留 `null`，不補成 0；未提日期與幣別時，依記帳視窗明示的預設日期、幣別儲存（預設為所選日期與 TWD）。API 可傳 `{ text, date, currency }`，只傳文字時使用台北今天與 TWD。文字明確提及的其他日期、外幣仍保留，並不被預設覆蓋。沒有交易時也保存分析，`entries` 為空陣列。

失敗回傳 `{ "saved": false, "error": "錯誤說明" }`；400 輸入錯誤、413 請求過大、415 格式錯誤、429 OpenAI 額度／頻率限制、502 AI 失敗、503 設定／資料庫問題、504 AI 逾時。
AI 成功但儲存未確認時，503 同時附上 `analysis`；不自動重送，以免網路中斷時重複新增。

## 驗證

```bash
npm test
npm run lint
npm run build
```

正式建置需能下載腳手架預設的 Google Fonts。

伺服器在 localhost:3000 執行時，可用 `npm run test:live` 驗證實際 OpenAI 呼叫與 MongoDB 寫入／讀回。此測試會消耗一次 API 請求，結束後僅清除本次新增的測試紀錄。

## 日期與統計

`GET /api/ledger?month=2026-12` 讀取該月各筆交易、待確認日期紀錄、分幣別的收入／支出與分類統計；回應不含原文、金鑰或 OpenAI 回應 ID，且不快取。

月份依交易日期篩選，並非建立紀錄的日期。舊紀錄日期不明時依 Asia/Taipei 的建立月份列在「日期待確認」，不改寫原始日期；舊紀錄幣別空值會在讀取時套用共用帳本預設 TWD、標示「預設」，可由記帳者編輯確認，資料庫原始值不會因此被覆寫。這修正了有金額但未填幣別的紀錄在重新讀取後未列入統計的問題。統計共同計入所有成員截至今天、日期與金額完整的交易，不混加不同幣別，收入不列為分類支出。

`npm run test:ledger` 可驗證 MongoDB 的跨月篩選、台北時區邊界、幣別與分類加總；使用暫存測試紀錄並在結束時清除，不呼叫 OpenAI。

## 編輯、刪除與年度統計

點選每日帳目（或日期待確認的帳目），可修改日期、金額與分類。刪除會先顯示確認畫面；只刪除該筆交易，同次 AI 分析的其他交易不受影響。成功後重新讀取實際資料，跨月、跨年調整也會反映在新舊月份與年度的統計。

自己的帳目另提供直接可見的「編輯／刪除」按鈕；AI 記帳成功的結果列也能立即操作。編輯幣別後會同步切換統計幣別，從統計頁新增記帳則切到儲存日期的每日帳目。上線後修正與測試範圍見 [檢查紀錄](docs/deployment-review.md)。

- `PATCH /api/entries/:id`：JSON `{ "date": "2026-12-20", "amount": 135, "category": "餐飲", "version": 0 }`。
- `DELETE /api/entries/:id`：JSON `{ "version": 0 }`。
- `GET /api/ledger?year=2026`：年度分類統計、12 個月份統計及日期待確認筆數。不得與 `month` 參數同時使用。

帳目 ID 採文件 ID 加固定交易位置。刪除在 MongoDB 標記 `deletedAt`，讀取與統計會排除；保留陣列位置，避免刪除前一筆導致後一筆識別錯誤。每筆交易獨立版本號，舊畫面提交回傳 409，不會覆寫更新的內容；已刪除的交易回傳 404。原始文字與 AI 初始摘要保留，不因人工調整而改寫。

統計頁可切換月／年，選擇不同月份或年份；年度每月花費可點選進入該月統計。本年統計截至今天，歷史年份顯示全年，未到的交易日期不計入累計。

`npm run test:entries` 以暫存帳目驗證跨月跨年修改、刪除、版本衝突與同文件其他帳目的穩定識別；結束時清除本次測試資料，不呼叫 OpenAI。

## 帳號與登入

- `/register` 輸入 Email、密碼（8–128 字元）、姓名與註冊驗證碼；驗證碼暫定為大小寫完全相符的 `love`，僅由伺服器檢查，不寫入使用者資料。完成後自動登入。`/login` 使用 Email 與密碼登入。
- User 欄位：`email`（正規化及唯一索引）、`password`（scrypt 加鹽雜湊，預設查詢不回傳）、`name`、`role`。註冊固定為 `user`，拒絕前端指定角色；目前未提供管理員功能。
- `POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`。回傳的使用者資料只含 id、email、name、role。
- 使用 30 天持久性 HttpOnly、SameSite=Lax Cookie；正式環境加 Secure 與 `__Host-` 前綴，需 HTTPS。工作階段存於 `auth_sessions`，僅存憑證雜湊；每次請求檢查到期時間，登出會撤銷目前工作階段。Cookie 不含密碼或使用者資訊。
- 修改類 API 要求 `Origin` 與網站相符；反向代理正式部署可設定 `APP_ORIGIN` 為完整 HTTPS 網站來源。登入／註冊每個 Email 各限制每 15 分鐘 10 次；分散式限流紀錄存於 `auth_limits`。
- 記帳文件以 `userId` 綁定建立者，並保存記帳者姓名；不接受前端指定擁有者。月／年統計與帳目讀取為成員共同可見，僅回傳記帳者姓名，不回傳成員 Email。編輯／刪除仍限原記帳者。未登入回傳 401；跨帳號編輯／刪除回傳 404。
- 每筆記帳分析必須具備有效 `userId` 及 `recordedByName`；新建時由 Mongoose 檢查使用者存在，姓名由使用者資料取得，兩個欄位不可經編輯改歸屬。每個交易項目繼承該分析的記帳者，儲存結果與共同帳目皆顯示姓名。缺少記帳者或參照不存在使用者的資料，不會出現在帳目與統計中；不再提供匿名／早期紀錄的顯示回退。

建議先 `npm run build`，再 `npm run test:shared`：會啟動 localhost:3101 的獨立測試服務與全新測試資料庫，驗證驗證碼、兩成員共同顯示、作者權限、Cookie、20 元紀錄重新讀取／月年加總與一次 OpenAI 呼叫，並回歸測試既有編輯刪除與統計。結束後只移除本次建立且名稱經驗證的測試資料庫，不讀取真實帳本。`--skip-ai` 可跳過付費呼叫；`--keep` 可在測試後保留獨立服務供 UI 測試。若強制中止導致自動清理未執行，先停止測試服務，再使用 `npm run test:shared:cleanup -- --database <該次輸出的資料庫名稱>`；僅接受與該次狀態檔相符、符合測試命名規則的資料庫。

目前所有成員共用單一帳本；尚未實作多帳本、成員分組、分帳、Email 驗證及忘記密碼。正式部署仍需在可信代理層設定全站流量限制。

官方參考：[OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)、[Mongoose + Next.js](https://mongoosejs.com/docs/nextjs.html)。

## 粉藍主題與分享圖片

介面使用粉藍漸層、雲朵小夥伴與輕量視差；支援減少動態效果。favicon、Apple 圖示與 LINE Open Graph 分享圖皆已替換。素材、產圖提示詞與部署說明見 [設計紀錄](docs/design-blue-theme.md)。正式網站需在建置前設定 `APP_ORIGIN`，再重新建置部署，以產生正確的公開圖片網址。`scripts/brand-smoke-test.mjs` 已加入隔離整合測試，驗證圖片、圖示與未登入爬蟲取得分享標籤。

`test:shared -- --skip-ai` 會改用本機模擬 OpenAI 服務，額外驗證空交易不儲存、日期範圍與正常 AI 結果儲存，不呼叫付費 AI。正式程式碼沒有載入模擬服務；模擬服務只由隔離測試啟動器設定。
