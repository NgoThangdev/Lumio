# Lumio Phase 1: việc còn lại và điểm chưa chắc

> Cập nhật lần cuối 08/12/2026. Nguồn ban đầu là bản bàn giao từ phiên làm việc với Codex, đã đối chiếu với repo (HEAD `9831a4f`).
> Khi xong hoặc đổi một mục thì cập nhật file này. Không tạo handoff mới.
> Quy ước nhãn: **ĐÃ CHỐT** = chủ dự án đã đồng ý; **ĐỀ XUẤT** = chưa được duyệt, không tự làm; **KHÔNG CHẮC** = chưa đủ bằng chứng.

Thứ tự nguồn khi cần quyết định: master prompt → `phase-1-scope.md` → contract và source. Các tài liệu slice cũ không chứng minh một chức năng vẫn còn thiếu.

## Hiện trạng

Source đã có các phần sau. Chi tiết xem các file `apps/api/*_CONTRACT.md`.
- Nền tảng: auth, membership, invite, xoá household (xoá ngay hoặc chờ 7 ngày).
- Tồn kho: catalog, Add Item, 3 tracking mode, FEFO, opened stock, Correct, Undo, archive/restore.
- Dự đoán và cảnh báo: stock intelligence, Needs Attention.
- Mua sắm: Shopping Trip, pre-shopping check, Skip/Move, Quick Purchase, Finish.
- PWA và thông báo: PWA, notification preferences, Push.

Việc "có code" khác với "đã xác minh". Hãy phân biệt: có trong source, build qua, e2e qua, đã thử trên trình duyệt, đã xác minh trên production.

## Todo

`T01`–`T08` là **ĐỀ XUẤT** từ đợt audit refactor ngày 12/11/2026. Mới có T02 và T03 được duyệt làm.

| Mã | Việc | Trạng thái | Phụ thuộc |
|---|---|---|---|
| T01 | Chốt phạm vi đợt refactor đầu và làm baseline: xác minh branch, chạy unit test và e2e trên DB cách ly | Xong, đã merge `2d02b3c` (09/12/2026). Orca task `t01-isolated-test-db`: biến `TEST_DATABASE_URL` (DB tên kết thúc `_test`, chỉ localhost); `node apps/api/scripts/test-db.mjs prepare|reset`; API e2e có setup file guard; Playwright tự chạy API cổng 3100 và Vite 5174 trên DB test. Đã tạo `lumio_test`, migrate deploy 26/26. Baseline: API e2e 162/162 qua (27 file), Playwright 5/5 qua; `pg_stat_database` cho thấy ghi vào `lumio_test`. Thiếu `TEST_DATABASE_URL` thì Playwright từ chối. Root `.env` local đã thêm `TEST_DATABASE_URL` | – |
| T02 | Phân loại tài liệu hiện hành và tài liệu lịch sử. Trích checklist acceptance còn giá trị, thêm index, rồi mới archive. Không xoá migration, contract, spec gốc | Xong, đã merge vào `develop` qua PR #10 (08/12/2026; `main` chưa có): đã xoá 9 doc slice/design lịch sử, chuyển checklist chưa thử sang T10 và quy tắc deep link sang `NOTIFICATIONS_CONTRACT.md`, sửa câu lỗi thời trong `AGENTS.md`, `conventions.md`, `design-system.md`; xoá code thừa (`DisabledPushTransport`, type `RecentActivity`, devDependency `source-map-support`). Thêm `INVENTORY_ACTIONS_CONTRACT.md` (config, Use, route state) và `AUTH_CONTRACT.md` (auth, tạo household, `/api/ready`) cho phần trước đây chỉ có trong doc lịch sử; bổ sung route và mục Settings trong `architecture.md`, health check và workflow migration trong `deployment.md`; thêm `README.md` gốc làm index | T01 |
| T03 | Sửa cảnh báo React Effect / draft-state theo từng flow, không ghi đè input của người dùng | Xong trên nhánh `refactor/ui-updated` (09/12/2026), lint web còn 0 cảnh báo. BrowserPushSection merge ở `26ef4dd`. NotificationPreferences lấy lại diff của task Orca cũ (task đó dựa trên nhánh cũ nên đã bỏ). ShoppingPage chỉ lưu entry người dùng sửa, nên draft theo dữ liệu trip mới nhất; sửa luôn lỗi draft lấy từ cache cũ. StockCheckPanel reset theo revision lúc render. Đã thử trên trình duyệt headless: lưu preferences, nhập số lượng và Purchased (API lưu đúng). StockCheckPanel chưa thử trên trình duyệt | T01 |
| T04 | Tách dần `InventoryService` theo Use/Open/Restock/Create. Giữ transaction, lock, order, API | ĐỀ XUẤT | T01, test FEFO và concurrency |
| T05 | Tách dần `ShoppingService` theo import/entry/Finish/archive. Giữ snapshot, Move, idempotency | ĐỀ XUẤT | T01, T04 |
| T06 | Tách `HouseholdsService` theo access/settings/invite/deletion. Giữ gate pending và purge an toàn | ĐỀ XUẤT | T01 |
| T07 | Thử chuẩn hoá contract FE–BE trên một flow trước khi chọn shared types hay OpenAPI client (`packages/shared` đang trống) | ĐỀ XUẤT | T01, contract ổn định |
| T08 | Đo bundle rồi cân nhắc lazy-load route. Không đổi chỉ vì có warning | ĐỀ XUẤT | T01 |
| T09 | Cho phép đổi tracking mode sau khi đã tạo item. Cần quyết định nghiệp vụ cho từng hướng chuyển (batch, history, shopping) trước khi viết migration hay code | ĐÃ CHỐT nhu cầu và hướng xử lý (09/12/2026). Đã merge `9dc06ee` (Orca `--accept-reviewed`, vì run dừng `budget_exceeded` trước QA web và Opus review; đã review và chạy lại check bằng tay): `PUT /:itemId/tracking-mode`, form Admin trên Item Detail. API unit 215 qua, API e2e 163/163 và Playwright 5/5 qua trên `lumio_test`, build/lint qua; chưa thử trên trình duyệt. Đã bỏ thay đổi của worker làm check PENDING thành STALE sau mọi thao tác kho (đổi hành vi chung, không cần cho T09). Endpoint riêng, chỉ Admin, có `expectedStockRevision`, chạy trong một transaction; ghi `InventoryItemChange`, tăng `stockRevision` (Undo cũ hết hiệu lực, stock check thành STALE). QUANTITY → state mode: người dùng nhập trạng thái mới, batch đưa về 0 không tạo inventory action; bản ghi `InventoryItemChange` loại `MODE_CHANGE` lưu ảnh chụp batch trong `before` (hướng A, 09/12/2026, vì `InventoryActionType` không có loại correction và không đổi schema). State mode → QUANTITY: nhập số lượng, đơn vị, hạn dùng, location như Add Item (được đổi `primaryUnit`). FIVE_LEVEL → PRESENCE: EMPTY thành không có, mức khác thành có, giữ `backupCount`. PRESENCE → FIVE_LEVEL: người dùng chọn mức. Chặn khi item đang trong trip DRAFT/SHOPPING (trả `tripIds`); chặn khi item đã archive. Giữ cấu hình của mode cũ; dự đoán chỉ dùng lịch sử từ lúc đổi mode. `ITEM_LIFECYCLE_CONTRACT.md` vẫn ghi Edit không đổi mode | quyết định sản phẩm |
| T10 | Hoàn thiện acceptance trên trình duyệt: auth/role, invite, offline, Push, Add Item expiry, Shopping Move, stock-check stale/batch/multi-location. Các nhánh chưa thử trong lượt acceptance 26/10/2026: role Admin/Member, invite và session hết hạn, offline, đăng ký Push, Shopping cho item không phải quantity, Move/carryover, snapshot gợi ý không rỗng, lỗi 409 thô của Check Location, `BATCH_DETAIL_REQUIRED`, cô lập nhiều location, sửa tồn kho từ Item Detail. Add Item: hạn dùng hiện trên form nhưng đọc lại thành null, chưa rõ mất ở đâu. Kiểm tra nhánh nào đã thử sau 26/10/2026. **09/12/2026:** thêm bộ Playwright mobile `apps/web/e2e` (Orca task `t10-playwright-acceptance`, đã merge `5e0430c`), chạy bằng `LUMIO_E2E_ALLOW_LOCAL=1 npx playwright test -c apps/web/playwright.config.ts`, mỗi lần chạy tạo fixture `e2e-<runId>` mới và không dọn. Kết quả 5/5 qua, hai lần liên tiếp, trên `lumio_local`: hạn dùng của Add Item giữ đúng qua API và Item Detail (lỗi null không tái hiện); Member không thấy Danger zone và ô sửa tên household, Admin thấy; Purchased lưu đúng số lượng; Confirm ở Location check bỏ trạng thái Pending. Còn lại: invite/session hết hạn, offline, Push, Shopping cho item không phải quantity, Move/carryover, snapshot gợi ý, 409 của Check Location, `BATCH_DETAIL_REQUIRED`, nhiều location. Phát hiện thêm: `AddItemForm.tsx:32` có câu tiếng Anh viết cứng ("Choose a category…") | Xong một phần | fixture, tài khoản thử |
| T11 | Xác minh deploy live: migration trên Neon, proxy `/api` và cookie trên Cloudflare, API và notification trên Render | Xong một phần. Chưa có kiểm tra live | quyền truy cập platform |
| T12 | Quyết định có bật Render Cron để purge household không. Chạy dry-run trước; cần duyệt riêng trước khi chạy `--execute` | Xong một phần. CLI có trong source | T11 |
| T13 | Thử Push end-to-end trên thiết bị thật và bật automation production có kiểm soát. Không tự bật | Xong một phần | T11, VAPID |
| T14 | Dịch `suggestedReason` của Shopping đã lưu và các thông báo lỗi HTTP còn tiếng Anh | Xong một phần | quyết định sản phẩm, T07 |
| T15 | Demo seed tái lập được theo master prompt §49. Không seed production | Xong một phần | T01, DB riêng |
| T16 | Phần polish chưa xác minh: shopping reminder, trigger cho household event, Undo cho Restock/Open/Shopping, bấm thông báo mở quick action, test FE tự động | Chưa quyết định | ưu tiên sản phẩm |
| T17 | Rà UI/UX theo chuẩn (`web-design-guidelines`) và sửa từng màn, giữ phong cách kawaii/sage. Chi tiết ở mục T17 bên dưới | Task A–I đã xong trên nhánh `refactor/ui-updated` (09/12/2026), chưa merge `develop`. H–I đã thử trên trình duyệt headless; chưa thử trên điện thoại thật | – |

Đề xuất thứ tự: chủ dự án chọn T01–T02 làm đợt đầu. Không tự triển khai toàn bộ danh sách.

## Kế hoạch hoàn thiện Phase 1 (ĐÃ CHỐT 09/12/2026)

Code giao Orca (worker Codex); phiên Claude chỉ triage, QA, review, chạy e2e/trình duyệt. Quyết định nghiệp vụ, production và xoá dữ liệu vẫn chờ chủ dự án.

- **Đợt 0, đóng phần dở:** merge Orca T10 và commit `@playwright/test`; task Orca `t17-ui-i18n-cleanup` (câu viết cứng ở AddItemForm, copy "suggestions snapshot", key `loadingLocations2` trùng, ID trip thô khi archive bị chặn, `error.message` thô của catalog); chỉ merge vào nhánh đang chạy (`refactor/ui-updated`), không tự push hay mở PR sang nhánh khác; chủ dự án thử T17 trên điện thoại thật.
- **Đợt 1, T01:** DB `lumio_test` riêng trên Postgres local. API e2e và Playwright chỉ chạy khi DB có tên kết thúc bằng `_test`. Script `prepare`/`reset` chỉ cho DB `_test`. Task Orca `t01-isolated-test-db` đã merge `2d02b3c` (09/12/2026). Đã merge T10 (`5e0430c`, `d9bdfab`) và T17 cleanup (`7ac4271`); T09 đang chạy.
- **Đợt 2, quyết định (song song):** bảng hướng chuyển T09; cách lưu `suggestedReason` (T14); chọn mục T16; nhóm "Unlocated" cho món tồn 0 và thẻ "Archived items" khi trống; có làm T04–T08 trong Phase 1 không.
- **Đợt 3, triển khai:** T09; phần còn lại của T10 trên DB test; T15 demo seed; T14; mục T16 được chọn; task J tách `index.css` có so pixel. T08 đo bundle làm sớm vì nhỏ; T07 thử trên đúng flow của T14.
- **Đợt 4, production (chủ dự án có mặt):** T11 kiểm tra live; T12 dry-run purge (`--execute` và Cron duyệt riêng); T13 Push trên thiết bị thật.
- **Khuyến nghị:** T04–T06 (tách service) để sau khi Phase 1 đủ tính năng. Nếu làm thì làm sau T01, từng service một, có Opus review và API e2e trên DB test.

## Pain point người dùng (phân tích 09/12/2026)

Bằng chứng: đọc code `apps/web` đối chiếu master prompt §1, §12–13, §21–22, §40 và ảnh headless của T17. Chưa có người dùng thật thử, nên đây là giả thuyết. Kiểm chứng rẻ nhất: chủ dự án và người nhà dùng thật 1 tuần, ghi lại lúc nào bỏ qua không ghi. Thứ tự ưu tiên đề xuất: P1 → P2 → P3 → các lỗi nhỏ (P4, P6).

| Mã | Mức | Pain point | Bằng chứng / liên quan | Trạng thái |
|---|---|---|---|---|
| P1 | Cao | Bước "Alert" gần như không đến người dùng: production để `NOTIFICATION_AUTOMATION_ENABLED=false`, Push chưa thử trên máy thật. Người dùng phải tự mở app mới biết món sắp hết hoặc hỏng | `render.yaml`; T11, T13 | Chờ đợt production |
| P2 | Cao | Ghi lượt dùng hằng ngày tốn 5–6 chạm, qua 2 trang: Home → Inventory → chọn món → Item Detail → mở Use → chip → Record use. Danh sách không có nút dùng nhanh; vuốt dòng lại là archive. Chip cố định −1/−2 và chỉ điền số, chưa theo thói quen (§13) | `QuantityStockActions.tsx`, `InventoryLifecycleSwipe.tsx`; §12–13 | ĐÃ MERGE `782ece0` vào `feature/inventory-quick-use` (09/12/2026): build, lint, i18n:check và Playwright 6/6 trên `lumio_test` qua; chưa thử tay trên trình duyệt hay điện thoại (sticky bar, vuốt/chạm, 320px, FIVE_LEVEL và PRESENCE_BACKUP chưa có test). Hướng đã chốt: nút nhanh trên dòng Inventory, ghi ngay kèm Undo, chỉ sửa FE. `−1` trừ theo FEFO toàn household (1a, không thêm `locationId` vào API). Preset theo thói quen để đợt sau. Theo đề xuất, chờ chủ dự án xác nhận khi duyệt handoff: món theo dõi opened không có nút; "Mở dự phòng" chỉ ở Item Detail; khi không chắc đã ghi thì báo và tải lại, không tự gửi lại |
| P3 | Cao | Khởi đầu lạnh: kho trống, thêm từng món qua form; dự đoán cần 14 ngày lịch sử; chưa có seed, mẫu món phổ biến hay thêm nhiều món một lúc | T15 (demo seed để riêng) | ĐÃ CHỐT hướng 10/12/2026, chưa giao, toàn bộ giao Orca. **P3a** (làm trước): household mới được tạo sẵn catalog mặc định (category và location theo §7) trong cùng transaction, đặt tên theo ngôn ngữ người tạo (FE gửi `locale`); household cũ giữ nguyên. **P3b**: màn "Bắt đầu nhanh" để tick các món mẫu phổ biến, chỉnh số lượng hoặc mức, rồi tạo một lần qua endpoint mới `POST /items/bulk` (một transaction; món trùng tên thì bỏ qua và báo); danh sách mẫu do BE giữ (`GET /item-templates`) kèm mode, đơn vị và threshold, bật `predictionEnabled` cho món quantity mẫu; Home và Inventory có nút khi kho trống; không hỏi hạn dùng. Dữ liệu mẫu ĐÃ CHỐT ở `docs/specs/p3-starter-templates.md` (10/12/2026). **P3a đã merge `1ee6af1`** trên `feature/inventory-quick-use`. Sửa thêm, chưa commit: tên catalog viết hoa chữ đầu (trước đó bị lưu viết thường do câu spec dễ hiểu sai). Unit test households 12/12 qua. E2e trên `lumio_test`: 3 file catalog qua; sau khi nâng `testTimeout` e2e lên 20s (trước đó 5–11 test timeout ở mốc 5s mặc định), toàn bộ API e2e 166/166 qua. **P3b-BE đã merge `c8c6df4`**: `GET /item-templates`, `POST /items/bulk`, mục "Quick start" trong `ADD_ITEM_CONTRACT.md`, không đổi schema. Toàn bộ API e2e: lần chạy thứ nhất 171/172, `notification-dispatch` "blocks stale stock…" lỗi (chạy riêng 2 lần đều qua); lần chạy thứ hai 172/172. Test này có thể flaky khi chạy song song, cần theo dõi. **P3b-FE đã merge `175938a`** (10/12/2026): màn `/inventory/quick-start`, nút Bắt đầu nhanh/Thêm một món khi kho trống ở Inventory và Home. Build, lint, i18n:check qua; Playwright 6/7 trên `lumio_test`, test `quick-start` qua, `shopping-purchase` rớt chập chờn (không liên quan, đã rớt cả trên bản gốc P2; vẫn chưa rõ nguyên nhân, cần mở việc riêng). Chưa thử tay trên trình duyệt hay điện thoại; chưa có test cho món bị bỏ qua, lỗi 400, `MutationOutcomeUnknownError`, giới hạn 30 và món phải tự chọn category/location; panel đáy che một phần nút Present/Absent. Sửa sau (11/12, chưa commit): bỏ tick rồi tick lại một món giữ nguyên số liệu đã nhập (Map `drafts` trong QuickStartScreen); thêm test Playwright, 2/2 test quick-start qua trên `lumio_test`. |
| P4 | Trung bình | Shopping nặng: nhiều trạng thái, phần kiểm kho dài, còn copy "suggestions snapshot". Finish thiếu location thì hiện ID thô của món thay vì tên | `ShoppingFinishPanel.tsx:67,77` | ĐÃ CHỐT 10/12/2026: **P4a** (chỉ sửa FE, giao Orca) gồm hai việc. (1) Phần Finish thiếu location hiện tên món thay cho ID. (2) Viết lại 18 chuỗi lộ chữ "API" hoặc "backend" trong toàn app (shopping 10, location-check 4, home, inventory, item-detail, notifications mỗi file 1), cả EN và VI, không đổi hành vi. Đối chiếu lại: trip chỉ có 3 trạng thái DRAFT/SHOPPING/RESTOCKED; bước kiểm kho trước khi đi không bắt buộc, tối đa 5 món; copy "suggestions snapshot" đã bỏ từ T17. **P4b** (làm nhẹ luồng DRAFT, ẩn phần nhập theo batch, điền sẵn cửa hàng và ngày) để sau khi chủ dự án đi chợ thật với app và ghi lại chỗ khó chịu **P4a đã merge `45d65c6`** (10/12/2026): panel Finish hiện tên món, 17 chuỗi viết lại, grep `API|backend` trong locale rỗng, build/lint/i18n:check qua. **Chưa xác minh bằng e2e**: test mới `shopping-finish-location` rớt cùng lỗi chập chờn với `shopping-purchase` (checkbox Purchased không gửi PATCH; nghi trang bị tải lại giữa chừng, chưa kiểm), và một lần rớt ở `selectOption` của ô nơi cất (chưa rõ do test hay do select bị khoá). Cần điều tra riêng. Chưa thử tay. |
| P5 | Trung bình | Không dùng được offline khi đi siêu thị: chỉ cache shell, tick "đã mua" cần mạng. Spec chỉ yêu cầu báo rõ khi offline | §1 persona, phase-1-scope "Mobile presentation" | Ghi nhận, ngoài yêu cầu Phase 1 |
| P6 | Trung bình | Inventory dễ hiểu nhầm: món Quantity tồn 0 rơi vào "Unlocated" dù đã chọn location; thẻ "Archived items" hiện khi trống | `INVENTORY_READ_CONTRACT.md` (Unlocated); mục T17 | Chờ quyết định (đợt 2) |
| P7 | Trung bình | Lẫn tiếng Anh khi chọn VI: `suggestedReason` đã lưu và một số lỗi HTTP | T14 | Chờ quyết định (đợt 2) |
| P8 | Trung bình | Undo không đồng đều: chưa có cho Restock, Open, Shopping; Use với món có theo dõi opened cũng không Undo được | `UNDO_CONTRACT.md`; T16 | Chờ quyết định |
| P9 | Thấp | Tab Households chiếm một ô điều hướng chính dù đa số chỉ có 1 household | design-system (quyết định 08/12) | Ghi nhận |
| P10 | Thấp | Home hiện tối đa 2 món Needs Attention (API trả tối đa 4) | design-system | Ghi nhận |
| P11 | Thấp | Lần tải đầu trên điện thoại có thể chậm: bundle > 500 kB, chưa đo | T08 | Chờ đo |
| P12 | Thấp | Chỉ Admin đổi được tracking mode; Member nhập sai phải nhờ Admin | T09, chủ đích | Ghi nhận |
| P13 | Trung bình | Catalog (category, location, tag) chỉ thêm mới được từ form Add Item. Thiết lập category nằm rải ở 3 chỗ trong Settings. Settings trộn phần cá nhân với phần của household. Tab Households trên menu ít khi dùng tới | `features/settings/*`, `SignedInShell.tsx`, master prompt §4 và §33 | ĐÃ CHỐT 10/12/2026. **Đã merge P13a `c51c597` và P13b `65ccdee`** (11/12): web build, lint và `i18n:check` qua. Toàn bộ Playwright chưa chạy vì Postgres local (Docker) chưa bật. Chưa thử trên trình duyệt. **P13a:** tab 4 thành "Nhà"/"Household" (`/households/:h/manage`) gồm tên nhà, vai trò, thành viên và lời mời (gộp trang members), shopping defaults, inventory defaults, Danger zone; Member chỉ thấy tên nhà, vai trò, thành viên và danh mục ở chế độ chỉ xem. Bánh răng `/settings` chỉ còn phần cá nhân, bỏ ô chọn household. Danh sách household rời menu, thay bằng bộ chuyển household trên top bar. Sau đăng nhập vào household dùng gần nhất (lưu ở trình duyệt). **P13b:** trang con `/households/:h/manage/catalog` có 3 tab Danh mục, Vị trí, Thẻ; thêm, đổi tên, xoá kèm báo khi còn được dùng; bấm category mở shopping section và inventory defaults; link từ Add Item (chỉ Admin). Ngoài phạm vi: xoá tag, gộp hoặc chuyển mục (cần sửa BE) **P13a đã merge `c51c597`** (10/12/2026): tab Nhà `/households/:h/manage`, `/settings` chỉ còn phần cá nhân, bộ chuyển household trên top bar, nhớ household gần nhất theo từng user. Build, lint, i18n:check qua; Playwright 15/17 trong checkout chính, 2 test Shopping rớt sẵn (xem P4), không có test mới rớt. Hạn chế đã chấp nhận: Member không xem được danh sách thành viên vì API chỉ cho Admin, Member thấy dòng giải thích. Chưa thử tay (320px, chuyển nhà ở trang lồng sâu, đăng nhập lại). **P13b đã merge `7d395d6`** (11/12/2026): trang `/households/:h/manage/catalog` (3 tab, đổi tên, xoá có xác nhận, thông báo đang được dùng riêng cho category và location, Member chỉ xem), gỡ catalog khỏi Settings, link Quản lý danh mục ở Add Item cho Admin. Build, lint, i18n:check qua; Playwright 19/21 trong checkout chính, 2 test Shopping rớt sẵn (xem P4), không có test mới rớt. Chưa thử tay (320px, xoá mục đang dùng thật); chưa có test cho thông báo location đang dùng và lỗi mạng; `design-system.md` chưa nhắc thông báo location. |

## T17: UI/UX standards pass

**ĐÃ CHỐT (08/12/2026):**
- Chuẩn review là skill `.claude/skills/web-design-guidelines`, đứng dưới master prompt và `docs/frontend/design-system.md` (xem mục "UI review standard" ở đó). Giữ nhận diện ivory/sage, Nunito, card, minh hoạ kawaii.
- Nav giữ Home, Inventory, Shopping, Households; Settings ở icon bánh răng trên topbar (đã ghi vào design-system).
- Thẻ Use/Restock trên Home mang ý định: `/inventory?intent=use|restock` → chạm dòng → `/inventory/:itemId?action=use|restock`, Item Detail mở sẵn form tương ứng (state mode: cuộn tới khối cập nhật mức hoặc thêm backup). Inventory chỉ hiện banner, không tự bật filter Low.
- Tiến độ: task B (3 field API) đã merge `f9d7474`; 186 unit test qua, chưa chạy thật trên DB. Task A (a11y và i18n) đã merge `ee49195`; i18n:check, build qua, lint không thêm cảnh báo; chủ dự án duyệt merge. Task C (FE dùng field mới; item read thêm `shoppingDate`) đã merge `20bb8f1`; API 186 unit test, web build, lint, i18n:check qua; chưa chạy e2e. Task dọn i18n sau A/C làm trực tiếp (chưa commit): `Notice` không dịch lại children, sửa VI `lumioHouseholdsTitle`, chuyển 4 chuỗi viết cứng vào locale, xoá 7 key không dùng, `Item.assessment`/`shoppingDate` thành optional; i18n:check, build, lint qua. Task D (intent Home → Inventory → Item Detail, chip −1/−2) đã merge `49174de`; i18n:check, build, lint qua. Task E (filter Inventory đọc từ URL, search debounce + `replace`, nút "Bỏ thao tác" dùng `replace`) đã merge `6b4f0b2`; build, lint, i18n:check qua. Task F (dòng Shopping thu gọn hiện số lượng gợi ý, điền sẵn số lượng mua cho món QUANTITY không đếm gói) đã merge `c1dfe63`; build, lint, i18n:check qua. Task G làm trực tiếp, thu hẹp theo khảo sát (98 token, dark mode đủ): nút Archive khi vuốt dùng `--green`/`--green-deep` (trước 3,41:1, không đạt AA), viền focus Settings và `.state-level-actions` về 3px `--focus`, 4 bóng và lớp phủ dialog thành token có giá trị dark, xoá 2 token không dùng; không gộp 57 token chỉ dùng một chỗ, thêm quy tắc tạo token vào design-system; build, lint qua, chưa thử trình duyệt.
- Còn lại từ task A: dòng trip mở bằng Link và dùng `tripQuery` cache; nháp số lượng có thể lấy từ dữ liệu cache cũ (cần thử trên trình duyệt).
- Trong đợt này, giao Orca:
  - BE: `GET /trips` thêm `entryCounts { MUST_BUY, SHOULD_BUY, OPTIONAL }` (đếm mọi entry), cập nhật `SHOPPING_CONTRACT`.
  - BE: `needs-attention` thêm số lượng (`eligibleStock` và `primaryUnit` cho Quantity, `backupCount` cho state mode), cập nhật `INVENTORY_READ_CONTRACT`. FE bỏ query `groupBy=none` trên Home.
  - BE: `GET /items/:itemId` trả kèm `assessment` (chỉ thêm field), cập nhật contract. FE Item Detail bỏ query stock-intelligence toàn household.
  - FE: form Use có chip −1 / −2 cố định cạnh ô số lượng; chip chỉ điền số, người dùng vẫn bấm xác nhận. Preset theo thói quen (§13) để sau.
  - FE: snapshot Home đếm cảnh báo theo location từ `lowStockRisk` và `expiryRisk` có sẵn trong group entries.

**Rà lại 09/12/2026 (code + trình duyệt headless, chưa sửa gì):**
Chạy Chrome headless (Playwright, script ở scratchpad, không vào repo) trên web/API local `lumio_local`, tài khoản fixture `t17-audit@example.test` với household "T17 Audit Home" (7 món, 1 trip). Đã chụp 16 màn ở 390px light, 320px, dark và VI. Không trang nào cuộn ngang ở 390 hay 320. Không có lỗi console ngoài 401 lúc chưa đăng nhập. Đã thấy chạy đúng: intent Home → Inventory (banner), `?action=use` mở form Use và focus ô số lượng, chip −1/−2, mục cuối không bị bottom nav che, dark mode. Độ tương phản chưa đo bằng công cụ, chỉ nhìn ảnh. Chưa thử trên điện thoại thật.

**Đã sửa sau lượt rà (09/12, chưa commit). Đã chụp lại bằng trình duyệt headless, chưa thử trên máy thật:**
- Task H:
  - 26 giá trị locale EN dạng enum đổi thành chữ thường đọc được.
  - Bỏ ký tự vỡ trên nút Quick Purchase.
  - Sửa số ít/số nhiều "1 item" trên Home và Shopping.
  - Nhãn `/attention` chuyển qua key i18n.
  - `<summary>` không có class được tối thiểu 44px.
  - Bỏ timezone viết cứng trong `suggestedCycleHint`.
- Task I (Settings):
  - Thứ tự mới: Giao diện → Thông báo → Push → Household → Offline → Yêu cầu xoá → Vùng nguy hiểm → Đăng xuất.
  - Shopping defaults, inventory defaults và catalog thu vào disclosure.
  - Delete household chuyển vào "Danger zone": chỉ Admin thấy, thu gọn mặc định, dùng chung hook `useSettingsHousehold`.
  - Appearance dùng nhóm radio Light/Dark/Device.
  - Jump link thành một dòng cuộn ngang.
  - Nhãn select đổi thành "Household", có dòng "Your role".
  - Dòng "all alerts off" chuyển vào trong card.
  - Quiet hours dùng cùng kiểu hàng với các mục khác; form unit có khoảng cách.
  - Copy offline và yêu cầu xoá bỏ thuật ngữ kỹ thuật.
  - Trang Settings ở 390px giảm từ khoảng 5.900px xuống khoảng 3.250px.
- Kiểm tra đã chạy: i18n:check, build, lint (5 cảnh báo cũ). Trên trình duyệt headless đã thử: bấm Dark/Light/Device, phím mũi tên, mở Danger zone, jump link.
- Chưa kiểm: Settings ở góc nhìn Member (theo code thì Danger zone bị ẩn); Delete household thật; trip draft vẫn còn đoạn chữ về "suggestions snapshot".

Lỗi mới, tìm ngày 09/12 (phần chưa sửa xem mục trên):
- Trung bình, toàn app:
  - 26 giá trị locale EN là enum thô (`common.json`: `"quarter": "QUARTER"`, `"threeQuarters": "THREE_QUARTERS"`, `"useSoon": "USE_SOON"`…; còn `inventory:expiring`, `shopping:moved`). Bản VI dịch đúng.
  - Lộ rõ ở nút chọn mức Five-level, ô "Current level", Stock health, Location check, dòng Inventory ("QUARTER · 0 backups") và hoạt động trên Home. Badge có CSS uppercase nên nhìn không lỗi.
- Trung bình, Shopping: ký tự `ï¼‹` (UTF-8 bị mã hoá hai lần) hiện trên nút Quick Purchase (`ShoppingPage.tsx:137`, có từ `e5ab774`).
- Thấp:
  - Số món của trip dùng `tr('common:items')` cứng nên hiện "1 items" (`HomeTripSection.tsx:51`, `ShoppingPlans.tsx:75-76`).
  - `AttentionPage.tsx:17-26` viết cứng nhãn tiếng Anh (Low stock, Use soon, Five-level, Presence and backup) nên `/attention` vẫn hiện tiếng Anh khi chọn VI.
  - Copy Shopping lộ timezone thô "Asia/Ho_Chi_Minh".
  - Trip draft hiện đoạn giải thích kỹ thuật về "suggestions snapshot".
  - Trên Item Detail, `<summary>` mặc định chỉ cao 24px (Additional stock dates, Edit name, Archive item); trong Settings cũng vậy (Remove category/location).
- Settings (mobile, trang dài khoảng 5.900px ở 390px, dài nhất app):
  - Trung bình:
    - Khối Delete household hiện mở sẵn với 16 số liệu, ô xác nhận và nút xoá ngay giữa trang, nằm trước catalog, Notifications và Push.
    - Các mục nên làm: thu vào disclosure, chuyển xuống cuối thành vùng nguy hiểm.
    - Thiết lập Admin (shopping defaults, inventory defaults với 7 ô, catalog) cũng mở sẵn.
  - Thấp:
    - Jump link chiếm 4 dòng ở 390px.
    - Appearance dùng checkbox "Dark Mode" cộng nút "Use device setting" bị disabled, nút này dính sát nhãn "Language". Nên dùng một nhóm 3 lựa chọn Light/Dark/Device.
    - Nhãn select "Household for shopping settings" sai phạm vi: select này chọn household cho mọi thiết lập.
    - "Household settings" không nằm trong card như các section khác.
    - Trong card inventory defaults có hai nút lưu: "Save unit default" dính sát nhãn "Buy threshold".
    - Dòng "All alert categories are currently off…" nằm ngoài card Notifications, phía trên card.
    - Quiet hours đặt checkbox bên trái, trong khi các mục khác đặt bên phải.
    - Chữ mang tính kỹ thuật: "Offline app shell / service worker", "no active deletion worker".
- Ghi nhận, chưa phải lỗi (cần chủ dự án quyết): món Quantity tồn 0 chưa có batch được xếp vào nhóm "Unlocated" dù đã chọn location lúc Add Item. Ở trang Inventory, thẻ "Archived items" vẫn hiện khi trống.

**Danh sách 08/12 dưới đây phần lớn đã sửa trong task A–F.** Đã kiểm code/trình duyệt ngày 09/12: skip link, `h1` Home và Item Detail (tên món), `HouseholdSwipeCard`, `role="status"` (boundary, Households, Inventory insights), `spellCheck`, `enterKeyHint`, `touch-action`, `overscroll-behavior`, các chuỗi viết cứng ở danh sách, search Inventory (E), chip −1/−2 và assessment trên item read (C/D), số lượng và điền sẵn ở Shopping (F), dòng trip là Link. Settings: Back là Link về Home của household, jump link đúng thứ tự (có Offline). Auth tab chuyển sang `aria-pressed`. Còn lại: key `loadingLocations2` trùng; chưa kiểm lại dialog archive hiện ID trip thô và `error.message` thô của catalog.

**Lỗi đã tìm 08/12 (lịch sử):**
- Nền tảng:
  - Trung bình: thiếu skip link tới `<main>`; Home không có `h1`; `HouseholdSwipeCard` dùng button kèm `navigate()` thay cho Link.
  - Thấp: loading của `HouseholdBoundary` thiếu `role="status"`; 4 chuỗi locale dùng `...`; ô email thiếu `spellCheck={false}`; chưa có `touch-action: manipulation`, `text-wrap: balance` cho heading, `tabular-nums` cho số; 4 `<dialog>` chưa có `overscroll-behavior: contain`.
- Home (Thấp): số và đơn vị chưa dùng non-breaking space; ô search thiếu `enterKeyHint="search"`; key `loadingLocations` trùng `loadingLocations2`.
- Toàn app (Trung bình): chuỗi tiếng Anh viết cứng nên vẫn hiện tiếng Anh khi chọn VI. `i18n:check` không bắt được lỗi này. Các vị trí:
  - `ItemLifecyclePanel.tsx:76-79`, `ItemStockConfiguration.tsx:156`, `StateModeActions.tsx:189`, `ItemDetailPage.tsx:155`
  - `InventoryInsights.tsx:270` ("suggested")
  - `HouseholdMembersPage.tsx:149`, `QuickPurchasePage.tsx:163,205`, `ShoppingPage.tsx:199`
- Inventory list:
  - Trung bình: ô search ghi lên URL ở mỗi ký tự bằng push, nên nút Back lùi từng chữ. State chỉ đọc từ URL một lần nên Back đổi URL mà danh sách không đổi. Mỗi ký tự gửi một request (không debounce). Cách sửa: `replace`, lấy state từ URL, debounce.
  - Thấp: lỗi catalog hiện `error.message` thô (`InventoryFilters.tsx:211`); loading gợi ý thiếu `role="status"` (`InventoryInsights.tsx:290`); dialog archive hiện ID trip thô ("Open blocking trip <uuid>").
- Item Detail:
  - Thấp: `h1` là "Item detail" chung chung, còn tên món là `h2`; loading thiếu `role="status"` (`ItemDetailPage.tsx:146`).
  - UX: form Use để trống số lượng, chưa có nút nhanh kiểu −1/−2 như ví dụ ở master prompt §12. Trang tải toàn bộ stock-intelligence của household chỉ để lấy assessment của một món.
- Không phải lỗi skill, cần làm khi dọn nền tảng: `index.css` 3.817 dòng với khoảng 90 token màu, nhiều token chỉ dùng cho một màn.

- Shopping:
  - Trung bình (UX):
    - Ở shopping mode, dòng checklist khi thu gọn không hiện số lượng cần mua. Master prompt §27 ví dụ "Eggs — 20".
    - Số lượng mua không được điền sẵn từ `suggestedQuantity`, nên tick "Purchased" vẫn buộc phải gõ số. Master prompt §21 ghi "adjust actual quantity if needed".
  - Trung bình: dòng trip trong danh sách là button gọi API rồi mới hiện trip, nên đổi sang Link (`ShoppingPlans.tsx:64-68`).
  - Thấp: chuỗi "-day" viết cứng; loading danh sách trip và chi tiết trip thiếu `role="status"`; câu được ghép từ nhiều mảnh `tr()` (`ShoppingPlans.tsx:101-110,128-131`) làm sai trật tự từ khi dịch sang VI.
- Settings, Auth, Households (Thấp):
  - Tab đăng nhập/đăng ký dùng `role="tab"` nhưng thiếu tabpanel và phím mũi tên.
  - Thứ tự jump link trong Settings khác thứ tự các section.
  - Nút Back của Settings dùng `navigate(-1)`, nên sẽ thoát khỏi app nếu người dùng mở Settings trực tiếp.
  - Loading của Households thiếu `role="status"`.

**Audit code đã xong (08/12/2026).** Độ tương phản và vùng bấm thực tế cần kiểm trên trình duyệt.

**Thứ tự làm dự kiến:**
1. Nền tảng.
2. Hai thay đổi BE.
3. Từng màn.

Task Orca gói theo màn hoặc chủ đề.

## KHÔNG CHẮC

- Chưa xác minh trên production: commit đang chạy trên Cloudflare/Render, migration cuối đã lên Neon chưa, trạng thái Web Push. `docs/deployment.md` chỉ ghi nền tảng theo lời chủ dự án ngày 22/10/2026.
- Một số flow FE từng được báo "done" nhưng repo không có đủ bằng chứng đã thử trên trình duyệt. Hãy kiểm tra trước khi thử lại.
- Không có template task tiếng Anh dài nào được duyệt nguyên văn. Chỉ chắc chắn 4 heading Goal / Context / Constraints / Definition of Done.
- Lỗi `EPERM` của Vitest trong audit 12/11/2026 rất có thể do sandbox của Codex. Bộ check của Orca chạy ngoài sandbox ngày 08/12/2026 thì API unit test qua.

## Vấn đề đang mở (ĐỀ XUẤT, chưa duyệt)

- `packages/shared` đang trống, FE tự khai báo API types. Chưa chọn giữa shared schemas và OpenAPI client.
- Generated Prisma đang được track trong git, gây churn diff. Chỉ cân nhắc untrack khi CI, build và deploy đều tự generate lại được.
- Đã biết: lint web có cảnh báo React Effect (T03); bundle chính vượt 500 kB (T08). Đây là tín hiệu cần kiểm tra, chưa chắc là bug.
