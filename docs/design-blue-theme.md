# 粉藍色視覺與素材

## 已套用

- 手機優先；白底、粉藍漸層、深藍文字、輕陰影。
- 帳目主文字 16px，次要標籤通常 13–14px；表單 16px，主要操作至少 44px。
- 暱稱僅顯示姓名；保留可見的登出按鈕。
- 精簡首頁、登入、AI 記帳、統計與編輯文案。每日帳目優先於成員比較。
- 雲朵輕浮動、星光與最多 14px 的滾動視差；遵守 `prefers-reduced-motion`。

## 專案素材

- `public/brand/cloud-mascot.webp`：透明背景小夥伴，320px、約 15KB。
- `public/brand/share-blue-v1.png`：1200 × 630 分享卡，約 304KB。
- `app/icon.svg`：可縮放雲朵 favicon。
- `app/favicon.ico`：16、32、48、64、256px。
- `app/apple-icon.png`：180 × 180 手機主畫面圖示。

插畫與分享卡使用 **內建 imagegen** 產生；沒有呼叫專案的 OpenAI API。SVG 圖示由程式繪製，以確保小尺寸清楚。`scripts/build-brand-assets.mjs` 僅負責縮放、格式編碼與 ICO 封裝，不呼叫 API。

## LINE 分享與部署

已設定 `og:title`、`og:description`、`og:image`，也提供 Twitter large-image metadata。圖片是公開靜態資產，不需要登入，不含帳目或個人資料。

依 [LINE 官方說明](https://developers.line.biz/en/faq/#how-are-the-url-previews-generated)，聊天預覽使用上述三種 Open Graph 標籤。

正式環境請在 **建置前** 設定 `APP_ORIGIN=https://實際網站網域`，再重新建置與部署，讓圖片絕對網址指向正式網域。Vercel 可回退使用 `VERCEL_PROJECT_PRODUCTION_URL`；本機預設 `http://localhost:3000`。本機網址無法供 LINE 外部爬取。已驗證網站輸出的標籤、未登入時的圖片存取與圖檔尺寸，尚未以公開正式網址實際傳送 LINE。

## 產圖提示詞紀錄

### 透明小夥伴

Use case: stylized-concept. Create a production-ready transparent PNG mascot illustration for a mobile-first Taiwanese AI shared expense tracker named 日常帳本. A single adorable round powder-blue baby cloud creature, tiny dark navy dot eyes, simple friendly smile, small rosy cheeks, little rounded arms, holding a small white pocket ledger with a sky-blue cover and a tiny four-point AI sparkle on its cover. Subtle soft 3D clay style, clean pastel blue and white palette, pale blush accents, gentle studio shading, crisp silhouette, premium cute mobile app aesthetic. Front three-quarter pose, full character visible, centered on transparent background with ample transparent margin. No text, no lettering, no currency symbols, no scenery, no watermark. Make it charming but uncluttered, readable at 96 pixels.

### 分享卡

參考前一張產生的透明小夥伴圖片。

Create a polished wide landscape Open Graph link-sharing card, aspect ratio 1200:630, for a Taiwanese mobile AI expense tracker. Use the attached mascot as the exact character reference: cute pastel powder-blue smiling clay cloud holding a blue ledger. Place the mascot on the right, fully visible, occupying about 40% of composition. Left half has beautifully typeset large dark navy Traditional Chinese title EXACTLY「日常帳本」. A smaller blue pill near the title reads EXACTLY「AI 記帳」. Under the title a single readable subtitle EXACTLY「一句話記帳，大家一起記。」. Background very pale powder-blue to white soft gradient with subtle translucent rounded shapes and tiny AI four-point sparkles, tasteful soft shadows. Clean, spacious but not empty, modern friendly app brand, premium editorial graphic design. Keep all text at least 72 px from image edges and composition legible at thumbnail size. Only those three exact text strings, no other text, no watermark, no fake app UI, no logo of another company. Wide horizontal composition.
