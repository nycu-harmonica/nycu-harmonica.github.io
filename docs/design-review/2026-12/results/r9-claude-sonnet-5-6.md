# 竹韻口琴社官網設計評審

一句話總評：這是一個完成度高、品牌清楚、狀態處理特別扎實的社團網站；主要扣分在對外內容還帶著整理用語、放大文字與手機曲目列的斷行，以及少數版面與導覽的不一致。

整體分數：7.8 / 10

| 項目 | 分數 | 證據（狀態 ID、尺寸、看到的事實） |
|---|---|---|
| 資訊層級 | 8.5 | `home` desktop／mobile：首屏依序是校名、社名、「零基礎也歡迎」、金色「加入社團」與次要的「接下來的活動」，緊接「定期社課」「參加資格」兩欄。`participate` 用「想先試試看／已經決定加入」分成兩條路。`donate` 主標、主按鈕、公開帳務連結的主次清楚。 |
| 字體排印 | 7.4 | 字重與標題階層清楚，演出頁的宋體與海報相配。但 `home` mobile 活動標題斷成「全國／賽寒訓」「比／賽決賽」；`large-donate` 按鈕斷成「開啟捐／款表單」；`concert-shows` mobile 曲名「Duet No. 4」佔三行；首頁「確認115學年度」缺中英數間距，其他頁寫「115 學年度」。 |
| 色彩 | 8.3 | 深青加金橘貫穿導覽、按鈕、頁尾、`discord`、`join`、`screen`。`home-dark`、`chronology-dark`、`finance-dark`、`donate-dark` 層次仍分明，金色主按鈕依然突出。`concert` 深藍到暮色的海報配色自成一套且協調。一般頁面的淺色背景與卡片略平，個性主要靠首屏。 |
| 間距與版面 | 7.8 | 1440 寬固定約 1140 的內容欄，對齊穩定；`finance` desktop 雙欄、`donate` 三欄得宜。沒看到橫向溢出或重疊。`home-empty`、`home-calendar` desktop 右欄海報卡結束後或左欄內容變短時留下大塊空白；`chronology` desktop 列右側大量空白。 |
| 一致性 | 8.0 | 膠囊按鈕、細框圓角卡、`→` 站內與 `↗` 外部連結的用法一致，`discord`、`join`、`not-found` 同一套。`concert` 另有導覽與按鈕樣式（依說明屬刻意）。`concert-shows` 曲目縮圖有的是封面、有的是深藍空框；`screen` 用方形社徽與另一句標語。 |
| 資訊密度 | 7.7 | `home` desktop 一屏半看得到活動、演出回顧與社團介紹；`chronology` desktop 一屏約 30 筆仍可掃讀。`chronology` mobile 86 筆全展開，頁面很長；`donate` mobile 兩張卡重複同一信箱與「複製信箱」。 |
| 導覽 | 7.8 | 桌面導覽有目前位置底色與金線，`home-menu-open` 清楚，`chronology-jump` 的年代列黏在頂端，`finance` 有「← 支持竹韻」。但 9 個項目混合頁面、頁內錨點與對話窗；`concert` 只有「竹韻首頁」能回主站（頁尾除外）。 |
| 狀態與回饋 | 8.7 | `chronology-error`／`-empty` 寫明備份日期並給「重新讀取」；`home-error`、`donate-form-error` 有原因、重試與替代路徑；`concert-guestbook-*` 的載入、失敗、空、已送出、送出失敗都有；`agent-error`、`agent-blocked` 給下一步。小瑕疵：`discord-error` 沒有重試（邀請鈕仍可用，影響低）。 |
| 響應式 | 7.7 | mobile 多為重新編排（首頁照片移到按鈕下、年代改圓鈕、行事曆換清單檢視），tablet 合理，看到的畫面沒有橫向溢出。200% 放大時 `large-agent` 回答區只剩約三行，`large-donate` 步驟編號各佔一行、按鈕字被拆開。 |
| 文案 | 7.5 | 整體親切具體（「零基礎也歡迎」「讓第一次吹口琴的同學，也能上台合奏」），錯誤訊息是人話。但首頁活動直接顯示行事曆原始標題（「確認…賽程公告」「（待公告）」「[揪聽]」）；`chronology` 的來源寫「Hermes 社史整理」「Club Portal」。 |
| 無障礙 | 7.3 | mobile 按鈕與選單點擊範圍大，狀態圓點都配文字，內文連結多有底線，`guestbook-send`、`chronology-filter` 看得到焦點框。扣分：`large-agent` 閱讀空間過小；desktop 次要說明與 `concert-credits` 字偏小；灰字偏淡。鍵盤焦點在其他控制項上沒有畫面可驗證，對比只憑目視。 |
| 動畫與轉場 | 7.2 | 依 `motion/` 分格圖：`concert-tabs` 平順捲到場次，減少動態時直接跳轉並標示第 1 首；`video-strip` 一般模式多一顆暫停鈕、減少動態時不自動捲；`guestbook-send`、`chat` 有清楚的進行中回饋。`phone-menu` 只有遮罩淡入、面板瞬間出現；`calendar-loading` 展開時版面直接跳；`chronology-filter` 直接換內容。 |

要保留的優點：
- 首頁首屏加「定期社課／參加資格」兩欄：新生最想知道的時間、地點、資格一眼就有（`home` desktop／mobile）。
- 外部資料的退路做得完整：顯示備份日期、重試、替代連結，不讓畫面空掉（`chronology-error`、`home-error`、`donate-form-error`、`agent-blocked`）。
- `participate` 的雙路徑卡片，搭配時間地點、費用、借琴與常見問題，決策資訊集中。
- 公開帳務：三個總數加分類橫條與百分比，手機與深色都好讀（`finance`）。
- `concert` 頁有強烈的演出記憶點：海報主視覺、雙場切換、節目單、播放器上一首／下一首、相簿拼貼、製作名單。
- `screen`／`screen-song` 大字、高對比、「正在演奏」雙重標示，QR 與短網址清楚，適合現場投影。

問題清單（由嚴重到輕微）：
1. [文案] [`home`] [desktop／mobile] 「接下來的活動」直接用行事曆原始標題：「確認115學年度全國學生音樂比賽決賽賽程公告」「…團體預定期間（待公告）」「[揪聽]…」 —— 四筆中有兩筆看起來是幹部待辦或未定事項，訪客分不出能不能參加，首頁像內部行事曆 —— 為公開清單另寫標題，待辦類不列出，並區分「社團演出／推薦去聽／比賽時程」。
2. [無障礙] [`large-agent`、`chat-large-text`] [large] 放大 200% 後回答只露出約三行，標題列、兩行高的輸入框（「輸入問／題」）與「清除對話」佔掉大半 —— 需要放大文字的人幾乎無法讀完答案 —— 窄寬時改全螢幕、壓低標題與輸入區、縮短佔位字。
3. [字體排印] [`large-donate`、`large-participate`、`large-home`] [large] 出現「開啟捐／款表單」「來旁聽一／堂社課」「從第一個音到登／台合奏」；捐款步驟的編號各自獨佔一行 —— 主要按鈕與標題被拆詞，閱讀吃力 —— 以語意斷行（auto-phrase 或手動分詞）、放大時減少巢狀內距，編號與文字保持同列。
4. [響應式] [`concert-shows`、`concert-shows-nthu`] [mobile] 右側「名單」欄佔去約四分之一，「Duet No. 4／in F Major,／F. 57 (I, III)」「狂暴之海 A／Stormy Sea」被拆得很碎 —— 節目單是現場觀眾最常看的內容 —— 把「名單」收進曲目卡右下或整列可展開，讓曲名用滿寬度。
5. [文案] [`chronology`、`motion/chronology-jump`] [desktop／mobile] 來源連結寫「Hermes 社史整理（2026/08/12）」「Club Portal」 —— 讀者不知道那是什麼，削弱「每筆附來源」的可信度 —— 改用讀者看得懂的來源性質與名稱，例如「社史整理稿」「舊社團網站」。
6. [文案] [`donate`] [desktop／mobile] 匯款方式要先開 Google 表單才看得到；捐款區沒有收據或抵稅的說明；公開帳務顯示「−6,396」卻沒說差額如何支應 —— 校外與老社友在掏錢前會猶豫 —— 頁面上直接交代匯款方式或至少管道、收據政策，帳務旁加一句差額說明。
7. [一致性] [`concert-shows`] [desktop／mobile] 曲目縮圖部分是專輯封面、部分是深藍空框，「勇者」幾乎全白 —— 看起來像圖片沒載到 —— 缺圖時用一致的海報元素替代圖，過淡的封面加邊框。
8. [導覽] [全站、`concert`] [desktop／mobile] 主導覽把頁面、首頁錨點（行事曆）、頁內區段（聯絡與邀演）與對話窗（詢問竹韻）排在同一層，「社團介紹」進去標題是「關於竹韻」；`concert` 換成另一套導覽 —— 使用者難以預期點下去會發生什麼、也不易跨頁 —— 「詢問竹韻」改成工具型入口、名稱與頁標對齊，演出頁導覽保留少量主站入口。
9. [間距與版面] [`home-calendar`、`home-empty`] [desktop] 行事曆展開後右欄海報卡下方留下約一個行事曆高的空白；沒有活動時左欄只剩一張小卡，右側海報高出一大截 —— 版面像缺了東西 —— 展開時行事曆跨兩欄或把海報移到下一列；空狀態讓兩欄等高或改單欄。
10. [無障礙] [`concert-credits`、`agent-open`、`discord`、`chronology-filter`] [desktop／mobile] 名單、贊助註記、隱私提醒、估算說明偏小偏淡，篩選後停用的年代圓鈕幾乎看不見 —— 年長社友閱讀與辨認可按狀態較吃力 —— 次要文字下限提高到約 14–15px、加深灰階，停用狀態另附筆數或更清楚的樣式。
11. [動畫與轉場] [`motion/phone-menu`、`calendar-loading`、`chronology-filter`、`chronology-jump`] [mobile] 選單面板瞬間出現、只有遮罩淡入；行事曆展開與篩選直接跳版；減少動態時跳到年代也一併拿掉標題底色提示 —— 轉場節奏不一，少了位置線索 —— 面板與展開加 150–200ms 的一致過渡；減少動態時保留靜態的標題高亮。
12. [文案] [`home`、`about`、頁首] [desktop／mobile] 首頁寫「1960 年代的交大口琴社」，頁首與關於頁寫 1968；首頁中英數間距不一 —— 老社員會注意到年代說法不一 —— 統一寫「1968 年」並套用一致的排版規則。

## 評審範圍

- 看完：`boards/` 全部 47 張；`motion/` 全部 14 張分格 png（含一般與減少動態兩排）。
- `full/` 只抽看 9 張：`home_desktop`、`home_mobile`、`chronology_desktop`、`concert_desktop`、`concert-shows_desktop`、`concert-album_mobile`、`donate_desktop`、`large-home_large`、`large-concert_large`。其餘原圖沒有逐張開。
- 沒有播放任何 `.webm`（28 支）。動畫分數只依分格圖判斷，緩動曲線、掉格、自動捲動的實際觀感沒有驗證。
- 沒有畫面可驗證：多數控制項的鍵盤焦點與 hover、螢幕閱讀器行為、實測對比值與觸控尺寸。字級與對比為目視估計。
- 沒有讀 repo、git 紀錄、記憶、其他資料夾或網路，沒有開子代理。

```json
{"overall": 7.8, "scores": {"資訊層級": 8.5, "字體排印": 7.4, "色彩": 8.3, "間距與版面": 7.8, "一致性": 8.0, "資訊密度": 7.7, "導覽": 7.8, "狀態與回饋": 8.7, "響應式": 7.7, "文案": 7.5, "無障礙": 7.3, "動畫與轉場": 7.2}, "issues": ["[文案][home][desktop/mobile] 「接下來的活動」直接顯示行事曆原始標題（確認…公告、待公告、[揪聽]），像內部待辦，訪客分不出能否參加", "[無障礙][large-agent][large] 文字放大 200% 時問答回答區只露出約三行，輸入框與標題佔掉大半", "[字體排印][large-donate/large-participate/large-home][large] 按鈕與標題拆詞斷行（開啟捐／款表單、來旁聽一／堂社課），步驟編號獨佔一行", "[響應式][concert-shows][mobile] 「名單」欄擠壓曲名，長曲名被拆成三行", "[文案][chronology][desktop/mobile] 來源寫「Hermes 社史整理」「Club Portal」等讀者看不懂的內部名稱", "[文案][donate][desktop/mobile] 匯款方式要開表單才看得到、沒有收據說明，帳務差額 −6,396 沒有解釋", "[一致性][concert-shows][desktop/mobile] 曲目縮圖有封面有空框，部分近乎全白像沒載到", "[導覽][全站/concert][desktop/mobile] 主導覽混合頁面、錨點與對話窗，名稱與頁標不一，演出頁換另一套導覽", "[間距與版面][home-calendar/home-empty][desktop] 兩欄高度落差造成大塊空白", "[無障礙][concert-credits/agent-open/chronology-filter][desktop/mobile] 次要文字偏小偏淡，停用的年代圓鈕幾乎看不見", "[動畫與轉場][motion][mobile] 選單面板、行事曆展開、篩選直接跳版；減少動態時年代跳轉失去高亮提示", "[文案][home/about][desktop/mobile] 創社年代「1960 年代」與「1968」說法不一，中英數間距不一致"]}
```
