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
| T01 | Chốt phạm vi đợt refactor đầu và làm baseline: xác minh branch, chạy unit test và e2e trên DB cách ly | ĐỀ XUẤT, chưa bắt đầu | – |
| T02 | Phân loại tài liệu hiện hành và tài liệu lịch sử. Trích checklist acceptance còn giá trị, thêm index, rồi mới archive. Không xoá migration, contract, spec gốc | Xong, đã merge vào `main` qua PR #10 (08/12/2026): đã xoá 9 doc slice/design lịch sử, chuyển checklist chưa thử sang T10 và quy tắc deep link sang `NOTIFICATIONS_CONTRACT.md`, sửa câu lỗi thời trong `AGENTS.md`, `conventions.md`, `design-system.md`; xoá code thừa (`DisabledPushTransport`, type `RecentActivity`, devDependency `source-map-support`). Thêm `INVENTORY_ACTIONS_CONTRACT.md` (config, Use, route state) và `AUTH_CONTRACT.md` (auth, tạo household, `/api/ready`) cho phần trước đây chỉ có trong doc lịch sử; bổ sung route và mục Settings trong `architecture.md`, health check và workflow migration trong `deployment.md`; thêm `README.md` gốc làm index | T01 |
| T03 | Sửa cảnh báo React Effect / draft-state theo từng flow, không ghi đè input của người dùng | Đang làm qua Orca: **BrowserPushSection đã merge** (`26ef4dd`). **NotificationPreferencesSection xong**, chờ merge. Còn ShoppingPage, StockCheckPanel | T01 |
| T04 | Tách dần `InventoryService` theo Use/Open/Restock/Create. Giữ transaction, lock, order, API | ĐỀ XUẤT | T01, test FEFO và concurrency |
| T05 | Tách dần `ShoppingService` theo import/entry/Finish/archive. Giữ snapshot, Move, idempotency | ĐỀ XUẤT | T01, T04 |
| T06 | Tách `HouseholdsService` theo access/settings/invite/deletion. Giữ gate pending và purge an toàn | ĐỀ XUẤT | T01 |
| T07 | Thử chuẩn hoá contract FE–BE trên một flow trước khi chọn shared types hay OpenAPI client (`packages/shared` đang trống) | ĐỀ XUẤT | T01, contract ổn định |
| T08 | Đo bundle rồi cân nhắc lazy-load route. Không đổi chỉ vì có warning | ĐỀ XUẤT | T01 |
| T09 | Cho phép đổi tracking mode sau khi đã tạo item. Cần quyết định nghiệp vụ cho từng hướng chuyển (batch, history, shopping) trước khi viết migration hay code | ĐÃ CHỐT nhu cầu, chưa triển khai. `ITEM_LIFECYCLE_CONTRACT.md` vẫn ghi Edit không đổi mode | quyết định sản phẩm |
| T10 | Hoàn thiện acceptance trên trình duyệt: auth/role, invite, offline, Push, Add Item expiry, Shopping Move, stock-check stale/batch/multi-location. Các nhánh chưa thử trong lượt acceptance 26/10/2026: role Admin/Member, invite và session hết hạn, offline, đăng ký Push, Shopping cho item không phải quantity, Move/carryover, snapshot gợi ý không rỗng, lỗi 409 thô của Check Location, `BATCH_DETAIL_REQUIRED`, cô lập nhiều location, sửa tồn kho từ Item Detail. Add Item: hạn dùng hiện trên form nhưng đọc lại thành null, chưa rõ mất ở đâu. Kiểm tra nhánh nào đã thử sau 26/10/2026 | Xong một phần | fixture, tài khoản thử |
| T11 | Xác minh deploy live: migration trên Neon, proxy `/api` và cookie trên Cloudflare, API và notification trên Render | Xong một phần. Chưa có kiểm tra live | quyền truy cập platform |
| T12 | Quyết định có bật Render Cron để purge household không. Chạy dry-run trước; cần duyệt riêng trước khi chạy `--execute` | Xong một phần. CLI có trong source | T11 |
| T13 | Thử Push end-to-end trên thiết bị thật và bật automation production có kiểm soát. Không tự bật | Xong một phần | T11, VAPID |
| T14 | Dịch `suggestedReason` của Shopping đã lưu và các thông báo lỗi HTTP còn tiếng Anh | Xong một phần | quyết định sản phẩm, T07 |
| T15 | Demo seed tái lập được theo master prompt §49. Không seed production | Xong một phần | T01, DB riêng |
| T16 | Phần polish chưa xác minh: shopping reminder, trigger cho household event, Undo cho Restock/Open/Shopping, bấm thông báo mở quick action, test FE tự động | Chưa quyết định | ưu tiên sản phẩm |
| T17 | Rà UI/UX theo chuẩn (`web-design-guidelines`) và sửa từng màn, giữ phong cách kawaii/sage. Chi tiết ở mục T17 bên dưới | Task A–G đã xong trên nhánh `refactor/ui-updated` (08/12/2026), chưa merge `main`; cần thử trình duyệt theo từng task | – |

Đề xuất thứ tự: chủ dự án chọn T01–T02 làm đợt đầu. Không tự triển khai toàn bộ danh sách.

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

**Lỗi đã tìm, chưa sửa:**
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

**Audit code đã xong (08/12/2026).** Độ tương phản và vùng bấm thực tế cần kiểm trên trình duyệt. Độ tương phản và vùng bấm thực tế cần kiểm trên trình duyệt.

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
