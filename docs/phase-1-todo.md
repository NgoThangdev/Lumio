# Lumio Phase 1: việc còn lại và điểm chưa chắc

> Sắp xếp lại ngày 12/12/2026, đối chiếu với source ở `a22d137`. Chi tiết từng đợt đã xong nằm trong lịch sử git của file này và trong các commit được ghi ở mục "Đã xong".
> Xong hoặc đổi mục nào thì cập nhật file này.
> Nhãn: **ĐÃ CHỐT** = chủ dự án đã đồng ý; **ĐỀ XUẤT** = chưa được duyệt, không tự làm; **KHÔNG CHẮC** = chưa đủ bằng chứng.

Thứ tự nguồn khi cần quyết định: master prompt → `phase-1-scope.md` → contract và source. "Có code" khác với "đã xác minh": hãy phân biệt có trong source, build qua, e2e qua, đã thử trên trình duyệt, đã xác minh trên production.

Handoff đang chờ làm nằm ở `docs/handoffs/`. Merge xong thì chuyển phần còn nợ vào file này rồi xoá handoff.

## 1. Việc dở của đợt này

Thứ tự trong bảng là ĐỀ XUẤT. Cột trạng thái cho biết việc nào đã được duyệt.

| Mã | Việc | Trạng thái |
|---|---|---|
| P20 | Nâng thời gian chờ khi nấu và hoàn tác bữa nhiều nguyên liệu. Hai thao tác này vẫn dùng mặc định 5 giây của Prisma | ĐÃ CHỐT, chờ giao BE: `docs/handoffs/p20-m3-be-timeout.md` |
| P3b | Bản sửa `37370ed` (Bắt đầu nhanh giữ số đã nhập khi bỏ tick rồi tick lại món) chỉ có ở `feature/inventory-quick-use`. Nhánh hiện tại, `develop` và `main` đều chưa có. Dự kiến xung đột nhỏ ở `QuickStartScreen.tsx` | Chờ chủ dự án quyết cách gộp |
| P15 | FE cho `illustrationKey`: chọn icon ở Thêm món và Chi tiết món, và cho Kho, Chi tiết món, Mua sắm, Bắt đầu nhanh dùng key này. Hiện chỉ các màn công thức đọc key, các màn khác vẫn đoán icon theo tên. BE đã xong `43eceee` | ĐÃ CHỐT hướng, chưa có handoff. Xem P19 trước khi đưa bộ icon cũ vào picker |
| P20 | Danh sách "Bữa sắp nấu" vẫn ghi "Đủ nguyên liệu" khi bữa có món kho đã lưu trữ, vì API danh sách chưa trả số món cần xem lại (`reviewCount`) | ĐỀ XUẤT |
| – | Thử tay trên điện thoại thật các phần ở mục 4 | Chưa làm |
| – | Đưa `feature/add-popup-notifications` lên production. Có 4 migration chưa lên `main`: `add_item_illustration_key`, `add_recipes`, `add_meals`, `add_meal_cooks`. Thứ tự: chạy `neon-migrate`, deploy API, rồi mới deploy web | Chờ chủ dự án |

## 2. Làm tiếp theo: thông báo (P1)

Chủ dự án đã chốt quay lại P1 sau P20.

| Mã | Việc | Trạng thái |
|---|---|---|
| P1 | Cảnh báo gần như không đến người dùng: production để `NOTIFICATION_AUTOMATION_ENABLED=false`, Push chưa thử trên máy thật | Việc tiếp theo, chưa bàn chi tiết |
| T11 | Xác minh bản live: migration trên Neon, proxy `/api` và cookie trên Cloudflare, API và notification trên Render | Chưa kiểm tra live. Cần quyền vào các platform |
| T13 | Thử Push từ đầu đến cuối trên thiết bị thật, rồi bật automation production có kiểm soát. Không tự bật | Phụ thuộc T11 và VAPID |

## 3. Chờ chủ dự án quyết định

| Mã | Việc | Ghi chú |
|---|---|---|
| P18 | Web tự deploy còn API deploy tay (`autoDeployTrigger: off`), dễ lệch phiên bản. Đã từng gây 404 `item-templates` | ĐỀ XUẤT: bật Auto-Deploy "On Commit" trên Render, kèm quy tắc chạy `neon-migrate` trước khi merge thay đổi schema |
| P6 | Món Quantity tồn 0 rơi vào nhóm "Unlocated" dù đã chọn vị trí. Thẻ "Archived items" hiện cả khi trống | `INVENTORY_READ_CONTRACT.md` |
| P7, T14 | Lẫn tiếng Anh khi chọn VI: `suggestedReason` đã lưu và một số lỗi HTTP | Cần chọn cách lưu lý do |
| P8 | Chưa Undo được cho Restock, Open, Shopping và Use của món có theo dõi opened | `UNDO_CONTRACT.md` |
| T16 | Phần polish chưa quyết: nhắc đi chợ, trigger cho household event, bấm thông báo mở quick action | |
| T12 | Bật Render Cron để purge household. Chạy dry-run trước; `--execute` phải duyệt riêng | CLI đã có trong source. Phụ thuộc T11 |

## 4. Chưa xác minh

Đã có code và qua test tự động ở mức ghi trong commit, nhưng chưa thử tay trên điện thoại thật, trừ khi có ghi khác.

- **Bữa ăn (P20):** toàn bộ M1–M3, giao diện tối, desktop, bàn phím điện thoại ở ô lượng. Chưa có test tự động cho việc mua xong chuyến rồi bữa chuyển sang đủ nguyên liệu.
- **Nút dùng nhanh (P2):** thanh Undo, vuốt và chạm, 320px. `FIVE_LEVEL` và `PRESENCE_BACKUP` chưa có test.
- **Bắt đầu nhanh (P3b):** món bị bỏ qua, lỗi 400, chưa rõ kết quả, giới hạn 30 món, món phải tự chọn category hoặc location. Panel đáy từng che một phần nút Present/Absent.
- **Tab Nhà và danh mục (P13):** chuyển nhà ở trang lồng sâu, đăng nhập lại, xoá mục đang được dùng.
- **Snackbar (P14):** các chỗ đã áp dụng ở đợt 1.
- **Đổi tracking mode (T09):** form Admin trên Chi tiết món.
- **Giao diện T17:** độ tương phản chưa đo bằng công cụ; Settings ở góc nhìn Member; xoá household thật.
- **StockCheckPanel (T03):** chưa thử trên trình duyệt sau khi sửa.
- **Acceptance (T10), nhánh chưa có test:**
  - Tài khoản và mạng: invite, session hết hạn, offline, đăng ký Push.
  - Mua sắm: món không theo số lượng, Move/carryover, snapshot gợi ý không rỗng, Finish gặp `LOCATION_REQUIRED`.
  - Kiểm kho theo vị trí: lỗi 409, `BATCH_DETAIL_REQUIRED`, `STOCK_CHANGED`, nhiều vị trí, Confirm món theo mức, Correct món `PRESENCE_BACKUP`.

## 5. Backlog, chờ phản hồi khi dùng thật

| Mã | Mức | Việc |
|---|---|---|
| P17 | Trung bình | Shopping: số đã nhập có thể mất khi app refetch muộn. Hai test `shopping-purchase` và `shopping-finish-location` rớt chập chờn từ P4a, chưa rõ nguyên nhân |
| P16 | Trung bình | Household tạo trước P3a không có catalog mặc định, nên Bắt đầu nhanh bắt chọn category và location cho từng món. Tạm thời tạo household mới |
| P4b | Trung bình | Làm nhẹ luồng chuyến Draft: ẩn phần nhập theo batch, điền sẵn cửa hàng và ngày. Làm sau khi chủ dự án đi chợ thật với app |
| P14 | Trung bình | Snackbar đợt 2: chuyển Undo của nút dùng nhanh sang snackbar, rà các Notice còn lại |
| P5 | Trung bình | Không tick "đã mua" được khi offline. Ngoài yêu cầu Phase 1 |
| T15 | Trung bình | Demo seed tái lập được theo master prompt §49. Không seed production |
| P19 | Thấp | 65 icon cũ (giống style Flaticon) chưa rõ nguồn và giấy phép. Phải kiểm tra trước khi public picker |
| P15 | Thấp | Vẽ lại 3 icon khó nhận: peanuts, rice-noodles, bean-sprouts |
| P10 | Thấp | Home hiện tối đa 2 món Needs Attention, API trả tối đa 4 |
| P12 | Thấp | Chỉ Admin đổi được tracking mode. Đây là chủ đích của T09 |
| P20 | Thấp | Bữa ăn, phần để sau: danh sách bữa đã nấu, thêm nguyên liệu ngoài công thức khi nấu, gộp hoạt động của một lần nấu trên Home. Xem thêm "Ngoài phạm vi MVP" trong spec |
| – | Thấp | Test API e2e `notification-dispatch` "blocks stale stock…" từng rớt một lần khi chạy song song (10/12). Theo dõi thêm |

## 6. Kỹ thuật (ĐỀ XUẤT, chưa duyệt)

Khuyến nghị đã ghi ngày 09/12: để T04–T06 sau khi Phase 1 đủ tính năng, làm từng service một, có review và API e2e trên DB test.

| Mã | Việc |
|---|---|
| T08, P11 | Đo bundle (đang vượt 500 kB) rồi cân nhắc lazy-load route |
| T04 | Tách `InventoryService` theo Use/Open/Restock/Create. Giữ transaction, lock, API |
| T05 | Tách `ShoppingService` theo import/entry/Finish/archive. Giữ snapshot, Move, idempotency. Sau T04 |
| T06 | Tách `HouseholdsService` theo access/settings/invite/deletion. Giữ gate pending và purge an toàn |
| T07 | Thử chuẩn hoá contract FE–BE trên một flow rồi mới chọn shared types hay OpenAPI client. `packages/shared` đang trống, FE tự khai báo type |
| J | Tách `index.css` (gần 4.000 dòng) có so pixel |
| – | Bỏ track Prisma client đã generate, chỉ khi CI, build và deploy đều tự generate lại được |

## 7. Đã xong

| Mã | Việc | Commit | Tài liệu hiện hành |
|---|---|---|---|
| P20 | Bữa ăn: công thức, lên bữa, kiểm tra kho, mua phần thiếu, nấu và hoàn tác | M1 `55e4d8c` `e4918a6` `5f41aa1`; M2 `6aec683` `5add429`; M3 `40ccf79` `bac06d4` `a22d137` | `docs/specs/meals-mvp.md`, `MEALS_CONTRACT.md` |
| P15 | `illustrationKey` ở BE và 56 icon mới (FE còn lại ở mục 1) | `43eceee` `cf32120` | `ADD_ITEM_CONTRACT.md` |
| P14 | Snackbar dùng chung, đợt 1 | `ee8fa2c` | `docs/frontend/design-system.md` |
| P13, P9 | Tab Nhà, bộ chuyển household, trang quản lý danh mục | `c51c597` `65ccdee` | `docs/frontend/design-system.md` |
| P4a | Finish hiện tên món, viết lại chuỗi lộ chữ kỹ thuật | `45d65c6` | |
| P3 | Catalog mặc định, Bắt đầu nhanh | `1ee6af1` `d7836f5` `c8c6df4` `175938a` | `docs/specs/p3-starter-templates.md` |
| P2 | Nút dùng nhanh kèm Undo trên dòng Kho. Preset theo thói quen (§13) để sau | `782ece0` `da10783` | `docs/frontend/design-system.md` |
| T01 | DB test riêng cho API e2e và Playwright | `2d02b3c` | `README.md` |
| T02 | Dọn tài liệu lịch sử, bổ sung contract và README | PR #10 | `README.md` |
| T03 | Hết cảnh báo React Effect ở web | `26ef4dd` và nhánh `refactor/ui-updated` | `docs/frontend/conventions.md` |
| T09 | Đổi tracking mode của món đã tạo | `9dc06ee` | `ITEM_LIFECYCLE_CONTRACT.md` |
| T10 | Bộ Playwright mobile (nhánh chưa thử ở mục 4) | `5e0430c` `d9bdfab` | `apps/web/e2e/README.md` |
| T17 | Rà UI/UX theo `web-design-guidelines` | task A–I, `7ac4271` | `docs/frontend/design-system.md` |

## 8. KHÔNG CHẮC

- Production: commit đang chạy trên Cloudflare và Render, migration cuối đã lên Neon, trạng thái Web Push. `docs/deployment.md` chỉ ghi nền tảng theo lời chủ dự án ngày 22/10/2026.
- Các pain point P1–P13 được suy ra từ code và ảnh chụp ngày 09/12/2026, chưa có người dùng thật xác nhận. Cách kiểm chứng rẻ nhất: chủ dự án và người nhà dùng thật 1 tuần, ghi lại lúc nào bỏ qua không ghi.
- `EPERM` của Vitest trong sandbox Codex rất có thể do sandbox, không phải do Lumio.
