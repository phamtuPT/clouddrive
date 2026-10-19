# clouddrive-sdk

SDK JavaScript cho CloudDrive, chạy trên trình duyệt và Node.js ≥ 20.

> Đang phát triển (T15). Các hàm hiện ném lỗi "chưa được cài đặt".

```bash
npm install clouddrive-sdk
```

```ts
import { CloudDrive } from "clouddrive-sdk";

const cd = new CloudDrive({ apiKey: "cd_live_xxx" });

const file = await cd.upload(blob, { folder: "/products", visibility: "public" });
const share = await cd.share(file.id, { expiresIn: "7d", maxDownloads: 10 });
const items = await cd.list("/products");
```

Trên Node.js, đọc tệp bằng `await fs.openAsBlob("anh.png")`.

## Bảo mật

Dùng SDK trực tiếp trên trình duyệt sẽ **lộ API key** trong mã frontend. Chỉ nên làm vậy cho demo
hoặc công cụ nội bộ; ứng dụng thật nên gọi SDK từ backend của bạn.
