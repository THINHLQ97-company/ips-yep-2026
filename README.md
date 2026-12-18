# IPS Year End Party 2026

Trang check-in, bình chọn văn nghệ, quay số may mắn (Mở lối đón lộc) và dashboard BTC cho YEP 2026 của IPS.

Chủ đề của đêm tiệc được giữ kín: trước giờ công bố (Dashboard → Giao diện & sự kiện → Công bố chủ đề, giờ Việt Nam) máy chủ không gửi chủ đề ra trang công khai nào và trang chủ chỉ hiện chữ lớn "Year End Party 2026". Đúng giờ, mọi máy đang mở trang tự hiện chủ đề. Chưa hẹn giờ = chủ đề đang ẩn; có nút "Công bố ngay" và "Ẩn lại chủ đề".
Cấu trúc giống repo MDF 2027: Node.js thuần, không framework. Dữ liệu lưu trong **PostgreSQL** khi có `DATABASE_URL`
(dùng khi deploy, ví dụ Vibe Host), hoặc trong file JSON khi chạy thử trên máy. Thư viện duy nhất: `pg`.

| Đường dẫn | Dành cho | Nội dung |
|---|---|---|
| `/` | Nhân sự (quét QR) | Check-in nhận mã số may mắn 001–999, vé 3D, lịch sử truy cập, bình chọn, xem giải thưởng |
| `/#checkin` | Link in trên mã QR check-in | Mở thẳng vào phần check-in |
| `/vote/` | Nhân sự (QR bình chọn) | Trang bình chọn văn nghệ riêng. Các nút dẫn tới trang này chỉ sáng khi BTC mở cổng bình chọn trong dashboard |
| `/screen/` | Màn hình LED (không cần đăng nhập) | Tòa tháp 3D bình chọn realtime + QR bình chọn |
| `/admin/` | BTC (mật khẩu) | Tổng quan, danh sách check-in, check-in hộ, tiết mục, giải thưởng, Mở lối đón lộc (quay số 3D), giao diện, dữ liệu |

## Chạy

Cần Node.js 18 trở lên.

```bash
cp .env.example .env    # điền ADMIN_PASSWORD, PUBLIC_URL, DATABASE_URL
npm install
npm start               # http://localhost:8000 · dashboard /admin/ · màn hình /screen/
```

Hoặc Docker:

```bash
docker build -t ips-yep .
docker run -d -p 8000:3000 -e ADMIN_PASSWORD=... -e PUBLIC_URL=https://yep.ipscorp.vn -v ips-yep-data:/app/data ips-yep
```

## Cấu hình (`.env`)

| Biến | Ý nghĩa |
|---|---|
| `PORT` | Cổng chạy (mặc định 8000; Docker dùng 3000) |
| `PUBLIC_URL` | Link công khai, dùng để tạo mã QR (vd `https://yep.ipscorp.vn`). Có thể đổi trong dashboard. |
| `ADMIN_PASSWORD` | Mật khẩu chung của BTC cho `/admin/`. Bỏ trống = dashboard khoá. Đổi mật khẩu sẽ đăng xuất mọi phiên. |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên ký phiên đăng nhập (bỏ trống thì tự sinh và lưu trong `data/`) |
| `TRUST_PROXY=1` | Bật khi chạy sau Nginx/Cloudflare để giới hạn tần suất theo đúng IP người dùng |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL `postgres://user:pass@host:5432/db` (cũng nhận `POSTGRES_URL` hoặc các biến `PGHOST`, `PGUSER`...). Có biến này thì toàn bộ dữ liệu và ảnh tải lên lưu trong database: bảng `yep_state` (một dòng JSONB) và `yep_uploads`. Bảng tự tạo khi khởi động. |
| `DATABASE_SSL` | Đặt `true` nếu database bắt buộc SSL (hoặc thêm `?sslmode=require` vào URL) |
| `DATA_DIR` | Chỉ dùng khi không có `DATABASE_URL`: thư mục chứa `db.json` + `uploads/` (mặc định `data/`) |

**Quan trọng khi deploy:** luôn gắn PostgreSQL (`DATABASE_URL`). Không có database, dữ liệu nằm trong ổ đĩa container và sẽ mất khi deploy lại.
Lần đầu chạy với PostgreSQL, nếu còn file `data/db.json` cũ thì dữ liệu trong đó được chuyển sang database. App chạy **một instance** (không scale nhiều bản cùng lúc).

## Luồng sự kiện

1. **Check-in**: quét QR tại bàn đăng ký → điền Họ tên (tự viết hoa chữ cái đầu), Số điện thoại, Khối/Phòng ban/Dự án (FIFA là một mục trong danh sách) → nhận mã số ngẫu nhiên 001–999 (không trùng).
   Trình duyệt được ghi nhớ 30 ngày; mở lại trang là thấy vé, mã số, lịch sử các lần truy cập. Đổi máy: "Đã check-in trên máy khác?" → nhập họ tên + số điện thoại hoặc mã số (BTC cũng tra được trong dashboard).
   Mỗi số điện thoại chỉ check-in một lần (SĐT là trường dò trùng; nhập +84/84 cũng được quy về 0…). BTC có thể check-in hộ trong dashboard; trùng họ tên nhưng khác SĐT thì dashboard chỉ cảnh báo.
   Dashboard danh sách check-in có bộ lọc **Khối/Phòng ban/Dự án**, kết hợp với ô tìm kiếm. Dữ liệu cũ không có phòng ban (FIFA, Sakura) vẫn được giữ và hiện theo đơn vị cũ trong bộ lọc. Xuất CSV vẫn gồm toàn bộ danh sách.
2. **Bình chọn**: BTC bật "Cổng bình chọn" trong dashboard. Người đã check-in chọn 1 tiết mục (đổi ý được khi cổng còn mở).
   `/screen/` hiển thị mỗi tiết mục là một tòa nhà 3D, **mỗi 10 phiếu thêm một tầng** (chỉnh ở tab Bình chọn); tòa cao nhất được thắp biểu tượng IPS.
3. **Mở lối đón lộc** (quay số, phím F toàn màn hình):
   - Bấm "Bốc mã vào đường đua" (Space): máy chủ chọn ngẫu nhiên (crypto) **người trúng** và 7 mã khác trong những người đã check-in và chưa có tên trong danh sách trúng giải; màn hình chạy **vòng loại** (bức tường mã số) rồi dừng ở 8 mã vào chung kết. Không ai phải lên sân khấu ở bước này.
   - Bấm lần 2: đếm ngược 3-2-1 và **đường đua** tới biểu tượng IPS. Thời gian đua mặc định 20 giây, chỉnh ngay trên tab.
   - Công bố người trúng: thẻ trúng giải kèm **đồng hồ 1 phút** (có nhạc chờ) để người trúng lên sân khấu; điện thoại của người trúng hiện giải ngay lúc này. Lên kịp: bấm **"Trao giải"**. Quá 1 phút (hoặc bấm "Kết thúc ngay"): bấm **"Vắng mặt, quay lại"**, người đó bị ghi vắng, rời vòng quay, và giải được **quay lại ngay**.
   - Tab **Danh sách quay số**: ai còn trong vòng quay, ai đã ra khỏi vòng quay (đã trúng thưởng / trúng nhưng không lên sân khấu sau 1 phút), có ô tìm kiếm.
   - Có âm thanh (tổng hợp bằng Web Audio, không dùng file nhạc) và nút bật/tắt ở góc sân khấu.
   - Tab **Người trúng giải** liệt kê ai trúng giải gì, liên hệ, trạng thái; người đã có tên (kể cả vắng mặt) bị loại khỏi mọi lượt sau.
4. **Sau sự kiện**: Dữ liệu → Xuất Excel (CSV) gồm mã, thông tin, giờ check-in, số lần mở trang, tiết mục đã bình chọn, giải thưởng.

## Chỉnh nội dung

- **Tiết mục, giải thưởng, ảnh giải, thông tin sự kiện, ảnh nền**: chỉnh trực tiếp trong dashboard, không cần deploy lại.
- Ảnh nền mặc định trong `images/`: `bg-desktop.webp` (16:9), `bg-mobile.webp` (9:16), `bg-stage.webp` (LED 16:9), `og.jpg` (ảnh chia sẻ link).
- Danh sách khối/phòng ban/dự án: `DEPTS` trong `server/server.js` và `js/yep-common.js` (sửa cả hai).
- Prompt tạo ảnh bằng ChatGPT: xem `PROMPTS.md`.

## Tập dượt

Dashboard → Dữ liệu → "Tạo 30 khách mẫu" để thử màn hình bình chọn và bốc thăm; "Xoá khách mẫu" trước giờ G.

## Files

- `index.html`, `css/yep.css`, `js/yep.js`, `js/fx.js` – trang người tham dự (giao diện kính mờ theo MDF 2027, hiệu ứng chủ đề)
- `screen/index.html`, `css/stage.css`, `js/stage.js` – sân khấu 3D (tòa tháp bình chọn, bục giải, đường đua)
- `admin/index.html`, `admin/admin.js` – dashboard BTC
- `js/yep-common.js` – hàm dùng chung; `js/qrcode.js` – thư viện QR (MIT)
- `server/server.js` (HTTP + API + SSE realtime), `server/store.js` (lưu PostgreSQL hoặc file JSON)
- `fonts/` – Poppins, Barlow, Unbounded (có bộ chữ tiếng Việt), tự host

### Official IPS YEP key visual

Ảnh thay thế là **nền không chữ, không logo**: desktop và sân khấu 1920×1080 (16:9), điện thoại 1080×1920 (9:16). Giữ ảnh hiện tại đến khi có ảnh mới. HTML dùng font Poppins/Barlow tự host (không khẳng định là font gốc của artwork), tiêu đề cyan với OTHER nhấn mạnh, slogan và thông tin sự kiện trắng; logo gốc giữ nguyên trên chip trắng.

Desktop dành vùng giữa x15–85%, y12–48% cho logo/tiêu đề/thông tin và y50–62% cho CTA. Mobile dành x8–92%, y8–40% cho nội dung, y42–60% cho CTA/số check-in; người chạy ở y70–92%. Sân khấu dành x3–70%, y4–25% cho tiêu đề runtime, x72–97% cho QR và x12–88%, y28–85% cho nội dung trò chơi; ảnh sân khấu không có người chạy. Ribbon chỉ nằm ở rìa ảnh.

Ngày/địa điểm trống hiển thị `26.12.2026` và `METROPOLE, HCMC`; giá trị tùy chỉnh được giữ nguyên. Đây là fallback hiển thị và mặc định cho store mới, không phải migration dữ liệu đã lưu.


### Chuyển giao diện cũ / nhận diện Marketing mới

Dashboard → **Giao diện & sự kiện** → chọn **Giao diện cũ** (tiêu đề trái trên desktop, OTHER nhiều màu, slogan vàng, bố cục mobile cũ) hoặc **Nhận diện Marketing mới** (cyan/trắng, thông tin căn giữa) → **Lưu & áp dụng**. Lựa chọn cùng thông tin sự kiện chỉ được áp dụng sau khi lưu thành công. Chỉ BTC có quyền đổi; đây là cài đặt chung của sự kiện, không phải tùy chọn trình duyệt. Landing, vote và screen nhận qua SSE; bốc thăm nhận khi đang nghỉ, giữ nguyên lượt đua đang chạy. Chữ tùy chỉnh không bị thay đổi; vệt chéo O chỉ hiện trong preset Marketing với chủ đề THE OTHER WAY.

`settings.visualPreset` nhận đúng `legacy|official`, mặc định `official` để giữ giao diện HEAD khi nâng cấp. `appearanceBackgrounds` chứa hai bộ độc lập `{legacy: {bg,bgM,bgStage}, official: {bg,bgM,bgStage}}`; chuỗi rỗng dùng các asset mặc định hiện có. **Chưa có artwork Marketing mới được cung cấp; không có ảnh mới được tạo hoặc thay thế.** Khi nâng cấp dữ liệu chưa có `appearanceBackgrounds`, cả hai bộ được khởi tạo một lần từ ba URL đang lưu (kể cả rỗng). Không thể xác định ảnh từng tải thuộc bộ cũ hay mới, nên giữ lại ở cả hai bộ, không tự đoán hoặc loại bỏ. Khi trường versioned đã tồn tại, normalize chỉ làm sạch cấu trúc/URL không hợp lệ; không lấy lại URL cũ để lấp slot đã reset. Các bộ không chia sẻ object tham chiếu.

Mục **Ảnh nền · Đang áp dụng** luôn sửa bộ đã áp dụng, kể cả khi selector đang có lựa chọn chưa lưu. Upload/reset chỉ đổi đúng slot của bộ đó; upload đang chạy giữ preset đích ban đầu khi đổi giao diện giữa chừng. Thay đổi thông tin chưa lưu được bảo vệ khỏi refresh dữ liệu khi upload hoàn tất. Chuyển qua lại giữ ảnh của mỗi bộ, reset một slot không ảnh hưởng bộ còn lại. API admin hiện có nhận `visualPreset` để chuyển; gửi thêm `backgroundPreset` để nhắm đích upload/reset, không chuyển giao diện đang áp dụng. URL nền chỉ nhận `/uploads/[\w.-]+`; URL ngoài/data không được dùng. API public chỉ trả `visualPreset` và bộ `bg/bgM/bgStage` hiệu lực; admin nhận cả hai bộ. Ba trường nền cũ luôn được đồng bộ theo preset áp dụng để tương thích client cũ. JSON và PostgreSQL JSONB dùng chung normalize/lưu dữ liệu.

Kiểm tra local: `npm test` (node:test, server tích hợp dùng DATA_DIR tạm và vô hiệu hóa cấu hình DB; PostgreSQL dùng mock Pool, không kết nối DB thật). Hồi quy giao diện sân khấu đã được kiểm tra bằng Chromium ở 1600×900 với fixture tách biệt; cách bật browser test ở mục Stage UI bên dưới. Đây không phải xác nhận UAT trên màn hình LED hoặc beta đang triển khai.

### Stage UI: voting labels and human race

Voting labels sit in fixed screen-space cards, with full wrapping names/teams,
floors, votes and explicit leader/tie cues. Six normal entries use one row;
eight entries or long names/teams use two rows. Card and tower numbers match.
Tower height stays bounded even at very high vote counts.

The race uses eight distinct CC0 KayKit humans (Rogue, Barbarian, Knight, Mage,
Ranger, Druid, Engineer, Ninja) with authored Running_A / Idle_A clips, number bibs and upright perspective billboards.
It adds no runtime renderer/CDN/dependency. Eight small Canvas2D billboards draw
only the current authored frame; decoded sheets are reused from idle/qualification.
Their feet project onto the perspective road while their bodies remain upright.
The 3D road uses visibility during qualification (opacity would flatten upright
children). Trails are capped at 600 world pixels; grid/markers use transforms,
and camera smoothing uses elapsed time rather than frame count. Camera travel
is capped by the trailing runner so nobody is pushed below the near edge; speed
profiles blend continuously instead of jumping at segment boundaries. The prize
podium holds its current pose during the race; its idle motion resumes afterward.
The existing qualifying, countdown,
award and server-selected winner flow stays in place; finished runners stop and
reduced-motion uses the idle frame. Source/license and offline regeneration:
[images/runners/KAYKIT-SOURCE.md](images/runners/KAYKIT-SOURCE.md).
Current KayKit evidence: [eight distinct characters](docs/verification/kaykit8-contact.webp)
and [the actual running screen](docs/verification/kaykit8-race.webp).

Verification: `npm test` and `node --check js/stage.js`. For the Chromium layout
and animation regressions, use an installed Playwright module:

```sh
YEP_PLAYWRIGHT_MODULE=/path/to/node_modules/playwright npm test
# Optional screenshot output directory (must already exist):
YEP_PLAYWRIGHT_MODULE=/path/to/node_modules/playwright YEP_STAGE_SCREENSHOTS=/tmp npm test
```

The browser regression serves static frontend fixtures on loopback, checks
0/1/6/8 entries, supplied Vietnamese names, 80-character names/teams, zero/tied/
varying/high votes, safe card bounds, escaped updates, eight bibs, unclipped
sprite frames, rendered head-to-feet geometry through the full qualification →
countdown → running transition, prompt movement, abort, reduced motion and the
supplied winner. It closes
its browser and server; no separate app/backend stack is started. Without the
Playwright variable, that browser test is explicitly skipped.

Local fixture evidence: [readable voting screen](docs/verification/vote-readable.webp),
[eight human runners at the start](docs/verification/race-human-idle.webp), and
[running animation](docs/verification/race-human-running.webp). These are browser
captures of the actual screen/admin pages with intercepted fixture APIs, not a
production/beta deployment. Follow-up startup correction: [upright through countdown](docs/verification/race-startup-fixed.webp)
and [running after the camera/renderer fix](docs/verification/race-running-fixed.webp).
The actual dashboard was exercised with fresh browser contexts in normal and
reduced-motion modes, including `called` → `won` and the 60-second call-up card.
Headless frame timings vary in this shared workspace; controlled comparisons did
not demonstrate a consistent frame-rate gain, so 60 FPS on event hardware remains
unverified.

Bình chọn hỗ trợ tối đa 50 tiết mục. Các tòa nhà nằm sát nhau trên một hàng,
tên tiết mục/đội nằm ngay dưới đúng tòa, không dùng khung thẻ lớn. Mỗi trang tối đa
8 tiết mục (4 khi tên/đội rất dài), tự chuyển sau 15 giây; các nút trước/sau và
tạm dừng dùng được bằng bàn phím. Chế độ giảm chuyển động mặc định tạm dừng.
Thang hiển thị chuẩn dành 400 px cho 15 tầng (290 px khi cần chỗ cho tên rất dài),
giữ nguyên giữa các trang và chỉ thu nhỏ nếu số tầng vượt mức này; đây không phải
giới hạn phiếu bầu. Chân tòa và nhãn dùng vùng phía dưới màn hình. Chiều cao và
dấu dẫn đầu được tính trên toàn danh sách, giữ nguyên trang khi phiếu cập nhật.
Ảnh review: [7 đội, tầng cao hơn](docs/verification/vote-seven-tall.webp), dùng
250 phiếu giả lập để minh họa, không phải kết quả thật.

### Chuẩn bị đường đua và phục hồi khi trình diễn lỗi

- Tám nhân vật KayKit khác nhau được render sẵn thành WebP, tổng **1.679.386 byte**
  (khoảng 1,68 MB; bản Quaternius cũ 773.450 byte). Không tải GLB, Three.js hay
  thư viện/CDN ở runtime. Atlas được tải song song và dùng cache ảnh hiện có.
- Thanh tiến độ ngay dưới sân khấu tính cả tải/giải mã ảnh, chuẩn bị đủ **296
  khung hình** và vẽ khởi động. Chỉ đạt 100% khi hoàn tất; nút bốc, Space và API
  của renderer đều chặn chạy trước trạng thái sẵn sàng. Công việc chuẩn bị nhường
  luồng giữa các nhóm khung hình để dashboard vẫn phản hồi.
- Tải lỗi/quá hạn có nút **Tải lại nhân vật**, không tự bốc sau khi tải xong.
  Có timeout cho tài nguyên/chuẩn bị và watchdog cho vòng loại/đường đua; lỗi
  callback canvas/âm thanh sẽ reject Promise và dọn trạng thái bận.
- Người trúng đã được máy chủ lưu trước animation. Nếu trình diễn gián đoạn,
  **Công bố kết quả đã bốc** dùng lại đúng người đó, không POST bốc lần nữa,
  không tự đánh dấu vắng mặt. Thẻ công bố vẫn có thời hạn 60 giây và BTC phải
  xác nhận Trao giải/Vắng mặt.
- API bốc/công bố/trao giải có thời hạn chờ 20 giây. Mỗi lượt có khóa ngẫu nhiên
  `requestId`, lưu kèm kết quả trên máy chủ và giữ trong sessionStorage của tab.
  Nếu mất phản hồi hoặc reload cùng tab, **Lấy lại kết quả lượt bốc** gửi lại
  đúng khóa để lấy người đã lưu (không chạy lại animation, không chọn người khác).
  Khóa được kiểm tra trước điều kiện còn giải/còn người. Quyết định trao/vắng
  đã bấm cũng được giữ để chỉ thử lại đúng quyết định khi API lỗi. Không tự
  retry thao tác ghi; BTC bấm phục hồi. Sau khi xác nhận thành công mới xóa khóa.
  Cần triển khai frontend và server cùng phiên bản để có bảo vệ này.
- Rời tab sẽ hủy chuẩn bị và giải phóng các frame đã tạo. Không giữ dev server
  hay stack kiểm thử nền sau khi kiểm chứng.

Kiểm thử thực với renderer: `test/race-readiness.test.js` bao gồm cold load,
503 rồi retry, lỗi vẽ khung hình đầu, công bố cùng mã thắng, watchdog mất RAF
và abort; `test/draw-loading.test.js` kiểm tra điều kiện bốc/nhấn trùng/callback cũ.
`test/draw-idempotency.test.js` kiểm tra retry đồng thời/mất response/persistence
qua restart; `test/draw-network-recovery.test.js` kiểm tra API timeout và reload.
Chạy đầy đủ browser tests bằng:

```sh
YEP_PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node --test --test-concurrency=1
```
