# P3: catalog mặc định và món mẫu "Bắt đầu nhanh" (ĐÃ CHỐT 10/12/2026)

Trạng thái: chủ dự án duyệt ngày 10/12/2026. BE dùng file này làm dữ liệu nguồn. Muốn đổi nội dung thì phải được chủ dự án duyệt lại. Quyết định liên quan nằm ở dòng P3 trong `docs/phase-1-todo.md`.

Quy ước:
- Tên category, location và món được lưu nguyên văn như trong bảng (viết hoa chữ đầu), theo ngôn ngữ người tạo household (`vi` hoặc `en`). App không dịch lại theo giao diện. Đơn vị giữ viết thường như trong bảng.
- Quantity: `buy ≤ low ≤ target` (quy tắc của API). `start` là số lượng gợi ý sẵn; người dùng sửa được trước khi tạo.
- Five-level: `lowAt` và `buyAt` là mức; `buyAt` phải ở mức bằng hoặc thấp hơn `lowAt`. `start` mặc định FULL.
- Presence/backup: `start` mặc định là có, kèm số dự phòng.
- `NRO` = never-run-out (luôn phải có trong nhà).
- Dự đoán (`predictionEnabled`): bật cho 10 món quantity (T1–T10), tắt cho các món còn lại. Khi chưa đủ lịch sử, API dùng threshold (chủ dự án duyệt 10/12/2026).

## 1. Category mặc định (spec §7)

| # | VI | EN | Shopping section |
|---|---|---|---|
| C1 | Đồ tươi | Fresh food | FRESH_FOOD |
| C2 | Đồ khô | Pantry / dry food | PANTRY |
| C3 | Gia vị và nguyên liệu nấu | Cooking ingredients / condiments | PANTRY |
| C4 | Đồ uống | Drinks | DRINKS |
| C5 | Đông lạnh | Frozen food | MEAT_SEAFOOD (?) |
| C6 | Vệ sinh cá nhân | Personal hygiene | PERSONAL_CARE |
| C7 | Chăm sóc cá nhân | Personal care | PERSONAL_CARE |
| C8 | Tẩy rửa | Cleaning | HOUSEHOLD |
| C9 | Đồ dùng một lần | Disposable household goods | HOUSEHOLD |
| C10 | Thuốc và y tế | Medicine / basic health | PERSONAL_CARE (?) |
| C11 | Đồ gia dụng | Household supplies | HOUSEHOLD |
| C12 | Khác | Other | (không có) |

(?) = chưa chắc, vì enum section không có mục riêng cho đông lạnh hay thuốc.

## 2. Location mặc định (spec §7)

| # | VI | EN |
|---|---|---|
| L1 | Tủ lạnh | Fridge |
| L2 | Tủ đông | Freezer |
| L3 | Kệ đồ khô | Pantry |
| L4 | Tủ bếp | Kitchen cabinet |
| L5 | Phòng tắm | Bathroom |
| L6 | Khu giặt | Laundry area |
| L7 | Phòng ngủ | Bedroom |
| L8 | Tủ thuốc | Medicine cabinet |
| L9 | Kho | Storage room |

## 3. Món mẫu (30 món)

### Quantity

| # | VI | EN | Cat | Loc | Đơn vị VI / EN | start | low | buy | target | NRO |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | Trứng gà | Eggs | C1 | L1 | quả / egg | 10 | 6 | 4 | 20 | |
| T2 | Sữa tươi | Milk | C4 | L1 | hộp / box | 6 | 4 | 2 | 12 | |
| T3 | Sữa chua | Yogurt | C1 | L1 | hộp / cup | 8 | 4 | 2 | 16 | |
| T4 | Thịt heo | Pork | C5 | L2 | kg / kg | 1 | 0.5 | 0.5 | 2 | |
| T5 | Gạo | Rice | C2 | L3 | kg / kg | 5 | 3 | 2 | 10 | ✓ |
| T6 | Mì gói | Instant noodles | C2 | L4 | gói / pack | 10 | 5 | 3 | 20 | |
| T7 | Nước suối | Bottled water | C4 | L9 | chai / bottle | 12 | 6 | 4 | 24 | |
| T8 | Giấy vệ sinh | Toilet paper | C9 | L9 | cuộn / roll | 10 | 6 | 4 | 20 | ✓ |
| T9 | Khăn giấy | Tissues | C9 | L9 | gói / pack | 4 | 2 | 1 | 6 | |
| T10 | Túi rác | Trash bags | C9 | L4 | cuộn / roll | 2 | 1 | 1 | 4 | |

### Five-level

| # | VI | EN | Cat | Loc | Đơn vị VI / EN | lowAt | buyAt | NRO |
|---|---|---|---|---|---|---|---|---|
| T11 | Nước mắm | Fish sauce | C3 | L4 | chai / bottle | HALF | QUARTER | ✓ |
| T12 | Dầu ăn | Cooking oil | C3 | L4 | chai / bottle | HALF | QUARTER | ✓ |
| T13 | Nước tương | Soy sauce | C3 | L4 | chai / bottle | HALF | QUARTER | |
| T14 | Đường | Sugar | C3 | L4 | gói / bag | QUARTER | QUARTER | |
| T15 | Hạt nêm | Seasoning powder | C3 | L4 | gói / bag | QUARTER | QUARTER | |
| T16 | Cà phê | Coffee | C4 | L4 | gói / bag | HALF | QUARTER | |
| T17 | Dầu gội | Shampoo | C7 | L5 | chai / bottle | HALF | QUARTER | |
| T18 | Sữa tắm | Body wash | C6 | L5 | chai / bottle | HALF | QUARTER | |
| T19 | Nước rửa tay | Hand soap | C6 | L5 | chai / bottle | HALF | QUARTER | |
| T20 | Nước giặt | Laundry detergent | C8 | L6 | can / bottle | HALF | QUARTER | ✓ |
| T21 | Nước xả vải | Fabric softener | C8 | L6 | can / bottle | HALF | QUARTER | |
| T22 | Nước rửa chén | Dish soap | C8 | L4 | chai / bottle | HALF | QUARTER | ✓ |
| T23 | Nước lau sàn | Floor cleaner | C8 | L9 | can / bottle | QUARTER | QUARTER | |

### Presence / backup

| # | VI | EN | Cat | Loc | Đơn vị VI / EN | Dự phòng mặc định | NRO |
|---|---|---|---|---|---|---|---|
| T24 | Muối | Salt | C3 | L4 | gói / bag | 0 | |
| T25 | Tiêu | Pepper | C3 | L4 | lọ / jar | 0 | |
| T26 | Kem đánh răng | Toothpaste | C6 | L5 | tuýp / tube | 1 | ✓ |
| T27 | Bàn chải đánh răng | Toothbrush | C6 | L5 | cái / piece | 1 | |
| T28 | Băng cá nhân | Bandages | C10 | L8 | hộp / box | 0 | |
| T29 | Thuốc hạ sốt | Fever reducer | C10 | L8 | hộp / box | 0 | ✓ |
| T30 | Bột giặt dự phòng | Laundry powder | C8 | L6 | túi / bag | 0 | |

## 4. Điểm cần chủ dự án xem

- Món nào bỏ, món nào thêm. Các món tươi thay đổi nhiều như rau, trái cây và thịt cá tươi được cố ý để ngoài, trừ T4.
- Ngưỡng là ước lượng cho nhà 2–4 người, mua sắm khoảng 2 lần mỗi tháng.
- Mục (?) ở cột Shopping section của C5 và C10.
- T30 có thể trùng ý với T20; bỏ nếu thấy thừa.
- Bắt đầu nhanh không hỏi hạn dùng. Món tươi (T1–T4) vì vậy chưa có cảnh báo Use Soon cho tới khi người dùng thêm hạn dùng hoặc restock.
- Phía BE cần kiểm tra: model có hỗ trợ never-run-out cho presence/backup không, và cấu hình five-level (`lowAt`/`buyAt`) có ghi được ngay lúc tạo không. Hiện cấu hình này là route Admin riêng, `PUT /state/config`.
