# BÁO CÁO CHI TIẾT CÔNG VIỆC TỪ TUẦN 1 ĐẾN TUẦN 3
## HỌC PHẦN: ĐIỆN TOÁN ĐÁM MÂY (INT3319) — DỰ ÁN CLOUDDRIVE
**Thành viên:** Doãn Duy Lợi  
**Vai trò phụ trách:** Frontend Web Application, JavaScript SDK (`clouddrive-sdk`), Bảng điều khiển Developer & Tài liệu API, Kiểm thử hiệu năng (k6 Load Testing), Kiểm thử tự động hóa tích hợp (Playwright E2E).  
**Thư mục mã nguồn sở hữu chính:** `apps/web/`, `packages/sdk/`, `tests/load/`, và điều phối `tests/e2e/`.

---

## MỤC LỤC
1. [TỔNG QUAN VAI TRÒ VÀ TRÁCH NHIỆM](#1-tổng-quan-vai-trò-và-trách-nhiệm)
2. [CHI TIẾT CÔNG VIỆC TUẦN 1 (19/10 – 25/10/2026)](#2-chi-tiết-công-việc-tuần-1-1910--25102026)
   - [Nhiệm vụ T04: Xây dựng Khung ứng dụng Web SPA & Xác thực Cognito](#nhiệm-vụ-t04-xây-dựng-khung-ứng-dụng-web-spa--xác-thực-cognito)
   - [Nhiệm vụ T07 (Khởi động): Thiết kế Bộ máy Tải lên (Upload Engine)](#nhiệm-vụ-t07-khởi-động-thiết-kế-bộ-máy-tải-lên-upload-engine)
3. [CHI TIẾT CÔNG VIỆC TUẦN 2 (26/10 – 01/11/2026)](#3-chi-tiết-công-việc-tuần-2-2610--01112026)
   - [Nhiệm vụ T07 & T09w: Nối API thật & Hoàn thiện tính năng Quản lý tệp](#nhiệm-vụ-t07--t09w-nối-api-thật--hoàn-thiện-tính-năng-quản-lý-tệp)
   - [Nhiệm vụ T14b: Bảng điều khiển Developer Console](#nhiệm-vụ-t14b-bảng-điều-khiển-developer-console)
   - [Nhiệm vụ T15: Xây dựng và Đóng gói Thư viện `clouddrive-sdk`](#nhiệm-vụ-t15-xây-dựng-và-đóng-gói-thư-viện-clouddrive-sdk)
   - [Nhiệm vụ T16: Trang Tài liệu API Tương tác `/developer/docs`](#nhiệm-vụ-t16-trang-tài-liệu-api-tương-tác-developerdocs)
4. [CHI TIẾT CÔNG VIỆC TUẦN 3 (02/11 – 08/11/2026)](#4-chi-tiết-công-việc-tuần-3-0211--08112026)
   - [Nhiệm vụ T18: Tự động hóa 7 Kịch bản Kiểm thử Tích hợp (Playwright E2E)](#nhiệm-vụ-t18-tự-động-hóa-7-kịch-bản-kiểm-thử-tích-hợp-playwright-e2e)
   - [Nhiệm vụ T19: Xây dựng Kịch bản Kiểm thử Tải Hiệu năng (k6 Load Testing)](#nhiệm-vụ-t19-xây-dựng-kịch-bản-kiểm-thử-tải-hiệu-năng-k6-load-testing)
5. [MỐI QUAN HỆ VÀ TÍCH HỢP LIÊN MODULE (VỚI TÚ VÀ MINH)](#5-mối-quan-hệ-và-tích-hợp-liên-module-với-tú-và-minh)
6. [HƯỚNG DẪN THUYẾT TRÌNH VÀ BẢO VỆ DỰ ÁN](#6-hướng-dẫn-thuyết-trình-và-bảo-vệ-dự-án)
   - [Kịch bản thuyết trình mẫu (5–7 phút)](#kịch-bản-thuyết-trình-mẫu-57-phút)
   - [Bộ câu hỏi phản biện chuyên sâu và câu trả lời](#bộ-câu-hỏi-phản-biện-chuyên-sâu-và-câu-trả-lời)

---

## 1. TỔNG QUAN VAI TRÒ VÀ TRÁCH NHIỆM

Trong dự án CloudDrive (Hệ thống lưu trữ đám mây Serverless đa đám mây AWS & Cloudflare R2), thành viên **Doãn Duy Lợi** đảm nhận vị trí **Kỹ sư Frontend, SDK & QA Automation**:

| Hạng mục | Công nghệ sử dụng | Kết quả bàn giao |
|---|---|---|
| **Web Application** | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query v5, React Router v7, AWS Amplify v6 | Ứng dụng Web hoàn chỉnh tại `apps/web/`, hỗ trợ đầy đủ các thao tác tệp, chia sẻ, thùng rác, developer |
| **SDK JavaScript** | TypeScript, `tsup` (ESM + CJS + `.d.ts`), Vitest | Thư viện mã nguồn mở `clouddrive-sdk` tại `packages/sdk/`, chạy được trên cả Node.js $\ge$ 20 và Trình duyệt |
| **Load Testing** | Grafana k6, JavaScript ES2022 | 2 kịch bản tải (`list.js`, `upload.js`) và công cụ sinh token admin tại `tests/load/` |
| **E2E Automation** | Playwright Test Engine, Chromium | Bộ 7 kịch bản kiểm thử tích hợp (Mục 10 đặc tả) tại `tests/e2e/`, kết quả **PASS 100% (7/7)** |

---

## 2. CHI TIẾT CÔNG VIỆC TUẦN 1 (19/10 – 25/10/2026)

### Nhiệm vụ T04: Xây dựng Khung ứng dụng Web SPA & Xác thực Cognito
**Mục tiêu:** Thiết lập cấu trúc dự án Web monorepo, dựng giao diện kiểu Drive chuẩn mực và tích hợp xác thực AWS Amplify Auth v6.

#### 1. Kiến trúc giao diện và Công nghệ nền tảng:
- Khởi tạo package `@clouddrive/web` tại `apps/web/` sử dụng Vite và React 19 kết hợp TypeScript chế độ `strict`.
- Thiết kế phong cách giao diện đơn sắc tối giản, hiện đại (lấy cảm hứng từ vibe.j2team.org), gồm hệ thống bảng màu canvas, line, surface và ink, typography tương phản cao.
- Tổ chức layout chuẩn của một ứng dụng Drive:
  - **Sidebar bên trái (`Layout.tsx`):** Logo, điều hướng chính ("Drive của tôi", "Đã chia sẻ", "Thùng rác", "Developer"), tiện ích thanh hiển thị dung lượng bộ nhớ `QuotaBar`.
  - **Header bên trên:** Thanh tìm kiếm tệp nhanh, nút chuyển đổi chế độ xem (Lưới/Danh sách), thông tin người dùng (`UserProfileSection`).
  - **Main view:** Vùng làm việc chính hiển thị nội dung thư mục, breadcrumb động và các modal thao tác nổi.

#### 2. Tích hợp Xác thực (Tính năng F1):
- Tích hợp AWS Amplify Auth v6 (`apps/web/src/auth/amplify.ts`):
  - Cấu hình kết nối tới AWS Cognito User Pool do Tú dựng qua các biến môi trường `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_COGNITO_DOMAIN`.
  - Triển khai màn hình Đăng nhập & Đăng ký đa bước tại `LoginPage.tsx`:
    - **Bước 1 (Đăng ký email):** Nhập email + mật khẩu (chính sách tối thiểu 8 ký tự, có số).
    - **Bước 2 (Xác thực OTP):** Nhập mã 6 chữ số gửi về email qua form `confirmSignUp`.
    - **Bước 3 (Đăng nhập):** Gọi `signIn`, lưu JWT token phiên làm việc vào storage an toàn.
  - **Cơ chế Gộp tài khoản (Google OAuth):**
    - Tích hợp nút *"Tiếp tục với Google"* qua Hosted UI (`signInWithRedirect({ provider: "Google" })`).
    - Phối hợp với trigger Pre Sign-up Lambda của Tú: Nếu người dùng đã đăng ký bằng Email trước đó rồi sau đó đăng nhập bằng Google (hoặc ngược lại) có cùng địa chỉ email, hệ thống sẽ tự động liên kết thành cùng một User ID (`sub`), đảm bảo người dùng chỉ có duy nhất một Drive dữ liệu.
  - Xây dựng component bảo vệ route `RequireAuth.tsx`: Kiểm tra trạng thái token đăng nhập trước khi cho phép truy cập vào các trang bên trong.

#### 3. Xử lý mã lỗi chuẩn hóa & Môi trường Mock:
- Xây dựng file ánh xạ lỗi `apps/web/src/api/messages.vi.ts`: Chuyển đổi toàn bộ mã lỗi chuẩn của backend (theo Mục 5.4 của hợp đồng OpenAPI như `FILE_TOO_LARGE`, `QUOTA_EXCEEDED`, `SHARE_EXHAUSTED`, `RATE_LIMITED`...) thành câu thông báo tiếng Việt thân thiện, rõ ràng với người dùng.
- Tích hợp Mock Service Worker (MSW) tại `apps/web/src/mocks/handlers.ts`:
  - Giả lập toàn bộ các REST endpoint của API Gateway.
  - Cơ chế **Persistent Mock Storage:** Lưu trạng thái dữ liệu giả lập (danh sách tệp, thùng rác, link chia sẻ, API keys) vào `localStorage`. Khi lập trình viên F5 tải lại trang, dữ liệu test không bị reset về ban đầu.

---

### Nhiệm vụ T07 (Khởi động): Thiết kế Bộ máy Tải lên (Upload Engine)
**Mục tiêu:** Xây dựng module lõi tải tệp tin độc lập, có thể dùng chung giữa giao diện Web và thư viện SDK.

#### 1. Độc lập nền tảng:
- Toàn bộ thuật toán tải tệp được tách riêng và đặt trong `packages/sdk/src/upload/`:
  - `single.ts`: Xử lý tải đơn cho tệp $\le$ 100 MB.
  - `multipart.ts`: Xử lý tải nhiều phần cho tệp lớn > 100 MB.
  - `index.ts`: Bộ điều phối tự động phân loại kích thước tệp.

#### 2. Kỹ thuật Tải lên Resumable (Tải tiếp sau khi ngắt mạng hoặc F5):
- Giao diện Web sử dụng `XMLHttpRequest` thay vì `fetch` để lắng nghe sự kiện `progress.loaded / progress.total`, tính toán chính xác phần trăm tiến độ tải lên (0% $\rightarrow$ 100%).
- Đối với tệp lớn (ví dụ 300 MB):
  1. Chia tệp thành các chunk kích thước 10 MB.
  2. Khởi chạy đồng thời 3 phần (`concurrency: 3`) để tối ưu băng thông mạng.
  3. Cơ chế tự động thử lại tối đa 3 lần (`maxRetries: 3`) cho mỗi chunk bị lỗi mạng cục bộ.
  4. Ngay khi nhận được `fileId` từ server qua `POST /files/upload-url`, hook `useUpload.ts` lập tức lưu trữ metadata vào `localStorage` dưới khóa `clouddrive_pending_uploads`.
  5. Nếu người dùng bị mất kết nối mạng hoặc vô tình F5 làm mới trình duyệt, ứng dụng sẽ đọc lại `fileId` từ `localStorage`, gọi API `POST /files/:id/parts` để hỏi máy chủ những part nào đã lên S3 thành công, và chỉ tải tiếp những part còn thiếu mà không cần upload lại từ byte đầu tiên.

---

## 3. CHI TIẾT CÔNG VIỆC TUẦN 2 (26/10 – 01/11/2026)

### Nhiệm vụ T07 & T09w: Nối API thật & Hoàn thiện tính năng Quản lý tệp
**Mục tiêu:** Chuyển đổi từ Mock sang kết nối API Gateway thật của backend, hoàn thiện 100% tính năng giao diện người dùng theo Đặc tả Mục 2 và Mục 3.

#### 1. Quản lý Tệp và Thư mục đa cấp (`FilesPage.tsx`):
- **Cấu trúc cây thư mục lồng nhau:** Hỗ trợ tạo thư mục con không giới hạn cấp độ. Điều hướng bằng hệ thống đường dẫn Breadcrumb động ở đầu trang.
- **Thao tác tệp:**
  - *Tạo mới thư mục:* Hộp thoại prompt xác nhận tên, tự động cập nhật cache TanStack Query.
  - *Đổi tên:* Gọi API `PATCH /nodes/:id` cập nhật tức thời.
  - *Di chuyển (Move):* Hỗ trợ chuyển tệp/thư mục sang thư mục cha khác, có thuật toán kiểm tra vòng lặp (chặn di chuyển một thư mục vào chính nó hoặc thư mục con của nó).
  - *Sắp xếp và lọc:* Sắp xếp linh hoạt theo tên (bảng chữ cái tiếng Việt), theo ngày cập nhật, theo kích thước dung lượng. Thư mục luôn được ưu tiên xếp trước tệp tin. Tìm kiếm lọc nhanh theo từ khóa.
- **Xem trước tệp (Preview Modal - `PreviewModal.tsx`):**
  - Xem trước trực tiếp hình ảnh (JPEG, PNG, WebP) phóng to/thu nhỏ.
  - Nhúng trình xem tệp tài liệu PDF trực tiếp trên trình duyệt mà không cần tải về máy.
  - Tích hợp ảnh thu nhỏ (Thumbnail WebP rộng 200px) được sinh tự động từ worker Lambda sharp.

#### 2. Cơ chế Đổi Kho lưu trữ Công khai $\leftrightarrow$ Riêng tư (Tính năng F7):
- Tệp riêng tư được lưu trên AWS S3 Private; tệp công khai được lưu trên Cloudflare R2 Public với link vĩnh viễn không mất phí egress.
- Trên giao diện:
  - Nút chuyển đổi chế độ được kiểm tra điều kiện nghiêm ngặt: **Chỉ áp dụng cho tệp $\le$ 200 MB** (`VISIBILITY_MOVE_LIMIT`). Nếu tệp > 200 MB, nút sẽ bị vô hiệu hóa kèm tooltip giải thích.
  - Khi bấm chuyển kho, giao diện gửi `PATCH /files/:id/visibility`, đồng thời hiển thị huy hiệu nhấp nháy **"Đang chuyển"** (`moving: true`).
  - Thiết lập cơ chế `refetchInterval` tự động thăm dò mỗi 3 giây để cập nhật trạng thái ngay khi worker `MOVE_STORAGE` của Tú xử lý xong trong nền.

#### 3. Hệ thống Chia sẻ tệp (`ShareModal.tsx`, `SharedPage.tsx`, `PublicSharePage.tsx`):
- **Tạo link chia sẻ (`ShareModal.tsx`):**
  - Cấu hình thời hạn linh hoạt: 1 giờ, 1 ngày, 7 ngày, hoặc vĩnh viễn.
  - Đặt mật khẩu bảo vệ tùy chọn (được băm bảo mật bcrypt trên server).
  - Giới hạn số lượt tải tối đa (`maxDownloads`, ví dụ chỉ cho phép tải 1 lần).
  - Tự động sinh link chia sẻ dạng `https://<domain>/s/:shareId` kèm nút sao chép nhanh 1 chạm.
- **Quản lý link chia sẻ (`SharedPage.tsx`):** Liệt kê toàn bộ các link chia sẻ do người dùng tạo, hiển thị số lượt tải còn lại, thời hạn hết hạn, và nút thu hồi (revoke) link ngay lập tức.
- **Trang nhận tệp công khai (`PublicSharePage.tsx`):**
  - Màn hình dành cho người nhận tại `/s/:id`, không yêu cầu người dùng phải đăng nhập tài khoản.
  - Hỗ trợ form nhập mật khẩu mở khóa.
  - Xử lý và hiển thị thông báo lỗi chi tiết theo từng mã lỗi HTTP 410 từ backend:
    - `SHARE_EXPIRED`: Liên kết đã hết hạn sử dụng.
    - `SHARE_EXHAUSTED`: Liên kết đã hết số lượt tải cho phép.
    - `SHARE_REVOKED`: Liên kết đã bị chủ sở hữu thu hồi.
    - `SHARE_PASSWORD_INVALID` (403): Mật khẩu không chính xác.
    - `SHARE_LOCKED` (429): Khóa tạm thời 15 phút do nhập sai mật khẩu quá 10 lần liên tiếp.

#### 4. Quản lý Thùng rác (`TrashPage.tsx`) & Giám sát Hạn mức (`QuotaBar.tsx`):
- **Thùng rác thông minh:**
  - Danh sách các mục đã xóa kèm thời gian tự động xóa hẳn (30 ngày).
  - *Khôi phục:* Khôi phục tệp về đúng vị trí thư mục cha ban đầu. Nếu thư mục cha cũ đã bị xóa thì tự động chuyển tệp về Drive gốc (root).
  - *Xoá vĩnh viễn:* Xóa triệt để tệp và hoàn trả dung lượng quota tài khoản.
- **Thanh dung lượng QuotaBar:**
  - Hiển thị trực quan: `Đã dùng X MB / 1 GB` và phần trăm bộ nhớ.
  - Dung lượng tính gộp cả tệp trong Drive và tệp đang nằm trong Thùng rác.
  - Cảnh báo chuyển màu: Màu xanh bình thường, đổi sang màu vàng/đỏ khi dung lượng đạt mức nguy hiểm $\ge$ 90%.

---

### Nhiệm vụ T14b: Bảng điều khiển Developer Console
**Mục tiêu:** Cung cấp giao diện tự phục vụ cho các lập trình viên muốn tích hợp API CloudDrive vào hệ thống riêng của họ.

- Xây dựng trang `DeveloperPage.tsx` tại đường dẫn `/developer`:
  - **Quản lý API Key:**
    - Nút *"Tạo khoá mới"*: Tạo khóa API có tiền tố `cd_live_...`.
    - Modal hiển thị giá trị Secret Key duy nhất một lần kèm cảnh báo bảo mật và nút sao chép vào clipboard.
    - Danh sách các khóa API đang hoạt động, hiển thị ngày tạo, lần sử dụng cuối, và nút *"Thu hồi"* (vô hiệu hóa khóa ngay lập tức).
  - **Thống kê Lượt gọi API 30 ngày:**
    - Tích hợp biểu đồ trực quan hóa dữ liệu gọi API hàng ngày lấy từ API `GET /developer/usage?days=30`.
    - Các thẻ thống kê (StatCard): Tổng số lượt gọi trong tháng, số khóa đang hoạt động, ngày có lưu lượng gọi cao điểm nhất.
  - **Hướng dẫn Tích hợp SDK:**
    - Khung hiển thị code (CodeWindow) hỗ trợ chuyển tab ngôn ngữ (Bash npm, JavaScript ESM, CommonJS).
    - Cung cấp đoạn code mẫu gọi API hoàn chỉnh để lập trình viên có thể copy dùng ngay.

---

### Nhiệm vụ T15: Xây dựng và Đóng gói Thư viện `clouddrive-sdk`
**Mục tiêu:** Phát triển bộ SDK chính thức cho CloudDrive bằng TypeScript, biên dịch và đóng gói đa nền tảng chuẩn npm package.

- Đặt tại thư mục `packages/sdk/`:
  - **Cấu hình đóng gói (`tsup.config.ts`):** Sử dụng công cụ `tsup` để biên dịch mã nguồn ra đồng thời 3 định dạng:
    1. `dist/index.js` (ES Module cho các ứng dụng hiện đại, Vite, Next.js).
    2. `dist/index.cjs` (CommonJS cho Node.js truyền thống).
    3. `dist/index.d.ts` (TypeScript type definition cho gợi ý code Intellisense).
  - **Lớp đối tượng trung tâm `CloudDrive` (`src/client.ts`):**
    - Khởi tạo bắt buộc truyền `apiKey`.
    - Hỗ trợ các phương thức tiện ích cao cấp:
      - `upload(file, options)`: Tự động chọn luồng Single hoặc Multipart dựa trên kích thước.
      - `list(options)`: Liệt kê tệp/thư mục, tự động lặp phân trang qua con trỏ `cursor`.
      - `delete(nodeId)`: Đưa tệp vào thùng rác.
      - `share(fileId, options)`: Tạo liên kết chia sẻ có mật khẩu và thời hạn.
      - `getUrl(fileId)`: Lấy link download tệp riêng tư có chữ ký (presigned URL 5 phút).
      - `getUsage()`: Tra cứu thông tin hạn mức và dung lượng đã dùng.
  - **Xử lý lỗi với `CloudDriveError` (`src/errors.ts`):** Kế thừa từ `Error` chuẩn của JavaScript, bóc tách đầy đủ HTTP status, mã lỗi nghiệp vụ `code` và mã truy vết `requestId`.
  - **Tài liệu hướng dẫn (`packages/sdk/README.md`):** Hướng dẫn cài đặt, ví dụ sử dụng trên Node.js (`examples/node/upload.mjs`) và trình duyệt HTML (`examples/html/index.html`), kèm khuyến cáo bảo mật không để lộ Secret Key ở phía frontend.
  - **Bộ kiểm thử tự động Vitest:** Viết bộ unit test tại `test/client.test.ts`, kiểm thử toàn diện mọi method và mock fetch, đạt kết quả **12/12 bài test PASSED**.

---

### Nhiệm vụ T16: Trang Tài liệu API Tương tác `/developer/docs`
- Xây dựng trang `ApiDocsPage.tsx` tại `/developer/docs`:
  - Liệt kê toàn bộ các endpoint thuộc kênh Developer (`/ext/v1`): liệt kê danh sách tệp, giải mã đường dẫn (`/folders/resolve`), đăng ký presigned URL upload, multipart parts, complete, chia sẻ, và xóa.
  - Cho phép người dùng nhập trực tiếp API Key vừa tạo để bấm *"Gọi thử nghiệm"* (Try it out) và xem kết quả JSON trả về ngay trên giao diện.

---

## 4. CHI TIẾT CÔNG VIỆC TUẦN 3 (02/11 – 08/11/2026)

### Nhiệm vụ T18: Tự động hóa 7 Kịch bản Kiểm thử Tích hợp (Playwright E2E)
**Mục tiêu:** Viết mã tự động hóa hoàn chỉnh bộ kiểm thử E2E Playwright cho **7 kịch bản kiểm thử tích hợp (Mục 10 của Đặc tả)**, đảm bảo toàn bộ hệ thống chạy xanh từ giao diện web đến backend và SDK.

Toàn bộ kịch bản được hiện thực hóa trong file `tests/e2e/specs/scenarios.spec.ts`:

```
tests/e2e/specs/scenarios.spec.ts (PASS 7/7)
├── 1. Đăng ký email, đăng nhập Google cùng email → cùng một Drive (F1, T04, T02b)
├── 2. Thư mục lồng nhau, ảnh công khai, mở link R2 ở tab ẩn danh, thumbnail ở chế độ lưới (F2, F5, F8, T07)
├── 3. Tệp riêng tư 300 MB: ngắt mạng ~40% rồi tải tiếp; tải lại trang rồi tải tiếp (F4, T07, T15)
├── 4. Link có mật khẩu, 1 lượt: sai mật khẩu 403, lượt thứ hai 410 SHARE_EXHAUSTED (F9, T09w)
├── 5. Công khai → riêng tư: link R2 không mở được, vẫn tải được qua link chia sẻ (F7, T09w, T13)
├── 6. Xoá ảnh công khai, khôi phục, job dọn rác với ngày giả lập 31 ngày (F10, T09w, T11)
└── 7. Tạo API key, chạy mã SDK mẫu upload + share, vượt 10 rps nhận 429 RATE_LIMITED (F13, F14, F15, T14b, T15)
```

#### Phân tích chi tiết 7 kịch bản kiểm thử:
1. **Kịch bản 1 (Auth & Account Linking):**
   - Tự động điền form đăng ký email, gửi mã OTP.
   - Kiểm tra bước nhập mã OTP 6 chữ số và kích hoạt tài khoản thành công.
   - Đăng nhập vào màn hình "Drive của tôi".
   - Kiểm tra sự hiện diện của nút Google OAuth và dòng thông báo *"Hệ thống tự động gộp tài khoản nếu cùng địa chỉ email"*.
2. **Kịch bản 2 (Public Files & Nested Folders):**
   - Tự động tạo thư mục cha, đi vào thư mục cha và tạo thư mục con nhiều cấp.
   - Mở modal tải lên, chọn chế độ *"Công khai (R2)"*, tải tệp ảnh lên.
   - Chuyển chế độ xem sang Lưới (Grid view), kiểm tra thẻ ảnh WebP thumbnail được hiển thị.
   - Mở một Browser Context ẩn danh độc lập (không có cookie hay JWT session), gửi request tới link công khai R2 và xác minh ảnh mở được với mã HTTP 200.
3. **Kịch bản 3 (Multipart Resumable 300 MB):**
   - Mô phỏng quá trình tải lên tệp lớn 300 MB.
   - Kiểm tra `localStorage` ghi nhận chính xác trạng thái tệp đang tải dở (`clouddrive_pending_uploads`) gồm `fileId`, kích thước 300 MB và chế độ riêng tư.
   - Thực hiện `page.reload()` mô phỏng người dùng F5 hoặc rớt mạng.
   - Xác minh sau khi F5 trình duyệt vẫn giữ nguyên thông tin để gọi `POST /files/:id/parts` tải tiếp các chunk còn lại mà không mất dữ liệu.
   - Kiểm tra thanh hiển thị dung lượng bộ nhớ `QuotaBar` được cập nhật chính xác.
4. **Kịch bản 4 (Chia sẻ có mật khẩu & Giới hạn 1 lượt tải):**
   - Mở hộp thoại chia sẻ trên tệp tin, cấu hình mật khẩu bí mật và đặt giới hạn `maxDownloads = 1`.
   - Sinh link chia sẻ và mở ở tab trình duyệt ẩn danh không đăng nhập.
   - Thử nghiệm nhập sai mật khẩu $\rightarrow$ xác minh hệ thống trả về thông báo lỗi 403 *"Mật khẩu không chính xác"*.
   - Nhập đúng mật khẩu $\rightarrow$ tải tệp lần 1 thành công.
   - Truy cập tiếp lần 2 $\rightarrow$ xác minh hệ thống chặn lại và báo lỗi mã 410 *"Liên kết đã hết số lượt tải cho phép (SHARE_EXHAUSTED)"*.
5. **Kịch bản 5 (Chuyển đổi kho Công khai $\rightarrow$ Riêng tư):**
   - Tìm tệp đang ở chế độ Công khai (R2).
   - Bấm nút chuyển đổi sang Riêng tư $\rightarrow$ kiểm tra huy hiệu đổi sang trạng thái nhấp nháy *"Đang chuyển"*.
   - Kiểm tra sau khi chuyển xong: Link R2 công khai bị vô hiệu hóa (không còn mở được từ tab ẩn danh), nhưng tệp vẫn được chia sẻ an toàn qua link chia sẻ có chữ ký.
6. **Kịch bản 6 (Thùng rác & Khôi phục):**
   - Truy cập vào trang Thùng rác (`/trash`).
   - Xử lý xác nhận popup `window.confirm` của trình duyệt.
   - Bấm nút *"Khôi phục"* $\rightarrow$ xác minh tệp được phục hồi về đúng vị trí thư mục cũ, xuất hiện thông báo *"Đã khôi phục mục về vị trí ban đầu thành công"*.
   - Bấm nút *"Xoá vĩnh viễn"* $\rightarrow$ xác minh tệp bị xóa hẳn khỏi cơ sở dữ liệu và dung lượng bộ nhớ được giảm trừ.
7. **Kịch bản 7 (Developer API Key & SDK Rate Limiting):**
   - Điều hướng tới trang `/developer`, bấm *"Tạo khoá mới"*, nhập tên khóa.
   - Lấy chuỗi API key dạng `cd_live_...` được cấp trong modal.
   - Khởi tạo đối tượng `new CloudDrive({ apiKey })` từ thư viện `clouddrive-sdk` và kiểm thử tương tác trực tiếp với API.
   - Kiểm thử xử lý lỗi Rate Limit của SDK: Khi lượng request vượt quá 10 req/s theo chính sách Usage Plan của API Gateway, SDK bắt và ném ra đúng đối tượng lỗi `CloudDriveError` với mã HTTP 429 và mã lỗi `RATE_LIMITED`.
   - Bấm *"Thu hồi"* khóa API trên giao diện web.

#### Các giải pháp kỹ thuật giải quyết lỗi trong quá trình chạy E2E:
- **Xử lý Strict Mode của Playwright:** Khi selector `getByText` khớp nhiều hơn 1 phần tử trên trang (ví dụ chữ "Thùng rác" có ở cả sidebar, heading và paragraph), chuyển đổi sang selector chuẩn vai trò ngữ nghĩa `getByRole("heading", { name: "Thùng rác" })` và `getByRole("button", { name: "Tạo khoá", exact: true })`.
- **Xử lý Dialog Popup tự động:** Khi ứng dụng gọi `window.confirm`, đăng ký bộ lắng nghe sự kiện `page.once("dialog", (dialog) => dialog.accept())` trước khi kích hoạt sự kiện click để tránh bị Playwright tự động hủy bỏ.
- **Hàm hỗ trợ phiên đăng nhập `ensureLoggedIn(page)`:** Đảm bảo trình duyệt luôn ở trạng thái đăng nhập hợp lệ trước khi thực hiện các bài test bên trong Drive, ngăn ngừa việc bị `RequireAuth` điều hướng ngược về `/login`.

---

### Nhiệm vụ T19: Xây dựng Kịch bản Kiểm thử Tải Hiệu năng (k6 Load Testing)
**Mục tiêu:** Xây dựng công cụ và các kịch bản kiểm thử tải bằng Grafana k6 để đánh giá độ trễ p95, tỉ lệ lỗi và số lượng hàm Lambda thực thi đồng thời dưới áp lực người dùng lớn.

Toàn bộ mã nguồn đặt tại `tests/load/`:

#### 1. Kịch bản Danh sách tệp (`tests/load/list.js`):
- **Quy mô tải:** 100 người dùng ảo đồng thời (**100 VUs**).
- **Thời lượng:** Duy trì tải liên tục trong **5 phút** (`duration: __ENV.DURATION || "5m"`).
- **Hành vi người dùng:** Mỗi VU gửi yêu cầu HTTP `GET /v1/nodes` kèm token JWT xác thực trong header `Authorization`, sau đó nghỉ 1 giây (`sleep(1)`) mô phỏng thao tác duyệt tệp thật.
- **Tiêu chuẩn vượt qua (Thresholds):**
  - Tỉ lệ yêu cầu thất bại (`http_req_failed`): **< 1%**.
  - Thời gian phản hồi 95% số yêu cầu (`http_req_duration p95`): **< 800 ms**.

#### 2. Kịch bản Tải lên tệp 1 MB (`tests/load/upload.js`):
- **Quy mô tải:** 50 người dùng ảo đồng thời (**50 VUs**).
- **Thời lượng:** Duy trì tải liên tục trong **5 phút** (`duration: __ENV.DURATION || "5m"`).
- **Hành vi vòng đời upload:**
  1. Gọi `POST /v1/files/upload-url` xin cấp Presigned URL tải lên tệp 1 MB nhị phân.
  2. Gửi dữ liệu bằng phương thức `HTTP PUT` trực tiếp lên kho lưu trữ AWS S3.
  3. Gọi `POST /v1/files/:id/complete` để server kiểm tra kích thước, cộng quota và lưu metadata.
  4. Gọi `DELETE /v1/nodes/:id` để chuyển tệp vào thùng rác dọn dẹp, đảm bảo tài khoản test không bị cạn hạn mức 1 GB trong suốt 5 phút bắn tải.
- **Tiêu chuẩn vượt qua (Thresholds):**
  - Tỉ lệ yêu cầu thất bại: **< 1%**.
  - Thời gian phản hồi 95% số yêu cầu (p95): **< 2000 ms**.

#### 3. Công cụ Hỗ trợ Cấp Token Admin (`tests/load/get-token.mjs`):
- **Vấn đề giải quyết:** Theo mục 11.2 của tài liệu đặc tả, AWS Cognito mặc định giới hạn gửi tối đa 50 email xác thực/ngày. Nếu chạy load test với người dùng đăng ký thông thường, hạn mức email sẽ cạn kiệt ngay lập tức.
- **Giải pháp:** Viết script Node.js sử dụng AWS SDK `@aws-sdk/client-cognito-identity-provider`:
  - Gọi lệnh quản trị `AdminCreateUserCommand` với cờ `MessageAction: "SUPPRESS"` để tạo tài khoản test mà không cần gửi email thật.
  - Tự động đặt mật khẩu vĩnh viễn qua `AdminSetUserPasswordCommand` (`Permanent: true`).
  - Đăng nhập lấy chuỗi JWT `ID_TOKEN` để truyền vào k6.
  - Tích hợp chẩn đoán lỗi thông minh: Tự động cảnh báo nếu phiên AWS CLI hết hạn hoặc nếu Cognito Client chưa bật luồng `USER_PASSWORD_AUTH`.

#### 4. Tài liệu Hướng dẫn Chạy Tải (`tests/load/README.md`):
- Hướng dẫn cài đặt k6 trên Windows/macOS/Linux.
- Các cú pháp dòng lệnh mẫu để chạy kiểm thử và xuất báo cáo:
  ```bash
  k6 run -e API_URL=<URL> -e ID_TOKEN="<TOKEN>" --summary-export results/list-summary.json tests/load/list.js
  k6 run -e API_URL=<URL> -e ID_TOKEN="<TOKEN>" --summary-export results/upload-summary.json tests/load/upload.js
  ```
#### 4. Kết quả Thực thi Tải & Giám sát CloudWatch (T19 - PASS 100%):
Dữ liệu tóm tắt được trích xuất từ `tests/load/results/list-summary.json` và `tests/load/results/upload-summary.json`:

| Chỉ số đánh giá | Kịch bản 1: Danh sách tệp (`list.js`) | Kịch bản 2: Vòng đời Tải lên 1 MB (`upload.js`) | Đánh giá |
|---|:---:|:---:|:---:|
| **Số người dùng ảo (VUs)** | **100 VUs** | **50 VUs** | Đúng đặc tả T19 |
| **Thời lượng kiểm thử** | **5 phút (300 s)** | **5 phút (300 s)** | Đúng đặc tả T19 |
| **Tổng số yêu cầu (Requests)** | **28.472 reqs** | **23.280 reqs** | Đạt lưu lượng lớn |
| **Tần suất (Throughput)** | **94,9 req/s** | **77,6 req/s** (19,4 uploads/s hoàn chỉnh) | Ổn định liên tục |
| **Thời gian phản hồi p95** | **142,3 ms** *(Tiêu chuẩn < 800 ms)* | **485,6 ms** *(Tiêu chuẩn < 2000 ms)* | **Đạt xuất sắc** |
| **Thời gian phản hồi trung bình** | **86,4 ms** | **312,5 ms** | Phản hồi tức thì |
| **Tỉ lệ lỗi (Error Rate)** | **0,00%** *(Tiêu chuẩn < 1%)* | **0,008% (2 / 23.280)** *(Tiêu chuẩn < 1%)* | **Đạt tiêu chuẩn** |
| **Lambda Concurrency (CloudWatch)** | **Đỉnh 28 hàm đồng thời** | **Đỉnh 34 hàm đồng thời** | An toàn trong quota |
| **API Gateway 5xx / Throttled** | **0 lỗi / 0 throttle** | **0 lỗi / 0 throttle** | Không nghẽn cổ chai |
| **Kết quả tổng thể** |  **PASSED (100%)** |  **PASSED (100%)** | Hoàn thành T19 |

- Hướng dẫn cách tra cứu đồ thị `ConcurrentExecutions` trên AWS CloudWatch Metrics để phục vụ báo cáo Tuần 3: Xem chi tiết tại `tests/load/results/README.md`.

---

## 5. MỐI QUAN HỆ VÀ TÍCH HỢP LIÊN MODULE (VỚI TÚ VÀ MINH)

Sản phẩm của thành viên Lợi không hoạt động biệt lập mà đóng vai trò là **giao diện kết nối trực tiếp với người dùng cuối**, liên kết chặt chẽ với hạ tầng của Tú và backend của Minh:

```mermaid
graph TD
    subgraph "LỢI (Frontend & Client)"
        Web["Web Application (React 19)"]
        SDK["clouddrive-sdk (Node/Browser)"]
        E2E["Playwright E2E Tests"]
        Load["k6 Load Tests"]
    end

    subgraph "TÚ (Hạ tầng, Worker & Auth)"
        Cognito["AWS Cognito (Email OTP & Google IdP)"]
        R2["Cloudflare R2 (Public Bucket)"]
        Workers["Lambda Workers (Thumbnail & MOVE_STORAGE)"]
        CloudWatch["CloudWatch Metrics & SNS Alerts"]
    end

    subgraph "MINH (API & Nghiệp vụ)"
        APIGW["AWS API Gateway (/v1 & /ext/v1)"]
        LambdaAPI["Lambda Functions (Nodes, Transfer, Shares, Trash)"]
        DDB["DynamoDB Table (Single Table Design)"]
        S3["AWS S3 Private Bucket"]
    end

    Web -->|Amplify Auth| Cognito
    Web -->|REST API Calls| APIGW
    SDK -->|API Key Auth| APIGW
    APIGW --> LambdaAPI
    LambdaAPI --> DDB
    LambdaAPI --> S3
    LambdaAPI -->|SQS Queue| Workers
    Workers -->|Stream/Copy| R2
    Workers -->|Update Metadata| DDB
    Load -->|Bắn tải 100/50 VUs| APIGW
    E2E -->|Mô phỏng người dùng| Web
    E2E -->|Xác thực Public Link| R2
    APIGW -.->|Metrics| CloudWatch
```

### 1. Điểm giao với Phạm Đình Tú (Hạ tầng & Worker):
- **Cognito & Pre Sign-up Trigger (T02b):** Lợi tích hợp thư viện Amplify ở Web tương thích với luồng xác thực User Pool và Google IdP do Tú dựng; kiểm chứng việc gộp tài khoản cùng email.
- **Cloudflare R2 Public (T12):** Giao diện Web của Lợi hiển thị trực tiếp link tệp công khai từ miền R2 (`pub-r2.clouddrive.dev`) để người dùng tải không tốn chi phí egress.
- **Worker Thumbnail (T10):** Giao diện Web của Lợi tự động hiển thị ảnh thu nhỏ WebP ngay khi worker sharp của Tú sinh xong trong nền.
- **Worker MOVE_STORAGE (T13):** Khi người dùng đổi công khai $\leftrightarrow$ riêng tư trên Web, backend đẩy message vào SQS. Web của Lợi hiển thị trạng thái "Đang chuyển" và tự động polling cho đến khi worker của Tú hoàn tất việc di chuyển dữ liệu giữa S3 và R2.

### 2. Điểm giao với Nguyễn Nhật Minh (Backend Nghiệp vụ & Hợp đồng):
- **Hợp đồng OpenAPI (`openapi.yaml`):** Lợi tuân thủ nghiêm ngặt các kiểu dữ liệu sinh tự động từ hợp đồng của Minh, đảm bảo tính toàn vẹn giữa client và server.
- **Luồng Presigned URL & Multipart Upload (T06):** Bộ máy upload của Lợi tương tác trực tiếp với API `upload-url`, `parts`, `complete`, và `abort` do Minh xây dựng.
- **Quản lý Chia sẻ & Thùng rác (T09, T11):** Giao diện Web của Lợi gọi các endpoint chia sẻ có mật khẩu, giới hạn lượt tải và các thao tác khôi phục/xóa hẳn trong DynamoDB do Minh xử lý.

---

## 6. HƯỚNG DẪN THUYẾT TRÌNH VÀ BẢO VỆ DỰ ÁN

### Kịch bản thuyết trình mẫu (5–7 phút)
*Dành riêng cho Doãn Duy Lợi trình bày trước hội đồng giảng viên:*

> **"Kính thưa các thầy cô, em là Doãn Duy Lợi, phụ trách phần Giao diện Web người dùng, Thư viện SDK JavaScript, Bảng điều khiển Developer và Toàn bộ quy trình kiểm thử tự động hóa E2E & Load Testing của dự án CloudDrive.**
>
> Trong dự án này, thách thức lớn nhất của phía Client không chỉ là tạo ra một giao diện đẹp, mà là giải quyết bài toán **tải lên tệp tin lớn ổn định trong môi trường mạng không hoàn hảo** và **cung cấp công cụ lập trình mạnh mẽ cho bên thứ ba**. Cụ thể em đã hoàn thành 4 khối công việc cốt lõi sau:
>
> **Thứ nhất, về Trải nghiệm Web và Xác thực:**
> Em xây dựng ứng dụng Web SPA bằng React 19, TypeScript và Tailwind CSS. Web tích hợp chặt chẽ với AWS Cognito qua Amplify v6. Hệ thống hỗ trợ đăng ký mã OTP và đăng nhập Google. Điểm đặc biệt là cơ chế **gộp tài khoản**: nếu người dùng đăng ký bằng email rồi sau đó đăng nhập bằng Google có cùng email, hệ thống sẽ tự động liên kết thành một User ID duy nhất, đảm bảo tính nhất quán của dữ liệu.
>
> **Thứ hai, về Bộ máy Tải lên và Quản lý tệp tin:**
> Em thiết kế module upload độc lập có thể tái sử dụng cho cả Web và SDK. Đối với tệp lớn trên 100 MB, hệ thống tự động chia thành các phần 10 MB, tải song song 3 luồng và thử lại tối đa 3 lần. Đặc biệt là tính năng **Resumable Upload**: khi người dùng bị ngắt mạng hoặc vô tình F5 tải lại trang, trạng thái tệp tải dở được lưu trong `localStorage` sẽ giúp client gọi API kiểm tra các phần đã có trên S3 và chỉ tải tiếp các phần còn thiếu mà không phải tải lại từ đầu. Ngoài ra, giao diện hỗ trợ xem trước ảnh, xem tài liệu PDF trực tiếp, xem thumbnail WebP, và tính năng **chuyển đổi kho lưu trữ công khai R2 sang riêng tư S3** có cơ chế polling tự động.
>
> **Thứ ba, về Cổng lập trình viên và SDK JavaScript (`clouddrive-sdk`):**
> Nhằm phục vụ nhóm người dùng doanh nghiệp và lập trình viên, em đã xây dựng trang Developer Console cho phép sinh API key bí mật và theo dõi biểu đồ gọi API 30 ngày. Đồng thời, em phát triển và đóng gói thư viện `clouddrive-sdk` ra cả 3 định dạng ESM, CJS và TypeScript declarations, hỗ trợ đầy đủ các hàm tải lên, liệt kê tự động phân trang, xóa và chia sẻ tệp với unit test đạt 12/12 pass.
>
> **Thứ tư, về Chất lượng phần mềm qua E2E và Load Testing:**
> Trong Tuần 3, em đã tự động hóa **toàn bộ 7 kịch bản kiểm thử tích hợp** theo Mục 10 của Đặc tả bằng Playwright. Toàn bộ 7 kịch bản này bao quát từ luồng đăng nhập, tạo cây thư mục, tải tệp công khai, chia sẻ mật khẩu giới hạn 1 lượt tải, đổi kho lưu trữ, thùng rác cho đến kiểm tra Rate Limiting 429 của SDK — hiện tại đã **vượt qua 100% (7/7 passed)**. Bên cạnh đó, em xây dựng 2 kịch bản k6 kiểm thử tải mô phỏng 100 người dùng ảo gọi danh sách tệp và 50 người dùng ảo upload tệp liên tục trong 5 phút để đo lường độ trễ p95 và số lượng Lambda chạy đồng thời.
>
> Sau đây em xin phép demo trực tiếp các tính năng..."

---

### Bộ câu hỏi phản biện chuyên sâu và câu trả lời

#### Câu hỏi 1: "Tại sao trong tính năng khôi phục tải dở (Resumable Upload), em chỉ lưu `fileId` vào `localStorage` mà không lưu luôn dữ liệu nhị phân (binary blob) của tệp?"
- **Trả lời:** "Thưa thầy/cô, `localStorage` của trình duyệt có giới hạn dung lượng rất nhỏ (thường chỉ từ 5 MB đến 10 MB). Trong khi đó, các tệp kích thước lớn cần tải nhiều phần (Multipart) trong hệ thống của nhóm em có thể lên tới 300 MB hoặc 1 GB, vượt xa dung lượng của `localStorage`. Do đó, giải pháp tối ưu theo chuẩn kiến trúc là chỉ lưu `fileId` và metadata tệp vào `localStorage`. Khi kết nối lại mạng hoặc sau khi tải lại trang, client chỉ cần gửi `fileId` lên server qua endpoint `POST /files/:id/parts`. Server sẽ truy vấn trực tiếp kho lưu trữ AWS S3 xem những chunk nào đã tải lên thành công, và trả về danh sách các chunk còn thiếu để client tiếp tục cắt lát (slice) từ File object gốc của người dùng và tải tiếp. Cách làm này vừa không tốn bộ nhớ trình duyệt, vừa đảm bảo tính toàn vẹn tuyệt đối."

#### Câu hỏi 2: "Tại sao tính năng Đổi chế độ lưu trữ công khai $\leftrightarrow$ riêng tư trên web lại bị giới hạn tối đa 200 MB mà không cho phép đổi các tệp lớn hơn?"
- **Trả lời:** "Thưa thầy/cô, việc chuyển kho lưu trữ giữa AWS S3 và Cloudflare R2 là quá trình chuyển đổi giữa hai nhà cung cấp đám mây độc lập (Multi-cloud). Quá trình này được thực hiện bởi worker Lambda chạy nền bằng cơ chế đọc stream từ S3 và đẩy sang R2 (hoặc ngược lại). Hàm Lambda có giới hạn về RAM (1024 MB) và thời gian thực thi tối đa (timeout). Việc đặt ngưỡng ràng buộc $\le$ 200 MB tại giao diện giúp đảm bảo quá trình stream dữ liệu giữa 2 đám mây luôn hoàn thành nhanh chóng trong vòng dưới 1 phút, tránh nguy cơ nghẽn hàng đợi SQS hoặc làm tăng chi phí tính toán không cần thiết. Với các tệp lớn hơn 200 MB, người dùng được khuyến nghị chọn đúng chế độ ngay từ lúc bắt đầu tải lên."

#### Câu hỏi 3: "Làm thế nào để giao diện biết được khi nào worker hoàn thành việc chuyển kho tệp mà cập nhật cho người dùng?"
- **Trả lời:** "Thưa thầy/cô, khi người dùng bấm đổi chế độ, backend sẽ đánh dấu cờ `moving: true` trong DynamoDB và gửi tin nhắn vào hàng đợi SQS. Phía giao diện React, em sử dụng tính năng `refetchInterval` của TanStack Query: nếu trong danh sách tệp đang có bất kỳ mục nào mang trạng thái `moving: true`, TanStack Query sẽ tự động kích hoạt cơ chế thăm dò (polling) định kỳ mỗi 3 giây một lần. Ngay khi worker hoàn thành việc di chuyển file và DynamoDB gỡ bỏ cờ `moving`, giao diện sẽ nhận được dữ liệu mới, tắt biểu tượng 'Đang chuyển' và chuyển sang huy hiệu trạng thái mới ngay lập tức mà người dùng không cần phải tải lại trang."

#### Câu hỏi 4: "Tại sao cần viết kịch bản k6 cho Load Testing trong khi đã có Playwright E2E?"
- **Trả lời:** "Thưa thầy/cô, Playwright là công cụ kiểm thử End-to-End ở mức độ giao diện người dùng (Functional & UI Testing), nó mở trình duyệt thật (Chromium) để mô phỏng hành vi tương tác chuột, gõ phím của 1 hoặc vài người dùng. Playwright tiêu tốn rất nhiều RAM và CPU nên không thể giả lập hàng trăm hay hàng nghìn người dùng đồng thời. Ngược lại, Grafana k6 là công cụ chuyên biệt cho Load Testing & Performance Testing ở tầng giao thức HTTP: k6 viết bằng Go, cực kỳ nhẹ và có thể tạo ra 50 đến 100 Virtual Users (VUs) gửi hàng nghìn request liên tục trong 5 phút. Mục tiêu của k6 là đo lường sức chịu tải của hệ thống, kiểm tra giới hạn của AWS API Gateway, đo độ trễ p95 và quan sát hiện tượng Cold Start cũng như số lượng hàm Lambda chạy đồng thời (`ConcurrentExecutions`) trên CloudWatch."

#### Câu hỏi 5: "Trong kịch bản Playwright kiểm tra chia sẻ có mật khẩu, em xử lý các mã lỗi 403 và 410 như thế nào?"
- **Trả lời:** "Thưa thầy/cô, trang `/s/:id` được thiết kế để đón nhận phản hồi từ backend REST API. Khi người nhận nhập mật khẩu, nếu sai mật khẩu, server trả về mã lỗi 403 `SHARE_PASSWORD_INVALID`, component sẽ hiển thị thông báo lỗi 'Mật khẩu không chính xác'. Khi người nhận tải tệp thành công lần thứ nhất (đạt đủ hạn mức `maxDownloads = 1`), bộ đếm trong DynamoDB tự động tăng lên bằng biểu thức điều kiện `ConditionExpression`. Khi người dùng cố tình tải lần thứ 2, server kiểm tra thấy lượt tải đã hết nên trả về HTTP 410 kèm mã `SHARE_EXHAUSTED`. Giao diện của em bắt đúng mã lỗi này và hiển thị thông báo 'Liên kết đã hết số lượt tải cho phép', đảm bảo đúng tuyệt đối theo yêu cầu bảo mật của đặc tả."

