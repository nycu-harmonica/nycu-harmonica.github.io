# 2026-12 評審涵蓋清單

ID 與 `../tools/states.mjs` 一致。每個狀態的 Before／After 對照在 `compare/<ID>_<尺寸>.webp`，互動錄影的分鏡在 `motion/`。

| 介面 | 路由 | 角色 | 狀態 | 尺寸 |
|---|---|---|---|---|
| 首頁 | `/` | 想入社的學生、老社員、校外人士 | 有資料、深色、行事曆（淺／深）、讀取中、讀取失敗、空資料、手機選單、影片播放視窗 | 桌機、手機、平板 |
| 詢問竹韻 | 全站視窗 | 所有訪客 | 開啟、回答（淺／深）、服務失敗、元件載入失敗 | 桌機、手機 |
| 社團介紹 | `/about/` | 新生、邀演與採訪單位 | 有資料、深色、聯絡與邀演 | 桌機、手機 |
| 編年史 | `/chronology/` | 老社員、查史料的人 | 有資料（含開頭的年表摘要）、深色、讀取中、讀取失敗、空資料 | 桌機、手機、平板 |
| 加入社團 | `/participate/` | 新生、校外人士 | 有資料、深色 | 桌機、手機 |
| 支持竹韻 | `/donate/` | 捐款、捐琴、合作單位 | 有資料、深色、表單（淺／深）、表單讀不到、信箱已複製 | 桌機、手機、平板 |
| 公開帳務 | `/finance/` | 捐款人、社員 | 有資料、深色 | 桌機、手機 |
| 網站資料說明 | `/site-guide/` | 查證資料的人 | 有資料、深色 | 桌機、手機 |
| Discord 邀請 | `/discord/` | 新生、社員 | 有資料、深色、讀取中、失敗、無人數、連結已複製 | 桌機、手機 |
| 入社轉址 | `/join/` | 要填表的人 | 轉址過場（淺／深） | 桌機、手機 |
| 找不到頁面 | 任何失效網址 | 從舊連結進來的人 | 淺色、深色 | 桌機、手機 |
| 演出頁 | `/1151/` | 觀眾、演出者 | 主視覺、12.04、12.08、單曲播放、學期回顧、製作名單、留言板（有留言、讀取中、失敗、空、已送出、送出失敗） | 桌機、手機、主視覺另有平板 |
| 演出投影 | `/p/screen/` | 現場操作者與觀眾 | 開場、標示第 2 首 | 1920 × 1080 |
| 文字放大 200% | 首頁、加入社團、支持竹韻、編年史、演出頁曲目、問答回答 | 需要大字的訪客 | `large-*` | 320 × 700 |

共 104 組。首頁「行事曆」一般狀態的改版後畫面是網站自己的活動清單；Google 日曆的內嵌畫面由深色、讀取中、讀取失敗三個狀態涵蓋。

不另外拍攝：`/p/`、`/activities/` 只會轉到首頁。舊相簿版型（`layouts/gallery`）與手機節目單版型（`layouts/portal/list.html`）目前不產生任何頁面。這個 repo 沒有登入、後台或原生 App；`ops/website-agent` 是伺服器端程式，不在這次範圍。

## 固定條件

- 時鐘固定在 2026-12-23 12:00（Asia/Taipei），語系 zh-TW。桌機 1440 × 900、手機 390 × 844（2x）、平板 820 × 1180、文字放大 320 × 700（根字級 200%）。
- 改版前的 `large-agent` 是例外：`main` 在這個條件下整頁會橫向撐到 403 px，問答的浮動按鈕落在畫面外，滑鼠點不到。這一張改用程式按下同一顆按鈕，才拍得到打開後的樣子。
- 改版前後使用同一份凍結資料與同一套截圖程式。外部請求全部由 `tools/mocks.mjs` 回覆或中止，沒有讀寫正式服務，也沒有送出真實留言、提問或表單。
- 去識別：人名換成重新組合的化名，照片與影片縮圖的人臉模糊，留言與問答內容是虛構的。Google 表單與 YouTube 播放器以示意畫面代替。
- 評審資料夾用隨機名稱，不寫版本與輪次。每位評審各拿一份相同內容，彼此看不到。

## 重現

```bash
root=/tmp/bmhc-review   # 需要 Hugo 0.157.0（bin/hugo）、Python venv（opencv、pillow、pyyaml）、YuNet 模型（yunet.onnx）
ln -s "$root/pw/node_modules" docs/design-review/tools/node_modules   # playwright 1.63.0、axe-core 4.10.3
node docs/design-review/tools/fixtures.mjs . $root/data && $root/venv/bin/python docs/design-review/tools/deidentify.py data $root/data
docs/design-review/tools/build.sh baseline origin/main 8411 && node docs/design-review/tools/capture.mjs http://127.0.0.1:8411 $root/sets/baseline
docs/design-review/tools/round.sh rN                                   # 建置、拍攝、組看板
node docs/design-review/tools/motion.mjs http://127.0.0.1:8412 $root/motion/rN && $root/venv/bin/python docs/design-review/tools/motion.py $root/motion/rN $root/strips/rN
python3 docs/design-review/tools/make_round.py N rN && python3 docs/design-review/tools/score.py N   # 先只給 Opus；達 9.5 再加參數 all
node docs/design-review/tools/tasks.mjs main=http://127.0.0.1:8411 new=http://127.0.0.1:8412   # 同一組真實任務的點擊與捲動
node docs/design-review/tools/large-text.mjs http://127.0.0.1:8412 $root/large                # 文字放大 200%
node docs/design-review/tools/verify.mjs http://127.0.0.1:8412         # 操作、溢出與 axe 檢查
docs/design-review/tools/ci-checks.sh                                  # deploy.yml 的 13 項檢查
```
