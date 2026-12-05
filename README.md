# Petit Planet Wardrobe

Web "thử đồ" cho người chơi **Petit Planet**: phối thử clothing trên hình nhân chibi, chấm độ hợp với style mục tiêu, đánh dấu món định mua / đã có, lưu và chia sẻ outfit, trước khi bỏ tiền mua trong game.

*A fan-made try-on tool for Petit Planet clothing. Not affiliated with HoYoverse. Item data and images come from [petitplanetwiki.net](https://petitplanetwiki.net/clothing/).*

## Dùng thế nào

| Vùng trên màn hình | Chức năng |
|---|---|
| Thanh tối bên trái | Chọn nhóm: Outfits (set + outfit đã lưu), One-Pieces, Tops, Bottoms, Socks, Footwear, Accessories, Appearance, Wishlist |
| Lưới thẻ móc treo | Bấm để mặc / bấm lần nữa để cởi. Màu vòng móc = quality (vàng Gold, tím Purple, xanh Green, xám Gray). Nút **i** mở thông tin chi tiết |
| Ô tìm kiếm | Tìm trên toàn bộ ~680 món (theo tên, set, nguồn, style, màu) |
| Nút phễu (dưới trái) | Lọc theo Style / Color / Quality / Source / Set / trạng thái Wishlist |
| Nút nửa tròn (dưới trái) | So sánh 2 outfit cạnh nhau |
| Nút mũi tên vòng (dưới trái) | Cởi hết đồ về mặc định (giữ tóc, mắt, lông mày, màu da). Có nút **Undo** trong 6 giây |
| **Style Check** | Chọn style mục tiêu → điểm % khớp, gắn cờ món lệch style, biểu đồ style, bảng màu, tiến độ set, số món chưa có |
| **Save** | Lưu outfit vào "My Outfits" và lấy link chia sẻ |
| Nút mắt | Ẩn bảng để ngắm hình nhân |

Quy tắc slot giống game: mặc One-Piece/Costume sẽ cởi Top + Bottom, và ngược lại.

Outfit, wishlist và outfit đã lưu nằm trong trình duyệt (localStorage). Không cần đăng nhập, không có server.

### Giới hạn
- Game không công bố sprite nhân vật, nên hình nhân là **bản phác "paper doll"**: icon từng món được ghim lên hình chibi tự vẽ. Đủ để xem phối màu và style, không phải hình 3D chính xác.
- Wiki còn thiếu dữ liệu vì game mới ra (nhiều món chưa có style/set/màu). Món chưa có style được tính là "chưa rõ", **không** bị tính là lệch style.

## Dữ liệu tự cập nhật
Workflow `Refresh item data` chạy **mỗi thứ Hai lúc 9:43 sáng (giờ VN)**: đọc lại bảng wiki (1 request), nếu có thay đổi thì commit `public/data/clothing.json` và deploy lại web. Có thể chạy tay: tab **Actions** → *Refresh item data* → **Run workflow**.

## Bật web lần đầu (GitHub Pages)
1. Repo → **Settings** → **Pages** → *Build and deployment* → Source: **GitHub Actions**.
2. Tab **Actions** → *Deploy* → **Run workflow** (hoặc push lên `main`).
3. Link web: https://pimz25.github.io/petit-planet-atlas/

## Dành cho dev / agent
```bash
npm install          # cài thư viện
npm run dev          # chạy local tại http://localhost:5173
npm test             # unit test (quy tắc slot, chấm điểm, link chia sẻ, dữ liệu)
npm run build        # build ra dist/
python3 scripts/scrape.py   # lấy lại dữ liệu + ảnh từ wiki (cần Pillow: cắt ảnh, tính màu chủ đạo, màu tóc/mắt/da)
```

Cấu trúc:
- `scripts/scrape.py`: parse bảng wiki thành `public/data/clothing.json`, in diff so với lần trước.
- `src/lib/data.ts`: kiểu dữ liệu, map slot wiki → slot mặc, chia "Accessories" thành Headwear/Face/Ear/Hand/Handheld/Back.
- `src/lib/outfit.ts`: quy tắc mặc đồ, phân tích outfit, mã hoá link chia sẻ.
- `src/lib/i18n.ts`: chuỗi giao diện. Thêm ngôn ngữ = copy khối `en`, dịch, thêm vào `LANGS`.
- `src/three/`: nhân vật 3D (Three.js, tải lười khi mở trang):
  - `body.ts`: số đo cơ thể chibi + hàm dựng hình; mọi món đồ dựng từ số đo này nên luôn vừa người.
  - `kinds.ts`: chọn khuôn 3D cho từng món theo tên (áo cộc/dài/sát nách, quần/váy, mũ rộng vành/nón/beret…).
  - `character.ts`: dựng nhân vật + đồ; icon món đồ in ở mặt trước, mặt sau/bên dùng màu chủ đạo của icon.
  - `face.ts`: vẽ mặt (mắt, lông mày, miệng, hình dán) lên canvas.
  - `stage.ts`: renderer, ánh sáng, viền toon, xoay 0–360°, ảnh chụp nhỏ cho outfit đã lưu.
  - `hair.ts`: tóc 3D dựng từ "công thức" của từng kiểu (mái, độ phồng, tóc mai, búi/đuôi/xoăn…) để 29 kiểu tóc đều khác nhau; dưới mũ thì phần đỉnh tóc được bỏ để không đâm xuyên mũ.
  - Thứ tự lớp (`LAYER` trong `body.ts`): da < quần tất < tất < quần/váy < áo < giày. Lớp trong luôn sát người hơn lớp ngoài nên không bao giờ che lớp ngoài.
  - `fitcheck.ts`: kiểm tra tự động độ vừa (xem dưới).

Kiểm tra độ vừa tự động: `npm run fitcheck` (cần Playwright + Chromium) render nhân vật thật cho **mọi** món và mọi cặp món chồng lớp, từ 4 góc, rồi ghi `docs/fitcheck-report.md`:
1. mỗi món đều nhìn thấy được khi mặc (không bị đầu, thân hay đồ mặc định che);
2. lớp trong không che lớp ngoài: tất/giày, tất/quần, quần/áo, quần/giày, váy/giày, tóc/mũ, tóc/khuyên tai, tóc/kính;
3. 29 kiểu tóc đều khác nhau.

Đo bằng mặt nạ: món cần đo tô đỏ, mọi thứ khác tô đen, đếm điểm đỏ, nên màu đồ không ảnh hưởng. Món cùng hình dạng chỉ render một lần. Vài phần che nhỏ đúng vật lý được ghi riêng trong mục "Accepted" của báo cáo kèm lý do.
- `src/components/Doll3D.tsx`: khung nhân vật 3D (kéo để xoay, thanh trượt độ, nút quay về chính diện); không có WebGL thì dùng hình nhân SVG cũ (`Doll.tsx`).
- `public/items/`: ảnh icon đã cắt sát viền (tối đa 256px) do scraper tạo; cần tự host vì WebGL không đọc được ảnh từ CDN wiki (không có CORS).
- `src/styles.css`: toàn bộ giao diện (desktop ngang + mobile dọc).

Stack: Vite + Preact + TypeScript, không backend.
