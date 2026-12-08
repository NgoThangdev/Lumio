# Lumio: hướng dẫn cho Claude Code

@AGENTS.md

## Đọc trước khi làm

- Quy tắc repo nằm ở `AGENTS.md` (đã nạp ở trên). Thứ tự nguồn: master prompt → phase-1-scope → contract/source.
- Todo Phase 1 (T01–T16), các điểm KHÔNG CHẮC và vấn đề đang mở: `docs/phase-1-todo.md`. File này phân biệt ĐÃ CHỐT, ĐỀ XUẤT và KHÔNG CHẮC. Không coi ĐỀ XUẤT là việc đã được duyệt. Xong hoặc đổi mục nào thì cập nhật file này, không tạo handoff mới.
- Trước khi sửa code hoặc giao task cho Orca, gửi đề xuất và chờ duyệt. Không tự `git commit`. Chỉ chạy `orca merge <id>` khi chủ dự án bảo.

## Cách làm việc (đã chốt với chủ dự án)

- **Học BE/DB:** chủ dự án mạnh FE và muốn học BE, DB, AIDD. Task họ tự làm để học thì đi theo `Teach → Explain → Let me implement → Review → Discuss → Confirm → Next Step`. Chỉ sang bước tiếp khi họ nói đã làm xong và đã hiểu. Khi giải thích, nêu transaction, ranh giới dữ liệu, lý do và trade-off.
- **Task giao cho agent hoặc Orca:** đã duyệt thì agent tự làm trong phạm vi task, không cần hỏi từng chi tiết kỹ thuật nhỏ. Ưu tiên khung nghiệp vụ chính trước edge case. Không chia task quá vụn.
- **Nghiệp vụ mới hoặc quyết định kiến trúc:** đọc nguồn, đề xuất mức tối thiểu, nêu trade-off và câu hỏi thật sự cần hỏi, rồi chờ duyệt. Không biến đề xuất thành yêu cầu.
- **Backend là nơi quyết định:** FEFO, tổng tồn, threshold, dự đoán, gợi ý mua, phân quyền, transaction đều ở NestJS. FE chỉ gửi ý định và hiển thị dữ liệu từ server. Giữ React/Vite, không chuyển sang Next.js.
- **Migration:** tạo bằng `--create-only`, đọc SQL, xác nhận đúng database và trạng thái pending rồi mới áp dụng. Không dùng `reset` hay `db push` tuỳ tiện. Xoá dữ liệu, cron production hay Push thật đều cần được duyệt riêng.
- **Test:** DB test dùng fixture riêng và chỉ dọn fixture của mình. E2e ghi vào DB đang cấu hình, nên phải kiểm tra target trước khi chạy.
- **Báo cáo theo bằng chứng:** nói rõ việc đang ở mức nào: có code, build qua, e2e qua, đã thử trên trình duyệt, hay đã xác minh trên production. Không nói "xong" khi mới chỉ compile.
- **Không tự xoá file chỉ vì không thấy import.** Route, config deploy, migration, generated code và tài liệu lịch sử có thể vẫn đang được dùng.

## Giao task cho Orca

Orca là khung điều phối đa model ở `G:/MainProject/Tools/orca`. Opus làm triage; worker và QA được chọn theo độ khó. Chi tiết xem `G:/MainProject/Tools/orca/README.md`. Muốn sửa Orca thì làm trong phiên Claude Code mở ở thư mục Orca, không sửa từ đây.

Chạy từ thư mục gốc Lumio. Trong Git Bash, chạy trước `export PATH="$HOME/.local/bin:$PATH"` để gọi được `claude`.

```
node G:/MainProject/Tools/orca/orca.js triage "<yêu cầu, tiếng Anh>"   # tạo .orca/tasks/<id>.json
node G:/MainProject/Tools/orca/orca.js run <id>                        # worktree trên nhánh orca/<id>
node G:/MainProject/Tools/orca/orca.js report <id>
node G:/MainProject/Tools/orca/orca.js watch                           # bảng theo dõi, chạy ở terminal riêng
node G:/MainProject/Tools/orca/orca.js merge <id>                      # commit, squash merge, dọn worktree
node G:/MainProject/Tools/orca/orca.js clean <id> --discard            # bỏ task
```

Quy trình:
1. Viết yêu cầu triage bằng tiếng Anh, có nêu mã task nếu có (vd `T03`). Slice được sinh theo mẫu Goal / Context / Constraints / Definition of Done.
2. Đọc file task với code thật rồi đưa chủ dự án duyệt, kể cả dòng commit sẽ dùng khi merge: `[<code>]: <ACTION> - <commit.summary>`. Kiểm tra `context` có tả đúng hành vi hiện tại không, và bỏ tiêu chí "xong" nào cần trình duyệt, vì worker và QA không mở được trình duyệt.
3. Chỉ chạy `run` sau khi được duyệt. Đọc `report.md` và diff trong worktree; tự chạy lại check nào exit code không phản ánh được, ví dụ cảnh báo lint.
4. Báo cho chủ dự án: kết quả, token, những gì chưa xác minh, và các bước kiểm tra tay trên trình duyệt.
5. Chủ dự án thử trên trình duyệt (chạy app từ worktree). Khi được bảo, chạy `orca merge <id>`: lệnh này commit, squash merge vào nhánh đang checkout lúc `run`, rồi dọn worktree và nhánh. Nếu merge dừng (repo chính sai nhánh, có thay đổi đã stage, hoặc sẽ xung đột) thì báo lý do cho chủ dự án, không tự xử lý bằng git. **Không** dùng `git worktree remove`: worktree có junction tới `node_modules` thật, nên `--force` xoá luôn `node_modules` của repo chính.

Lưu ý:
- Nhánh `orca/<id>` tạo từ nhánh đang checkout, không phải `main`, và `orca merge` merge về đúng nhánh đó.
- Config Orca riêng của Lumio ở `.orca/config.json`. E2e không nằm trong danh sách check vì chúng ghi vào DB local dùng chung.
- Khi dùng Codex, lỗi `EPERM` lúc build/test trong sandbox là do sandbox, không phải do Lumio.
