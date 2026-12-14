# Meals MVP: kiểm tra kho theo bữa, mua phần thiếu, nấu thì trừ kho

Trạng thái: ĐÃ LÀM XONG M1–M3 (12/12/2026), chưa lên production. Hành vi API hiện tại xem `apps/api/MEALS_CONTRACT.md`; việc còn nợ xem P20 trong `docs/phase-1-todo.md`.

Spec chốt ngày 11/12/2026. Chủ dự án đã duyệt toàn bộ spec, kể cả các quy tắc trước đây ghi là đề xuất. Riêng tên trường và tên endpoint do thread BE chốt và ghi trong `apps/api/MEALS_CONTRACT.md`.

Nguồn: master prompt §35 (Meals/Recipes, trước đây để sau Phase 1), §25 (nguồn của danh sách mua), §42. Chủ dự án đã yêu cầu rõ ràng đưa phần này vào phạm vi, xem `phase-1-scope.md`.

## Mục tiêu

Người dùng lưu sẵn các món hay nấu cùng nguyên liệu. Khi định nấu một bữa (gồm vài món), app kiểm tra kho và cho biết nguyên liệu nào đủ, nguyên liệu nào thiếu, rồi đưa phần thiếu vào danh sách mua. Mua về và nấu xong thì app trừ nguyên liệu khỏi kho.

## Quyết định

| # | Quyết định | Trạng thái |
|---|---|---|
| D1 | Mỗi nguyên liệu luôn trỏ tới một món kho (`InventoryItem`). Đồ tươi chưa có trong kho thì tạo ngay khi khai báo, với tồn 0, không đặt ngưỡng, tắt dự đoán. Không có dòng chữ tự do trong danh sách mua. | ĐÃ CHỐT |
| D2 | Bữa ăn là một bản ghi được lưu lại: ngày nấu, danh sách món kèm khẩu phần, trạng thái. Chưa làm "bữa quen" để dùng lại. | ĐÃ CHỐT |
| D3 | Luồng gồm: kiểm tra, đưa phần thiếu vào danh sách mua, đi mua bằng luồng Shopping hiện có, rồi nấu cả bữa hoặc từng món để trừ kho. | ĐÃ CHỐT |
| D4 | Giữ 5 tab: Trang chủ, Kho, Bữa ăn, Mua sắm, Nhà. | ĐÃ CHỐT |
| D5 | Ai trong nhà (Admin hoặc Member) cũng tạo và sửa được món ăn và bữa ăn. | ĐÃ CHỐT |
| D6 | Làm theo 3 đợt M1, M2, M3. Mỗi đợt xong BE rồi mới làm FE. Toàn bộ giao cho Orca. Làm trước P1. | ĐÃ CHỐT |
| D7 | Bữa đang chờ nấu dùng công thức hiện tại của món, không lưu lại bản cũ. | ĐÃ CHỐT |
| D8 | Không quy đổi đơn vị. Lượng nguyên liệu tính theo `primaryUnit` của món kho. | ĐÃ CHỐT |
| D9 | Mỗi bữa được kiểm tra riêng. Hai bữa dùng chung nguyên liệu không giữ chỗ tồn cho nhau. | ĐÃ CHỐT |

## Mô hình dữ liệu (thread BE chốt tên trường)

- `Recipe`: `id`, `householdId`, `name`, `servings` (số nguyên từ 1 đến 50), `archivedAt`, `createdByUserId`, các mốc thời gian.
- `RecipeIngredient`: `id`, `recipeId`, `itemId`, `quantity Decimal(18,6)?`. Mỗi món kho chỉ xuất hiện một lần trong một món ăn (unique `(recipeId, itemId)`).
- `Meal`: `id`, `householdId`, `plannedDate` (kiểu date), `status` (`PLANNED`, `COOKED`, `CANCELLED`), `createdByUserId`, các mốc thời gian.
- `MealDish`: `id`, `mealId`, `recipeId`, `servings`, `cookedAt?`, `cookedByUserId?`, `cookId?`. Một món ăn chỉ xuất hiện một lần trong một bữa.
- `MealCook` (M3): mỗi lần bấm "Nấu" tạo một bản ghi. Gắn bản ghi này vào `InventoryAction` và `InventoryStateAction` qua cột mới `mealCookId?`, để Undo được cả nhóm.
- `ShoppingEntrySource` thêm giá trị `RECIPE`. `ShoppingEntry` thêm `mealId?`, để FE hiển thị "Cho bữa 12/12" theo ngôn ngữ của người dùng. Không ghi lý do thành chữ cố định, vì như vậy sẽ lặp lại lỗi P7.

Migration tạo bằng `--create-only`, đọc lại SQL rồi mới áp dụng. Thread BE tự làm bước này vì Orca chặn thư mục migrations.

## Quy tắc

### Món ăn (M1)

- Tên món không được trống và không trùng với món đang hoạt động khác trong nhà, so sánh không phân biệt hoa thường theo cách đã dùng cho catalog. Một món có từ 1 đến 50 nguyên liệu.
- Nguyên liệu phải là món kho thuộc nhà đó và chưa bị lưu trữ.
  - Món kho kiểu `QUANTITY`: `quantity` bắt buộc, lớn hơn 0, tính theo `primaryUnit`.
  - Món kho kiểu `FIVE_LEVEL` hoặc `PRESENCE_BACKUP`: `quantity` phải là null, nghĩa là "cần có".
- Món kho có thể đổi chế độ theo dõi hoặc bị lưu trữ sau khi đã khai báo. Lúc kiểm tra và lúc nấu xử lý như sau, không báo lỗi:
  - Món chuyển sang chế độ theo mức: bỏ qua lượng, coi như "cần có".
  - Món chuyển sang `QUANTITY` mà nguyên liệu không có lượng: trạng thái `NEEDS_AMOUNT`, cần có tồn lớn hơn 0.
  - Món kho bị lưu trữ: trạng thái `ITEM_ARCHIVED`, không tính.
- Xoá món ăn là lưu trữ nó. Nếu món đang nằm trong một bữa `PLANNED` thì trả `409 RECIPE_IN_PLANNED_MEAL`. Bữa đã nấu vẫn giữ lại lịch sử.
- Tạo đồ tươi ngay khi khai báo dùng endpoint Add Item hiện có, với `initialStock.quantity = "0"`. Endpoint này đã nhận tồn 0. Category và location vẫn bắt buộc, FE điền sẵn từ mặc định của nhà. M1 không phải sửa BE cho phần này.

### Bữa ăn và kiểm tra (M2)

- Tạo bữa với `plannedDate` từ hôm nay tới 14 ngày sau. Một bữa có từ 1 đến 10 món, mỗi món có khẩu phần riêng (mặc định lấy `servings` của món ăn).
- Lượng cần = lượng nguyên liệu × khẩu phần của bữa ÷ khẩu phần của món ăn. Tính trên các món **chưa nấu** của bữa, rồi **gộp theo món kho**.
- Tồn dùng được:
  - Món `QUANTITY`: cộng các lô có hạn hiệu lực (`effectiveExpiryDate`, tính cả hạn sau khi mở) lớn hơn hoặc bằng `plannedDate`, hoặc lô không có hạn. Dùng lại logic của `plan-use.ts`.
  - Món `FIVE_LEVEL`: coi là đủ khi `currentLevel` khác `EMPTY` hoặc `backupCount` lớn hơn 0.
  - Món `PRESENCE_BACKUP`: coi là đủ khi `isPresent` là true hoặc `backupCount` lớn hơn 0.
- Mỗi món kho trong kết quả trả về: `itemId`, tên, chế độ theo dõi, đơn vị, lượng cần, lượng có, phần thiếu, trạng thái và danh sách món ăn dùng nó.
  - Trạng thái gồm `ENOUGH`, `SHORT`, `MISSING`, `NEEDS_AMOUNT`, `ITEM_ARCHIVED`.
  - Thêm `expiresBeforeMeal: true` khi hôm nay có tồn nhưng tới `plannedDate` thì không còn dùng được.
  - Thêm `inActiveTrip: { tripId, status }` nếu món đã nằm trong một chuyến `DRAFT` hoặc `SHOPPING` với trạng thái PENDING hoặc PURCHASED.
- Với món có `openedTrackingEnabled`, phần thiếu được làm tròn lên số nguyên container, giống cách import gợi ý.
- "Hôm nay" là ngày theo giờ Việt Nam, dùng `localCalendarDate` trong `plan-use.ts`.

Chốt thêm ngày 12/12/2026:

- **Sửa bữa:** sửa được ngày nấu, thêm hoặc bớt món, đổi khẩu phần, chỉ khi bữa đang `PLANNED` và chưa có món nào được nấu. Ngày nấu mới vẫn phải nằm trong khoảng từ hôm nay đến 14 ngày sau.
- **Kiểm tra kho:** kết quả không lưu lại. BE tính lại mỗi lần đọc chi tiết bữa và trả kèm trong response chi tiết.
- **Bữa đã qua ngày nấu mà chưa nấu:** vẫn ở trạng thái `PLANNED`, không tự huỷ. Response có `overdue: true`. Kiểm tra kho cho bữa này dùng ngày hôm nay thay cho `plannedDate`. Giới hạn 0–14 ngày chỉ áp dụng khi tạo hoặc sửa bữa.
- **Danh sách bữa (M2):** chỉ hiện các bữa `PLANNED`, sắp theo `plannedDate`. Bữa đã nấu hoặc đã huỷ để sau mới hiện.

### Thêm phần thiếu vào danh sách mua (M2)

- Body gồm `{ tripId, itemIds }`. `itemIds` là các món người dùng đã chọn trong số `SHORT`, `MISSING` hoặc `NEEDS_AMOUNT`. Trip phải là `DRAFT` hoặc `SHOPPING` và thuộc nhà đó, giống quy tắc thêm entry thủ công.
- Mỗi món được thêm thành một entry với `source: RECIPE`, `priority: MUST_BUY`, `mealId`, `suggestedQuantity` bằng phần thiếu (món theo mức thì null). Lượng được tính lại trên server lúc ghi, không tin số do client gửi.
- Món đã có entry trong trip thì giữ nguyên entry cũ và trả về trong danh sách `alreadyInTrip`. Ràng buộc unique `(tripId, itemId)` vẫn giữ.
- FE tick sẵn các món `SHORT`, `MISSING` hoặc `NEEDS_AMOUNT` chưa nằm trong chuyến nào. Món đã nằm trong chuyến thì ghi "Đã có trong chuyến …" và không tick. Nếu nhà có đúng 1 chuyến Draft thì chuyến đó được chọn sẵn. Nếu có nhiều chuyến thì người dùng tự chọn (Draft hoặc Shopping). Người dùng cũng có thể tạo chuyến mới ngay trong sheet: nhập cửa hàng, ngày đi mặc định hôm nay, rồi món được thêm luôn. Ngày đi sau ngày nấu thì cảnh báo, không chặn.
- Chi tiết chuyến mua trả thêm `meal: { id, plannedDate }` cho các entry `RECIPE`. FE hiện nhãn "Cho bữa <ngày>"; bấm vào nhãn thì mở bữa đó.
- Ghi trong transaction có khoá trip, giống phần import gợi ý.
- Chưa có trip Draft thì FE tạo trip bằng endpoint hiện có trước. Nếu nhà có nhiều trip thì người dùng chọn.
- Luồng đi mua, Finish và Restock giữ nguyên. Import gợi ý không đụng tới các entry `RECIPE` đã có.

### Nấu (M3)

- Nấu cả bữa hoặc một số món trong bữa. Muốn nấu ngay một món lẻ thì bấm "Nấu món này" trong màn món ăn: app mở sheet "Lên bữa" điền sẵn món đó và ngày hôm nay, tạo xong thì nấu từ trang bữa.
- Bước xem trước trả về, cho mỗi món kho: lượng theo công thức của các món được chọn, và lượng đang dùng được hôm nay. Người dùng sửa được lượng thực tế trước khi xác nhận. Nhập 0 nghĩa là bỏ qua nguyên liệu đó.
- Khi xác nhận, mọi thay đổi nằm trong **một transaction**:
  - Khoá các món kho theo thứ tự id.
  - Món `QUANTITY`: ghi `USE` theo FEFO. Nếu tồn không đủ thì chỉ trừ phần đang có và trả về `shortfall`, không báo `409`. Món có `openedTrackingEnabled` theo đúng quy tắc Use có opened hiện có.
  - Món theo mức: chỉ cập nhật khi người dùng chọn mức hoặc trạng thái có/không mới, mặc định để nguyên.
  - Tạo `MealCook`, gắn các action vào nó, đánh dấu các món đã nấu. Khi mọi món đã nấu thì bữa chuyển sang `COOKED`.
- Lượt `USE` lúc nấu được tính vào mức tiêu thụ 14 ngày như Use thường.
- Undo cả lần nấu: chỉ người đã nấu, trong vòng 2 phút, và chỉ khi **mọi** action trong nhóm đều Undo được theo `UNDO_CONTRACT.md`. Nếu có món dùng opened tracking, hoặc tồn đã thay đổi sau đó, thì lần nấu đó không Undo được. Undo đảo ngược toàn bộ nhóm, bỏ đánh dấu các món đã nấu và trả bữa về `PLANNED`.

Chốt thêm ngày 12/12/2026:

- **Bữa nấu dở:** khi đã nấu ít nhất một món, nút "Huỷ bữa" đổi thành "Kết thúc bữa". Bữa chuyển sang `COOKED`, món còn lại ghi là không nấu.
- **Báo trước khi không hoàn tác được:** sheet nấu nêu tên món khiến lần nấu không hoàn tác được, trước khi người dùng xác nhận.
- **Không hoàn tác lẻ:** không hoàn tác riêng một nguyên liệu của lần nấu, chỉ hoàn tác cả lần nấu.
- **Chỗ đặt nút Hoàn tác:** trên snackbar ngay sau khi nấu, và trên trang bữa cho tới khi hết 2 phút.
- **Nguyên liệu theo mức:** mặc định "Giữ nguyên", gom trong phần thu gọn "Cập nhật gia vị".
- **Nguyên liệu chưa có lượng:** ô để trống, phải nhập số hoặc 0. **Món kho đã lưu trữ:** không trừ, và ghi rõ điều đó.
- **Ngày nấu thực tế:** được nấu trước hoặc sau ngày đã lên. Tồn luôn tính theo hôm nay.
- **Để sau:** danh sách bữa đã nấu, thêm nguyên liệu ngoài công thức lúc nấu, gộp hoạt động của một lần nấu trên Home.

### Huỷ bữa

- Bữa `PLANNED` chưa nấu món nào thì có thể huỷ. Bữa đã nấu dở thì kết thúc, xem mục "Nấu (M3)". Các entry `RECIPE` đã nằm trong danh sách mua vẫn giữ nguyên.

## Giao diện (FE)

- Tab **Bữa ăn** nằm giữa Kho và Mua sắm. Tab có hai phần: "Bữa sắp nấu" (từ M2) và "Món ăn" (từ M1). Khi trống thì hiện hướng dẫn tạo món đầu tiên. Cần kiểm tra lại thanh 5 tab ở màn rộng 320px với nhãn tiếng Việt.
- **M1, sửa món ăn:** tên, khẩu phần, danh sách nguyên liệu. Mỗi dòng nguyên liệu có ô tìm món kho, hoặc nút "Tạo món kho mới" (tên, đơn vị, category, location được điền sẵn, tồn 0). Món kiểu Quantity có ô nhập lượng kèm đơn vị; món theo mức thì ghi "Cần có".
- **M2, bữa ăn:** chọn món, chỉnh khẩu phần và ngày. Màn chi tiết bữa chia nhóm Thiếu và Đủ. Người dùng tick các món thiếu rồi bấm "Thêm vào danh sách mua", sau đó chọn trip. Kết quả báo qua snackbar (P14). Trong trip, entry `RECIPE` hiện nhãn "Cho bữa <ngày>".
- **M3, nấu:** nút "Nấu cả bữa" hoặc nút nấu từng món, mở sheet xem trước để sửa lượng, rồi xác nhận. Snackbar có nút Undo khi lần nấu đó Undo được.

## Các đợt

| Đợt | BE | FE |
|---|---|---|
| M1 | `Recipe`, `RecipeIngredient`, CRUD, contract `MEALS_CONTRACT.md` | Tab Bữa ăn, danh sách và màn sửa món ăn, tạo đồ tươi ngay khi khai báo |
| M2 | `Meal`, `MealDish`, kiểm tra, thêm vào trip, `RECIPE` và `mealId` | Tạo và xem bữa, kiểm tra, thêm vào danh sách mua, nhãn trong trip |
| M3 | `MealCook`, nấu, Undo | Sheet nấu, Undo |

Cả 3 đợt đã merge. Thứ tự deploy: chạy `neon-migrate`, sau đó deploy API trên Render, rồi mới deploy web.

## Ngoài phạm vi MVP

Bữa quen để dùng lại, thực đơn theo tuần đưa vào gợi ý mua, giữ chỗ tồn giữa các bữa, quy đổi đơn vị, món ăn mẫu phổ biến, nhập công thức bằng AI, chia sẻ công thức giữa các nhà.
