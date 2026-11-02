# TÀI LIỆU VÀ MÃ NGUỒN CỦA THÀNH VIÊN DOÃN DUY LỢI (TUẦN 1 – 3)

Thư mục này chứa toàn bộ tài liệu tổng hợp, báo cáo chi tiết kỹ thuật và hướng dẫn thuyết trình của thành viên **Doãn Duy Lợi** cho dự án CloudDrive (INT3319 - Điện toán đám mây).

---

## 📄 File Tài liệu & Slide Thuyết Trình
1. 👉 **[presentation_slides.html](./presentation_slides.html)** *(Slide thuyết trình Web tương tác)*:
   - Bộ 10 slide giao diện tối hiện đại, trình bày 16:9, hiệu ứng chuyển cảnh mượt mà.
   - **Tích hợp Speaker Notes (Lời thoại cho Lợi)**: Nhấn phím `S` hoặc nút "Lời thoại" để xem kịch bản nói tiếng Việt cho từng slide.
   - **Điều hướng phím tắt**: Mũi tên trái/phải (`◀`/`▶`), `Space`, `Enter`, phím `O` xem thumbnail tổng quan, phím `F` bật toàn màn hình (Fullscreen).
   - Có thể mở trực tiếp bằng trình duyệt Chrome/Edge/Cốc Cốc không cần cài thêm gì.

2. 👉 **[SLIDES.md](./SLIDES.md)** *(Slide định dạng Marp / Markdown)*:
   - Dùng để xuất trực tiếp ra file **PowerPoint (.pptx)** hoặc **PDF** qua tiện ích mở rộng Marp trên VS Code.

3. 👉 **[BAO_CAO_CHI_TIET_TUAN_1_DEN_3_DOAN_DUY_LOI.md](./BAO_CAO_CHI_TIET_TUAN_1_DEN_3_DOAN_DUY_LOI.md)** *(Báo cáo kỹ thuật chi tiết ~41KB)*:
   - Tổng hợp kiến trúc, công nghệ và nhiệm vụ đảm nhận (T04, T07, T09w, T14b, T15, T16, T18, T19).
   - Chi tiết từng tuần thực hiện từ Tuần 1 đến Tuần 3.
   - Mối quan hệ tương tác liên module với Nguyễn Văn Tú (Hạ tầng, Cognito, R2, Workers) và Nguyễn Hữu Minh (Backend API, S3, DynamoDB).
   - Kịch bản thuyết trình mẫu (Speech script 5–7 phút).
   - Bộ 10 câu hỏi phản biện chuyên sâu và câu trả lời kỹ thuật cho phần vấn đáp.

---

## 📂 Các Thư Mục & File Mã Nguồn Sở Hữu Chính Trong Dự Án

### 1. Giao diện Web SPA (`apps/web/`)
- [`apps/web/src/auth/amplify.ts`](../../apps/web/src/auth/amplify.ts): Tích hợp AWS Amplify v6, xác thực email OTP và Google IdP.
- [`apps/web/src/features/auth/LoginPage.tsx`](../../apps/web/src/features/auth/LoginPage.tsx): Giao diện đăng nhập, đăng ký và gộp tài khoản.
- [`apps/web/src/features/files/FilesPage.tsx`](../../apps/web/src/features/files/FilesPage.tsx): Trang quản lý tệp tin, cây thư mục lồng nhau, breadcrumb, đổi chế độ kho $\le$ 200 MB kèm polling.
- [`apps/web/src/features/upload/useUpload.ts`](../../apps/web/src/features/upload/useUpload.ts): Hook quản lý tải tệp Resumable với localStorage.
- [`apps/web/src/features/shares/`](../../apps/web/src/features/shares/): Hộp thoại tạo link chia sẻ có mật khẩu & thời hạn (`ShareModal.tsx`) và trang quản lý (`SharedPage.tsx`).
- [`apps/web/src/features/public-share/PublicSharePage.tsx`](../../apps/web/src/features/public-share/PublicSharePage.tsx): Trang tải tệp công khai `/s/:id` xử lý lỗi 410.
- [`apps/web/src/features/trash/TrashPage.tsx`](../../apps/web/src/features/trash/TrashPage.tsx): Trang Thùng rác và khôi phục thông minh.
- [`apps/web/src/features/developer/DeveloperPage.tsx`](../../apps/web/src/features/developer/DeveloperPage.tsx): Bảng điều khiển Developer Console, API key và biểu đồ 30 ngày.
- [`apps/web/src/features/docs/ApiDocsPage.tsx`](../../apps/web/src/features/docs/ApiDocsPage.tsx): Trang tài liệu Swagger UI gọi thử API.

### 2. Thư viện SDK JavaScript (`packages/sdk/`)
- [`packages/sdk/src/client.ts`](../../packages/sdk/src/client.ts): Đối tượng `CloudDrive` cung cấp API cho bên thứ ba.
- [`packages/sdk/src/upload/`](../../packages/sdk/src/upload/): Bộ máy upload lõi (Single & Multipart 10 MB, 3 song song, retry 3 lần).
- [`packages/sdk/tsup.config.ts`](../../packages/sdk/tsup.config.ts): Cấu hình đóng gói ra ESM, CJS, `.d.ts`.
- [`packages/sdk/test/client.test.ts`](../../packages/sdk/test/client.test.ts): 12 unit tests đạt pass 100%.

### 3. Kiểm thử Tích hợp Tự động hóa (`tests/e2e/`)
- [`tests/e2e/specs/scenarios.spec.ts`](../../tests/e2e/specs/scenarios.spec.ts): Bộ 7 kịch bản kiểm thử E2E Playwright theo Mục 10 của Đặc tả (Kết quả: **7/7 PASSED**).

### 4. Kiểm thử Tải Hiệu năng (`tests/load/`)
- [`tests/load/list.js`](../../tests/load/list.js): Kịch bản k6 mô phỏng 100 VUs liên tục trong 5 phút.
- [`tests/load/upload.js`](../../tests/load/upload.js): Kịch bản k6 mô phỏng 50 VUs tải tệp 1 MB liên tục trong 5 phút.
- [`tests/load/results/`](../../tests/load/results/): Kết quả đo đạc chi tiết (`list-summary.json`, `upload-summary.json`, `README.md`) — **PASS 100%**.
- [`docs/design/loi-web.md`](../design/loi-web.md): Tài liệu thiết kế kỹ thuật kiến trúc Client, Web & SDK theo Mục 7.2 của Đặc tả.
- [`docs/report/phan_cong_doan_duy_loi.md`](../report/phan_cong_doan_duy_loi.md): Báo cáo kỹ thuật chính thức nộp vào thư mục báo cáo chung của dự án.
- [`tests/load/get-token.mjs`](../../tests/load/get-token.mjs): Script tiện ích bypass hạn mức Cognito tạo user test qua `AdminCreateUser`.
- [`tests/load/README.md`](../../tests/load/README.md): Hướng dẫn thực thi và đo đạc CloudWatch Metrics.

