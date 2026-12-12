# Lumio: hướng dẫn cho Claude Code

@AGENTS.md

## Đọc trước khi làm

- Quy tắc repo nằm ở `AGENTS.md` (đã nạp ở trên). Thứ tự nguồn: master prompt → phase-1-scope → contract/source.
- Todo Phase 1 (T01–T16), các điểm KHÔNG CHẮC và vấn đề đang mở: `docs/phase-1-todo.md`. File này phân biệt ĐÃ CHỐT, ĐỀ XUẤT và KHÔNG CHẮC. Không coi ĐỀ XUẤT là việc đã được duyệt. Xong hoặc đổi mục nào thì cập nhật file này, không tạo handoff mới.
- Trước khi sửa code hoặc giao task cho agent, gửi đề xuất và chờ duyệt. Không tự `git commit`.

## Cách làm việc (đã chốt với chủ dự án)

- **Học BE/DB:** chủ dự án mạnh FE và muốn học BE, DB, AIDD. Task họ tự làm để học thì đi theo `Teach → Explain → Let me implement → Review → Discuss → Confirm → Next Step`. Chỉ sang bước tiếp khi họ nói đã làm xong và đã hiểu. Khi giải thích, nêu transaction, ranh giới dữ liệu, lý do và trade-off.
- **Task giao cho agent:** đã duyệt thì agent tự làm trong phạm vi task, không cần hỏi từng chi tiết kỹ thuật nhỏ. Ưu tiên khung nghiệp vụ chính trước edge case. Không chia task quá vụn.
- **Nghiệp vụ mới hoặc quyết định kiến trúc:** đọc nguồn, đề xuất mức tối thiểu, nêu trade-off và câu hỏi thật sự cần hỏi, rồi chờ duyệt. Không biến đề xuất thành yêu cầu.
- **Backend là nơi quyết định:** FEFO, tổng tồn, threshold, dự đoán, gợi ý mua, phân quyền, transaction đều ở NestJS. FE chỉ gửi ý định và hiển thị dữ liệu từ server. Giữ React/Vite, không chuyển sang Next.js.
- **Migration:** tạo bằng `--create-only`, đọc SQL, xác nhận đúng database và trạng thái pending rồi mới áp dụng. Không dùng `reset` hay `db push` tuỳ tiện. Xoá dữ liệu, cron production hay Push thật đều cần được duyệt riêng.
- **Test:** DB test dùng fixture riêng và chỉ dọn fixture của mình. E2e ghi vào DB đang cấu hình, nên phải kiểm tra target trước khi chạy.
- **Báo cáo theo bằng chứng:** nói rõ việc đang ở mức nào: có code, build qua, e2e qua, đã thử trên trình duyệt, hay đã xác minh trên production. Không nói "xong" khi mới chỉ compile.
- **Không tự xoá file chỉ vì không thấy import.** Route, config deploy, migration, generated code và tài liệu lịch sử có thể vẫn đang được dùng.
