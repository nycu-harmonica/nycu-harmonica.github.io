一句話總評：品牌鮮明、狀態設計周全的社團官網，手機版尤其紮實；主要扣分在文字放大時問答視窗看不到回答、最關鍵的社課時間藏在 Discord 頁，以及少數文案與對齊細節。

整體分數：8.5 / 10

| 項目 | 分數 | 證據（狀態 ID、尺寸、看到的事實） |
|---|---|---|
| 資訊層級 | 8.6 | `home` desktop／mobile 首屏就有校名、社名、「零基礎也歡迎」、金色「加入社團」與「查看行事曆」。`participate` 以三步驟、社費卡、常見問題排列，主次清楚。但首頁「社課安排」只寫「時間與地點以 Discord 公告為準」，實際的「週二晚上，活動中心 1F 聯誼廳」只出現在 `discord`。 |
| 字體排印 | 8.5 | `participate` desktop 原圖內文約 16px、行高寬鬆，標題字重分明；`concert` 用明體標題與內頁黑體區隔。中英混排有間距。缺點：`chronology` mobile 的來源連結比同列日期高約 8px；`donate` desktop 的日期列出現「演出。」「合奏。」短尾行。 |
| 色彩 | 8.9 | 藍綠底、金色主按鈕貫穿 `home`、`participate`、`discord`、`screen`。`home-dark`、`finance-dark`、`chronology-dark` 都重新配了連結、邊框與卡片底色，不是單純反相。`donate-form-dark` desktop 的白色表單很刺眼，但屬第三方內容。 |
| 間距與版面 | 8.3 | desktop 內容約 1140px 寬，格線穩定，影片列延伸到右緣提示可捲動。`donate-form` desktop 左欄兩張卡片之後，表單旁留下約 1,100px 高的空白。`home` desktop 主視覺圓形社徽右緣超出內容欄約 10px。 |
| 一致性 | 8.5 | 膠囊按鈕、圓角卡片、頁尾在各頁共用，`discord` 與 `screen` 也用同一套藍綠與社徽。同為「已複製」，`donate-copied` 是綠字細勾，`discord-copied` 是藍綠底加緊貼文字的粗勾。`home` 橫幅的「竹夢初聲」用黑體，`concert` 與 `donate` 用海報明體。 |
| 資訊密度 | 8.4 | `chronology` desktop 一屏可掃讀二十多筆，`concert-shows` desktop 兩欄列完曲目、聲部與演出者。`home` mobile 的行事曆要捲過主視覺、橫幅、介紹與照片才到，約在 1,400px 之後。 |
| 導覽 | 8.7 | desktop 目前頁有底色加金線，`home-menu-open` mobile 有左側金線，`concert-*` 有吸頂分段導覽與回頂端。`discord` 沒有任何導覽項目標示目前位置；`concert` 首屏只有「竹韻首頁」一個出口。 |
| 狀態與回饋 | 9.0 | `home-error`、`donate-form-error`、`agent-error`、`agent-blocked` 都有原因、重試與替代路徑；`concert-guestbook-failed` 保留已填內容；`chronology-error` 標明備份日期。缺口：`chronology-error` 沒有重試按鈕，`home-empty` 的行事曆是一大片白。 |
| 響應式 | 8.4 | 390 寬未見橫向溢出；`site-guide` 表格改成卡片，`chronology` 年代改成一排圓鈕，行事曆改用直式清單。但 `chat-large-text`（320px、文字 200%）的對話區被壓到完全看不見。 |
| 文案 | 8.4 | 「還沒有人留言。想對演出者說些什麼呢？」「還是打不開？匯款方式或已匯款的確認，都可以來信」自然且有下一步。`chronology` 仍寫 12/04、12/08「預定舉辦」，與首頁「演出回顧」矛盾；來源名稱有「Hermes 社史整理」「Club Portal」等外人看不懂的字。 |
| 無障礙 | 7.8 | 按鈕多在 44px 上下，錯誤同時用圖示與文字，留言框焦點有亮框。`chat-large-text` 在 200% 文字下看不到問題與回答，「請勿輸入…個人資料」也被截斷，是明確的功能性障礙。鍵盤焦點樣式只在輸入框等少數畫面看得到。 |
| 動畫與轉場 | 8.5 | 依 12 張分鏡圖評估。`phone-menu` 約 160ms、`concert-player` 約 160–240ms 完成，節奏俐落；減少動態模式下捲動與視窗皆直接到位，影片列停止自動捲動。`concert-player` 50ms 時視窗已全顯而背景尚未變暗，兩者不同步；`chronology-jump` 一般模式瞬間跳轉，與其他頁的平滑捲動不一致。 |

要保留的優點：
- 失敗狀態都給出路：`home-error` 的「重新載入／看 Discord 公告」、`donate-form-error` 的三層備援、`agent-error` 的「重試這個問題」。
- `participate` 的「三個步驟＋社費卡」，把旁聽、費用、借琴這些新生疑問一次答完。
- `concert-shows` 的曲目表：聲部、演出者、所屬社團、播放鍵與封面層次清楚，手機改成單欄仍好讀。
- `finance` 用比例條加實際金額呈現收支，並在 `donate` 先給摘要，對捐款人很有說服力。
- `screen-song` 切換後放大曲名，並以金色標示目前曲目，遠看也分得出來。
- 深色外觀完整，含問答視窗、Discord 頁與行事曆外框。

問題清單（由嚴重到輕微）：
1. [無障礙] [`motion/chat-large-text`] [320px、文字 200%] 點「如何加入？」後，標題列、輸入框與注意事項占滿視窗，1600ms 之後仍看不到問題或回答，注意事項也被截斷 —— 需要放大文字的人等於無法使用問答 —— 放大時讓整個視窗一起捲動，標題說明與注意事項收合，並為對話區保留最小高度。
2. [資訊層級] [`home`、`participate`、`discord`] [desktop／mobile] 首頁與加入頁只說社課時間以 Discord 為準，固定的「週二晚上，活動中心 1F 聯誼廳」只在 Discord 頁出現 —— 這是新生最想知道的一件事，卻要多跳一頁 —— 在首頁「社課安排」與加入頁步驟 1 直接寫出，再補「異動以 Discord 公告為準」。
3. [文案] [`chronology`] [全部尺寸] 2026/12/08、12/04、11/24 仍寫「預定舉辦」「預定於…舉行」，但首頁與演出頁已是「演出回顧」；`home` 動態另有 11/24 快閃因天氣暫停的貼文 —— 編年史強調每筆有來源，時態過期會削弱可信度 —— 活動結束後改為完成式，並確認 11/24 是否如期舉行。
4. [文案] [`chronology`、`motion/chronology-jump`] [mobile] 來源標示「Hermes 社史整理（2026/08/12）」「Club Portal」像內部工具或系統名稱 —— 老社員與校外讀者無法判斷來源是什麼 —— 改成「社團整理的社史檔案」「社團舊網站」一類的說明。
5. [響應式] [`home`] [mobile] 行事曆標題落在約 1,400px 之後，前面依序是演出橫幅、介紹、社課說明與照片 —— 手機使用者想看近期活動要捲過近兩屏 —— 縮短介紹區或把照片移到行事曆之後，或在首屏列出下一場活動。
6. [字體排印] [`chronology`] [mobile] 右側來源連結比左側日期高約 8px，兩者看似同列卻不對齊 —— 每一筆都重複出現，長列表顯得鬆散 —— 讓連結與日期共用基線，或把來源移到內文下方。
7. [間距與版面] [`donate-form`] [desktop] 左欄在「合作機會」後結束，右側表單繼續約 1,100px，左邊整片留白 —— 版面失衡，填表時也失去說明 —— 左欄吸頂跟隨，或把捐琴與合作卡片移到表單下方並排。
8. [狀態與回饋] [`home-empty`] [desktop／mobile] 行事曆沒有活動時只剩 Google 的「目前顯示…以前的活動」與大片空白，mobile 約 400px 高 —— 看起來像沒載入完成 —— 在框外補一句更明確的說明，或縮短行事曆高度。
9. [狀態與回饋] [`chronology-error`、`chronology-empty`] [mobile] 顯示備份日期很好，但沒有「重新載入」 —— 與首頁、表單、留言板的失敗狀態做法不同 —— 在狀態列加上同款重試按鈕。
10. [動畫與轉場] [`motion/concert-player`、`motion/video-strip`] [mobile／desktop] 50ms 時播放視窗已完全出現，背景遮罩到 160ms 才跟上 —— 開啟瞬間視窗像浮在未變暗的頁面上 —— 視窗與遮罩同時淡入。
11. [動畫與轉場] [`motion/chronology-jump`、`motion/calendar-loading`] [mobile] 編年史點年代在 50ms 內直接跳到，首頁行事曆錨點卻從頁首一路平滑捲動約 400ms 以上 —— 同樣是頁內跳轉，行為不一致，而且直接開啟錨點網址時會先閃過整個首頁 —— 開頁時直接定位，頁內點擊再統一用短捲動。
12. [一致性] [`discord-copied`、`donate-copied`] [desktop／mobile] 兩個「已複製」的底色、文字色與勾號不同，Discord 頁的勾號還緊貼文字 —— 同一個動作應該有同一種回饋 —— 共用同一個複製按鈕元件。
13. [一致性] [`home`、`concert`] [desktop／mobile] 首頁橫幅的「竹夢初聲」是黑體，演出頁與捐款頁是海報的漸層明體 —— 點進去前後不像同一場演出 —— 橫幅改用海報標準字。
14. [間距與版面] [`finance`] [desktop／mobile] 百分比緊跟在金額左側，金額位數不同使百分比沒有對齊成欄 —— 不利上下比較 —— 為百分比與金額各設固定欄寬並靠右。

評審範圍：
- 已看完：`boards/` 全部 45 張看板、`motion/` 全部 12 張分鏡圖。
- 另開 `full/` 原圖 6 張確認細節：`home_desktop`、`concert-shows_desktop`、`chronology_mobile`、`discord-copied_desktop`、`concert-album_mobile`、`participate_desktop`。其餘 `full/` 原圖沒有逐張打開，相關判斷來自看板。
- 沒有播放：`motion/` 的 24 支 `.webm`。我只讀了影片的尺寸與長度，動態評分全部依分鏡圖；影格之間的流暢度沒有驗證。
- `motion/screen-fullscreen`、`motion/screen-songs` 與 `motion/video-strip` 的分鏡縮圖很小，操作提示文字無法細讀。
- 文中的 px 數值是由截圖目測換算的約略值，對比沒有用工具量測；鍵盤操作與螢幕報讀無法從截圖驗證。

```json
{"overall": 8.5, "scores": {"資訊層級": 8.6, "字體排印": 8.5, "色彩": 8.9, "間距與版面": 8.3, "一致性": 8.5, "資訊密度": 8.4, "導覽": 8.7, "狀態與回饋": 9.0, "響應式": 8.4, "文案": 8.4, "無障礙": 7.8, "動畫與轉場": 8.5}, "issues": ["[無障礙] motion/chat-large-text 320px、文字 200%：問答視窗的對話區被壓到看不見，讀不到問題與回答", "[資訊層級] home、participate：固定社課時間與地點只在 discord 頁出現", "[文案] chronology：已結束的 12/04、12/08、11/24 活動仍寫「預定」", "[文案] chronology：來源名稱「Hermes 社史整理」「Club Portal」像內部用語", "[響應式] home mobile：行事曆落在約 1,400px 之後", "[字體排印] chronology mobile：來源連結比日期高約 8px，沒有對齊", "[間距與版面] donate-form desktop：左欄結束後表單旁留下約 1,100px 空白", "[狀態與回饋] home-empty：行事曆無活動時是大片空白", "[狀態與回饋] chronology-error、chronology-empty：沒有重新載入按鈕", "[動畫與轉場] concert-player、video-strip：播放視窗先出現，背景遮罩較晚跟上", "[動畫與轉場] chronology-jump 與 calendar-loading：頁內跳轉行為不一致，開啟錨點網址會先捲過首頁", "[一致性] discord-copied 與 donate-copied：已複製狀態的樣式不同", "[一致性] home 橫幅的「竹夢初聲」字體與演出頁海報標準字不同", "[間距與版面] finance：百分比沒有對齊成欄"]}
```
