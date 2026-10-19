# CloudDrive — Đặc tả hệ thống, thiết kế và phân công (v2)

> **Nhóm 4 — Điện toán đám mây (INT3319), Trường ĐH Công nghệ – ĐHQGHN**
> Thành viên: **Nguyễn Nhật Minh** (nhóm trưởng), **Phạm Đình Tú**, **Doãn Duy Lợi**
> Phiên bản: v2.1 — 19/10/2026 (thay thế bản .docx v1; v2.1 sửa các lỗi thiết kế ở mục 0, dòng 20–25). Trạng thái: **bản nháp, chờ cả nhóm duyệt trước khi đóng băng hợp đồng 21/10**.

---

## Mục lục

0. [Thay đổi so với v1](#0-thay-đổi-so-với-v1)
1. [Giới thiệu dự án](#1-giới-thiệu-dự-án)
2. [Tính năng](#2-tính-năng)
3. [Kiến trúc tổng quan](#3-kiến-trúc-tổng-quan)
4. [Thiết kế chi tiết](#4-thiết-kế-chi-tiết)
5. [Hợp đồng giao tiếp (API, message, lỗi)](#5-hợp-đồng-giao-tiếp)
6. [Công nghệ và ngôn ngữ](#6-công-nghệ-và-ngôn-ngữ)
7. [Cấu trúc mã nguồn và quyền sở hữu](#7-cấu-trúc-mã-nguồn-và-quyền-sở-hữu)
8. [Phân công nhiệm vụ](#8-phân-công-nhiệm-vụ)
9. [Quy tắc làm việc chung](#9-quy-tắc-làm-việc-chung)
10. [Kịch bản kiểm thử tích hợp](#10-kịch-bản-kiểm-thử-tích-hợp)
11. [Rủi ro và phương án dự phòng](#11-rủi-ro-và-phương-án-dự-phòng)

---

## 0. Thay đổi so với v1

| # | Hạng mục | v1 | v2 | Lý do |
|---|---|---|---|---|
| 1 | Runtime Lambda | Node.js 20 | **Node.js 22** (`nodejs22.x`) | AWS ngừng hỗ trợ `nodejs20.x` từ 30/04/2026 |
| 2 | Tài khoản AWS | Learner Lab / LabRole | **Tài khoản AWS thật**, IAM tối thiểu cho từng hàm, GitHub OIDC | Nhóm dùng tài khoản thật |
| 3 | Region | us-east-1 (dự phòng) | **ap-southeast-1** (Singapore) | Gần Việt Nam, đủ dịch vụ |
| 4 | Xác thực web | "JWT authorizer" | **Cognito User Pool authorizer** (REST API) | REST API không có JWT authorizer |
| 5 | Đăng nhập Google | Chỉ cấu hình IdP | Thêm **trigger Pre sign-up gộp tài khoản** cùng email | Nếu không, email và Google tạo ra 2 Drive khác nhau |
| 6 | Đường dẫn API developer | `/dev/v1` | **`/ext/v1`** | Tránh trùng với stage `dev` (`/dev/dev/v1`) |
| 7 | Nguồn định tuyến | `routes.json` riêng | **Bỏ `routes.json`**: API Gateway sinh từ `openapi.yaml` (thêm trường `x-cd-*`) | Chỉ còn một nguồn sự thật |
| 8 | Số hàm Lambda | Mỗi endpoint một hàm | **Gộp theo mô-đun (9 hàm)**, mỗi hàm có router nhỏ | Terraform gọn hơn, ít cold start hơn |
| 9 | Multipart | Ký sẵn mọi phần, client gửi ETag | Thêm **ký lại phần** (`POST /files/{id}/parts`) và **huỷ** (`DELETE /files/{id}/upload`); server tự `ListParts` khi complete | Kịch bản 3 (tải tiếp sau khi mất mạng hoặc tải lại trang) |
| 10 | Quota | Kiểm tra ở upload-url, cộng ở complete | Ở complete, **`HeadObject` lấy kích thước thật** rồi cộng **có điều kiện** | Chống vượt quota, chống khai sai kích thước |
| 11 | Tệp công khai vào thùng rác | Chuyển về S3 (giới hạn ≤ 200 MB) | Chuyển sang **bucket R2 riêng tư** bằng copy phía server | Không giới hạn kích thước, không tốn băng thông |
| 12 | Link hết hạn | TTL DynamoDB = hạn link | Luôn kiểm tra `expiresAt` trong code; **TTL = hạn + 7 ngày** | TTL xoá trễ; cần trả 410 chứ không phải 404 |
| 13 | SDK | `delivery`, `folder` theo tên | **`visibility`**, `folder` là đường dẫn (API có `POST /folders/resolve`), có lựa chọn link không hạn | Khớp với API |
| 14 | Kiểu dữ liệu chung | Viết tay | **Sinh bằng `openapi-typescript`** | Không lệch hợp đồng |
| 15 | Thư viện bổ sung | — | Powertools for AWS Lambda, TanStack Query, `openapi-fetch` | Log có cấu trúc, idempotency, cache dữ liệu web |
| 16 | Kiểm thử API | Postman/Newman | **Vitest** gọi API dev (`tests/api/`) | Cùng ngôn ngữ, dùng lại kiểu dữ liệu |
| 17 | Mã lỗi | Chưa có danh mục | **Danh mục mã lỗi** trong hợp đồng (mục 5.4) | Web dịch được sang tiếng Việt |
| 18 | Lỗi ở cổng API | Mặc định | **Gateway Responses** trả cùng vỏ `{success, error}` kèm header CORS | Trình duyệt đọc được 401/403/429 |
| 19 | Cấu trúc mã nguồn | `contracts/`, `api/`, `workers/`, `web/`, `sdk/` phẳng; code của Tú nằm trong `api/` | **`packages/` · `services/` · `apps/` · `infra/`**; thêm `packages/core` dùng chung; luật import một chiều (mục 7) | Mỗi người một package riêng; worker và API dùng chung hàm dựng khoá DynamoDB |
| 20 | Quota | Kiểm tra ở upload-url, cộng ở complete | **Giữ chỗ `reservedBytes`** ngay ở upload-url; điều kiện so với `:limit` tính sẵn (DynamoDB không cộng được trong điều kiện); complete **idempotent** | Chặn đúng khi nhiều upload song song; gọi lại complete không cộng hai lần |
| 21 | Trạng thái chuyển kho | `status = "moving"` | **`moving: boolean` tách khỏi `status`**; worker chỉ chạy khi `location = from` | Tránh tranh chấp khi xoá rồi khôi phục ngay |
| 22 | Tệp trong thư mục đã xoá | Không nói rõ | **Kiểm tra tổ tiên** trước mọi thao tác truy cập nội dung | Không còn tải được hoặc chia sẻ được tệp trong thư mục đã vào thùng rác |
| 23 | Chống dò mật khẩu link | Throttle chung 5 yêu cầu/giây | **Khoá từng link 15 phút sau 10 lần sai**; throttle chung chỉ để chặn bùng nổ | Throttle chung khiến một người spam là nghẽn mọi người |
| 24 | CORS bucket | Chỉ origin web | **`*` cho PUT/GET/HEAD** (URL đã ký) | SDK chạy trên trình duyệt của developer cần PUT thẳng lên kho |
| 25 | Sắp xếp danh sách | Theo tên, ngày, kích thước ở server | Server chỉ trả **thư mục trước, theo tên (bỏ dấu)**; sắp xếp khác làm ở client | GSI chỉ sắp theo một khoá, phân trang không sắp lại được |

---

## 1. Giới thiệu dự án

**CloudDrive** là dịch vụ lưu trữ và chia sẻ tệp tin theo **kiến trúc serverless trên AWS**, có tầng lưu trữ **đa đám mây**:

- **Tệp riêng tư** → Amazon S3 (mã hoá khi lưu).
- **Tệp công khai** → Cloudflare R2 (không tính phí băng thông ra), dùng cho ảnh nhúng blog, README, mạng xã hội.

Người dùng thao tác qua **ứng dụng web** giống Google Drive (SaaS). Lập trình viên tích hợp qua **REST API + SDK JavaScript** (PaaS). Việc tải lên và tải xuống **đi thẳng giữa client và kho lưu trữ qua presigned URL**. Lambda chỉ xử lý metadata, quyền và chính sách, không trung chuyển dữ liệu tệp.

### 1.1. Lịch thực hiện

| Giai đoạn | Thời gian | Nội dung |
|---|---|---|
| Tuần 1 | 19/10 – 25/10 | Chốt hợp đồng (21/10), hạ tầng nền, CI/CD, đăng nhập, API thư mục, khung web trên mock |
| Tuần 2 | 26/10 – 01/11 | Upload/download, multipart, chia sẻ, đổi chế độ, thùng rác, R2, worker, trang Developer, SDK. **Đóng băng tính năng 01/11** |
| Tuần 3 | 02/11 – 08/11 | Kiểm thử tích hợp, load test, đo chi phí, giám sát, dựng prod |
| Tuần 4 | 09/11 – 15/11 | Sửa lỗi cuối, báo cáo, slide, video demo. **Nộp 15/11** |

### 1.2. Nhóm người dùng

| Nhóm | Kênh | Nhu cầu chính | Mô hình |
|---|---|---|---|
| Người dùng cá nhân (sinh viên, giảng viên, blogger) | Ứng dụng web | Lưu trữ, lấy link ảnh, chia sẻ tài liệu có thời hạn | SaaS |
| Lập trình viên | REST API `/ext/v1`, SDK | Lưu ảnh và tệp cho ứng dụng riêng mà không tự vận hành hạ tầng | PaaS |
| Người nhận link | Trình duyệt, không đăng nhập | Xem, tải tệp được chia sẻ | — |
| Quản trị viên | CloudWatch, AWS Budgets | Giám sát lỗi, dung lượng, chi phí | — |

---

## 2. Tính năng

Mọi tính năng dưới đây **bắt buộc chạy trên dev trước 01/11/2026, trừ khi bị lùi theo mục 11.1**. Tìm kiếm tệp theo tên là tính năng **tuỳ chọn**, chỉ làm trong Tuần 3 nếu danh sách lỗi đã trống.

### 2.1. Người dùng cá nhân (SaaS)

| # | Tính năng | Mô tả | Phụ trách |
|---|---|---|---|
| F1 | Đăng ký, đăng nhập | Email có mã xác thực; đăng nhập email hoặc Google. **Cùng email thì cùng một tài khoản.** Phiên giữ bằng JWT (Amplify) | Tú (Cognito, trigger), Lợi (giao diện) |
| F2 | Quản lý tệp và thư mục | Tạo, đổi tên, di chuyển (chặn di chuyển vào chính thư mục con), xoá vào thùng rác; lồng nhiều cấp; breadcrumb; xem lưới/danh sách; sắp xếp theo tên, ngày, kích thước | Minh (API), Lợi (giao diện) |
| F3 | Tải lên qua presigned URL | Kéo thả nhiều tệp, thanh tiến trình %, tải thẳng lên S3/R2 | Minh (API), Lợi (giao diện) |
| F4 | Tải lên nhiều phần | Tệp > 100 MB chia phần 10 MB, 3 phần song song, mỗi phần thử lại 3 lần, **tải tiếp sau khi mất mạng hoặc tải lại trang**; tối đa 1 GB/tệp | Minh (API, S3), Tú (R2), Lợi (web, SDK) |
| F5 | Xem trước, ảnh thu nhỏ | Xem trước ảnh và PDF trên trình duyệt; thumbnail WebP rộng 200 px sinh qua hàng đợi | Tú (worker), Lợi (giao diện) |
| F6 | Công khai / riêng tư khi tải lên | Công khai → R2, riêng tư → S3 | Minh |
| F7 | Đổi công khai ↔ riêng tư | Chuyển kho trong nền, giao diện hiện "Đang chuyển"; **chỉ áp dụng cho tệp ≤ 200 MB** (nút bị vô hiệu với tệp lớn hơn) | Minh (API), Tú (worker), Lợi (nút) |
| F8 | Link công khai vĩnh viễn | Nút "Sao chép link" (URL R2) | Lợi |
| F9 | Link chia sẻ có thời hạn | 1 giờ / 1 ngày / 7 ngày / không hạn; mật khẩu tuỳ chọn; giới hạn lượt tải; thu hồi; trang "Đã chia sẻ" | Minh (API), Lợi (giao diện) |
| F10 | Thùng rác | Xoá vào thùng rác; khôi phục về vị trí cũ (thư mục cha không còn thì về gốc); xoá vĩnh viễn. **Tệp công khai trong thùng rác không còn mở được bằng link R2** | Minh, Tú (worker), Lợi |
| F11 | Tự dọn thùng rác | Job 02:00 (giờ Việt Nam) hằng ngày xoá mục quá 30 ngày, trả lại dung lượng; dọn luôn upload `pending` quá 24 giờ | Minh (job), Tú (lịch EventBridge) |
| F12 | Hạn mức dung lượng | 1 GB/tài khoản (tính cả thùng rác); thanh dung lượng; cảnh báo ≥ 90%; từ chối tệp vượt hạn mức (413) | Minh, Lợi |

### 2.2. Lập trình viên (PaaS)

| # | Tính năng | Mô tả | Phụ trách |
|---|---|---|---|
| F13 | Quản lý khoá API | Tạo khoá dạng `cd_live_…` (chỉ hiện một lần), liệt kê, thu hồi | Tú (backend), Lợi (giao diện) |
| F14 | Giới hạn và đo lường | Usage Plan: 10 yêu cầu/giây, burst 20, 10.000 yêu cầu/tháng; biểu đồ lượt gọi 30 ngày | Tú, Lợi |
| F15 | SDK JavaScript | Gói `clouddrive-sdk`: `upload`, `list`, `delete`, `share`, `getUrl`; chạy trên trình duyệt và Node.js ≥ 20 | Lợi |
| F16 | Tài liệu API | Swagger UI tại `/developer/docs`, gọi thử bằng API key | Lợi |

### 2.3. Người nhận link và quản trị viên

- **Người nhận link:** mở `/s/{shareId}` không cần tài khoản; thấy tên tệp, kích thước, thời hạn còn lại, số lượt còn lại; nhập mật khẩu nếu có; thông báo rõ khi link **hết hạn / hết lượt / bị thu hồi**.
- **Quản trị viên:** dashboard CloudWatch (lỗi Lambda, tỉ lệ 4xx/5xx, thời gian phản hồi p95, độ sâu DLQ); cảnh báo AWS Budgets 10 USD (ở các mức 50% / 80% / 100%).

---

## 3. Kiến trúc tổng quan

Hệ thống chia ba lớp, tách **điều khiển** (control plane) khỏi **dữ liệu** (data plane):

- **Kênh truy cập:** web (JWT Cognito), REST API + SDK (API key), trang người nhận (mã link, không đăng nhập).
- **Lớp nghiệp vụ:** API Gateway (REST) → 9 hàm Lambda theo mô-đun M1–M8.
- **Lớp dữ liệu:** DynamoDB (metadata); `StorageAdapter` che đi khác biệt giữa S3 và R2.

```mermaid
flowchart LR
  subgraph Clients["Kênh truy cập"]
    WEB["Web SPA<br/>(React)"]
    SDK["SDK / ứng dụng<br/>của developer"]
    RCV["Người nhận link<br/>/s/:id"]
  end

  CF["CloudFront + S3<br/>(web tĩnh)"]
  COG["Cognito User Pool<br/>+ Google IdP"]

  subgraph AWS["AWS — ap-southeast-1"]
    APIGW["API Gateway REST<br/>/v1 (Cognito) · /ext/v1 (API key)<br/>/v1/public (không xác thực)"]
    subgraph L["Lambda (Node.js 22)"]
      M2["M2 nodes"]
      M3["M3 transfer"]
      M4["M4 shares"]
      M5["M5 trash + purge"]
      M7["M7 developer"]
    end
    Q1[["SQS thumbnail<br/>+ DLQ"]]
    Q2[["SQS move-storage<br/>+ DLQ"]]
    W1["M6 thumbnail worker"]
    W2["M6 move-storage worker"]
    DDB[("DynamoDB<br/>single-table")]
    S3P[("S3 private")]
    EB["EventBridge<br/>02:00 hằng ngày"]
    SSM["SSM Parameter Store<br/>(khoá R2)"]
    CW["CloudWatch + Budgets (M8)"]
  end

  subgraph CFL["Cloudflare"]
    R2P[("R2 public<br/>r2.dev")]
    R2T[("R2 trash<br/>(riêng tư)")]
  end

  WEB --> CF
  WEB --> COG
  WEB & SDK & RCV --> APIGW
  APIGW --> M2 & M3 & M4 & M5 & M7
  M2 & M3 & M4 & M5 & M7 --> DDB
  M3 -- "GENERATE_THUMBNAIL" --> Q1 --> W1
  M4 & M2 & M5 -- "MOVE_STORAGE" --> Q2 --> W2
  EB --> M5
  W1 & W2 --> DDB
  WEB & SDK -. "PUT/GET presigned" .-> S3P & R2P
  RCV -. "GET presigned" .-> S3P
  W1 & W2 --> S3P & R2P & R2T
```

**Mô-đun và hàm Lambda:**

| Mô-đun | Hàm Lambda | Nội dung | Chủ |
|---|---|---|---|
| M1 Xác thực | `fn-cognito-presignup` | Gộp tài khoản email và Google cùng email | Tú |
| M2 Tệp/thư mục | `fn-nodes` | Liệt kê, chi tiết, breadcrumb, thư mục, đổi tên/di chuyển, xoá vào thùng rác, resolve đường dẫn | Minh |
| M3 Truyền tệp | `fn-transfer` | upload-url, parts, abort, complete, download-url | Minh |
| M4 Chia sẻ | `fn-shares` | Link chia sẻ, endpoint công khai, đổi chế độ | Minh |
| M5 Thùng rác, quota | `fn-trash`, `fn-purge-job` | Thùng rác, `me/usage`, job dọn rác | Minh |
| M6 Xử lý nền | `fn-thumbnail`, `fn-move-storage` | Thumbnail, chuyển kho | Tú |
| M7 Developer | `fn-developer` | Khoá API, thống kê | Tú |
| M8 Giám sát | — (CloudWatch, Budgets) | Dashboard, cảnh báo | Tú |

### 3.1. Luồng tải lên (single và multipart)

```mermaid
sequenceDiagram
  autonumber
  participant C as Client (web/SDK)
  participant A as API (fn-transfer)
  participant D as DynamoDB
  participant S as Kho (S3 hoặc R2)
  participant Q as SQS thumbnail

  C->>A: POST /files/upload-url {name, sizeBytes, mimeType, parentId, visibility}
  A->>D: Transact: giữ chỗ reservedBytes += size (điều kiện còn đủ quota) + tạo node pending
  Note over A,D: Hết quota thì trả 413 STORAGE_QUOTA_EXCEEDED, dừng tại đây
  alt size ≤ 100 MB
    A-->>C: {mode:"single", url}
    C->>S: PUT tệp (hiện %)
  else size > 100 MB
    A->>S: CreateMultipartUpload
    A-->>C: {mode:"multipart", partSize, parts:[{partNumber,url}]}
    C->>S: PUT từng phần (3 song song, thử lại 3 lần)
    opt Mất mạng / tải lại trang / URL hết hạn
      C->>A: POST /files/{id}/parts {partNumbers?}
      A->>S: ListParts
      A-->>C: {uploaded:[...], parts:[URL mới cho phần còn thiếu]}
    end
  end
  C->>A: POST /files/{id}/complete
  opt multipart
    A->>S: ListParts → CompleteMultipartUpload
  end
  alt node đã ready (client gọi lại complete)
    A-->>C: 200 {node}, không cộng quota lần nữa
  else node còn pending
    A->>S: HeadObject (kích thước thật)
    alt kích thước thật > khai báo
      A->>S: DeleteObject
      A->>D: Trả lại phần đã giữ, xoá node
      A-->>C: 422 SIZE_MISMATCH
    else hợp lệ
      A->>D: Transact: reserved -= khai báo, used += thật, node pending → ready (điều kiện status = pending)
      A->>Q: GENERATE_THUMBNAIL (ảnh JPEG/PNG/WebP ≤ 20 MB)
      A-->>C: 200 {node}
    end
  end
```

**Quy tắc quota:** `usedBytes + reservedBytes` không bao giờ vượt `quotaBytes`. DynamoDB **không cho phép phép cộng trong điều kiện**, nên profile lưu sẵn `committedBytes = usedBytes + reservedBytes`:

- **upload-url:** Lambda đọc profile, tính `:limit = quotaBytes − size`, rồi `ADD reservedBytes :size, committedBytes :size` với điều kiện `committedBytes <= :limit`.
- **complete:** `ADD reservedBytes −declared, usedBytes +actual, committedBytes (actual − declared)` trong cùng transaction với việc đổi node sang `ready`.
- **Huỷ upload, sai kích thước, job dọn pending:** trả lại `reservedBytes` và `committedBytes`.

**Nguyên tắc đa đám mây:** chỉ dựa vào những tính năng mà **cả S3 và R2 đều hỗ trợ** (presigned PUT/GET, multipart, `ListParts`, `HeadObject`, `CopyObject`). Vì R2 không kích hoạt được Lambda của AWS, hệ thống **không dùng S3 Event Notification** mà dùng API `complete` chung.

### 3.2. Luồng đổi chế độ và thùng rác

| Thao tác | Kho nguồn → kho đích | Cách chuyển | Giới hạn |
|---|---|---|---|
| Công khai → riêng tư | R2 public → S3 | Worker stream (`lib-storage` Upload) | ≤ 200 MB |
| Riêng tư → công khai | S3 → R2 public | Worker stream | ≤ 200 MB |
| Tệp công khai vào thùng rác | R2 public → R2 trash | `CopyObject` phía server trong R2 | Không giới hạn (≤ 1 GB) |
| Khôi phục tệp công khai | R2 trash → R2 public | `CopyObject` phía server | Không giới hạn |
| Tệp riêng tư vào thùng rác | Giữ nguyên ở S3 | Chỉ đổi metadata | — |

**Cờ `moving`:** khi API gửi MOVE_STORAGE, node được đặt `moving = true`. Cờ này độc lập với `status`, nên một tệp có thể vừa `trashed` vừa `moving`. Trong lúc đó mọi thao tác ghi khác (đổi chế độ, xoá, khôi phục, đổi tên, di chuyển) trả **409 NODE_BUSY**, còn giao diện hiện "Đang chuyển".

**Worker xử lý an toàn khi chạy lại:**

1. Đọc node. Nếu `moving = false` hoặc `location ≠ from` thì việc đã xong từ lần trước: xoá bản cũ nếu còn, rồi kết thúc.
2. Copy tệp và thumbnail sang kho đích (ghi đè nếu đã có từ lần chạy dở).
3. Cập nhật `location`, `storageKey`, `visibility`, `moving = false` với điều kiện `moving = true AND location = :from`.
4. Xoá bản ở kho cũ.

Tải xuống vẫn đọc ở kho cũ cho tới bước 3.

---

## 4. Thiết kế chi tiết

### 4.1. DynamoDB (single-table, on-demand)

Bảng `clouddrive-{env}`, khoá chính `PK` + `SK`, 2 GSI, TTL theo thuộc tính `ttl`.

| Thực thể | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK | Thuộc tính chính |
|---|---|---|---|---|---|
| Hồ sơ người dùng | `USER#{userId}` | `PROFILE` | — | — | `quotaBytes`, `usedBytes`, `reservedBytes`, `committedBytes` (= used + reserved), `email`, `createdAt` |
| Node (tệp / thư mục) | `USER#{userId}` | `NODE#{nodeId}` | Đang hoạt động (chỉ khi `ready`): `PARENT#{userId}#{parentId\|ROOT}` / `{D\|F}#{nameKey}#{nodeId}`<br/>Trong thùng rác: `TRASH#{userId}` / `{trashedAt}` | Thùng rác: `JOB#PURGE` / `{purgeAfter}#{userId}#{nodeId}`<br/>Đang tải lên: `JOB#PENDING` / `{createdAt}#…` | `type`, `name`, `parentId`, `status`, `moving`, `visibility`, `location`, `storageKey`, `uploadId`, `sizeBytes`, `mimeType`, `thumbnailKey`, `trashedAt`, `originalParentId`, `createdAt`, `updatedAt` |
| Link chia sẻ | `SHARE#{shareId}` | `META` | `SHARES#{userId}` / `{createdAt}` | — | `nodeId`, `ownerId`, `passwordHash`, `expiresAt`, `maxDownloads`, `downloadCount`, `failedAttempts`, `lockedUntil`, `revokedAt`, `ttl` |
| Khoá API | `APIKEY#{apiKeyId}` | `META` | `APIKEYS#{userId}` / `{createdAt}` | — | `userId`, `name`, `prefix`, `createdAt`, `revokedAt` |
| Khoá tên thư mục (cho `resolve`) | `USER#{userId}` | `FOLDERNAME#{parentId\|ROOT}#{nameKey}` | — | — | `folderId` |

**Quy ước:**

- **Mọi khoá `PK`/`SK`/`GSI` chỉ được dựng bằng hàm trong `packages/core/src/keys.ts`**, đọc/ghi qua `packages/core/src/repos/`. Không ai tự ghép chuỗi khoá.
- `nodeId` = `nanoid(21)`, `shareId` = `nanoid(12)` (không đoán được).
- `location` ∈ `"s3" | "r2-public" | "r2-trash"`; `status` ∈ `"pending" | "ready" | "trashed"`; `moving` là cờ riêng (mục 3.2).
- **Node `pending` không có GSI1** nên không hiện trong danh sách. Chỉ khi `ready` mới được gắn `GSI1PK`/`GSI1SK`.
- **`nameKey`** = tên viết thường, bỏ dấu tiếng Việt (NFD, bỏ dấu, `đ → d`), để "Đà Nẵng" xếp cạnh "Da Lat" chứ không nằm sau "Z". Hậu tố `#{nodeId}` giữ khoá duy nhất khi trùng tên. Thư mục xếp trước tệp nhờ tiền tố `D#` < `F#`.
- **Sắp xếp:** server chỉ trả **thư mục trước, rồi theo `nameKey`**. Sắp theo ngày hoặc kích thước làm ở client trên các trang đã tải, vì GSI chỉ sắp được theo một khoá và phân trang không sắp lại được.
- **Tên trùng được phép** trong cùng thư mục (như Google Drive). Riêng `POST /folders/resolve` với `create = true` ghi bản ghi `FOLDERNAME#…` bằng `PutItem` có điều kiện `attribute_not_exists`. Nhờ vậy hai lệnh upload song song vào cùng `/products` **luôn ra cùng một thư mục**.
- **Breadcrumb:** đi ngược `parentId`, tối đa 20 cấp. **Di chuyển:** đi ngược tổ tiên của thư mục đích; nếu gặp chính node thì trả 409 INVALID_MOVE.
- **Quota:** xem "Quy tắc quota" ở mục 3.1. Mọi thay đổi `usedBytes`/`reservedBytes` đều cập nhật `committedBytes` trong cùng lệnh ghi.
- **Xoá thư mục vào thùng rác:** chỉ thư mục được đánh dấu `trashed`. API duyệt cây con (tối đa 1.000 node; quá thì trả 422 TREE_TOO_LARGE) để gửi MOVE_STORAGE cho từng tệp công khai. Node con giữ nguyên `status`.
- **Kiểm tra tổ tiên (`assertAccessible` trong `packages/core`):** áp dụng trước mọi thao tác chạm vào nội dung hoặc vị trí của một node: `GET /nodes/{id}`, liệt kê con, `download-url`, tạo link chia sẻ, mở link chia sẻ, di chuyển vào thư mục đích. Hàm đi ngược `parentId` tới gốc; gặp tổ tiên nào `trashed` thì coi như node đã bị xoá (404 với chủ sở hữu, 410 `SHARE_REVOKED` với người nhận link). Tối đa 20 lần đọc, khoảng 100 ms.
- **Ghi có điều kiện:**
  - Worker chuyển kho ghi `location`, `storageKey`, `visibility`, `moving`, `updatedAt` với điều kiện `moving = true AND location = :from`.
  - Worker thumbnail chỉ ghi `thumbnailKey` với điều kiện `storageKey = :key`. Nếu điều kiện sai (tệp vừa bị chuyển kho), worker đọc lại node và làm lại từ vị trí mới.
- **Job dọn rác** xoá luôn các link chia sẻ của node bị xoá vĩnh viễn, để trang "Đã chia sẻ" không còn link chết.
- **TTL link chia sẻ** = `expiresAt + 7 ngày`. Link không hạn thì không đặt TTL. Code luôn tự kiểm tra `expiresAt`.

### 4.2. Kho lưu trữ

| Kho | Tên (ví dụ) | Cấu hình |
|---|---|---|
| S3 private | `clouddrive-{env}-private` | Chặn public, SSE-S3, chỉ cho HTTPS, CORS `AllowedOrigins: *` cho PUT/GET/HEAD (expose `ETag`), lifecycle huỷ multipart dở sau 1 ngày |
| R2 public | `clouddrive-{env}-public` | Bật URL `r2.dev`, CORS `AllowedOrigins: *` cho PUT/GET/HEAD, lifecycle huỷ multipart dở sau 1 ngày |
| R2 trash | `clouddrive-{env}-trash` | Không public |
| S3 web | `clouddrive-{env}-web` | Riêng tư, chỉ CloudFront đọc qua OAC; lỗi 403/404 trả `/index.html` mã 200 (cho SPA) |

- **Khoá đối tượng:** `f/{nodeId}/{tên-đã-làm-sạch}`; thumbnail: `t/{nodeId}.webp`, nằm cùng kho với tệp.
- **URL công khai:** `https://pub-<hash>.r2.dev/f/{nodeId}/{tên}`. Lưu ý: `r2.dev` bị giới hạn tốc độ và không có cache, phù hợp demo, cần ghi rõ trong báo cáo.
- **Presigned URL:** PUT/part có hạn 1 giờ; GET tải xuống có hạn 5 phút, kèm `Content-Disposition: attachment; filename*=UTF-8''…`.
- **Tệp HTML, SVG, JS công khai** luôn có `Content-Disposition: attachment` để tránh bị lợi dụng làm trang lừa đảo trên `r2.dev`. Header này và `Content-Type` được **ký vào presigned PUT**: API trả chúng trong trường `headers`, và client phải gửi đúng.
- **CORS `*` trên bucket vẫn an toàn**, vì mọi thao tác ghi và mọi thao tác đọc tệp riêng tư đều cần URL đã ký. Cần `*` vì SDK có thể chạy trên trình duyệt ở tên miền của developer.
- **R2 multipart:** mọi phần trừ phần cuối **phải cùng kích thước**. Vì vậy `PART_SIZE` cố định 10 MB ở `constants.ts`, client không được tự đổi.

**Giao diện `StorageAdapter`** (`packages/storage/src/adapter.ts`):

```ts
export type Location = "s3" | "r2-public" | "r2-trash";

export interface StorageAdapter {
  readonly location: Location;
  presignPut(key: string, opts: { contentType: string; expiresIn: number }): Promise<string>;
  createMultipart(key: string, contentType: string): Promise<string>; // trả uploadId
  presignPart(key: string, uploadId: string, partNumber: number, expiresIn: number): Promise<string>;
  listParts(key: string, uploadId: string): Promise<{ partNumber: number; etag: string; size: number }[]>;
  completeMultipart(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]): Promise<void>;
  abortMultipart(key: string, uploadId: string): Promise<void>;
  head(key: string): Promise<{ size: number; contentType?: string } | null>;
  presignGet(key: string, opts: { expiresIn: number; downloadName?: string }): Promise<string>;
  publicUrl(key: string): string | null; // null nếu kho không public
  getStream(key: string): Promise<NodeJS.ReadableStream>;
  putStream(key: string, body: NodeJS.ReadableStream, contentType: string): Promise<void>;
  copyFrom(src: { location: Location; key: string }, destKey: string): Promise<void>; // copy phía server khi cùng nhà cung cấp
  delete(key: string): Promise<void>;
}

export function getAdapter(location: Location): StorageAdapter;
```

Bộ **contract test** (`packages/storage/contract-tests/`) chạy chung cho cả `s3.ts` và `r2.ts`. Adapter nào cũng phải qua hết mới được merge.

### 4.3. Xác thực và phân quyền

| Kênh | Đường dẫn | Cơ chế | Lấy `userId` |
|---|---|---|---|
| Web | `/v1/*` | Cognito User Pool authorizer (ID token, header `Authorization`) | `requestContext.authorizer.claims.sub` |
| Developer | `/ext/v1/*` | `apiKeyRequired` + Usage Plan, header `x-api-key` | `requestContext.identity.apiKeyId` → tra `APIKEY#…` (cache trong bộ nhớ Lambda) |
| Người nhận | `/v1/public/*` | Không xác thực; throttle ở cấp method 50 yêu cầu/giây, burst 100 (giới hạn chung cho mọi người, chỉ để chặn bùng nổ) | — |

- **Gộp tài khoản Google:** trigger Pre sign-up với `PreSignUp_ExternalProvider` tìm người dùng native cùng email rồi gọi `AdminLinkProviderForUser`, để cả hai cách đăng nhập dùng chung một `sub`.
  - **Chiều ngược lại** (đã đăng nhập Google trước, sau đó đăng ký email cùng địa chỉ): trigger với `PreSignUp_SignUp` từ chối và báo "Email này đã dùng đăng nhập Google".
  - Lần đăng nhập Google **đầu tiên** ngay sau khi gộp có thể bị Cognito báo lỗi `Already found an entry for username`. Web bắt lỗi này và tự gọi lại `signInWithRedirect` một lần.
  - Google IdP ánh xạ `email` và `email_verified`.
- **Hồ sơ quota** tạo lười (lazy) ở lần gọi API đầu tiên (`PutItem` có điều kiện `attribute_not_exists`).
- **Khoá API:** tự sinh giá trị `cd_live_` + 32 ký tự ngẫu nhiên, truyền vào `CreateApiKey` rồi gắn vào Usage Plan. Trên giao diện chỉ hiện một lần. **Tối đa 5 khoá đang hoạt động/người**; nếu không giới hạn, tạo thêm khoá là lách được hạn mức 10.000 yêu cầu/tháng.
- **Thu hồi khoá = vô hiệu hoá** (`UpdateApiKey enabled=false`) và ghi `revokedAt`. **Không xoá**, để biểu đồ 30 ngày vẫn đọc được lượt gọi cũ.
- **Chống dò mật khẩu link:** mỗi lần sai tăng `failedAttempts`. Tới 10 lần thì đặt `lockedUntil = now + 15 phút` và trả 429 `SHARE_LOCKED`. Nhập đúng thì đặt lại về 0.
- **CORS của API:** `/v1/*` chỉ cho origin của web (CloudFront); `/ext/v1/*` cho `*` và header `x-api-key` (SDK trên trình duyệt).
- **Mật khẩu link chia sẻ:** `bcryptjs`, cost 10.

**Gateway Responses:** `DEFAULT_4XX`, `DEFAULT_5XX`, `UNAUTHORIZED`, `ACCESS_DENIED`, `INVALID_API_KEY`, `MISSING_AUTHENTICATION_TOKEN`, `THROTTLED`, `QUOTA_EXCEEDED` đều trả vỏ `{ success:false, error:{ code, message } }` kèm `Access-Control-Allow-Origin`.

### 4.4. Hàng đợi và worker

| Hàng đợi | Consumer | Timeout Lambda | Visibility timeout | DLQ |
|---|---|---|---|---|
| `thumbnail` | `fn-thumbnail` (1024 MB) | 60 giây | 6 phút | Sau 3 lần nhận |
| `move-storage` | `fn-move-storage` (1024 MB) | 15 phút | 90 phút | Sau 3 lần nhận |

- Worker an toàn khi chạy lại nhờ các bước kiểm tra ở mục 3.2 và **Powertools Idempotency** (khoá theo `type + nodeId + requestedAt`).
- Batch size = 1 cho `move-storage`, = 5 cho `thumbnail`, bật `ReportBatchItemFailures`.
- **`maximum_concurrency`** của event source: `thumbnail` = 5, `move-storage` = 2. Worker không được chiếm hết hạn mức Lambda chạy đồng thời của tài khoản (tài khoản mới có thể chỉ có 10); nếu không, API sẽ bị throttle.
- Chỉ tạo thumbnail cho ảnh **≤ 20 MB**, để sharp không hết bộ nhớ.
- **Message vào DLQ:** xem log, sửa lỗi, rồi chuyển lại hàng đợi chính bằng DLQ redrive trên console hoặc `aws sqs start-message-move-task`. Ghi các bước này vào `docs/bootstrap.md`.

### 4.5. Hạ tầng và triển khai

- **Terraform ≥ 1.11**, backend S3 với `use_lockfile = true` (không cần bảng khoá DynamoDB). Thư mục `infra/modules/*` dùng chung cho `infra/envs/dev` và `infra/envs/prod`.
- **Provider:** `hashicorp/aws ~> 6.0`, `cloudflare/cloudflare ~> 5.0` (ghim phiên bản; ví dụ cho v4 trên mạng không dùng được với v5).
- **API Gateway:** script `infra/scripts/build-apigw.ts` đọc `packages/contracts/openapi.yaml`, dựa vào các trường `x-cd-module` (hàm xử lý) và `x-cd-channels` (`web`, `ext`, `public`) để sinh `apigw.openapi.json` (có integration Lambda, authorizer, security API key, bản sao `/ext/v1`, OPTIONS cho CORS). Terraform nạp file này vào `aws_api_gateway_rest_api.body`; deployment được kích hoạt lại khi hash của body thay đổi.
- **Lambda:** `nodejs22.x`, `arm64`. `scripts/build-lambda.mjs` dùng esbuild build mỗi `services/*/src/functions/<tên>/handler.ts` thành `dist/<tên>/index.mjs`; Terraform (`archive_file`) nén thư mục đó khi deploy; Lambda tên `clouddrive-{env}-<tên>`. Mọi hàm dùng chung `scripts/build-lambda.mjs` nên tên thư mục hàm phải duy nhất trong cả repo. `sharp` để external và nằm trong layer `services/workers/layers/sharp` (cài bằng `npm install --prefix nodejs --os=linux --cpu=arm64 --libc=glibc sharp`). Nếu sharp lỗi, chuyển riêng worker thumbnail sang `x86_64`.
- **Lambda không đặt trong VPC.** Mọi dịch vụ đều gọi qua endpoint công khai có IAM. Đặt trong VPC sẽ phải trả tiền NAT Gateway, vài chục USD/tháng, vượt ngân sách.
- **CloudFront:** `index.html` có `Cache-Control: no-cache`; tệp JS/CSS có hash trong tên thì `max-age=31536000, immutable`. Deploy xong chỉ cần làm mới `/index.html`.
- **Log:** CloudWatch Logs giữ 14 ngày; log JSON qua Powertools Logger, có `requestId` và `userId`.
- **Cảnh báo:** lỗi Lambda > 0 trong 5 phút; tỉ lệ 5xx > 1%; DLQ > 0; Budgets 10 USD.
- **CI/CD (GitHub Actions + OIDC):**
  - PR: lint → typecheck → test → build → `terraform plan` (dev).
  - Merge `main`: `terraform apply` dev → deploy Lambda → build web → sync S3 → invalidate CloudFront.
  - Prod: `workflow_dispatch` có duyệt qua GitHub Environment.

**Việc phải làm tay (ngoại lệ của quy tắc "chỉ qua Terraform"), Tú làm trong 19–20/10:**

1. Kiểm tra **Service Quotas**: giới hạn Lambda chạy đồng thời (tài khoản mới có thể chỉ 10). Gửi yêu cầu tăng lên 1.000 ngay.
2. Bật R2 trên Cloudflare (cần khai báo phương thức thanh toán), tạo API token cho Terraform.
3. Tạo OAuth client trên Google Cloud ở chế độ Testing, thêm email 3 thành viên và giảng viên.
4. Tạo bucket chứa Terraform state và IAM role cho GitHub OIDC (bootstrap một lần).

---

## 5. Hợp đồng giao tiếp

Hợp đồng nằm trong `packages/contracts/` và **đóng băng tối 21/10**. Sau mốc này chỉ được **thêm** trường hoặc endpoint, không đổi tên hay xoá. Thay đổi phá vỡ cần cả 3 người đồng ý.

### 5.1. Quy ước chung

- **Vỏ phản hồi:** `{ "success": true, "data": … }` hoặc `{ "success": false, "error": { "code": "…", "message": "…", "details": … } }`.
- **Phân trang:** `?limit=50&cursor=…` → `{ items: [...], nextCursor: string | null }`; cursor là `LastEvaluatedKey` mã hoá base64url.
- **Thời gian:** ISO 8601 UTC. **Kích thước:** byte (`sizeBytes`).
- **Kiểu `Node`** trả về:

```ts
type Node = {
  id: string;
  type: "folder" | "file";
  name: string;
  parentId: string | null;
  status: "pending" | "ready" | "trashed";
  moving: boolean;               // true khi đang chuyển kho: giao diện hiện "Đang chuyển"
  sizeBytes?: number;
  mimeType?: string;
  visibility?: "public" | "private";
  publicUrl: string | null;      // chỉ có khi public và ready
  thumbnailUrl: string | null;   // public: URL R2; private: presigned 1 giờ
  createdAt: string;
  updatedAt: string;
};
```

### 5.2. Endpoint

Ký hiệu cột **Kênh**: **W** = web `/v1` (Cognito), **E** = developer `/ext/v1` (API key), **P** = `/v1/public` (không xác thực).

| Phương thức + đường dẫn | Kênh | Mô-đun | Chức năng |
|---|---|---|---|
| `GET /nodes?parentId=&limit=&cursor=` | W, E | M2 | Liệt kê con của thư mục (gốc nếu không có `parentId`); thư mục trước, theo tên |
| `GET /nodes/{id}` | W, E | M2 | Chi tiết + `breadcrumb: {id,name}[]` |
| `POST /folders` `{name, parentId}` | W | M2 | Tạo thư mục |
| `POST /folders/resolve` `{path, create}` | W, E | M2 | Đổi đường dẫn `/a/b` thành `folderId`, tự tạo nếu `create=true`; gọi song song vẫn ra cùng một thư mục |
| `PATCH /nodes/{id}` `{name?, parentId?}` | W | M2 | Đổi tên, di chuyển |
| `DELETE /nodes/{id}` | W, E | M2 | Đưa vào thùng rác |
| `POST /files/upload-url` `{name, sizeBytes, mimeType, parentId, visibility}` | W, E | M3 | Tạo node pending, trả URL single hoặc multipart |
| `POST /files/{id}/parts` `{partNumbers?}` | W, E | M3 | `uploaded` (từ `ListParts`) + URL mới cho các phần còn thiếu |
| `DELETE /files/{id}/upload` | W, E | M3 | Huỷ upload dở, xoá node pending |
| `POST /files/{id}/complete` | W, E | M3 | Hoàn tất, kiểm tra kích thước thật, cộng quota, gửi thumbnail |
| `GET /files/{id}/download-url` | W, E | M3 | `{url, expiresAt}` (5 phút) |
| `PATCH /files/{id}/visibility` `{visibility}` | W | M4 | Đổi chế độ, trả node `moving=true` |
| `POST /files/{id}/shares` `{expiresIn, password?, maxDownloads?}` | W, E | M4 | `expiresIn` ∈ `"1h" \| "1d" \| "7d" \| null` |
| `GET /shares` | W | M4 | Danh sách link của tôi |
| `DELETE /shares/{id}` | W | M4 | Thu hồi link |
| `GET /public/shares/{id}` | P | M4 | `{fileName, sizeBytes, mimeType, expiresAt, remainingDownloads, requiresPassword}` |
| `POST /public/shares/{id}/download` `{password?}` | P | M4 | Kiểm tra, tăng bộ đếm có điều kiện, trả `{url, expiresAt}` |
| `GET /trash` | W | M5 | Danh sách thùng rác |
| `POST /trash/{id}/restore` | W | M5 | Khôi phục |
| `DELETE /trash/{id}` | W | M5 | Xoá vĩnh viễn: trả **202**, đặt `purgeAfter = now` rồi gọi `fn-purge-job` bất đồng bộ (thư mục lớn không kịp xoá trong 29 giây) |
| `GET /me/usage` | W, E | M5 | `{quotaBytes, usedBytes, percent}` |
| `POST /developer/keys` `{name}` | W | M7 | `{id, name, key, prefix, createdAt}` (`key` chỉ trả một lần); tối đa 5 khoá đang hoạt động |
| `GET /developer/keys` | W | M7 | Danh sách khoá (không có giá trị khoá) |
| `DELETE /developer/keys/{id}` | W | M7 | Thu hồi (vô hiệu hoá, giữ thống kê) |
| `GET /developer/usage?days=30` | W | M7 | `[{date, count}]` từ `GetUsage` của Usage Plan |

**Phản hồi của `POST /files/upload-url`:**

```jsonc
// size ≤ 100 MB
{ "fileId": "…", "mode": "single", "url": "https://…", "headers": { "Content-Type": "image/png" }, "expiresAt": "…" }
// headers có thể kèm "Content-Disposition" (tệp HTML/SVG/JS công khai); client gửi nguyên các header này
// size > 100 MB
{ "fileId": "…", "mode": "multipart", "partSize": 10485760, "partCount": 30,
  "parts": [{ "partNumber": 1, "url": "https://…" }, …], "expiresAt": "…" }
```

Client **không cần gửi ETag** khi complete, vì server tự gọi `ListParts`.

### 5.3. Thông điệp SQS (`packages/contracts/src/messages.ts`)

```ts
export type GenerateThumbnail = {
  type: "GENERATE_THUMBNAIL";
  nodeId: string; userId: string;
  location: Location; storageKey: string; mimeType: "image/jpeg" | "image/png" | "image/webp";
  requestedAt: string;
};

export type MoveStorage = {
  type: "MOVE_STORAGE";
  nodeId: string; userId: string;
  from: Location; to: Location;
  reason: "VISIBILITY" | "TRASH" | "RESTORE";
  requestedAt: string;      // worker chỉ chạy khi node.moving = true và node.location = from (mục 3.2)
};
```

| Message | Ai gửi | Khi nào | Ai xử lý |
|---|---|---|---|
| `GENERATE_THUMBNAIL` | Minh (`fn-transfer`) | Complete thành công với ảnh JPEG/PNG/WebP | Tú (`fn-thumbnail`) |
| `MOVE_STORAGE` (VISIBILITY) | Minh (`fn-shares`) | Đổi chế độ tệp ≤ 200 MB | Tú (`fn-move-storage`) |
| `MOVE_STORAGE` (TRASH / RESTORE) | Minh (`fn-nodes`, `fn-trash`) | Tệp công khai (hoặc nằm trong thư mục) vào thùng rác / được khôi phục | Tú (`fn-move-storage`) |

### 5.4. Danh mục mã lỗi (`packages/contracts/src/errors.ts`)

| Mã | HTTP | Ý nghĩa |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Đầu vào sai (zod), `details` liệt kê từng trường |
| `UNAUTHORIZED` | 401 | Thiếu hoặc sai JWT / API key |
| `SHARE_PASSWORD_REQUIRED` | 401 | Link cần mật khẩu |
| `FORBIDDEN` | 403 | Không có quyền với tài nguyên |
| `SHARE_PASSWORD_INVALID` | 403 | Sai mật khẩu link |
| `NOT_FOUND` | 404 | Không tồn tại hoặc không thuộc người gọi |
| `INVALID_MOVE` | 409 | Di chuyển thư mục vào chính nó hoặc thư mục con |
| `NODE_BUSY` | 409 | Node đang `moving` |
| `UPLOAD_INCOMPLETE` | 409 | Gọi complete khi đối tượng hoặc các phần chưa đủ |
| `API_KEY_LIMIT` | 409 | Đã có 5 khoá đang hoạt động |
| `SHARE_EXPIRED` / `SHARE_EXHAUSTED` / `SHARE_REVOKED` | 410 | Link hết hạn / hết lượt / bị thu hồi **hoặc tệp đã bị xoá** |
| `STORAGE_QUOTA_EXCEEDED` | 413 | Vượt 1 GB dung lượng |
| `FILE_TOO_LARGE` | 413 | Tệp > 1 GB |
| `SIZE_MISMATCH` | 422 | Kích thước thật khác kích thước khai báo |
| `VISIBILITY_SIZE_LIMIT` | 422 | Đổi chế độ tệp > 200 MB |
| `TREE_TOO_LARGE` | 422 | Thư mục có > 1.000 node |
| `RATE_LIMITED` | 429 | Vượt 10 yêu cầu/giây (Gateway Response `THROTTLED`) |
| `API_QUOTA_EXCEEDED` | 429 | Vượt 10.000 yêu cầu/tháng (Gateway Response `QUOTA_EXCEEDED`) |
| `SHARE_LOCKED` | 429 | Sai mật khẩu link 10 lần, thử lại sau 15 phút |
| `INTERNAL_ERROR` | 500 | Lỗi không lường trước (có `requestId` để tra log) |
| `NOT_IMPLEMENTED` | 501 | Route có trong hợp đồng nhưng chưa cài đặt (dùng trong giai đoạn xây dựng) |

### 5.5. Đặc tả SDK

```ts
import { CloudDrive, CloudDriveError } from "clouddrive-sdk";

const cd = new CloudDrive({ apiKey: "cd_live_xxx" /*, baseUrl */ });

// file: File | Blob | Uint8Array. Trên Node dùng `await fs.openAsBlob(path)`
await cd.upload(file, { name?, folder: "/products", visibility: "public" | "private", onProgress?, signal? });
// → { id, name, sizeBytes, visibility, url }   (url = null nếu riêng tư)

await cd.share(id, { expiresIn: "1h" | "1d" | "7d" | null, password?, maxDownloads? });
// → { id, link, expiresAt }   (expiresAt = null nếu không hạn)

await cd.list("/products");  // → FileItem[] (tự lấy hết các trang)
await cd.delete(id);         // → true; vào thùng rác, tự xoá hẳn sau 30 ngày
await cd.getUrl(id);         // → link công khai, hoặc link tải 5 phút nếu riêng tư

// Lỗi: CloudDriveError { code, status, message, requestId }
```

- `upload` tự chọn single hoặc multipart theo ngưỡng 100 MB; multipart chạy 3 phần song song, mỗi phần thử lại 3 lần, gọi `parts` khi URL hết hạn.
- **Cảnh báo bảo mật (ghi trong README và báo cáo):** dùng SDK trực tiếp trên trình duyệt sẽ **lộ API key** trong mã frontend. Chỉ nên dùng cho demo hoặc công cụ nội bộ; ứng dụng thật nên gọi SDK từ backend.

---

## 6. Công nghệ và ngôn ngữ

### 6.1. Ngôn ngữ và định dạng

| Ngôn ngữ / định dạng | Dùng ở đâu |
|---|---|
| **TypeScript (strict)** | Web, Lambda, worker, SDK, script; ngôn ngữ chính |
| JavaScript (ES2022) | Bản build của SDK (ESM + CJS), kịch bản k6 |
| HCL | Terraform (AWS, Cloudflare) |
| YAML | `openapi.yaml`, GitHub Actions |
| JSON | Dữ liệu mock, cấu hình, `apigw.openapi.json` (sinh tự động) |
| HTML, CSS (Tailwind) | Giao diện web (SPA) |

### 6.2. Dịch vụ đám mây

| Dịch vụ | Vai trò | Mô-đun |
|---|---|---|
| Amazon S3 + CloudFront (OAC) | Lưu và phân phối web tĩnh qua HTTPS | Web |
| Amazon Cognito | User Pool, Hosted UI, Google IdP, trigger Pre sign-up | M1 |
| Amazon API Gateway (REST) | Cổng API; Cognito authorizer; API key + Usage Plan; Gateway Responses | M1, M7 |
| AWS Lambda (Node.js 22, arm64) | Nghiệp vụ, worker, job định kỳ | M1–M7 |
| Amazon DynamoDB | Metadata single-table, on-demand, TTL | Dữ liệu |
| Amazon SQS (+ DLQ) | Hàng đợi thumbnail và chuyển kho | M6 |
| Amazon EventBridge Scheduler | Job dọn rác 02:00 Asia/Ho_Chi_Minh | M5 |
| Amazon S3 (private) | Tệp riêng tư, SSE-S3 | Dữ liệu |
| Cloudflare R2 | Tệp công khai (public) và thùng rác của tệp công khai (trash) | Dữ liệu |
| AWS Systems Manager Parameter Store | Khoá truy cập R2 (SecureString) | Bảo mật |
| Amazon CloudWatch + AWS Budgets | Log, chỉ số, dashboard, cảnh báo | M8 |
| AWS IAM + GitHub OIDC | Quyền tối thiểu cho từng hàm; CI không dùng access key | Bảo mật |

### 6.3. Thư viện và công cụ

| Nhóm | Công nghệ | Mục đích |
|---|---|---|
| Frontend | React, Vite, React Router, Tailwind CSS | SPA build ra tệp tĩnh |
| Frontend | **TanStack Query** | Cache dữ liệu, tự làm mới (ví dụ trạng thái "Đang chuyển") |
| Frontend | AWS Amplify Auth v6 (`aws-amplify/auth`) | Đăng ký, đăng nhập, lưu phiên |
| Frontend | MSW | Giả lập API bằng mock khi backend chưa xong |
| Frontend | Swagger UI | Tài liệu API cho developer |
| Hợp đồng | **openapi-typescript**, **openapi-fetch** | Sinh kiểu từ `openapi.yaml`; client gọi API có kiểu |
| Hợp đồng | ajv | CI kiểm tra mock khớp schema |
| Backend | AWS SDK for JavaScript v3 (`client-s3`, `lib-storage`, `s3-request-presigner`, `lib-dynamodb`, `client-sqs`, `client-api-gateway`, `client-cognito-identity-provider`) | Gọi dịch vụ AWS và R2 (tương thích S3) |
| Backend | **Powertools for AWS Lambda (TypeScript)**: Logger, Idempotency, Batch | Log JSON, xử lý message an toàn |
| Backend | zod | Kiểm tra đầu vào |
| Backend | bcryptjs, nanoid | Băm mật khẩu link; sinh ID |
| Worker | sharp (layer) | Tạo thumbnail WebP |
| SDK | tsup | Build ESM + CJS + `.d.ts` |
| Đóng gói | esbuild, pnpm workspace | Build Lambda; monorepo |
| Hạ tầng | Terraform ≥ 1.11 (aws ~> 6, cloudflare ~> 5) | Dựng/xoá toàn hệ thống |
| CI/CD | GitHub Actions (OIDC) | Lint → test → build → plan/apply → deploy |
| Chất lượng | ESLint (flat config), Prettier, CODEOWNERS | Quy ước mã, gán người duyệt |
| Kiểm thử | Vitest | Unit test, contract test của adapter, **test tích hợp API trên dev** (`tests/api/`) |
| Kiểm thử | aws-sdk-client-mock | Giả lập DynamoDB, S3, SQS trong unit test |
| Kiểm thử | Playwright | E2E giao diện web |
| Kiểm thử | k6 | Load test |

---

## 7. Cấu trúc mã nguồn và quyền sở hữu

Repo là một **monorepo pnpm**, chia thành 4 nhóm thư mục lớn:

| Nhóm | Là gì | Có được deploy không |
|---|---|---|
| `packages/` | **Thư viện dùng chung**: hợp đồng, tiện ích backend, adapter lưu trữ, SDK | Không deploy riêng; được import vào chỗ khác (SDK thì phát hành npm) |
| `services/` | **Code chạy trên Lambda**: mỗi thư mục con của `functions/` là **một hàm Lambda** | Có — CI build ra `dist/<tên>/index.mjs`, Terraform nén và deploy |
| `apps/` | **Ứng dụng người dùng nhìn thấy**: web React | Có — build ra tệp tĩnh, đẩy lên S3 + CloudFront |
| `infra/` | **Hạ tầng dưới dạng mã** (Terraform) | Là thứ thực hiện việc deploy |

Ngoài ra còn `tests/` (kiểm thử xuyên hệ thống), `docs/` (tài liệu, báo cáo), `scripts/` (công cụ build) và `.github/` (CI/CD).

### 7.1. Toàn cảnh

```
clouddrive/
├─ package.json                  # script chung cho cả repo: lint, typecheck, test, build, gen          (Tú)
├─ pnpm-workspace.yaml           # khai báo các package: packages/*, services/*, apps/*, tests/*, infra/scripts
├─ tsconfig.base.json            # cấu hình TypeScript strict dùng chung, mọi package "extends" file này
├─ eslint.config.js              # luật code chung + luật import một chiều (mục 7.3)
├─ .prettierrc, .nvmrc (22), .gitignore
├─ scripts/
│  └─ build-lambda.mjs           # esbuild: mỗi functions/<tên>/handler.ts → dist/<tên>/index.mjs          (Tú)
├─ .github/                      # CI/CD, CODEOWNERS, mẫu PR                                              (Tú)
│
├─ packages/
│  ├─ contracts/                 # @clouddrive/contracts — HỢP ĐỒNG GIAO TIẾP           (Minh, 3 người duyệt)
│  ├─ core/                      # @clouddrive/core      — tiện ích chung cho mọi Lambda                  (Minh)
│  ├─ storage/                   # @clouddrive/storage   — adapter S3 (Minh) và R2 (Tú)
│  └─ sdk/                       # clouddrive-sdk        — SDK phát hành npm                              (Lợi)
│
├─ services/
│  ├─ api/                       # @clouddrive/api       — API nghiệp vụ M2–M5                            (Minh)
│  ├─ platform/                  # @clouddrive/platform  — API developer (M7) + trigger Cognito (M1)      (Tú)
│  └─ workers/                   # @clouddrive/workers   — worker thumbnail, chuyển kho (M6)              (Tú)
│
├─ apps/
│  └─ web/                       # @clouddrive/web       — ứng dụng web React                             (Lợi)
│
├─ infra/                        # Terraform: bootstrap, modules, envs/dev, envs/prod                     (Tú)
│
├─ tests/
│  ├─ api/                       # test tích hợp API trên môi trường dev thật                            (Minh)
│  ├─ e2e/                       # Playwright, 7 kịch bản mục 10                                          (cả nhóm)
│  └─ load/                      # k6 load test                                                           (Lợi)
│
└─ docs/                         # đặc tả, ghi chú thiết kế, báo cáo, slide                              (cả nhóm)
```

### 7.2. Giải thích từng thư mục

#### `packages/contracts/` — Hợp đồng giao tiếp (Minh, cần 3 người duyệt)

**Để làm gì:** là "luật chung" giữa backend, web và SDK. Ai cũng đọc, nhưng sửa phải qua PR được cả nhóm duyệt. Nếu hai bên hiểu khác nhau về một API, **file này là bên đúng**.

```
packages/contracts/
├─ openapi.yaml              # ĐẶC TẢ GỐC: mọi endpoint, schema, mã lỗi + trường x-cd-module, x-cd-channels
├─ src/
│  ├─ generated/api.ts       # SINH TỰ ĐỘNG từ openapi.yaml (pnpm gen) — KHÔNG sửa tay
│  ├─ types.ts               # đặt tên dễ dùng cho kiểu đã sinh: Node, Share, ApiKey, UploadUrlResponse…
│  ├─ errors.ts              # danh sách ErrorCode (mục 5.4) + HTTP status tương ứng
│  ├─ messages.ts            # kiểu message SQS: GenerateThumbnail, MoveStorage (mục 5.3)
│  ├─ constants.ts           # con số dùng chung: PART_SIZE = 10 MB, MULTIPART_THRESHOLD = 100 MB,
│  │                         #   MAX_FILE_SIZE = 1 GB, QUOTA = 1 GB, VISIBILITY_MOVE_LIMIT = 200 MB…
│  └─ index.ts               # export mọi thứ trên
├─ mocks/                    # <operationId>.json — phản hồi mẫu cho từng endpoint, web dùng qua MSW
├─ scripts/check-mocks.ts    # CI chạy: kiểm tra mọi mock khớp schema trong openapi.yaml (ajv)
└─ env.md                    # danh sách biến môi trường của từng hàm Lambda và ý nghĩa
```

- Web, SDK và backend **đều lấy con số từ `constants.ts`**. Không ai được tự viết `10 * 1024 * 1024` ở chỗ khác.
- Đổi `openapi.yaml` thì phải chạy `pnpm gen`, sửa mock tương ứng và commit cả ba trong cùng một PR.

#### `packages/core/` — Tiện ích chung cho mọi hàm Lambda (Minh)

**Để làm gì:** gom những thứ mà mọi hàm Lambda đều cần, để Minh và Tú **không viết hai lần và không viết lệch nhau**. Quan trọng nhất là `keys.ts` và `repos/`: chỉ ở đây mới biết bản ghi DynamoDB có khoá như thế nào.

```
packages/core/src/
├─ keys.ts        # hàm dựng khoá: userPk(userId), nodeSk(nodeId), parentGsi1(userId, parentId)…
├─ ddb.ts         # DynamoDBDocumentClient dùng chung, helper transaction
├─ repos/         # đọc/ghi bản ghi theo kiểu: nodes.ts, profiles.ts, shares.ts, apiKeys.ts
├─ router.ts      # ánh xạ "METHOD /path" → hàm xử lý; tự bỏ tiền tố /v1, /ext/v1
├─ auth.ts        # getCaller(event) → { userId, channel: "web" | "ext" | "public" }
├─ response.ts    # ok(data) và fail(code, message) theo vỏ { success, data, error }
├─ errors.ts      # class AppError(code): ném ra ở đâu cũng được, router đổi thành phản hồi đúng mã
├─ queue.ts       # gửi message SQS có kiểu (dùng messages.ts)
├─ logger.ts      # Powertools Logger cấu hình sẵn (requestId, userId)
└─ config.ts      # đọc biến môi trường và kiểm tra bằng zod lúc khởi động
```

- **Không ai tự viết chuỗi khoá** kiểu `"USER#" + id` ngoài `keys.ts`.
- Tú cần thêm hàm cho worker (ví dụ `nodes.applyMove`) thì mở PR vào `core/`, Minh duyệt.

#### `packages/storage/` — Adapter lưu trữ (Minh: S3, Tú: R2)

**Để làm gì:** che đi khác biệt giữa S3 và R2. Code nghiệp vụ chỉ gọi `getAdapter(location).presignPut(…)` mà không cần biết tệp đang nằm ở đâu.

```
packages/storage/
├─ src/
│  ├─ adapter.ts           # interface StorageAdapter + type Location (mục 4.2)                     (Minh)
│  ├─ s3.ts                # bản cài đặt cho Amazon S3                                             (Minh)
│  ├─ r2.ts                # bản cài đặt cho Cloudflare R2 (2 bucket: public, trash)                (Tú)
│  ├─ factory.ts           # getAdapter(location); R2_ENABLED=false thì "r2-*" tạm trỏ về S3        (Minh)
│  └─ index.ts
└─ contract-tests/
   └─ adapter.contract.ts  # MỘT bộ test chạy cho MỌI adapter, trên bucket thật của dev            (Minh viết)
```

Adapter nào cũng phải qua hết `contract-tests` mới được merge. Đây là cách chứng minh "đổi nhà cung cấp không làm hỏng hệ thống".

#### `packages/sdk/` — SDK JavaScript (Lợi)

**Để làm gì:** gói `clouddrive-sdk` phát hành lên npm cho developer bên ngoài dùng, chạy được trên trình duyệt và Node.js.

```
packages/sdk/
├─ src/
│  ├─ index.ts             # export CloudDrive, CloudDriveError và các kiểu
│  ├─ client.ts            # class CloudDrive: upload, list, delete, share, getUrl
│  ├─ http.ts              # fetch + header x-api-key + đọc vỏ phản hồi → ném CloudDriveError
│  ├─ upload/              # BỘ MÁY UPLOAD dùng chung với web (xem ghi chú dưới)
│  │  ├─ single.ts         #   PUT một lần, báo %
│  │  ├─ multipart.ts      #   chia phần 10 MB, 3 song song, thử lại 3 lần, xin lại URL khi hết hạn
│  │  └─ index.ts          #   export qua đường dẫn con "clouddrive-sdk/upload"
│  └─ errors.ts
├─ examples/node/, examples/html/   # ví dụ chạy được, dùng trong báo cáo
├─ tsup.config.ts          # build ESM + CJS + .d.ts; noExternal: ["@clouddrive/contracts"]
└─ README.md               # cài đặt, ví dụ, cảnh báo lộ API key trên trình duyệt
```

- **Bộ máy upload viết một lần và dùng cho cả hai nơi.** `upload/` không tự biết cách xác thực mà nhận các hàm gọi API từ bên ngoài. SDK truyền vào hàm gọi bằng API key; web truyền vào hàm gọi bằng JWT. Lợi viết phần này trong T07 và dùng lại ở T15.
- SDK được dùng hằng số và kiểu từ `contracts`; tsup gói thẳng phần đó vào bản build (`noExternal`), nên khi phát hành npm không kéo theo package nội bộ nào. Kiểu công khai của SDK tự định nghĩa và có test kiểm tra khớp với hợp đồng.
- Kiểm tra tên `clouddrive-sdk` trên npm trước. Nếu đã có người dùng thì đổi sang `@<tên-npm>/clouddrive-sdk`.

#### `services/` — Code chạy trên Lambda

**Quy ước chung cho mọi service:**

```
services/<service>/
├─ src/
│  ├─ functions/<tên-hàm>/handler.ts   # MỖI THƯ MỤC = MỘT HÀM LAMBDA, tên Lambda: clouddrive-{env}-<tên-hàm>
│  └─ …                                # code riêng của service
├─ test/                               # unit test Vitest; giả lập AWS bằng aws-sdk-client-mock
└─ package.json                        # "build": "node ../../scripts/build-lambda.mjs"
```

- `handler.ts` chỉ **mỏng**: nhận event, gọi router hoặc logic, trả kết quả. Logic thật nằm ở thư mục khác để unit test không cần giả lập API Gateway.
- Thêm thư mục mới dưới `functions/` là có thêm một file zip. Tú cần khai báo thêm một dòng trong `infra/modules/compute`.

**`services/api/` — API nghiệp vụ M2–M5 (Minh)**

```
services/api/src/
├─ functions/
│  ├─ nodes/handler.ts       # fn-nodes:     /nodes, /folders, /folders/resolve
│  ├─ transfer/handler.ts    # fn-transfer:  /files/upload-url, parts, complete, upload, download-url
│  ├─ shares/handler.ts      # fn-shares:    /files/{id}/shares, /shares, /public/shares, visibility
│  ├─ trash/handler.ts       # fn-trash:     /trash, /me/usage
│  └─ purge-job/handler.ts   # fn-purge-job: EventBridge gọi lúc 02:00
└─ domain/                   # nghiệp vụ thuần, không phụ thuộc API Gateway
   ├─ tree.ts                #   breadcrumb, kiểm tra vòng lặp khi di chuyển, duyệt cây con
   ├─ upload.ts              #   chọn kho, single/multipart, kiểm tra kích thước thật
   ├─ quota.ts               #   cộng/trừ dung lượng có điều kiện
   ├─ share.ts               #   kiểm hạn, mật khẩu, đếm lượt
   └─ trash.ts               #   đưa vào thùng rác, khôi phục, dọn rác
```

**`services/platform/` — Nền tảng developer và xác thực (Tú)**

```
services/platform/src/functions/
├─ developer/handler.ts          # fn-developer: /developer/keys, /developer/usage
└─ cognito-presignup/handler.ts  # fn-cognito-presignup: gộp tài khoản Google với tài khoản email cùng địa chỉ
```

**`services/workers/` — Xử lý nền M6 (Tú)**

```
services/workers/
├─ src/functions/
│  ├─ thumbnail/handler.ts       # nhận GENERATE_THUMBNAIL → sharp → WebP 200 px → ghi thumbnailKey
│  └─ move-storage/handler.ts    # nhận MOVE_STORAGE → copy/stream sang kho đích → cập nhật metadata → xoá bản cũ
└─ layers/sharp/                 # cài sharp cho linux-arm64 vào nodejs/, Terraform nén thành layer
```

#### `apps/web/` — Ứng dụng web (Lợi)

**Để làm gì:** giao diện kiểu Google Drive cho người dùng, trang Developer và trang người nhận link.

```
apps/web/
├─ index.html, vite.config.ts, tailwind.config.ts
├─ public/                       # favicon, ảnh tĩnh
└─ src/
   ├─ main.tsx, App.tsx
   ├─ routes.tsx                 # /, /folders/:id, /shared, /trash, /developer, /developer/docs, /s/:id, /login
   ├─ api/                       # client openapi-fetch gắn JWT; messages.vi.ts đổi mã lỗi → tiếng Việt
   ├─ auth/                      # cấu hình Amplify, AuthProvider, RequireAuth (chặn trang khi chưa đăng nhập)
   ├─ components/                # thành phần giao diện thuần: Button, Modal, Toast, Breadcrumb… (không có nghiệp vụ)
   ├─ features/                  # mỗi tính năng một thư mục, chứa trang + component + hook của riêng nó
   │  ├─ files/                  #   lưới/danh sách, thao tác thư mục, xem trước ảnh/PDF
   │  ├─ upload/                 #   dropzone, hàng đợi upload, lưu tiến độ vào localStorage để tải tiếp
   │  ├─ shares/                 #   hộp thoại chia sẻ, trang "Đã chia sẻ"
   │  ├─ trash/                  #   trang Thùng rác
   │  ├─ quota/                  #   thanh dung lượng, cảnh báo ≥ 90%
   │  ├─ developer/              #   khoá API, biểu đồ lượt gọi, Swagger UI
   │  └─ public-share/           #   trang /s/:id cho người nhận (không cần đăng nhập)
   ├─ mocks/                     # MSW handlers, đọc JSON từ packages/contracts/mocks
   └─ lib/                       # tiện ích: formatBytes, formatDate…
```

Bật mock bằng `VITE_USE_MOCK=true`: web chạy hoàn toàn trên dữ liệu giả, không cần backend. Tuần 1 làm cách này.

#### `infra/` — Hạ tầng (Tú)

**Để làm gì:** mô tả **mọi tài nguyên** AWS và Cloudflare bằng Terraform. Không ai tạo tài nguyên bằng tay trên console, trừ phần `bootstrap/`.

```
infra/
├─ bootstrap/          # chạy MỘT LẦN, state lưu cục bộ: bucket chứa Terraform state, IAM role cho GitHub OIDC
├─ modules/            # các "khối lắp ghép", mỗi module một mảng
│  ├─ database/        #   DynamoDB + 2 GSI + TTL
│  ├─ storage/         #   S3 private, CORS, lifecycle
│  ├─ r2/              #   bucket R2 public + trash, CORS, lifecycle (provider Cloudflare)
│  ├─ auth/            #   Cognito User Pool, Hosted UI, Google IdP, gắn trigger
│  ├─ queues/          #   SQS thumbnail, move-storage + DLQ
│  ├─ compute/         #   mọi hàm Lambda, IAM role từng hàm, layer sharp, nối SQS, lịch EventBridge
│  ├─ api/             #   API Gateway từ apigw.openapi.json, Usage Plan, Gateway Responses, stage
│  ├─ web/             #   S3 web + CloudFront OAC
│  └─ monitoring/      #   dashboard, alarm, Budgets, thời gian giữ log
├─ envs/
│  ├─ dev/             # main.tf gọi các module; backend.tf; terraform.tfvars của dev
│  └─ prod/            # giống dev, khác biến (tên miền, giới hạn, tên bucket)
└─ scripts/
   └─ build-apigw.ts   # đọc packages/contracts/openapi.yaml → sinh apigw.openapi.json cho module api
```

#### `.github/` — CI/CD (Tú)

```
.github/
├─ workflows/
│  ├─ ci.yml             # mọi PR: lint → typecheck → test → build → terraform plan (dev)
│  ├─ deploy-dev.yml     # merge vào main: apply dev → deploy Lambda → build web → sync S3 → làm mới CloudFront
│  └─ deploy-prod.yml    # chạy tay (workflow_dispatch), cần duyệt qua GitHub Environment "prod"
├─ CODEOWNERS            # tự gán người duyệt theo thư mục (mục 7.4)
└─ pull_request_template.md
```

#### `tests/` — Kiểm thử xuyên hệ thống

| Thư mục | Chủ | Để làm gì | Chạy khi nào |
|---|---|---|---|
| `tests/api/` | Minh | Vitest gọi **API dev thật** qua HTTP; mỗi nhóm endpoint một file. Cần `.env.test` (URL API, tài khoản test) | CI sau khi deploy dev |
| `tests/e2e/` | Cả nhóm (Lợi điều phối) | Playwright mở trình duyệt chạy 7 kịch bản ở mục 10 | Tuần 3–4, trước khi demo |
| `tests/load/` | Lợi | k6: `list.js` (100 người dùng ảo gọi danh sách), `upload.js` (50 người dùng ảo upload 1 MB) | Tuần 3, chạy tay |

Unit test **không** nằm ở đây mà nằm trong `test/` của từng package.

#### `docs/` — Tài liệu (cả nhóm)

```
docs/
├─ CloudDrive_DacTa_v2.md   # tài liệu này
├─ bootstrap.md             # các việc phải làm tay một lần (mục 4.5)
├─ design/                  # mỗi người ghi chú thiết kế phần mình ngay khi làm: tu-infra.md, minh-api.md, loi-web.md
├─ report/                  # báo cáo cuối kỳ
└─ slides/
```

### 7.3. Luật import một chiều

Mũi tên `A ← B` nghĩa là **B được import A**. Chiều ngược lại bị cấm và ESLint (`@typescript-eslint/no-restricted-imports`, cấu hình ở `eslint.config.js`) chặn ngay trong CI.

```
contracts  ←  core  ←  storage  ←  services/api, services/platform, services/workers
contracts  ←  sdk  ←  apps/web            (sdk và web không dùng contracts/operations — phần đó chỉ chạy trên Node)
```

- `services/*` **không** import lẫn nhau. Cần dùng chung thì chuyển code đó vào `packages/core`.
- `apps/web` **không** import `services/*`, `core` hay `storage`. Web chỉ nói chuyện với backend qua HTTP.
- `apps/web` được import `clouddrive-sdk/upload` (bộ máy upload dùng chung).

### 7.4. Quyền sở hữu (`CODEOWNERS`)

```
# Thay @minh, @tu, @loi bằng tên GitHub thật
/packages/contracts/          @minh @tu @loi
/packages/core/               @minh
/packages/storage/            @minh
/packages/storage/src/r2.ts   @tu
/packages/sdk/                @loi
/services/api/                @minh
/services/platform/           @tu
/services/workers/            @tu
/apps/web/                    @loi
/infra/                       @tu
/.github/                     @tu
/scripts/                     @tu
/package.json                 @tu
/pnpm-workspace.yaml          @tu
/tests/api/                   @minh
/tests/load/                  @loi
/tests/e2e/                   @minh @tu @loi
/docs/                        @minh @tu @loi
```

- Người không phải chủ **vẫn được mở PR** vào thư mục của người khác (ví dụ Tú thêm hàm vào `core`), nhưng chủ sở hữu phải duyệt.
- GitHub chỉ đòi **một** người trong danh sách duyệt. Luật "PR chạm `packages/contracts/` cần cả hai người còn lại duyệt" là quy ước nhóm. Người merge phải kiểm tra trước khi bấm merge.

### 7.5. "Tôi muốn … thì sửa ở đâu?"

| Muốn làm | Các bước, theo thứ tự |
|---|---|
| **Thêm một endpoint** | 1. `packages/contracts/openapi.yaml`: thêm path, schema, `operationId`, `x-cd-module`, `x-cd-channels` → 2. thêm mock → 3. `pnpm gen` → 4. PR hợp đồng, cả nhóm duyệt → 5. viết xử lý trong `services/<…>` → 6. `build-apigw.ts` tự thêm route vào API Gateway, không cần sửa Terraform → 7. web/SDK gọi bằng kiểu vừa sinh |
| Thêm trường vào `Node` | `openapi.yaml` → `pnpm gen` → `packages/core/src/repos/nodes.ts` → cập nhật mock |
| Thêm mã lỗi | `packages/contracts/src/errors.ts` + `openapi.yaml` → `apps/web/src/api/messages.vi.ts` (câu tiếng Việt) |
| Đổi một giới hạn (kích thước phần, quota…) | Chỉ sửa `packages/contracts/src/constants.ts` |
| Thêm biến môi trường | `packages/contracts/env.md` → `packages/core/src/config.ts` → `infra/modules/compute` |
| Thêm một hàm Lambda | Tạo `services/<…>/src/functions/<tên>/handler.ts` → nhờ Tú khai báo trong `infra/modules/compute` |
| Thêm loại message SQS | `packages/contracts/src/messages.ts` (PR hợp đồng) → bên gửi dùng `packages/core/src/queue.ts` → worker xử lý → Tú thêm hàng đợi nếu cần |
| Thêm một trang web | `apps/web/src/features/<tên>/` → khai báo trong `routes.tsx` |
| Thêm tài nguyên AWS / Cloudflare | `infra/modules/<…>` → dùng trong `infra/envs/dev` (và `prod`) → PR có `terraform plan` |

### 7.6. Lệnh hay dùng

```bash
pnpm install                              # cài toàn bộ repo
pnpm gen                                  # sinh lại kiểu TypeScript từ openapi.yaml
pnpm lint && pnpm typecheck && pnpm test  # giống những gì CI chạy
pnpm --filter @clouddrive/web dev         # chạy web (VITE_USE_MOCK=true để dùng mock)
pnpm --filter @clouddrive/api test        # chỉ test một package
pnpm --filter "./services/**" build       # build mọi hàm Lambda ra services/*/dist/<tên>/index.mjs
```

---

## 8. Phân công nhiệm vụ

1 ngày công = 4 giờ. Mỗi người **20 ngày công**: 14,5 ngày xây dựng (Tuần 1–2, khoảng 29 giờ/tuần) + 5,5 ngày kiểm thử, báo cáo (Tuần 3–4, khoảng 11 giờ/tuần).

### 8.1. Tổng hợp

| Thành viên | Vai trò | T1–T2 | T3–T4 | Tổng |
|---|---|---|---|---|
| Phạm Đình Tú | Hạ tầng, CI/CD, worker, R2, backend developer, giám sát | 14,5 | 5,5 | 20 |
| Nguyễn Nhật Minh (NT) | Hợp đồng, backend nghiệp vụ M2–M5, kiểm thử API, điều phối | 14,5 | 5,5 | 20 |
| Doãn Duy Lợi | Web, SDK, tài liệu API, load test, E2E | 14,5 | 5,5 | 20 |
| **Tổng** | | **43,5** | **16,5** | **60** |

### 8.2. Phân bổ theo tuần

| | Tuần 1 (19–25/10) | Tuần 2 (26/10–01/11) | Tuần 3 (02–08/11) | Tuần 4 (09–15/11) |
|---|---|---|---|---|
| **Tú** | T01, T02a, T02b, T02c, T08, T14a (bắt đầu) | T14a, T12, T10, T13 | T17, T18 | T18, T20 |
| **Minh** | T03, T05, T06 (single) | T06 (multipart), T09, T11 | T19b, T18 | T18, T20 |
| **Lợi** | T04, T07 (trên mock) | T07 + T09w nối API thật, T14b, T15, T16 | T19, T18 | T18, T20 |
| Ngày công | 7,25 / người | 7,25 / người | 3 / người | 2,5 / người |

### 8.3. Phạm Đình Tú — Hạ tầng, worker, đa đám mây (20 ngày công)

**Thư mục sở hữu:** `infra/`, `.github/`, `scripts/`, tệp cấu hình gốc (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`), `services/platform/`, `services/workers/`, `packages/storage/src/r2.ts`.

| Mã | Hạng mục | Ngày công | Tuần | Tiêu chí hoàn thành |
|---|---|---|---|---|
| T01 | Dựng khung monorepo theo mục 7 (mọi package rỗng build được), ESLint flat config + luật import một chiều (7.3), Prettier, `tsconfig.base.json`, `scripts/build-lambda.mjs`, CODEOWNERS (7.4), bảo vệ `main`; **các việc làm tay ở mục 4.5** | 0,5 | 1 (19–20/10) | `pnpm build` chạy được trên repo khung; import sai chiều bị CI chặn; không push thẳng vào `main`; đã gửi yêu cầu tăng quota Lambda |
| T02a | Terraform nền: backend S3 (`use_lockfile`), S3 private (chặn public, SSE, CORS, lifecycle), S3 + CloudFront OAC (SPA fallback), DynamoDB + 2 GSI + TTL, SSM, Budgets, log retention, IAM cho từng hàm | 2 | 1 | `terraform apply` từ đầu < 15 phút, `destroy` sạch |
| T02b | Cognito User Pool + Hosted UI + Google IdP + **trigger Pre sign-up gộp tài khoản** | 1 | 1 | Đăng nhập email và Google cùng email ra cùng `sub` |
| T02c | API Gateway sinh từ OpenAPI (`build-apigw.ts`), Cognito authorizer, Gateway Responses (vỏ chung + CORS), stage `dev`, Usage Plan, throttle `/v1/public`, EventBridge Scheduler | 1,5 | 1 | Gọi được `/v1` bằng JWT; lỗi 401/429 có header CORS và đúng vỏ |
| T08 | GitHub Actions + OIDC: PR chạy lint, typecheck, test, build, plan; merge `main` → apply dev, deploy Lambda, build web, sync S3, invalidate CloudFront; workflow prod có duyệt | 1,5 | 1 | Merge PR thì dev cập nhật < 10 phút, không thao tác tay |
| T14a | Backend developer: tạo khoá `cd_live_…` (`CreateApiKey` + gắn Usage Plan + lưu `APIKEY#`, tối đa 5 khoá), liệt kê, thu hồi (vô hiệu hoá), thống kê 30 ngày (`GetUsage`) | 1,5 | 1–2 | Khoá mới gọi được `/ext/v1`; khoá thu hồi bị chặn; vượt hạn mức trả 429 `RATE_LIMITED` |
| T12 | Cloudflare R2: Terraform (bucket public với `r2.dev`, bucket trash, CORS, lifecycle), token vào SSM; `r2.ts` đủ giao diện adapter (multipart, `listParts`, `copyFrom` giữa hai bucket R2) | 2,5 | 2 | Contract test adapter xanh với R2; link ảnh công khai mở được |
| T10 | Hàng đợi `thumbnail` + DLQ; worker sharp → WebP rộng 200 px, ghi `thumbnailKey` có điều kiện | 2 | 2 | Ảnh 5 MB có thumbnail < 10 giây; message lỗi vào DLQ sau 3 lần |
| T13 | Hàng đợi `move-storage` + DLQ; worker MOVE_STORAGE: khác nhà cung cấp thì stream, cùng R2 thì `copyFrom`; copy cả thumbnail; cập nhật metadata có điều kiện `moving`/`location` (mục 3.2); xoá bản cũ; Powertools Idempotency; `maximum_concurrency` | 2 | 2 | Đổi chế độ tệp 50 MB < 1 phút; vào thùng rác thì link R2 tắt, khôi phục thì bật lại; chạy lại message không lỗi |
| T17 | Dashboard CloudWatch, cảnh báo (lỗi, 5xx, DLQ, Budgets), chụp số liệu cho báo cáo | 0,5 | 3 | Có ảnh dashboard và số liệu chi phí thật |
| T18 | E2E luồng R2, thumbnail, đổi chế độ, dọn rác; sửa lỗi hạ tầng; **dựng prod** | 3 | 3–4 | Kịch bản mục 10 chạy xanh trên prod |
| T20 | Báo cáo phần hạ tầng / đa đám mây, slide kiến trúc | 2 | 4 | Đã ráp vào báo cáo chung |
| | **Tổng** | **20** | | |

**Bàn giao:**

| Ngày | Bàn giao | Cho ai |
|---|---|---|
| 22/10 | DynamoDB, S3 private, Cognito (email + Google), CloudFront | Minh, Lợi |
| 24/10 | API Gateway + CI/CD chạy trên dev | Minh, Lợi |
| 27/10 | API developer | Lợi |
| 29/10 | Adapter R2 + bucket R2 | Minh |
| 31/10 | Worker thumbnail | Minh, Lợi |
| 01/11 | Worker MOVE_STORAGE | Minh, Lợi |

**Cần từ người khác:** `openapi.yaml` có trường `x-cd-*`, interface adapter, `messages.ts` (Minh, 21/10); bản đầu của `packages/core` (Minh, 22/10); message thumbnail thật (Minh, 27/10); MOVE_STORAGE thật (Minh, 30/10).

### 8.4. Nguyễn Nhật Minh — Hợp đồng, backend nghiệp vụ, điều phối (20 ngày công)

**Thư mục sở hữu:** `packages/contracts/` (cần 3 người duyệt), `packages/core/`, `packages/storage/` (trừ `r2.ts`), `services/api/`, `tests/api/`.

| Mã | Hạng mục | Ngày công | Tuần | Tiêu chí hoàn thành |
|---|---|---|---|---|
| T03 | Hợp đồng (`packages/contracts`): `openapi.yaml` (đủ endpoint mục 5.2, trường `x-cd-*`), sinh kiểu bằng `openapi-typescript`, `errors.ts`, `messages.ts`, `constants.ts`, `env.md`, mock JSON cho mỗi endpoint + CI kiểm tra mock bằng ajv; interface adapter + bộ contract test | 2 | 1 (19–21/10) | Cả nhóm duyệt tối 21/10; web của Lợi chạy được trên mock |
| T05 | `packages/core` (`keys.ts`, `repos/`, router, xác định người gọi bằng JWT hoặc `apiKeyId`, vỏ phản hồi, `AppError`, Logger, config) — **bàn giao bản đầu cho Tú 22/10**; API thư mục/tệp (`fn-nodes`): tạo hồ sơ quota lười, zod; liệt kê (50/trang, cursor), chi tiết + breadcrumb, tạo thư mục, `folders/resolve`, đổi tên, di chuyển (kiểm tra vòng lặp), xoá vào thùng rác (duyệt cây, gửi MOVE_STORAGE) | 3 | 1 | Unit test cho mọi handler; `tests/api` xanh trên dev |
| T06 | Truyền tệp (`fn-transfer`): `s3.ts` (multipart, `listParts`); `upload-url`, `parts`, huỷ upload, `complete` (`ListParts`, `CompleteMultipartUpload`, `HeadObject`, transaction quota, gửi thumbnail), `download-url` | 5 | 1–2 | Tải lên 10 MB và 300 MB thành công; tải tiếp sau khi tải lại trang; vượt quota trả 413 (kể cả 5 upload song song); khai sai kích thước trả 422; gọi complete 2 lần không cộng quota 2 lần |
| T09 | Chia sẻ + đổi chế độ (`fn-shares`): tạo link (bcryptjs), danh sách, thu hồi; 2 endpoint công khai (kiểm hạn, mật khẩu, tăng bộ đếm có điều kiện); `PATCH visibility` (đặt `moving` + MOVE_STORAGE, chặn > 200 MB) | 2,5 | 2 | Hết hạn / hết lượt / thu hồi / tệp đã xoá trả 410 đúng mã; sai mật khẩu trả 403, sai 10 lần trả 429 `SHARE_LOCKED` |
| T11 | Thùng rác + quota (`fn-trash`, `fn-purge-job`): danh sách, khôi phục (về gốc nếu cha không còn), xoá vĩnh viễn, `me/usage`; job dọn mục quá 30 ngày và upload pending quá 24 giờ | 1,5 | 2 | Khôi phục giữ vị trí; job với ngày giả lập 31 ngày xoá đúng, quota giảm |
| L | Điều phối nhóm trong 2 tuần xây dựng | 0,5 | 1–2 | Bảng tiến độ cập nhật mỗi tối |
| T19b | So sánh chi phí S3 và R2 theo bảng giá công bố, 3 kịch bản | 0,5 | 3 | Bảng có nguồn giá và ngày tra cứu |
| T18 | Dẫn kiểm thử tích hợp: kế hoạch, `tests/api` chạy trong CI, phân lỗi về chủ sở hữu, sửa lỗi API | 3 | 3–4 | Danh sách lỗi đóng trước 11/11 |
| T20 | Ráp báo cáo cuối kỳ, slide mở đầu, dẫn demo | 2 | 4 | Báo cáo nộp 15/11 |
| | **Tổng** | **20** | | |

**Nhiệm vụ nhóm trưởng:**
- Họp 30 phút tối thứ Hai 19/10 và 26/10.
- Các tối khác, mỗi người báo 3 dòng trong nhóm chat: đã xong, mai làm, đang vướng.
- Quản lý bảng GitHub Projects; duyệt mọi thay đổi hợp đồng.
- Rà giữa kỳ tối 28/10; tuyên bố đóng băng tính năng 01/11.
- Dẫn kiểm thử và nộp báo cáo.

**Bàn giao:**

| Ngày | Bàn giao | Cho ai |
|---|---|---|
| 21/10 | Hợp đồng + mock + interface adapter + contract test | Tú, Lợi |
| 22/10 | Bản đầu `packages/core` (`keys.ts`, `repos/`, router, auth, response, logger) | Tú |
| 24/10 | API thư mục trên dev | Lợi |
| 27/10 | Upload single + message thumbnail thật | Lợi, Tú |
| 29/10 | Multipart (kể cả `parts`, huỷ upload) | Lợi |
| 30/10 | Chia sẻ + đổi chế độ + MOVE_STORAGE thật | Lợi, Tú |
| 01/11 | Thùng rác, quota, job dọn rác | Lợi |

**Cần từ người khác:** DynamoDB, Cognito (Tú, 22/10); API Gateway + CI/CD (Tú, 24/10); adapter R2 (Tú, 29/10). Trước 29/10 đặt `R2_ENABLED=false` để tệp công khai tạm lưu trên S3.

### 8.5. Doãn Duy Lợi — Web, SDK, tài liệu API, load test (20 ngày công)

**Thư mục sở hữu:** `apps/web/`, `packages/sdk/`, `tests/load/`; điều phối `tests/e2e/`.

| Mã | Hạng mục | Ngày công | Tuần | Tiêu chí hoàn thành |
|---|---|---|---|---|
| T04 | Khung web: Vite + React + TS + Tailwind + React Router + TanStack Query; Amplify Auth v6 (email có mã, nút Google); bố cục kiểu Drive; client `openapi-fetch` đổi mã lỗi (mục 5.4) thành thông báo tiếng Việt; MSW nạp mock | 2,75 | 1 | Đăng nhập email và Google trên dev; mọi màn hình chạy với mock |
| T07 | Quản lý tệp: lưới/danh sách, breadcrumb, sắp xếp, tạo/đổi tên/di chuyển/xoá; dropzone nhiều tệp + chọn chế độ; **bộ máy upload viết trong `packages/sdk/src/upload/`** (dùng chung với SDK): XHR có %, multipart 10 MB, 3 song song, thử lại 3 lần; web **lưu `fileId` vào localStorage để tải tiếp qua `POST parts`**; sao chép link; xem trước ảnh, PDF; thumbnail | 4,25 | 1–2 | 20 ảnh cùng lúc không treo; tệp 300 MB tải tiếp sau khi ngắt mạng và sau khi tải lại trang |
| T09w | Chia sẻ, thùng rác, quota: hộp thoại chia sẻ; trang "Đã chia sẻ"; trang người nhận `/s/:id` (thông báo theo mã 410); trang Thùng rác; thanh và cảnh báo dung lượng; nút đổi chế độ (vô hiệu khi > 200 MB) + trạng thái "Đang chuyển" (tự làm mới) | 3 | 1–2 | Mở link ở tab ẩn danh tải được; đổi chế độ thấy link bật/tắt |
| T14b | Trang Developer: tạo khoá (hiện một lần + nút sao chép), danh sách, thu hồi, biểu đồ lượt gọi 30 ngày, mã mẫu cài SDK | 1 | 2 | Tạo khoá trên web rồi dùng ngay trong SDK |
| T15 | SDK theo mục 5.5: tsup ra ESM + CJS + `.d.ts`; `CloudDriveError`; README (kèm cảnh báo lộ key trên trình duyệt), ví dụ Node và HTML; phát hành npm | 3 | 2 | Đoạn mã mẫu trong báo cáo chạy nguyên văn với API dev |
| T16 | Trang `/developer/docs` bằng Swagger UI, đọc `openapi.yaml` (chỉ phần `/ext/v1`) | 0,5 | 2 | Gọi thử endpoint bằng API key trên trang |
| T19 | Load test k6: 100 người dùng ảo gọi `GET /nodes` trong 5 phút; 50 người dùng ảo xin `upload-url` rồi PUT 1 MB; ghi p95, tỉ lệ lỗi, số Lambda đồng thời (người dùng test tạo bằng `AdminCreateUser`) | 0,5 | 3 | Bảng kết quả + ảnh CloudWatch trong báo cáo |
| T18 | Playwright cho luồng web chính + test SDK; sửa lỗi giao diện | 3 | 3–4 | Kịch bản mục 10 chạy xanh |
| T20 | Báo cáo phần giao diện / SDK, slide demo, video demo dự phòng | 2 | 4 | Video demo ≤ 5 phút |
| | **Tổng** | **20** | | |

**Bàn giao:** bản web trên dev mỗi tối qua CI; SDK chạy với API thật (31/10); kết quả load test (Tuần 3).

**Cần từ người khác:** hợp đồng + mock (Minh, 21/10); Cognito + Google (Tú, 22/10); API thật theo lịch bàn giao của Minh; API developer (Tú, 27/10).

### 8.6. Bốn tính năng mở rộng theo thư mục sở hữu

| Tính năng | Tú | Minh | Lợi |
|---|---|---|---|
| Đăng nhập Google (gộp tài khoản) | Google IdP + trigger Pre sign-up (T02b) | — | Nút Google (T04) |
| Tự dọn thùng rác sau 30 ngày | EventBridge Scheduler (T02c) | Job `fn-purge-job` (T11) | — |
| Đổi công khai ↔ riêng tư | Worker MOVE_STORAGE (T13) | `PATCH visibility` (T09) | Nút + "Đang chuyển" (T09w) |
| Multipart > 100 MB (tải tiếp được) | Multipart trong `r2.ts` (T12) | Multipart trong `s3.ts` + API `parts` (T06) | Chia phần ở web và SDK (T07, T15) |

### 8.7. Mốc tiến độ

| Thời điểm | Kết quả cần đạt |
|---|---|
| Thứ Hai 19/10 – Thứ Ba 20/10 | Họp khởi động; Tú xong các việc làm tay (quota Lambda, R2, Google OAuth, bootstrap state/OIDC) |
| **Thứ Tư 21/10** | **Đóng băng hợp đồng:** OpenAPI, mã lỗi, message SQS, adapter + contract test, mock; cả nhóm duyệt |
| Thứ Năm 22/10 | DynamoDB, S3, Cognito (email + Google) trên dev |
| Chủ nhật 25/10 | API Gateway + CI/CD chạy; đăng nhập email và Google; API thư mục trên dev |
| **Thứ Tư 28/10** | Rà giữa kỳ; quyết định lùi tính năng nếu trễ (mục 11.1) |
| **Chủ nhật 01/11** | **Đóng băng tính năng:** mọi tính năng chạy trên dev, kể cả SDK |
| Thứ Tư 11/11 | 7 kịch bản mục 10 xanh trên prod; lỗi chính đã đóng; số liệu đo xong |
| **Chủ nhật 15/11** | Nộp báo cáo, slide, video demo; tập demo xong |

---

## 9. Quy tắc làm việc chung

- **Nhánh `main` được bảo vệ:** chỉ merge qua PR, CI phải xanh. Nhánh đặt tên `<tên>/<mã>-<mô-tả>`, ví dụ `tu/T02a-terraform-core`.
- PR nhỏ, một người khác duyệt; **PR chạm `packages/contracts/` cần cả hai người còn lại duyệt** (người merge tự kiểm tra, vì GitHub chỉ đòi một người trong CODEOWNERS).
- Import đúng chiều theo mục 7.3; muốn dùng chung code giữa các service thì đưa vào `packages/core`.
- PR đổi `openapi.yaml` phải đổi mock cùng lúc và chạy lại `pnpm gen`; CI kiểm tra mock khớp schema và kiểu đã sinh không lệch.
- Rebase lên `main` mỗi sáng; squash merge; commit theo Conventional Commits (`feat`, `fix`, `chore`, `docs`, `test`).
- **Không sửa tay tài nguyên AWS/Cloudflare trên console**, trừ 4 việc bootstrap ở mục 4.5 (ghi lại trong `docs/bootstrap.md`).
- **Định nghĩa "xong":** mã đúng thư mục chủ sở hữu và đã merge; có unit test, CI xanh; đã deploy lên dev và chạy thật; đạt tiêu chí hoàn thành; đã báo cho người phụ thuộc.
- Mỗi người ghi chú thiết kế phần mình vào `docs/` ngay khi làm.
- **Commit bằng tài khoản của chính mình.** Trước khi commit lần đầu, kiểm tra `git config user.name` và `git config user.email`; email phải được thêm vào tài khoản GitHub (Settings → Emails) để commit được tính cho bạn.
- **Dùng công cụ AI thì không để công cụ ký tên vào commit/PR** (dòng `Co-Authored-By`, "Generated with…"). Mỗi người **tự cài trên máy mình**:
  - Claude Code: thêm vào `~/.claude/settings.json` (Windows: `C:\Users\<tên>\.claude\settings.json`):
    ```json
    "attribution": { "commit": "", "pr": "", "sessionUrl": false }
    ```
  - Công cụ khác (Copilot, Cursor…): tắt tính năng tương tự trong cài đặt của công cụ đó.
  - Thư mục `.claude/` đã nằm trong `.gitignore`; không commit cấu hình công cụ cá nhân lên repo.

---

## 10. Kịch bản kiểm thử tích hợp

Cả nhóm chạy xanh **7 kịch bản** trước **thứ Tư 11/11/2026** (trên prod):

1. **Đăng nhập:** đăng ký email, nhập mã xác thực, vào "Drive của tôi"; đăng xuất; đăng nhập Google **cùng email** → thấy đúng Drive cũ.
2. **Tệp công khai:** tạo thư mục lồng nhau, tải ảnh công khai, sao chép link R2 và mở ở tab ẩn danh; thumbnail hiện trong chế độ lưới.
3. **Multipart:** tải tệp riêng tư 300 MB; ngắt mạng ở khoảng 40% rồi bật lại → tải tiếp; tải lại trang → tải tiếp từ các phần đã lên; dung lượng đã dùng tăng đúng 300 MB.
4. **Chia sẻ:** tạo link có mật khẩu, 1 lượt tải; sai mật khẩu → 403; lượt thứ hai → 410 `SHARE_EXHAUSTED`.
5. **Đổi chế độ:** đổi ảnh công khai sang riêng tư → link R2 không còn mở được, tệp vẫn tải được qua link chia sẻ.
6. **Thùng rác:** xoá ảnh công khai → link R2 không mở được; khôi phục → link mở lại, đúng thư mục cũ; xoá lại rồi chạy job dọn rác với ngày giả lập 31 ngày → tệp biến mất, dung lượng giảm.
7. **Developer:** tạo API key trên trang Developer, chạy đoạn mã SDK mẫu để upload vào `/products` và chia sẻ; bắn vượt 10 yêu cầu/giây → nhận 429 `RATE_LIMITED`.

---

## 11. Rủi ro và phương án dự phòng

### 11.1. Thứ tự lùi tính năng

Nếu buổi rà 28/10 cho thấy nhóm không giữ được nhịp khoảng 29 giờ/tuần, nhóm trưởng lùi tính năng theo thứ tự dưới đây. Tính năng bị lùi được làm trong Tuần 3 nếu còn thời gian; nếu không, báo cáo trình bày ở mức thiết kế.

| Thứ tự | Tính năng | Tiết kiệm (ngày công) | Phương án thay thế |
|---|---|---|---|
| 1 | Swagger UI | 0,5 | Cung cấp `openapi.yaml` + ví dụ `curl` trong README |
| 2 | Tự dọn thùng rác sau 30 ngày | 0,5 | Thùng rác chỉ xoá thủ công |
| 3 | Đăng nhập Google | 1 | Chỉ đăng nhập email |
| 4 | Multipart > 100 MB | 2,5 | Giới hạn 100 MB/tệp, một lần PUT |
| 5 | Đổi công khai ↔ riêng tư | 3 | Chọn chế độ lúc tải lên; tệp công khai vào thùng rác vẫn chuyển sang R2 trash |

**Không bao giờ cắt:** upload qua presigned URL, R2 cho tệp công khai, thumbnail qua SQS, chia sẻ có hạn / mật khẩu / số lượt, thùng rác, quota, API key + Usage Plan, SDK.

### 11.2. Rủi ro

| Rủi ro | Phương án xử lý | Người xử lý |
|---|---|---|
| Tài khoản AWS mới bị giới hạn Lambda chạy đồng thời (có thể chỉ 10) | Gửi yêu cầu tăng ngay 19–20/10; nếu chưa được duyệt thì load test ở mức thấp hơn và ghi rõ trong báo cáo | Tú |
| Cognito chỉ gửi khoảng 50 email/ngày (mặc định) | Người dùng test và load test tạo bằng `AdminCreateUser`; chỉ dùng email thật cho demo | Tú, Lợi |
| Không bật được R2 hoặc không có tên miền | Dùng URL `r2.dev`; tệ nhất đặt `R2_ENABLED=false`, hệ thống chạy đủ trên S3 | Tú |
| Google OAuth cần màn hình đồng ý được duyệt | Chế độ Testing, thêm email 3 thành viên và giảng viên | Tú |
| Hợp đồng sai, phát hiện muộn khi tích hợp | Đóng băng 21/10; kiểu sinh từ OpenAPI; CI kiểm tra mock; contract test cho adapter | Minh |
| sharp không chạy trên Lambda | Layer build sẵn cho `linux-arm64`; chuyển worker sang `x86_64`; tệ nhất chỉ tạo thumbnail JPEG/PNG | Tú |
| Phát sinh chi phí ngoài dự kiến | Budgets 10 USD (cảnh báo 50/80/100%); log giữ 14 ngày; `terraform destroy` môi trường dev sau 15/11 | Tú |
| Lộ API key khi dùng SDK trên trình duyệt | Ghi rõ giới hạn trong README và báo cáo; khoá thu hồi được ngay; Usage Plan chặn lạm dụng | Lợi, Tú |
| Dò mật khẩu link chia sẻ | Throttle `/v1/public`; bcrypt cost 10; mã link 12 ký tự | Minh, Tú |
| Lỗi chiếm hết thời gian viết báo cáo | Mỗi người ghi chú thiết kế vào `docs/` ngay khi làm | Cả nhóm |
