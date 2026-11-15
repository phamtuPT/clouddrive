# tests/load — k6 Load Testing (Lợi, T19)

Kiểm thử tải hiệu năng bằng công cụ **k6** theo đặc tả Tuần 3 (Mục 8.5 & 11.2 của `CloudDrive_DacTa_v2.md`).

## 1. Cài đặt k6

- Windows (winget): `winget install k6 --source winget` hoặc `choco install k6`
- macOS (Homebrew): `brew install k6`
- Linux (apt/deb): Xem hướng dẫn tại https://grafana.com/docs/k6/latest/set-up/install-k6/

## 2. Chuẩn bị Token xác thực (`ID_TOKEN`)

Để tránh chạm giới hạn gửi 50 email/ngày của AWS Cognito, người dùng test được tạo trực tiếp bằng quyền Admin qua script:

```bash
node tests/load/get-token.mjs <USER_POOL_ID> <CLIENT_ID> [email] [password]
```

Script đăng nhập bằng SRP (app client của Cognito chỉ bật SRP, giống web) và in ra chuỗi JWT `ID_TOKEN`
(hết hạn sau 1 giờ). Cần thông tin đăng nhập AWS có quyền `AdminCreateUser`.

## 3. Các kịch bản kiểm thử tải (T19)

### Kịch bản 1: Danh sách tệp (`list.js`)

- **Tải:** 100 người dùng ảo đồng thời (100 VUs).
- **Thời lượng:** 5 phút (mặc định) hoặc tùy chỉnh qua biến `DURATION`.
- **Hành vi:** Liên tục gọi `GET /v1/nodes` với JWT token, nghỉ 1s giữa mỗi lượt.
- **Tiêu chí đánh giá:**
  - Tỉ lệ lỗi (`http_req_failed`) < 1%.
  - Thời gian phản hồi 95% số yêu cầu (`http_req_duration p95`) < 800 ms.

```bash
k6 run \
  -e API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/dev \
  -e ID_TOKEN="<JWT_ID_TOKEN>" \
  --summary-export results/list-summary.json \
  tests/load/list.js
```

### Kịch bản 2: Tải lên tệp 1 MB (`upload.js`)

- **Tải:** 50 người dùng ảo đồng thời (50 VUs).
- **Thời lượng:** 5 phút (mặc định) hoặc tùy chỉnh qua biến `DURATION`.
- **Hành vi:**
  1. Gọi `POST /v1/files/upload-url` xin cấp presigned URL.
  2. Gửi dữ liệu nhị phân 1 MB bằng `HTTP PUT` thẳng lên S3.
  3. Gọi `POST /v1/files/:id/complete` để hoàn tất và cộng quota.
  4. Gọi `DELETE /v1/nodes/:id` rồi `DELETE /v1/trash/:id` để xoá vĩnh viễn (hạn mức 1 GB tính cả thùng rác);
     bước nào lỗi thì huỷ lượt tải dở bằng `DELETE /v1/files/:id/upload`.
- **Tiêu chí đánh giá:**
  - Tỉ lệ lỗi (`http_req_failed`) < 1%.
  - Thời gian phản hồi 95% số yêu cầu tới API (`http_req_duration{type:api}` p95) < 2000 ms. Bước PUT 1 MB lên S3
    (tag `type:storage`) không tính vào ngưỡng vì phụ thuộc băng thông đường lên của máy chạy k6.

```bash
k6 run \
  -e API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/dev \
  -e ID_TOKEN="<JWT_ID_TOKEN>" \
  --summary-export results/upload-summary.json \
  tests/load/upload.js
```

## 4. Thu thập số liệu cho Báo cáo Tuần 3

Sau khi chạy xong, thu thập các chỉ số sau:

1. **p95 latency** và **error rate** từ file summary JSON trong thư mục `results/`.
2. **Số lượng Lambda thực thi đồng thời (`ConcurrentExecutions`)** từ bảng điều khiển AWS CloudWatch Metrics.
3. Chụp ảnh đồ thị CloudWatch và đính kèm vào báo cáo tổng kết.
