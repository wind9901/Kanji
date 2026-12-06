# かんじノート（Boox 用 日本小學漢字・假名書寫練習）

給 Boox 電子書閱讀器用觸控筆練字的 Android App。完全離線，不需要網路。

## 功能

- **可選年級**：1～6 年級（學年別漢字配當表，含 2020 年新增的都道府縣用字），可開關「複習低年級」與「平假名・片假名」
- **每日練習 30 題**：像作業本一樣的田字格，每題寫 10 次，第一格是淺灰色引導字可以描寫
- **漢字＋假名一起練**：讀音格放在漢字格正上方（像振り仮名），每次都寫漢字和讀音（山→やま、図書室→としょしつ）；格子太小時自動分成兩頁。也可在設定改成只寫漢字
- **假名只看認不認得出來**：假名格（讀音、送假名、假名題）不列入分數，認得出來標 ○，寫錯或看不出來才標 ？並提醒
- **題目不只單字**：單一漢字、漢字＋送假名（例：買う、上げる）、熟語（例：学校、図書室）、假名。熟語約 2900 個，取自 JMdict 的常用詞
- **音讀・訓讀穿插**：同一個漢字連續出訓讀和音讀各一題（例：食べる → 食事、歩く → 歩道），練習畫面會標示「くんよみ／おんよみ」
- **評分**：每一格都會打分數（0～100），按「さいてん」顯示。家長可用滑桿自由調整嚴格度（0 最寬鬆～100 最嚴格，40 為標準）、練習及格線、測驗每字及格分數，另有筆畫數檢查、分數比重，並可在設定裡「試寫看看」即時確認
- **學習紀錄＋PDF**：家長設定最上方「查看孩子寫的字」，可回顧每天孩子實際寫的每一格（永久保留）。每天的紀錄自動整理成 PDF，存到「Documents/かんじノート」，寫完回到主畫面或離開 App 時自動更新；也可手動產生單日或整個月合併的 PDF，跨月時會自動整理上個月的合併檔
- **測驗模式**：每天必考 15 題，看讀音寫出漢字；寫錯的字之後在練習和測驗中出現率會提高
- **每日一句**：上一行描寫、下一行自己寫
- **零用錢**：練習、測驗、例句都完成，且今日分數 ≥ 80 分，就會出現「ごほうび」畫面；家長輸入 PIN 確認後蓋章並留下紀錄
- **學習夥伴**：孩子可在主畫面「なかまを かえる」自己選，每 7 天能換一次（家長設定可隨時換）。12 種手繪線稿動物（ペンギン、くま、ねこ、きつね、いぬ、うさぎ、ライオン、ぞう、さる、きりん、りす、ぶた），可以摸摸、餵飯、一起玩；練習中寵物只會在角落加油，無法互動。寫越多可以拿到飯和經驗值，Lv3 蝴蝶結、Lv6 星星、Lv10 皇冠；肚子餓、吃飯、玩耍、晚上想睡都有不同表情
- **家長設定**（中文，PIN 預設 0000）：年級、每日份量、零用錢金額、及格分數、觸控筆模式、領取紀錄、常錯的字

今日分數 ＝ 練習平均 ×30% ＋ 測驗答對率 ×60% ＋ 例句 ×10%（比重可在家長設定調整）

## 取得 APK

這個專案用 GitHub Actions 自動打包：

1. 在 GitHub 建一個 repo（建議 Private），把整個資料夾推上去
2. Actions 會自動執行「Build APK」（約 3～5 分鐘）
3. 完成後在 repo 的 **Releases → latest** 下載 `KanjiNote.apk`
   （公開 repo 可在 Boox 瀏覽器直接開 `https://github.com/<帳號>/<repo>/releases/latest/download/KanjiNote.apk`）

也可以用 Android Studio 開啟資料夾直接 Build。

> APK 使用專案內的固定簽章（`app/kanjinote.keystore`），之後更新版本可以直接覆蓋安裝，學習紀錄不會消失。

## 安裝到 Boox

1. 把 APK 傳到 Boox（瀏覽器下載、BooxDrop、USB 都可以）
2. 用 Boox 的檔案管理開啟 APK → 允許安裝未知來源 → 安裝
3. **建議**：在 Boox 的「App 優化／E-Ink Center」把本 App 的重新整理模式設成「快速（Speed / A2）」或「平衡」，寫字會比較跟手；也可以關掉 App 的全域手勢以免寫字時誤觸

觸控筆設定預設為「自動」：一偵測到觸控筆，就會忽略手指觸控（防手掌誤觸）。如果筆寫不出字，請到家長設定改成「手指也可以」。

## 專案結構

```
app/src/main/assets/www/   App 本體（HTML/JS，WebView 載入）
  app.js      畫面與流程、出題、寵物
  scorer.js   手寫評分（骨架化＋方向比對＋筆畫數）
  pets.js     寵物顯示與心情
  pets/        寵物插圖（自動產生，tools/build_pet_images.py）
  pets_data.js 心情・食物・裝飾圖示（自動產生，tools/build_pets.py）
  data.js     題庫（自動產生）
  fonts/      Klee One 教科書風字型（SIL OFL 1.1，已裁切）
app/src/main/java/...      Android 外殼（WebView＋存檔）
tools/                     產生題庫與字型的腳本
```

修改題庫：編輯 `tools/content.py`（熟語、例句）後執行 `python3 tools/build_data.py`。
常用詞清單 `tools/words.json` 由 `tools/build_words.py` 從 JMdict（PyPI 套件 jamdict-data 內的 jamdict.db）產生。

## 授權與資料來源

- 字型：Klee One © Fontworks Inc.（SIL Open Font License 1.1）
- 寵物插圖：由使用者提供的手繪線稿（tools/pets_src/pets_sheet.png，以 tools/build_pet_images.py 切割）
- 心情・食物・裝飾圖示：Noto Emoji © Google（Apache License 2.0），透過 Iconify 套件取得
- 漢字讀音・筆畫：kanji-data（davidluzgouveia, MIT），源自 KANJIDIC
- 學年配當：textlint-rule-ja-kyoiku-kanji（MIT）
- 熟語・送假名詞・讀音：JMdict © Electronic Dictionary Research and Development Group（CC BY-SA 4.0），`tools/words.json` 與 `data.js` 中由其衍生的部分同樣以 CC BY-SA 4.0 提供，並依 2020 年學習指導要領把都道府縣用字調整到四年級
