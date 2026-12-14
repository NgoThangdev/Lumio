# Handoff P20 M3-BE-timeout: Nâng thời gian chờ khi nấu và hoàn tác

Dành cho: thread BE. Agent ở thread BE tự gọi Orca.
Nhánh: `feature/add-popup-notifications`, đã có M3-BE (`40ccf79`).
Trạng thái: chủ dự án duyệt ngày 12/12/2026.

## Goal

Nấu hoặc hoàn tác một bữa nhiều nguyên liệu không bị huỷ giữa chừng vì transaction quá 5 giây.

## Context

- `cook` và `undo` trong `apps/api/src/meals/meal-cook.service.ts` chạy qua `MealPlansService.active()` ở `apps/api/src/meals/meal-plans.service.ts`.
- `active()` gọi `prisma.$transaction` không truyền `timeout`, nên dùng mặc định 5 giây của Prisma.
- Mỗi nguyên liệu cần nhiều truy vấn nối tiếp. Món có `openedTrackingEnabled` còn tốn thêm khi phải tự mở hàng.
- Đây là rủi ro tìm ra khi đọc code, chưa có lỗi thật nào được ghi nhận. Khi quá giờ, transaction rollback nên kho không sai, nhưng người dùng không nấu được bữa đó.
- Các luồng nhiều món khác đã đặt timeout riêng, ví dụ `shopping.service.ts` và `inventory-undo.service.ts` dùng 10 giây.

## Phạm vi

1. Cho `active()` nhận tuỳ chọn timeout. `cook` và `undo` dùng 15 giây, khai báo bằng một hằng số có tên. Các nơi gọi khác giữ nguyên mặc định.
2. Thêm một e2e vào `apps/api/test/meal-cook.e2e-spec.ts`: bữa có 50 món kho `QUANTITY` khác nhau, nấu cả bữa rồi hoàn tác. Kiểm tra kho bị trừ đúng ở mọi món, sau đó trở về như cũ ở mọi món.
3. Ghi thời gian chạy thực tế của lần nấu và lần hoàn tác đó vào report. Không đặt ngưỡng thời gian trong test, để test không chập chờn.

## Constraints

- Chỉ sửa trong `apps/api`. Không có migration.
- Không đổi route, response, mã lỗi, thứ tự khoá hay quy tắc trừ kho.
- Không tối ưu hay gộp truy vấn trong task này. Nếu số đo cho thấy 15 giây vẫn không đủ an toàn thì báo lại.
- E2e chỉ chạy trên `lumio_test` và chỉ dọn fixture của mình.
- Không tạo thêm file ghi chú trong repo. Không tự commit. Chỉ merge Orca khi chủ dự án bảo.

## Definition of Done

- `cook` và `undo` chạy với timeout 15 giây, các thao tác bữa ăn khác không đổi.
- Test 50 nguyên liệu chạy thật trên `lumio_test` và qua.
- Build, lint, prettier check, unit test và toàn bộ API e2e đều qua.
- Report ghi: đường dẫn đã sửa, check đã chạy và kết quả, thời gian nấu và hoàn tác đo được. Nói rõ số đo này là trên DB local, chưa phản ánh độ trễ giữa Render và Neon.
- Dòng commit khi merge: `[P20]: FIX - raise transaction timeout for cooking large meals`

## Câu triage cho Orca (gợi ý)

```
P20 M3-BE-timeout: Prevent cook and whole-cook undo from hitting Prisma's default 5s interactive transaction timeout on meals with many ingredients. In apps/api/src/meals, let MealPlansService.active() accept an optional transaction timeout and have MealCookService.cook and undo pass 15 seconds through a named constant; all other callers keep the default. Add one e2e case to apps/api/test/meal-cook.e2e-spec.ts: a meal with 50 distinct QUANTITY items is cooked and then undone, asserting every item is deducted and then restored. No timing assertion. No changes to routes, responses, error codes, lock order or deduction rules; no query optimisation; no migration; apps/api only. E2e is run manually outside Orca against lumio_test.
```
