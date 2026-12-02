# AI MIDI Generator V1.0

Independent browser-based MIDI generator. Open index.html or enable GitHub Pages from Settings > Pages > Deploy from a branch > main / root.

Supports 1–16 musical tracks plus a tempo track, 30–240 seconds, Gemini two-stage single-track / three-stage multi-track generation, and an explicitly non-AI offline demo. Enter your own Gemini API key in the browser; it is not persisted. Model ID is configurable. Shared Cloudflare proxy, global rate limiting, advanced counterpoint and live Gemini integration tests are pending. The basic engine uses diatonic chord tones, motif repetition, register adjustment and velocity envelopes. MIDI format 1, 480 PPQ. No playback or editing.

## Cloudflare Worker — 必須另外部署

GitHub Pages 只部署靜態前端，不會執行或部署 Cloudflare Worker。後端原始碼位於 `cloudflare/worker.js`，必須獨立部署至 Cloudflare Workers，服務名稱 `ai-midi-generator-api`。

1. 在 Cloudflare Workers 建立或選擇該 Worker，部署 `cloudflare/worker.js`。
2. 設定 Secret `GEMINI_API_KEY`，不得提交真實金鑰至 GitHub。
3. 設定 Rate Limiting bindings：`IP_LIMIT`（6 requests/60s，namespace 27101）、`GLOBAL_LIMIT`（12 requests/60s，namespace 27102）。後者為各執行地點限制，非全球硬上限。
4. 啟用 workers.dev，確認 `/health`，並測試前端生成。
5. 前端 API URL 為 `https://ai-midi-generator-api.liesharn.workers.dev/generate`；若部署到其他帳號，需同步修改 app.js 與 Worker 的允許來源。

目前前端 V1.1.0，後端 V1.0.3；無需使用者輸入金鑰或存取碼。GitHub 提交不會自動更新 Worker。

## V1.2.1 雙引擎
Cloudflare Worker 必須另外部署。新增 Workers AI binding `AI`，備援模型 `@cf/meta/llama-3.1-8b-instruct`。Gemini 請求失敗時切換，保留既有 rate limits。Workers AI 用量依帳號方案計費，不保證免費。前後端均為 V1.2.1。

## V1.2.2
替換已停用的 Llama 3.1 8B，依序使用 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`、`@cf/meta/llama-3.2-3b-instruct`。Worker 須另外部署，保留 AI binding 及原限流設定。

## V1.2.3
修正 Workers AI JSON Markdown fence 解析、支援帶說明文字的 JSON 物件，拒絕不完整 JSON 並切換備援模型。後端必須另外部署。

## 強制發版規範 / Release checklist

每次軟體發版均須同步發布前端與 Cloudflare Worker 原始碼至同一 GitHub repository，即使後端未變更也須核對部署版本與 `cloudflare/worker.js` 一致。Cloudflare Worker 必須另外部署；GitHub Pages 不會部署後端。不得提交 Secret 或 API Key。

- [ ] 更新前端版本與快取版本參數
- [ ] 核對 Cloudflare 實際部署原始碼並同步至 `cloudflare/worker.js`
- [ ] 若後端變更，獨立部署 Cloudflare Worker
- [ ] 更新版本紀錄及部署說明
- [ ] 驗證前後端及 MIDI 生成，記錄未完成測試

## V1.3.0
前端新增旋律來源：AI、卡農八音主題片段、音符文字、MIDI 音軌、未壓縮 score-partwise MusicXML。鎖定模式循環原音高及節奏至指定長度，尾端可能截斷；變奏模式保留首段；自由模式將前48音提供 AI 參考。匯入不保留原速度、音色或完整演奏控制。Cloudflare 後端維持 V1.2.3，已比對部署原始碼與 GitHub 一致；後端需獨立部署。尚未完成瀏覽器及實際 MIDI 測試。

## V1.3.1
移除內建卡農主題片段選項及其專用輸入分支；保留文字描述的卡農編曲、MIDI、MusicXML、音符文字與 AI 自動創作。後端維持 V1.2.3。

## V1.3.2
MIDI/MusicXML 匯入自動讀取首個調號、速度、拍號；缺調號時依選取音軌音高時值分布推估大小調。缺速度或不支援速度範圍時設 AI 自動；缺拍號或不支援拍號設 AI 自動。可手動覆寫。不保留中途變速、轉調或變拍。後端 V1.2.3 原始碼已核對一致。尚未完成實際匯入測試。

## V1.3.3
Gemini 與 Workers AI 均在後端解析及驗證規劃、旋律、配器資料；非法 JSON 或欄位型別觸發備援。不猜測非法音符。前後端 V1.3.3，後端獨立部署。

## V1.4.0
鎖定原曲模式採本機規則編曲，保留選取軌及其他參考軌（合併至第二軌），每半拍依全部原曲音符推估三和弦，新增聲部採音域與最小移動限制、部分不協和及平行完全音程篩選。此模式不呼叫 AI；其他模式維持原引擎。16 軌最後一軌目前留空。後端 V1.3.3 已核對原始碼一致，獨立部署。尚未完成實際 MIDI 回歸測試。

## V1.4.1
新增編曲風格選單：自動、古典交響、室內樂、鋼琴、流行、爵士、搖滾、電子、氛圍、民謠。指定風格套用 GM 配器，AI 模式亦加入風格提示。鎖定原曲模式自動仍採古典預設，尚無各風格專用節奏或和聲規則。後端 V1.3.3 不變，原始碼已核對一致，獨立部署。尚未完成瀏覽器及 MIDI 回歸測試。

## V1.4.2
任何表單操作清除下載連結並釋放 Blob URL；生成期間若設定變更，禁止發布過期結果。下載連結自身除外。後端 V1.3.3 原始碼核對一致，無須重新部署。尚未完成瀏覽器回歸測試。

## V1.5.0
獨立 rhythm-engine.js，依小節旋律密度及力度、段落位置推估強弱，支援風格節奏、變化、過門、人性化與爵士 swing。新增五項 UI 設定。鼓組占最後一軌，至少需兩軌；兩軌時原伴奏不另保留。非鎖定模式以預設能量曲線生成鼓組。尚無語意段落辨識或完整回歸測試。後端 V1.3.3 原始碼已核對一致，無須重新部署。

## V1.5.1
移除首頁卡農專用說明。提示詞明確指定鼓組起止小節時，由本機解析優先覆寫 AI 規劃；「第五小節以後」解讀為第六小節起，「第五小節開始」為第五小節起。節奏引擎限制鼓組起音時間。後端 V1.3.3 原始碼核對一致，無須重新部署。尚未完成實際 MIDI 回歸測試。

## V1.5.2
支援提示詞指定數字小節列表及範圍的鼓組過門，例如「6,7,8,9,10加上鼓組過門」。指定列表取代自動過門，於指定小節最後一拍生成 fill，仍受鼓組起止與啟用限制。後端 V1.3.3 已核對一致。尚未完成實際 MIDI 回歸測試。

## V2.0.0
新增 timeline-engine.js，AI 將自然語言轉為編曲 DSL，前端驗證小節範圍、樂器及動作，支援 enable/disable/solo/drumFill/transition/crescendo/diminuendo/break。顯示編譯後 JSON 與不支援項目。Main A–D 為初步節奏變化；未實作完整 FSM、轉調、變速、語意段落辨識、逐指令實測報告或生成前確認。既有鼓組起止規則仍優先限制。鎖定模式增加一次 AI 呼叫（合計兩次）。後端 V1.3.3 原始碼核對一致，無須重新部署。未完成瀏覽器及 MIDI 回歸測試。

## V2.1.0
新增 music-analysis.js：參考旋律每小節密度、力度及音級分布供 LLM 推估語意段落，驗證完整連續覆蓋；不確定時可回 unknown。鎖定原曲新增七和弦候選及聲部移動、交叉、平行完全音程成本；非完整古典對位法，其他模式未全面重構。AI 生成前顯示 JSON 並要求確認或取消；修改輸入取消確認。離線測試不需確認。後端 V1.3.3 原始碼核對一致，未重新部署。未完成實際瀏覽器與 MIDI 回歸測試。

## V2.1.1
改善 MIDI 匯入：排除空音軌、自動選取音符最多的有效音軌、允許重選同一檔案、顯示錯誤及防止過期讀取。JavaScript 語法檢查通過；未重現使用者原始檔案或實際瀏覽器測試。後端不變。

## V2.2.0
自然語言時間軸優先於舊鼓組關鍵字解析，新增半音移調、速度事件及漸變、力度倍率、延遲進入。保留生成前確認及未支援警告。四項時間軸單元測試及 JS 語法檢查通過；未完成實際 AI/MIDI 瀏覽器回歸測試。移調不更新中途調號，變速會改變實際秒數，尚不支援任意自然語言或完整音樂規則。後端原始碼核對一致。

## V2.2.1
未明確提及速度相關詞時移除 AI tempoChange，高潮及力度不得自行改 BPM。語法檢查通過；使用者 MIDI 確認 72→88→104→120 BPM，尚未完成新版端到端測試。後端核對一致。
