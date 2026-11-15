# clouddrive-sdk

SDK JavaScript chính thức cho **CloudDrive** — Dịch vụ lưu trữ và chia sẻ tệp đa đám mây (AWS S3 & Cloudflare R2).

Thư viện hỗ trợ chạy đa nền tảng trên cả **Node.js (>= 20)** và **Trình duyệt Web**.

Tài liệu đầy đủ, tra cứu REST API và gọi thử: https://developers.clouddrive.io.vn

## Cài đặt

```bash
npm install clouddrive-sdk
# hoặc với pnpm / yarn
pnpm add clouddrive-sdk
yarn add clouddrive-sdk
```

---

## Hướng dẫn sử dụng nhanh

### 1. Khởi tạo Client

Để sử dụng SDK, bạn cần một **API Key** (dạng `cd_live_...`): đăng nhập [Developer Console](https://developers.clouddrive.io.vn/console) bằng tài khoản CloudDrive, tạo dự án rồi tạo khoá trong dự án. Tệp tải lên bằng khoá nằm trong kho riêng của dự án (hạn mức 1 GB), tách khỏi Drive cá nhân, và xem được ở tab Tệp của dự án.

```typescript
import { CloudDrive, CloudDriveError } from "clouddrive-sdk";

const cd = new CloudDrive({
  apiKey: "cd_live_abcdef1234567890",
  // baseUrl: "https://api-dev.clouddrive.io.vn/ext/v1", // Tuỳ chọn: mặc định là prod (api.clouddrive.io.vn)
});
```

---

### 2. Tải tệp lên (Upload)

Hàm `cd.upload` tự động phân loại kích thước tệp:

- Tệp **<= 100 MB**: Tải lên một lần (Single Upload) trực tiếp qua Presigned URL.
- Tệp **> 100 MB**: Tự động chia thành các phần 10 MB (Multipart Upload), truyền song song 3 luồng và hỗ trợ tự động thử lại 3 lần nếu xảy ra sự cố mạng.

#### Trên Node.js:

```typescript
import fs from "node:fs/promises";

// Đọc tệp thành đối tượng Blob theo chuẩn Node.js 20+
const fileBlob = await fs.openAsBlob("./anh-dep.png");

const result = await cd.upload(fileBlob, {
  name: "anh-dep.png",
  folder: "/hinh-anh", // Tự động tìm hoặc tạo thư mục /hinh-anh
  visibility: "public", // "public" (lưu trên R2, có link ảnh trực tiếp) hoặc "private" (lưu trên S3)
  onProgress: (percent) => {
    console.log(`Đã tải: ${percent}%`);
  },
});

console.log("Mã tệp:", result.id);
console.log("Link xem trực tiếp:", result.url);
```

#### Trên Trình duyệt:

```typescript
const fileInput = document.querySelector('input[type="file"]');
const file = fileInput.files[0];

const result = await cd.upload(file, {
  folder: "/tai-lieu",
  visibility: "private",
  onProgress: (percent) => updateProgressBar(percent),
});
```

---

### 3. Liệt kê danh sách tệp và thư mục (`list`)

Lấy toàn bộ danh sách tệp/thư mục (tự động xử lý phân trang để lấy trọn vẹn):

```typescript
const items = await cd.list("/hinh-anh");
for (const item of items) {
  console.log(
    `${item.type === "folder" ? "📁" : "📄"} ${item.name} (${item.sizeBytes || 0} bytes)`,
  );
}
```

---

### 4. Tạo liên kết chia sẻ có thời hạn (`share`)

Tạo đường dẫn chia sẻ cho người ngoài tải tệp mà không cần tài khoản:

```typescript
const shareInfo = await cd.share(result.id, {
  expiresIn: "7d", // "1h" | "1d" | "7d" | null (không hết hạn)
  password: "mat-khau-123", // Mật khẩu bảo vệ (tuỳ chọn)
  maxDownloads: 5, // Giới hạn tối đa 5 lượt tải (tuỳ chọn)
});

console.log("Gửi link này cho bạn bè:", shareInfo.link);
```

---

### 5. Xoá tệp (`delete`)

Đưa tệp vào thùng rác (tự động dọn sạch vĩnh viễn sau 30 ngày):

```typescript
await cd.delete(result.id);
console.log("Đã chuyển tệp vào thùng rác");
```

---

### 6. Lấy đường dẫn tải xuống (`getUrl`)

- Nếu tệp là **public**: Trả về link trực tiếp vĩnh viễn từ Cloudflare R2 (`r2.dev`).
- Nếu tệp là **private**: Tạo một presigned URL tải xuống riêng tư có thời hạn trong 5 phút.

```typescript
const downloadUrl = await cd.getUrl(result.id);
console.log("Link tải:", downloadUrl);
```

---

## App demo

`examples/demo-app/index.html` là trang thử nhanh mọi hàm của SDK (liệt kê, tải lên có tiến độ và huỷ,
chia sẻ, lấy link, xoá) với API key của bạn, kèm nhật ký từng lần gọi:

```bash
pnpm --filter clouddrive-sdk build
python -m http.server 5180 --directory packages/sdk
```

Mở `http://localhost:5180/examples/demo-app/`, dán API key, chọn môi trường (prod / dev) rồi bấm Kết nối.
Key chỉ giữ trong tab đó (sessionStorage).

## Xử lý lỗi (Error Handling)

Mọi lỗi trả về từ API đều được đóng gói vào đối tượng `CloudDriveError`:

```typescript
try {
  await cd.upload(file, { visibility: "public" });
} catch (err) {
  if (err instanceof CloudDriveError) {
    console.error("Mã lỗi:", err.code); // Ví dụ: STORAGE_QUOTA_EXCEEDED, RATE_LIMITED
    console.error("Nội dung:", err.message); // Thông báo chi tiết
    console.error("Mã HTTP:", err.status); // Ví dụ: 413, 429
    console.error("Request ID:", err.requestId);
  }
}
```

---

## ⚠️ Cảnh báo bảo mật quan trọng

> **Lưu ý:** Nếu bạn nhúng trực tiếp SDK vào ứng dụng Frontend chạy trên trình duyệt của người dùng công khai, **API Key sẽ bị lộ** qua mã nguồn hoặc qua tab Network của DevTools.
>
> Khuyến nghị kiến trúc an toàn:
>
> - Chỉ dùng SDK trực tiếp trên Trình duyệt cho mục đích **thử nghiệm (demo)** hoặc cho các **hệ thống bảng điều khiển nội bộ (internal dashboard)** có xác thực nhân viên.
> - Trong các ứng dụng sản phẩm thực tế, bạn nên **gọi SDK từ Backend (Node.js API của bạn)** để giữ bí mật tuyệt đối cho API Key.
