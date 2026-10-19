# CloudDrive

Hệ thống lưu trữ và chia sẻ tệp đa đám mây (AWS S3 + Cloudflare R2) theo kiến trúc serverless —
Nhóm 4, môn Điện toán đám mây (INT3319), Trường ĐH Công nghệ – ĐHQGHN.

**Thành viên nhóm:** Nguyễn Nhật Minh (nhóm trưởng), Phạm Đình Tú, Doãn Duy Lợi.

Đặc tả, thiết kế và phân công: [docs/CloudDrive_DacTa_v2.md](docs/CloudDrive_DacTa_v2.md).
Mục 7 giải thích từng thư mục và "muốn sửa X thì sửa ở đâu".

## Bắt đầu

Cần **Node.js ≥ 22** và **pnpm 12** (bật một lần: `corepack enable pnpm`; nếu báo thiếu quyền trên
Windows thì `corepack enable pnpm --install-directory "%APPDATA%\npm"`).

```bash
pnpm install
pnpm test                              # unit test toàn repo
pnpm --filter @clouddrive/web dev      # web trên http://localhost:5173
```

Chạy web trên dữ liệu giả (chưa cần backend): sao chép `apps/web/.env.example` thành
`apps/web/.env.local`, để `VITE_USE_MOCK=true`.

## Lệnh hay dùng

| Lệnh                                 | Việc                                                                  |
| ------------------------------------ | --------------------------------------------------------------------- |
| `pnpm gen`                           | Sinh lại kiểu TypeScript từ `packages/contracts/openapi.yaml`         |
| `pnpm lint` / `pnpm format`          | ESLint (kể cả luật import một chiều) / Prettier                       |
| `pnpm typecheck`                     | Kiểm tra kiểu mọi package                                             |
| `pnpm test`                          | Unit test mọi package                                                 |
| `pnpm build`                         | Build hàm Lambda (`services/*/dist`), SDK, web                        |
| `pnpm build:apigw`                   | Sinh định nghĩa API Gateway từ `openapi.yaml`                         |
| `pnpm --filter <tên-package> <lệnh>` | Chạy lệnh cho một package, ví dụ `pnpm --filter @clouddrive/api test` |

## Cấu trúc

```
packages/   contracts (hợp đồng API) · core (tiện ích Lambda) · storage (S3/R2) · sdk (npm)
services/   api (M2–M5) · platform (M1, M7) · workers (M6)   — mỗi functions/<tên> là 1 hàm Lambda
apps/web/   ứng dụng React
infra/      Terraform
tests/      api · e2e · load
docs/       đặc tả, báo cáo
```

## Quy ước

- Nhánh `main` chỉ nhận code qua Pull Request, CI phải xanh.
- Commit theo Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`.
- Chỉ sửa thư mục mình sở hữu (bảng ở mục 7.4 của đặc tả); `packages/contracts` cần cả nhóm đồng ý.
