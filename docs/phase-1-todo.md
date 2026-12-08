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
| T02 | Phân loại tài liệu hiện hành và tài liệu lịch sử. Trích checklist acceptance còn giá trị, thêm index, rồi mới archive. Không xoá migration, contract, spec gốc | Xong trên nhánh `chore/cleanup` (08/12/2026), chưa merge vào `main`: đã xoá 9 doc slice/design lịch sử, chuyển checklist chưa thử sang T10 và quy tắc deep link sang `NOTIFICATIONS_CONTRACT.md`, sửa câu lỗi thời trong `AGENTS.md`, `conventions.md`, `design-system.md`; xoá code thừa (`DisabledPushTransport`, type `RecentActivity`, devDependency `source-map-support`). Thêm `INVENTORY_ACTIONS_CONTRACT.md` (config, Use, route state) và `AUTH_CONTRACT.md` (auth, tạo household, `/api/ready`) cho phần trước đây chỉ có trong doc lịch sử; bổ sung route và mục Settings trong `architecture.md`, health check và workflow migration trong `deployment.md`; thêm `README.md` gốc làm index | T01 |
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

Đề xuất thứ tự: chủ dự án chọn T01–T02 làm đợt đầu. Không tự triển khai toàn bộ danh sách.

## KHÔNG CHẮC

- Chưa xác minh trên production: commit đang chạy trên Cloudflare/Render, migration cuối đã lên Neon chưa, trạng thái Web Push. `docs/deployment.md` chỉ ghi nền tảng theo lời chủ dự án ngày 22/10/2026.
- Một số flow FE từng được báo "done" nhưng repo không có đủ bằng chứng đã thử trên trình duyệt. Hãy kiểm tra trước khi thử lại.
- Không có template task tiếng Anh dài nào được duyệt nguyên văn. Chỉ chắc chắn 4 heading Goal / Context / Constraints / Definition of Done.
- Lỗi `EPERM` của Vitest trong audit 12/11/2026 rất có thể do sandbox của Codex. Bộ check của Orca chạy ngoài sandbox ngày 08/12/2026 thì API unit test qua.

## Vấn đề đang mở (ĐỀ XUẤT, chưa duyệt)

- `packages/shared` đang trống, FE tự khai báo API types. Chưa chọn giữa shared schemas và OpenAPI client.
- Generated Prisma đang được track trong git, gây churn diff. Chỉ cân nhắc untrack khi CI, build và deploy đều tự generate lại được.
- Thêm README ở gốc repo.
- Đã biết: lint web có cảnh báo React Effect (T03); bundle chính vượt 500 kB (T08). Đây là tín hiệu cần kiểm tra, chưa chắc là bug.
