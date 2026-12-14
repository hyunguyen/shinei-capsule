# ShinEi’s Capsule

Trang web bộ sưu tập nắp chai, dựng theo bản Figma handoff. Dữ liệu lấy từ Google Sheet **"ShinEi’s Capsule Database"**; sheet được giữ riêng tư và dữ liệu được đồng bộ vào `data/snapshot.js` (xem mục *Cập nhật dữ liệu*).

## Cấu trúc

| File | Nội dung |
|---|---|
| `index.html` | Khung trang: nav, hero, thanh tìm kiếm, lưới nắp, footer, popup |
| `styles.css` | Toàn bộ giao diện, token màu/font lấy từ Figma; 3 breakpoint ≥1280 / 768–1279 / <768 |
| `app.js` | Đọc sheet, tìm kiếm, bộ lọc, phân trang, popup chi tiết |
| `config.js` | **File duy nhất bạn cần sửa**: ID sheet, tên cột, ngày bắt đầu sưu tầm, link liên hệ |
| `pop-a-cap.html`, `tarot.css`, `tarot.js` (`tarot.html` chỉ chuyển hướng sang trang mới) | Trang *Pop a cap* (2 tab: Decision helper, Random message): chọn bài, rút nắp, animation lật bài, trang kết quả |
| `data/snapshot.js` | Dữ liệu nắp đồng bộ từ sheet (đừng sửa tay) |
| `data/messages.js` | Lời đọc Tarot theo tag, đồng bộ từ tab `Cap messages` (đừng sửa tay) |
| `data/readings.js` | Lời đọc Tarot riêng cho từng nắp, đồng bộ từ tab `Cap readings` (đừng sửa tay) |
| `scripts/build_data.py` | Tạo lại `data/snapshot.js`, `data/messages.js` và `data/readings.js` từ dữ liệu sheet |
| `assets/` | Logo, ảnh nền, ảnh placeholder, ảnh "not found" (xuất từ Figma) |

## Cập nhật dữ liệu

Sheet **không cần chia sẻ**. Sau khi sửa sheet, nhờ Claude (đã kết nối Google Sheets connector) "cập nhật data", hoặc để tác vụ định kỳ tự làm. Quy trình:

1. Đọc `'Cap listing'!A1:Z`, `'Country'!A1:Z`, `'Cap messages'!A1:Z` và `'Cap readings'!A1:N` qua connector, lưu thành 4 file JSON.
2. Thêm nắp mới vào tab `Cap readings`: `python3 scripts/build_data.py --missing cap.json readings.json` in ra các ID có trong Cap listing mà Cap readings chưa có; nối chúng (dạng giá trị, không phải công thức) xuống cuối cột A của `Cap readings`. Không bao giờ sửa tab Cap listing.
3. Chạy `python3 scripts/build_data.py cap.json country.json messages.json readings.json`: ghi lại `data/snapshot.js`, `data/messages.js`, `data/readings.js` và đổi số phiên bản của chúng trong `index.html` / `pop-a-cap.html`. Chỉ sửa lời đọc thì chạy `--messages messages.json` hoặc `--readings readings.json`.
4. Commit và push; GitHub Pages cập nhật sau khoảng 1 phút.

Muốn đọc sheet trực tiếp thay vào đó: điền `sheetId` trong `config.js` và chia sẻ sheet ở chế độ "Bất kỳ ai có đường liên kết → Người xem".

## Trang Tarot — cách rút ra lời đọc

- Rút ngẫu nhiên 1 nắp; 30% khả năng nắp ra **ngược** (ảnh nắp xoay 180°, dùng các cột *Reversed …*).
- **Lời đọc riêng (tab `Cap readings`):** nắp nào đã điền ở đây thì dùng Keyword, Message, Answer và câu Yes/No của chính nó; ô nào trống thì lấy theo tag như bên dưới (ô *Reversed …* trống thì dùng ô thường). *Energy* và *Advice* luôn lấy theo tag. Cột B–G chỉ để xem, tự kéo từ Cap listing theo ID; cột P là danh sách câu trả lời cho dropdown ở cột Answer.
- Tag chính: biểu tượng (symbol) đầu tiên trong cột *Visual tag*, không có thì màu đầu tiên, rồi đến loại đồ uống. Muốn nắp mang nghĩa khác thì đổi thứ tự tag trong sheet.
- **Yes/No:** mọi tag (symbol, màu, loại đồ uống) bỏ phiếu bằng cột *Answer* (hoặc *Reversed answer*); nhiều phiếu nhất thắng, hoà thì tag ưu tiên hơn thắng. Câu Yes/No lấy từ tag ưu tiên nhất có cùng đáp án.
- Các dòng: *Keyword: Message* của tag chính, *Energy* = Spread line của màu đầu tiên, *Advice* = Spread line của loại đồ uống. Chế độ random bỏ dòng Yes/No, tiêu đề là "{Keyword} card".
- Màu lá bài theo màu nắp: màu "thật" đầu tiên thắng (Blue, Red/Pink, Purple, Green, Yellow/Gold, Orange/Brown/Bronze/Beige); có cả Green và Yellow/Gold thì ra Lime; chỉ có màu trung tính thì Black/Silver/Gray → Gray, White → Blue.
- Thử trong console: `tarotRead("BE0001")` hoặc `tarotRead("BE0001", true)` (ngược).

## Bước 2 — Xem thử trên máy

Mở terminal trong thư mục này rồi chạy:

```bash
python3 -m http.server 8000
```

Sau đó vào http://localhost:8000. (Mở trực tiếp file `index.html` cũng được, nhưng chạy server là chắc nhất.)

## Bước 3 — Đăng lên mạng (miễn phí)

**Cách nhanh nhất – Netlify Drop:** vào https://app.netlify.com/drop, kéo cả thư mục `nap-chai` vào là xong.

**GitHub Pages:** tạo repo mới → upload toàn bộ file trong thư mục → *Settings → Pages* → Source: `main` / root → đợi 1–2 phút là có link `https://<tên-bạn>.github.io/<repo>/`.

## Thêm ảnh nắp chai

Điền link ảnh vào cột **Image** của tab `Cap listing`. Hỗ trợ:
- Link ảnh trực tiếp (`https://…/cap.jpg`)
- Link chia sẻ Google Drive (`https://drive.google.com/file/d/…/view`). Ảnh cũng phải để chế độ *Bất kỳ ai có đường liên kết*.

Nắp nào chưa có ảnh (hoặc link lỗi) sẽ tự hiện ảnh placeholder ShinEi.

## Tuỳ chỉnh thường gặp (trong `config.js`)

- `collectingSince`: ngày bắt đầu sưu tầm. Số "Days collecting" được tính từ ngày này đến hôm nay.
- `columns`: nếu bạn đổi tên cột trong sheet, sửa tên tương ứng ở đây.
- `pageSize`: số nắp hiện trước khi bấm "Show more" (mặc định 24 = 4 hàng desktop).
- `nav.myStory`: điền link khi có trang My story.

## Hành vi theo spec Figma

- Thứ tự mặc định: trộn ngẫu nhiên mỗi lần tải trang (đổi `order: "id"` trong `config.js` để xếp theo ID). Trong một lần xem, "Show more", tìm kiếm và bộ lọc đều giữ cùng một thứ tự đã trộn.
- Tìm kiếm trên brand, country, product type, visual tag (hình minh hoạ, màu), text on the cap, note, ID. Gõ không dấu vẫn ra ("danh thanh" → "Đảnh Thạnh").
- Bộ lọc: mỗi loại chọn 1 giá trị, bấm lại để bỏ chọn. Tuỳ chọn xếp theo số nắp nhiều nhất rồi theo ABC. Product type hiện tối đa 12 chip; Brand/Country hiện tối đa 7, nếu nhiều hơn thì hiện 5 kèm "View more"/"View less".
- Nút "View result" hiện số kết quả trước khi áp dụng; "No result" nếu không có nắp nào.
- Bộ lọc và từ khoá được giữ trên URL, nên có thể gửi link một danh sách đã lọc cho bạn bè.

## Khi sửa `styles.css`, `app.js` hoặc `config.js`

Trong `index.html`, các file này được gắn số phiên bản (`styles.css?v=…`) để trình duyệt tải bản mới thay vì dùng bản cũ trong cache. Mỗi lần sửa, đổi giá trị `v` (ví dụ thêm một chữ cái hoặc đổi ngày).
