# 幹部操作手冊(RUNBOOK)

這份文件寫給**不需要程式背景**的社團幹部:如何更新網站內容、誰該有哪些權限、出問題怎麼辦。

網站長期維護模式＝社團共用 Google Sheet＋公開 Google Calendar＋竹梅活動觀測站公開動態＋竹韻 Facebook 公開相片。

> **目前狀態:**公開 Calendar 與正式公開 Google Sheet 均已連結。試算表編輯網址只留在幹部交接資料,網站與公開文件不提供編輯入口。

## 演出 Portal

現場投影請開啟 `https://harmonica.nycu.club/p/screen/`，觀眾掃描畫面上的固定 QR Code 後會進入 `https://harmonica.nycu.club/p/`。QR Code 不會隨場次改變，因此可長期放在投影片與實體文宣。

- 移動滑鼠會出現全螢幕按鈕與按鍵說明，也可以直接按 `F`；停手 3 秒後自動隱藏，觀眾看不到。
- 按數字鍵 `1` 至 `4` 標示目前曲目，按 `0` 取消；左右方向鍵也能依序切換。
- 投影網址可直接加上 `?song=2`，開啟時就標示第 2 首。這只影響目前這台電腦的投影畫面，不會改動網站資料。
- 換場次時請網站管理員更新 `data/portal.yaml` 的公開文案與曲目，完成一般 GitHub Pages 部署即可。
- 投影前務必用現場網路實際掃描一次 QR Code，並關閉作業系統通知，避免個人訊息出現在投影上。

## 0. 「詢問竹韻」公開問答

- 官網本身仍完全部署在 GitHub Pages。問答服務離線時，只會顯示暫時無法回答；其他頁面、Sheet、Calendar 和 Facebook 相片連結不受影響。
- 問答只讀已核准的公開網站內容、公開 Sheet 與公開 Calendar 的活動名稱、日期時間、地點，不會讀取 `shared/`、`private/`、Discord、Gmail、Drive 或社員個資。
- 不要在問答視窗輸入學號、電話或私人聯絡資料。
- 若回答內容不正確，先以官網、公開 Calendar 或 Instagram 為準，並由網站管理員檢查 `club.nycu.harmonica.website-agent` 與 `website` Hermes profile。
- 緊急停用時，把 `hugo.toml` 的 `params.websiteAgent.enabled` 設為 `false` 後部署；網站其他功能仍會正常運作。

## 1. 竹韻近期動態

首頁的「近期動態」由[竹梅活動觀測站](https://chumei.observe.tw/org/465/)整理自竹韻公開社群（同一篇在 Instagram 與 Facebook 各貼一次時只顯示一則），並連回原始貼文。官網不另設公告頁，幹部不需要維護公告工作表。

訪客開啟首頁時，瀏覽器會直接讀取竹梅的竹韻專用公開 API，因此新貼文不需要重新部署官網。若讀取失敗，首頁會保留原有貼文並顯示這批資料的同步日期。同步資料超過 30 天時，標題會改為「歷史動態」。

`Refresh public data fallback` 不會為竹梅貼文建立自動 commit。只有需要更新網站內建備援資料時，才由網站管理員手動執行 `python3 scripts/sync_observe.py`，檢查後 commit。

## 2. 首頁行事曆

- **所有活動**加進社團的公開 Google Calendar，首頁會直接顯示完整行事曆。
- 官網不另設活動頁，也不需要維護精選活動工作表。

## 編年史資料格式

在公開試算表的 `chronology_events` 分頁新增事件時：

- 精確日期寫 `2026/08/09`；同一年的日期範圍寫 `2026/06/25–06/26`。
- 只知道年份寫 `2019 年`，跨年寫 `2016–2017 年`。
- 民國年代、季節、「前後」、社刊或史料斷層寫在日期下方的補充說明，不要把不確定的日期填成確切日。
- 事件敘述一行一句，控制在 45 字內；來源標籤的日期格式也一樣。

## 3. 更新社群連結
- `links` 工作表只放官方公開入口。icon 可填 `instagram / facebook / youtube / email / line / link`,不得填個人聯絡資料。
- 儲存 Sheet 後不需要執行 GitHub Action 或等待部署。新開網站會立即讀取最新公開資料；已開啟的頁面最慢約 60 秒更新。
- 網站會等三個工作表（`chronology_events`、`gallery_albums`、`links`）全部讀取且驗證成功才一次換成新資料。編輯到一半、表頭錯誤或 Google 暫時失效時,訪客會繼續看到 last-good 備援,不會看到半套內容。

## 4. 維護相片與相簿

相片與相簿統一維護在[竹韻 Facebook 相片](https://www.facebook.com/nycubmhc/photos/)，官網的「Facebook 相片」入口會直接導向該頁，不再於 repo 建立或部署 `content/gallery/` 頁面。若編年史事件有對應相簿，請在 `chronology_events` 的來源欄貼上 Facebook 相簿或貼文連結。

## 5. 手動更新 last-good 備援

日常 Sheet 更新不需要做這一步。只有網站管理員想把目前 Sheet 內容保存成 Google 失效時的 repo 備援時才執行:

1. 開啟 GitHub repo → **Actions** 頁籤。
2. 左側選 **Refresh public data fallback** → 右側 **Run workflow** → 綠色按鈕。
3. 有內容變更時會 commit 並重新部署,把目前內容保存為新的 last-good fallback。

正常開啟網站後,頁尾應在數秒內從「Repo 資料備援」變成「Google Sheet 即時讀取」並顯示讀取時間。若沒有變化,先檢查 Sheet 是否仍維持「知道連結的任何人:檢視者」。

## 6. 同步失敗怎麼辦

同步失敗時,系統會自動在 repo 開一個標籤為 `sync-failure` 的 issue(有 watch repo 的幹部會收到 email)。常見原因:

| 症狀 | 原因 | 處理 |
|---|---|---|
| 「回應不是 CSV」 | 試算表的共用設定被改掉 | 把試算表改回「知道連結的任何人:檢視者」 |
| 「缺少必要欄位」 | 有人改了表頭列 | 把表頭改回文件規格(見 README 資料格式) |
| 「slug 重複」 | 兩列用了同一個 slug | 改掉其中一個 |
| 「第 N 列…已跳過」 | 該列格式錯誤（日期或網址等） | 照錯誤訊息修正該列 |

修好後重跑「手動觸發同步」,成功後把 issue 關閉。

即時讀取沒有 GitHub 排程,因此不受 GitHub 60 天停用 scheduled workflow 的限制。

## 7. 內容出錯想回復

所有內容變更都有 Git 歷史。請網站管理員:

```sh
git log --oneline -- static/data content   # 找到出錯前的 commit
git revert <commit>                         # 回復該次變更
```

若錯誤來自試算表,記得同時把試算表改回來,否則下次同步又會蓋回去。

## 8. 權限與交接清單

每屆交接必查,**任何資源都不可只有一個人(或已畢業學長姊的個人帳號)能管理**:

| 資源 | 應有權限 |
|---|---|
| GitHub organization(nycu-harmonica) | 至少 2 位現任幹部為 **Owner** |
| 網站 repo | 由 organization 持有(不放個人帳號下) |
| 資料試算表 | 至少 2 位現任幹部為「編輯者」;共用設定維持「知道連結的任何人:檢視者」 |
| Google Calendar | 至少 2 位現任幹部可「變更活動」;維持公開 |
| 社團 Google 帳號(若有) | 密碼與備援信箱交接給現任社長與一位幹部 |

新幹部上任時:舊幹部在 GitHub org 加入新幹部(Owner)、試算表與行事曆加編輯權限;確認後再移除已卸任者。
