# Petit Planet Wardrobe – Try-on web

## Mục tiêu
Web đơn giản cho người chơi Petit Planet (HoYoverse, ra mắt 04/12/2026, PC/iOS/Android) tìm và "thử mặc" clothing trước khi quyết định mua, kiểm tra xem món đồ có hợp style mình hướng tới không, tránh mua rồi bỏ xó.

Ràng buộc: ít database, không cần đăng nhập/authorization. Giao diện bám theo màn hình Dress Up trong game (16 ảnh chụp người dùng gửi): nền gradient vàng có sao, sidebar viên thuốc tối bên trái, thẻ móc treo màu theo quality, nhân vật ở giữa, tên món + nút (i) góc phải trên, nút pill tối ở góc phải dưới, bảng màu tóc/mắt dạng panel tối. Ngôn ngữ: tiếng Anh trước; tiếng Việt và các ngôn ngữ game hỗ trợ là mở rộng sau (đã có khung i18n).

## Nguồn dữ liệu
- Wiki clothing: https://petitplanetwiki.net/clothing/ (682 món, HTML render sẵn, **18 bảng – mỗi slot một bảng**, không có trang chi tiết từng món; robots.txt cho phép)
  - Cột: Item (tên + thumbnail), Slot, Style, Set, Colors, Source, Price (hiện toàn "No price yet")
  - Mỗi `<tr data-filter-row>` có `data-style`, `data-quality`, `data-colors` (ngăn bằng `; `); URL ảnh lấy thẳng từ `<img src>` (`https://img.petitplanetwiki.net/petitplanet/entries/clothing/{slug}.webp`). 16 món không có ảnh.
  - Ảnh không có header CORS → không đọc pixel được trong trình duyệt; màu tóc/mắt/da được tính sẵn lúc scrape (Pillow) vào trường `swatch`.
  - Nhiều trường "Pending in-game" (set 465, style 92, colors 75, source 27) → lưu `null`.
  - Slot: One-Pieces, Tops, Bottoms, Costumes, Socks, Footwear, Headwear, Accessories, Face Accessory, Back Accessory, Hand Accessory, Hairstyle, Eyes, Eye Style, Brows, Eye Color, Hair Color, Skin Tone
  - Style: Youthful, Romantic, Playful, Sporty, Cool, Classic, Professional, Fancy, Artistic
  - Quality: Purple, Gray, Green, Gold
  - Source thường gặp: Starsea Call, Loomix Mart, Glenn's Goods, Prize Kiosk, Neighbor Bond, Hat-Trick Magic bundles, Memo Task Reward
- ~~Nguồn phụ meowdb.com~~: **không dùng**. Site chặn tool tự động và yêu cầu xin phép trước khi tái sử dụng dữ liệu (meowdb.com/reuse).

Dòng mẫu:
| Item | Slot | Style | Set | Colors | Source |
|---|---|---|---|---|---|
| Cloud Waltz Dress | One-Pieces | Romantic | Cloud Waltz | Blue | Starsea Call |
| Little Black Dress | One-Pieces | Youthful | – | Black | Glenn's Goods |
| Cosmic Traveler Spacesuit | Costumes | Cool | Cosmic Traveler | Silver | Loomix Mart |
| Astral Dreamseeker's Top | Tops | Romantic | Astral Dreamseeker | Blue | Starsea Call |
| Aviator Mk.I Boots | Footwear | Cool | Aviator Mk.I | Teal | Loomix Mart |
| Black Tights | Socks | Romantic | – | Brown | Glenn's Goods |

## Giới hạn đã biết
1. Không có sprite trong suốt của nhân vật mặc đồ, chỉ có icon từng món → "thử đồ" = bảng phối đồ: hình nhân chibi + các slot gắn icon, kèm phân tích outfit (phân bố style, bảng màu, món thuộc set nào, món lệch style mục tiêu).
2. Quy tắc slot: chọn One-Piece/Costume thì xoá Tops + Bottoms (và ngược lại).
3. Dữ liệu wiki còn thay đổi vì game mới ra.

## Kiến trúc (đã làm)
- Vite + Preact + TypeScript, static, deploy GitHub Pages bằng Actions (`.github/workflows/deploy.yml`).
- `scripts/scrape.py` → `public/data/clothing.json` (id, name, slot, styles[], set, colors[], source, price, quality, image, swatch?). Workflow `refresh-data.yml` chạy hằng tuần, commit nếu có thay đổi rồi deploy lại.
- Slot wiki "Accessories" được tách bằng từ khoá tên thành Headwear/Face/Ear/Hand/Handheld/Back cho khớp tab game (`src/lib/data.ts`).
- Hình nhân: SVG tự vẽ, icon món đồ ghim theo vị trí slot; icon kiểu tóc đặt sau đầu, mái tóc vẽ bằng SVG; màu tóc dùng filter SVG; lông mày vẽ theo tên (wiki không có ảnh).
- Lưu outfit đã phối + wishlist "đang cân nhắc mua" bằng localStorage; chia sẻ outfit qua URL query (danh sách slug).
- Fallback ảnh: nếu ảnh lỗi thì hiện ô màu theo `colors` + tên món.

## Tính năng cốt lõi
- Tìm kiếm + lọc theo Slot / Style / Color / Set / Source / Quality
- Khung thử đồ theo slot, đổi món nhanh
- Chọn "style mục tiêu" → chấm độ hợp cho outfit và gắn cờ món lệch
- Wishlist "định mua" vs "đã có"; so sánh 2 outfit cạnh nhau
