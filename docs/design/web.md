# Ghi chú Thiết kế Kỹ thuật — Phần Client, Web & SDK (Doãn Duy Lợi)

> **Dự án:** CloudDrive — Hệ thống lưu trữ và chia sẻ tệp tin Serverless Đa đám mây (AWS & Cloudflare R2)  
> **Tác giả:** Doãn Duy Lợi (@LoiDoancode)  
> **Thành phần phụ trách:** `apps/web/`, `packages/sdk/`, `tests/load/`, và điều phối `tests/e2e/`  
> **Quy chuẩn tài liệu:** Tuân thủ Mục 7.2 và Mục 9 của `CloudDrive_DacTa_v2.md`

---

## 1. Kiến trúc Tổng thể Tầng Client & Giao diện

Tầng client của CloudDrive được thiết kế để tách biệt hoàn toàn giữa **Tầng trình diễn (Presentation Layer)**, **Tầng quản lý trạng thái & cache (State & Cache Management)** và **Tầng giao tiếp dữ liệu (Network & Upload Engine)**:

```mermaid
graph TD
    subgraph "Ứng dụng Web (apps/web)"
        UI["React 19 Components<br/>(Tailwind CSS, Lucide Icons)"]
        Query["TanStack Query v5<br/>(Cache, Optimistic Updates, Polling)"]
        Auth["Amplify Auth v6<br/>(Cognito User Pool & Google OAuth)"]
        Preview["In-Browser Preview Engine<br/>(Images, PDF, docx, xlsx)"]
    end

    subgraph "Thư viện Dùng chung (packages/sdk)"
        UploadCore["Upload Engine Core<br/>(Single & Multipart Resumable)"]
        SDKClient["CloudDrive Client SDK<br/>(ESM, CJS, TypeScript Types)"]
    end

    subgraph "Hạ tầng Backend & Kho Lưu trữ"
        APIGW["AWS API Gateway<br/>/v1 (JWT) & /ext/v1 (API Key)"]
        S3["AWS S3 (Private Files)"]
        R2["Cloudflare R2 (Public CDN)"]
    end

    UI --> Query
    UI --> Auth
    UI --> Preview
    Query --> UploadCore
    UploadCore -.Direct PUT.-> S3
    UploadCore -.Direct PUT.-> R2
    Query --> APIGW
    SDKClient --> UploadCore
    SDKClient --> APIGW
```

---

## 2. Thiết kế Bộ máy Tải lên Dùng chung (`packages/sdk/src/upload/`)

Nhằm tuân thủ nguyên tắc DRY (Don't Repeat Yourself) và đảm bảo tính nhất quán giữa ứng dụng Web và SDK của bên thứ ba, toàn bộ thuật toán tải tệp được đặt trong `packages/sdk/src/upload/` và xuất qua đường dẫn con `clouddrive-sdk/upload`:

### 2.1. Phân loại luồng tải (Upload Strategy)
- **Tệp nhỏ và vừa ($\le$ 100 MB):** Sử dụng phương thức `singleUpload` — gửi trực tiếp 1 yêu cầu HTTP PUT duy nhất lên Presigned URL của S3 hoặc R2.
- **Tệp lớn (> 100 MB, tối đa 1 GB):** Sử dụng phương thức `multipartUpload` — chia tệp thành các phần cố định kích thước 10 MB (`PART_SIZE = 10 * 1024 * 1024`). Ràng buộc 10 MB này là bắt buộc do đặc tính của Cloudflare R2 yêu cầu mọi chunk (trừ chunk cuối) phải có dung lượng bằng nhau.

### 2.2. Kỹ thuật Tải lên Bền vững (Resumable Upload)
Khi người dùng tải tệp 300 MB hoặc 1 GB, nguy cơ mất mạng hoặc vô tình làm mới trình duyệt (F5) là rất cao:
1. **Lưu trữ Metadata tạm thời:** Ngay khi nhận được `fileId` từ `POST /files/upload-url`, hook `useUpload` lưu thông tin tệp vào `localStorage` dưới khóa `clouddrive_pending_uploads`.
2. **Khôi phục khi tải lại trang:** Khi tải lại trang hoặc có kết nối mạng trở lại, hook tự động phát hiện tệp tải dở trong `localStorage` và gửi `POST /files/{id}/parts`.
3. **Phía Server:** Lambda gọi `ListParts` lên S3/R2 để lấy danh sách các part đã nhận thành công và cấp Presigned URL mới cho các part còn thiếu.
4. **Phía Client:** Chỉ cắt lát (`file.slice()`) và gửi tiếp những part còn thiếu với tối đa 3 luồng song song (`concurrency: 3`) và cơ chế tự động thử lại tối đa 3 lần (`maxRetries: 3`).

```mermaid
sequenceDiagram
    autonumber
    actor U as Người dùng
    participant Web as Web (useUpload)
    participant LS as LocalStorage
    participant API as API Gateway / Lambda
    participant S3 as Amazon S3 / R2

    U->>Web: Chọn tệp lớn 300 MB
    Web->>API: POST /files/upload-url
    API-->>Web: Trả về fileId & danh sách part URLs
    Web->>LS: Lưu { fileId, name, size }
    Web->>S3: PUT Part 1, Part 2 (song song 3 luồng)
    Note over Web,S3: Mất mạng hoặc người dùng bấm F5
    U->>Web: Truy cập lại trang
    Web->>LS: Đọc clouddrive_pending_uploads
    Web->>API: POST /files/{id}/parts
    API->>S3: ListParts
    API-->>Web: { uploaded: [1, 2], missingParts: [3..30] }
    Web->>S3: PUT tiếp Part 3..30
    Web->>API: POST /files/{id}/complete
    Web->>LS: Xóa fileId khỏi localStorage
```

---

## 3. Quản lý Trạng thái & Cơ chế Polling Đổi Kho Lưu trữ

### 3.1. TanStack Query Cache & Optimistic Updates
- Toàn bộ danh sách tệp được quản lý qua TanStack Query với query key dạng `["nodes", currentFolderId]`.
- Khi người dùng tạo thư mục mới, đổi tên hoặc xóa vào thùng rác, client thực hiện **Optimistic Update** (cập nhật giao diện tức thì) trước khi nhận phản hồi từ server, mang lại trải nghiệm mượt mà không có độ trễ.

### 3.2. Giám sát Chuyển đổi Kho Đa đám mây (Multi-Cloud State)
- Ràng buộc kích thước: Giao diện kiểm tra `sizeBytes <= 200 * 1024 * 1024` (200 MB). Nếu vượt quá, nút chuyển đổi bị vô hiệu hóa kèm tooltip giải thích.
- Cờ `moving: true`: Khi người dùng bấm chuyển kho (Công khai $\leftrightarrow$ Riêng tư), backend trả về node với cờ `moving: true`.
- **Thăm dò thông minh (Smart Polling):** Hook `useQuery` thiết lập `refetchInterval: (query) => query.state.data?.items.some(n => n.moving) ? 3000 : false`. Nhờ vậy, web chỉ kích hoạt polling 3 giây/lần khi đang có tệp chuyển kho và tự động tắt ngay khi worker Lambda hoàn tất.

---

## 4. Hệ thống Xem trước Tệp Đa định dạng (In-Browser Preview)

Khác với các ứng dụng thông thường chỉ hỗ trợ ảnh, CloudDrive hỗ trợ xem trước phong phú:
1. **Hình ảnh (JPEG, PNG, WebP):** Hiển thị qua modal kèm công cụ xoay, phóng to/thu nhỏ. Đối với ảnh công khai, dùng trực tiếp link CDN R2; ảnh riêng tư dùng Presigned URL hạn 5 phút.
2. **Ảnh thu nhỏ (Thumbnails):** Tự động nạp ảnh WebP 200px được sinh từ worker Lambda `sharp`.
3. **Tài liệu PDF:** Nhúng trực tiếp thẻ `<iframe src="{previewUrl}#toolbar=0">` cho phép đọc mượt mà.
4. **Văn bản Word (.docx):** Tích hợp thư viện `docx-preview` render nội dung XML nhị phân thành HTML/CSS chuẩn xác.
5. **Bảng tính Excel (.xlsx):** Tích hợp `read-excel-file` trích xuất các sheet dữ liệu và hiển thị dạng bảng dữ liệu tương tác.

---

## 5. Kiến trúc Đóng gói SDK JavaScript (`clouddrive-sdk`)

Thư viện SDK được xây dựng theo chuẩn hiện đại nhất của hệ sinh thái JavaScript/TypeScript:
- **Công cụ đóng gói:** `tsup` biên dịch đồng thời ra:
  - `dist/index.js` (ES Module — ESM)
  - `dist/index.cjs` (CommonJS — CJS)
  - `dist/index.d.ts` & `dist/upload.d.ts` (TypeScript Declaration)
- **Độc lập hoàn toàn:** Cấu hình `noExternal: ["@clouddrive/contracts"]` gộp toàn bộ các hằng số và kiểu dữ liệu từ monorepo vào bản build của SDK. Nhờ đó, khi xuất bản lên npm, gói không cần phụ thuộc vào bất kỳ workspace package nội bộ nào.
- **Xử lý lỗi chuẩn mực:** Class `CloudDriveError` kế thừa từ `Error` nguyên bản, bổ sung các trường `status`, `code`, `requestId` và `details` giúp các lập trình viên dễ dàng bắt lỗi và gỡ lỗi.

---

## 6. Chiến lược Kiểm thử Tự động hóa (QA Automation)

### 6.1. Kiểm thử End-to-End (Playwright E2E)
- Tự động hóa 7 kịch bản tích hợp tại `tests/e2e/specs/scenarios.spec.ts`.
- Sử dụng Browser Context độc lập để kiểm thử luồng người dùng ẩn danh (Guest context) mở link R2 công khai và link chia sẻ có mật khẩu `/s/{id}`.
- Cơ chế `page.once("dialog")` tự động xác nhận hộp thoại `window.confirm` mà không gây treo tiến trình kiểm thử.

### 6.2. Kiểm thử Hiệu năng & Tải (k6 Load Testing)
- `list.js`: Giả lập 100 người dùng ảo đồng thời (100 VUs) gọi liên tục `GET /v1/nodes` trong 5 phút.
- `upload.js`: Giả lập 50 người dùng ảo (50 VUs) thực hiện toàn bộ vòng đời tải lên 1 MB (xin presigned URL $\rightarrow$ PUT lên S3 $\rightarrow$ Complete $\rightarrow$ Xóa dọn dẹp).
- `get-token.mjs`: Tự động tạo người dùng kiểm thử qua `AdminCreateUser` của Cognito để không vi phạm hạn mức 50 email/ngày của AWS Cognito Sandbox.

