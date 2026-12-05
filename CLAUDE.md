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
1. Không có sprite/model của nhân vật mặc đồ, chỉ có icon từng món → "thử đồ" = nhân vật 3D tự dựng với khuôn đồ theo loại + icon in mặt trước, kèm phân tích outfit (phân bố style, bảng màu, món thuộc set nào, món lệch style mục tiêu). Hình dáng đồ là gần đúng, không phải model trong game.
2. Quy tắc slot: chọn One-Piece/Costume thì xoá Tops + Bottoms (và ngược lại).
3. Dữ liệu wiki còn thay đổi vì game mới ra.

## Kiến trúc (đã làm)
- Vite + Preact + TypeScript, static, deploy GitHub Pages bằng Actions (`.github/workflows/deploy.yml`).
- `scripts/scrape.py` → `public/data/clothing.json` (id, name, slot, styles[], set, colors[], source, price, quality, image, swatch?). Workflow `refresh-data.yml` chạy hằng tuần, commit nếu có thay đổi rồi deploy lại.
- Slot wiki "Accessories" được tách bằng từ khoá tên thành Headwear/Face/Ear/Hand/Handheld/Back cho khớp tab game (`src/lib/data.ts`).
- Nhân vật 3D (Three.js, `src/three/`, tải lười): toon + viền, tỉ lệ như game (~3,3 đầu: cổ, eo, chân dài có gối, tay có ngón, mắt to; mốc chiều cao `Y` trong `body.ts`, chân chạm sàn y = 0); mỗi món dùng một khuôn 3D theo loại (chọn bằng tên trong `kinds.ts`) dựng từ số đo cơ thể (`body.ts`) nên luôn vừa người, cỡ đồng đều trong từng tab. Icon in lên mặt trước khuôn (mặt sau với balo/áo choàng), phần còn lại tô màu chủ đạo `palette[0]`. Mũ đội xuống đầu: miệng mũ ở ngang trán (y ≈ 1.67), rộng hơn tóc; có khuôn riêng cho mũ rộng vành, nón nhọn, lưỡi trai, beret, mũ len, khăn turban, bandana, mũ ngủ, mũ bảo hiểm. Mũ thú bông/đồ ăn (không có hình chung) và kẹp tóc/nơ/hoa cài: hiện icon dạng "sticker" vừa bề ngang đầu, luôn ở trước đầu từ mọi góc. Đồ cầm tay, nơ/tai trên băng đô: sticker quay về phía người xem; cánh: 2 nửa icon gấp chữ V. Mặt vẽ trên canvas.
- Scraper bỏ nền tròn đục mà một số icon có sẵn (`strip_disc`).
- Branch: `feature/3d-doll` chuyên sửa phụ kiện/quần áo; `feature/body` chuyên sửa cơ thể nhân vật.
- Xoay 0–360°: kéo nhân vật, thanh trượt độ, phím ←/→, nút quay về chính diện. Outfit đã lưu/so sánh dùng ảnh chụp nhỏ từ một renderer chung. Không có WebGL → hình nhân SVG cũ (`Doll.tsx`).
- Ảnh tự host: scraper cắt icon sát viền, thu về ≤256px WEBP vào `public/items/` (~7 MB), lưu `thumb`, `aspect`, `palette` (median-cut, bỏ viền đen) vào JSON; cache theo URL ở `scripts/image-cache.json`. Lý do: CDN wiki không có CORS nên WebGL không dùng được ảnh gốc; icon gốc lại khác cỡ canvas (48–512px) và lề trống khác nhau.
- Kiểm tra độ vừa: `npm run fitcheck` render mọi món + mọi cặp chồng lớp từ 4 góc bằng mặt nạ đỏ/đen, ghi `docs/fitcheck-report.md` (món nhìn thấy được, lớp trong không che lớp ngoài, 29 kiểu tóc khác nhau). Chạy lại sau mỗi lần sửa khuôn đồ/tóc.
- Thứ tự lớp `LAYER` (body.ts): da < quần tất < tất < quần/váy < áo < giày. Tất trong giày bắt đầu từ cổ giày; quần dừng trên cổ giày/quai dép, nhét vào bốt; váy bắt đầu dưới gấu áo. Tóc dựng theo công thức từng kiểu (`hairSpec` + `hair.ts`), dưới mũ bỏ phần đỉnh; băng đô/tai nghe/khuyên tai đặt ngoài tóc.
- Nút reset outfit: cởi hết đồ, giữ ngoại hình (tóc, mắt, lông mày, màu da), có Undo 6 giây.
- Favicon: quả cầu xanh lá 80% trên nền navy chấm sao (`public/favicon.svg`, `apple-touch-icon.png`).
- Quy trình làm việc: mọi thay đổi làm trên branch riêng (không làm trực tiếp trên `main`), chọn branch cùng người dùng; chỉ merge vào `main` sau khi người dùng duyệt ảnh chụp.
- Lưu outfit đã phối + wishlist "đang cân nhắc mua" bằng localStorage; chia sẻ outfit qua URL query (danh sách slug).
- Fallback ảnh: nếu ảnh lỗi thì hiện ô màu theo `colors` + tên món.

## Tính năng cốt lõi
- Tìm kiếm + lọc theo Slot / Style / Color / Set / Source / Quality
- Khung thử đồ theo slot, đổi món nhanh
- Chọn "style mục tiêu" → chấm độ hợp cho outfit và gắn cờ món lệch
- Wishlist "định mua" vs "đã có"; so sánh 2 outfit cạnh nhau
