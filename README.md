# 少年團事奉表 (kffellowship/roster)

單頁式 PWA 團契事奉表網頁應用，支援行動裝置離線快取、多主題切換與個人事奉篩選。

## 線上預覽

- https://kffellowship.github.io/roster/

## 檔案結構

- `index.html` — 主應用程式頁面（包含樣式與前端互動邏輯）
- `data/roster.json` — 事奉表資料檔（揚光／使命各期聚會與崗位名單）
- `manifest.json` — PWA Web App Manifest
- `sw.js` — Service Worker（負責靜態資源快取與離線支援）
- `icons/` — PWA 與 favicon 圖示
- `.github/workflows/pages.yml` — GitHub Pages 自動部署 workflow

## 本機預覽

由於 Service Worker 需要在 `http://` 或 `https://` 環境下運作，建議使用本機靜態伺服器預覽：

```bash
python3 -m http.server 8080
```

接著開啟瀏覽器瀏覽 `http://localhost:8080`。
