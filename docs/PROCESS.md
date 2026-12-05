# Process – Petit Planet Wardrobe (try-on web)

## Trạng thái (05/12/2026)
| Giai đoạn | Trạng thái |
|---|---|
| 1. Pipeline dữ liệu (`scripts/scrape.py`, 682 món, màu tóc/mắt/da) | ✅ Xong |
| 2. Mockup thành spec UI (16 ảnh màn Dress Up trong game) | ✅ Xong, spec nằm trong CLAUDE.md |
| 3. Khung app Vite + Preact + TS | ✅ Xong |
| 4. Tính năng: catalog/lọc/tìm, thử đồ + quy tắc slot, Style Check, wishlist, lưu + chia sẻ link, so sánh | ✅ Xong |
| 5. Test (unit + chụp màn hình desktop/mobile), workflow deploy + cập nhật dữ liệu hằng tuần | ✅ Đã deploy: https://pimz25.github.io/petit-planet-atlas/ |
| Mở rộng: tiếng Việt và các ngôn ngữ khác | ⏳ Đã có khung i18n (`src/lib/i18n.ts`) |

Quyết định đã chốt: dùng link ảnh trực tiếp từ wiki (chỉ tải về tự host nếu ảnh wiki quá tệ); giao diện tiếng Anh trước; hình nhân chibi tự vẽ.

## 0. Kết quả khảo sát nguồn dữ liệu (05/12/2026)

| Nguồn | Trạng thái | Ghi chú |
|---|---|---|
| petitplanetwiki.net/clothing | ✅ Đọc được, HTML render sẵn từ server | robots.txt cho phép crawl (`Allow: /`) |
| img.petitplanetwiki.net | ✅ Ảnh .webp tải được | |
| meowdb.com | ❌ **Bỏ** | Site chặn tool tự động và yêu cầu xin phép trước khi tái sử dụng dữ liệu (meowdb.com/reuse). Không scrape. |

Những điểm khác với CLAUDE.md:
- Có **18 bảng, mỗi slot một bảng** (không phải 1 bảng), tổng **682 dòng**.
- Mỗi `<tr>` có sẵn `data-style`, `data-quality`, `data-colors` (nhiều giá trị ngăn bằng `"; "`), nên **quality lấy thẳng từ attribute**, không phải đoán.
- Lấy URL ảnh từ `<img src>`, **không cần tự tạo slug**. Có 16 món không có ảnh, nên vẫn cần fallback.
- Kích thước thumbnail không đồng nhất (79×107 … 512×512), nên ô hiển thị phải dùng `object-fit: contain`.
- Nhiều trường đang "Pending in-game": set 465, style 92, colors 75, source 27. 5 món thiếu quality.
- Số món theo slot: Tops 133, Bottoms 103, Accessories 100, Footwear 72, Socks 58, Headwear 56, One-Pieces 42, Hairstyle 29, Eye Style 19, Hand Acc. 12, Face Acc. 11, Costumes 9, Brows 8, Eye Color 7, Skin Tone 7, Back Acc. 6, Eyes 5, Hair Color 5.

## 1. Các giai đoạn

### Giai đoạn 1 – Pipeline dữ liệu (làm được ngay, chưa cần mockup)
1. `scripts/scrape.py` chỉ dùng stdlib: tải trang 1 lần, parse 18 bảng rồi ghi `data/clothing.json`.
   - Schema: `id` (slug lấy từ tên file ảnh, hoặc tự sinh nếu không có ảnh), `name`, `slot`, `styles[]`, `set|null`, `colors[]`, `source|null`, `price|null`, `quality|null`, `image|null`.
   - "Pending in-game" / "No price yet" chuyển thành `null` (không coi là giá trị thật).
2. Ghi kèm `data/meta.json` (thời điểm scrape, số món, danh sách giá trị filter). Khi chạy lại, script in **diff** (món mới / món đổi / món mất), vì wiki còn thay đổi.
3. Kiểm tra: đủ 682 dòng, không trùng id, mọi giá trị style/slot/quality nằm trong tập đã biết.

### Giai đoạn 2 – Chuyển mockup thành spec UI (khi nhận được ảnh)
1. Đọc mockup và rút ra layout, bảng màu, font, component, trạng thái (hover/selected/empty).
2. Viết `docs/ui-spec.md` ngắn: map từng vùng mockup sang tính năng bên dưới, ghi những chỗ mockup chưa thể hiện.
3. **Chốt với bạn** trước khi code.

### Giai đoạn 3 – Khung app
- Đề xuất: **Vite + Preact + TypeScript** (bundle nhỏ, đủ cho state filter/outfit/wishlist), CSS thuần theo token lấy từ mockup. Build ra static, không backend.
- State: `outfit` (slot → id), `targetStyle`, `wishlist` (id → "want" | "owned"), `savedOutfits[]`, lưu bằng `localStorage`.

### Giai đoạn 4 – Tính năng, theo thứ tự ưu tiên
1. **Catalog + tìm kiếm + lọc** (Slot / Style / Color / Set / Source / Quality), filter đồng bộ lên URL.
2. **Bảng thử đồ**: hình nhân chibi + các ô slot, click món để mặc/đổi.
   - Quy tắc: One-Piece/Costume xoá Tops + Bottoms; chọn Top/Bottom xoá One-Piece/Costume.
   - Tách nhóm "Trang phục" và nhóm "Ngoại hình" (Hairstyle, Eyes, Brows, Eye/Hair Color, Skin Tone).
   - Fallback ảnh: ô màu theo `colors[0]` + tên món.
3. **Phân tích outfit**: chọn style mục tiêu, tính % món khớp, gắn cờ món lệch, vẽ phân bố style, bảng màu, các set đang mặc (và set thiếu món nào).
   - Món có style `null` tính là "chưa rõ", **không** tính là lệch.
4. **Wishlist** "định mua" / "đã có" + lọc catalog theo trạng thái.
5. **Chia sẻ outfit qua URL** (`?o=id1,id2,...&s=Romantic`) + lưu outfit đặt tên.
6. **So sánh 2 outfit** cạnh nhau (điểm khớp, màu, giá trị cần mua thêm).

### Giai đoạn 5 – Kiểm thử & bàn giao
- Playwright: chụp màn hình desktop + mobile, đặt cạnh mockup để so; test quy tắc slot, URL share, localStorage.
- Deploy static (GitHub Pages hoặc artifact claude.ai), có dòng credit nguồn dữ liệu là petitplanetwiki.net.

## 2. Tiêu chí đánh giá thí nghiệm
- UI bám mockup (so ảnh chụp cạnh nhau).
- Từ lúc mở trang đến khi có một outfit hoàn chỉnh kèm điểm phù hợp: ≤ 1 phút, không cần hướng dẫn.
- Cập nhật dữ liệu chỉ cần 1 lệnh (`python3 scripts/scrape.py`) rồi rebuild.
- Không backend, không đăng nhập, dữ liệu người dùng chỉ nằm trong trình duyệt.

## 3. Câu hỏi mở
1. Code lưu ở đâu? Container này là tạm thời. Nên có GitHub repo để push, nếu không thì cuối mỗi bước mình gửi file zip.
2. Ảnh: hotlink thẳng CDN của wiki (nhẹ, luôn mới) hay tải về self-host (ổn định hơn, nhưng là phân phối lại ảnh của game)? Đề xuất: **hotlink + fallback**.
3. Ngôn ngữ giao diện: tiếng Việt, tiếng Anh, hay song ngữ? (Tên món giữ nguyên tiếng Anh.)
4. Hình nhân chibi: tự vẽ SVG trung tính, hay mockup của bạn đã có sẵn?

## 4. Update 1 – Nhân vật 3D (branch `feature/3d-doll`)
Yêu cầu: vẽ lại nhân vật + đồ bằng 3D; kiểm tra kích thước icon và bảo đảm đồ luôn vừa người; xoay nhân vật 0–360°; favicon quả cầu xanh lá trên nền navy có sao.

Đã quyết định cùng người dùng: branch `feature/3d-doll`; khuôn 3D theo loại món + in icon; tự host ảnh cho WebGL.

Kết quả kiểm tra kích thước: icon gốc khác nhau rất nhiều (canvas 48–512px, phần có hình chiếm 35–100%) ngay trong cùng tab → không dùng kích thước icon. Cách làm: cắt icon sát viền lúc scrape, còn kích thước món trên người lấy từ khuôn theo loại, dựng từ số đo cơ thể → mọi món cùng loại có cùng cỡ và vừa người. Đã render toàn bộ ~680 món thành bảng ảnh theo tab để soát và sửa (mũ lưỡi trai bị tóc che, khuyên tai bị tóc mai che, váy in hoạ tiết ra sau lưng, …).

Quy trình: làm trên branch → chụp màn hình gửi người dùng → người dùng duyệt → mới merge vào `main` (tự deploy).

## 5. Update 2 – Sửa lỗi đồ/tóc không vừa + nút reset (branch `feature/3d-doll`)
Người dùng báo: đổi tóc không hiện (đầu tròn che mất), giày bị tất che khi thay đồ; yêu cầu kiểm tra lại từng phép thử trên toàn bộ items và thêm nút đưa đồ về mặc định.

Cách làm: viết công cụ `npm run fitcheck` kiểm tra tự động mọi món và mọi cặp chồng lớp (xem README). Lần chạy đầu: 608 nhóm lỗi. Sửa:
- Tóc: dựng lại toàn bộ, mọi phần nằm ngoài đầu; mỗi kiểu một công thức riêng (thêm afro, locs ngắn/dài, tóc dài gợn sóng, gai vuốt ngược); dưới mũ chân tóc mái/tóc mai bắt đầu dưới vành mũ.
- Lớp đồ theo thứ tự cố định; tất trong giày bắt đầu từ cổ giày; dép xỏ ngón có đế rộng hơn bàn chân, quai vòng qua mu bàn chân; quần dừng trên giày; váy bắt đầu dưới gấu áo; áo khoác dài xoè ở gấu.
- Băng đô và hình trang trí đặt trước tóc; tai nghe ôm ngoài tóc; khuyên tai treo ngoài tóc, tóc xoăn/locs chừa chỗ tai.
- Mắt Dewy/Sunlit và lông mày mặc định vẽ khác nhau.
Lần chạy cuối: 0 lỗi; 6 phần che nhỏ đúng vật lý được ghi kèm lý do trong báo cáo.

## 6. Update 3 – Phụ kiện đầu vừa với đầu (branch `feature/3d-doll`)
Người dùng: phụ kiện đầu không fit với đầu. Từ đây `feature/3d-doll` chuyên sửa phụ kiện.

Soát toàn bộ 104 món headwear (3 góc). Lỗi: mũ thú bông là ảnh phẳng lơ lửng trước trán, nhìn nghiêng thì mất; mũ rộng vành/nón nhọn nhỏ, đặt trên đỉnh đầu; một số icon còn nền tròn đục.
Sửa: mũ đội xuống đầu (miệng mũ ở trán, rộng hơn tóc); thêm khuôn mũ len, turban, bandana, mũ ngủ; beret to và thấp hơn; kẹp tóc/nơ không còn vòng băng đô thừa; sticker mũ thú bông vừa bề ngang đầu và luôn ở trước đầu; scraper xoá nền tròn (13 icon). Fit check: 0 lỗi.

## 7. Update 4 – Vẽ lại cơ thể nhân vật (branch `feature/body`)
Người dùng: vẽ lại nhân vật với đường nét rõ hơn, giống ảnh giao diện game. Branch `feature/body` chuyên sửa cơ thể. Branch này tách ra từ `feature/3d-doll`, nên phải merge `feature/3d-doll` trước.

So với 16 ảnh game: nhân vật cao khoảng 3,3 đầu, có cổ, eo, hông, chân dài có đầu gối và bắp chân, tay có khuỷu và bàn tay có ngón; mắt to, viền mi trên đậm, tròng mắt chuyển màu, mũi nhỏ.
Đã làm:
- `body.ts` ghi lại các mốc chiều cao (`Y`: sàn, mắt cá, bắp chân, gối, đáy quần, hông, eo, ngực, vai) và bảng bán kính thân/chân/tay. Quần áo dựng theo hình chân/tay thật (`legShell`, `armShell`) thay cho ống trụ.
- Bàn tay gồm lòng bàn tay, ngón cái và 4 ngón (găng tay dùng cùng hình, dày hơn).
- Cằm thon lại, mặt dán theo cùng hình dạng.
- Mắt vẽ lại to hơn 1,4 lần; thêm mũi.
- Viền nhân vật dày và đậm hơn.
- Đầu giữ nguyên toạ độ nên tóc và mũ không phải làm lại. Cả người được nâng lên để chân chạm đất; camera lùi xa để thấy trọn người.
- Khuôn đồ đo lại theo mốc mới: áo thun tới hông, áo khoác tới đùi, váy ngắn trên gối, váy dài tới sàn, quần dài tới cổ giày, quần short giữa đùi, tất cổ thấp/thường/tới gối, bốt tới bắp chân.
- Fit check render to hơn (156×290) để đầu vẫn đủ điểm ảnh. Kết quả: 0 lỗi. Có thêm 2 trường hợp che nhỏ được chấp nhận kèm lý do: tóc xoăn to che mép kính khi nhìn nghiêng, và che hạt khuyên tai.
