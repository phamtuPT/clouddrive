# infra/ — Terraform (Tú)

```
bootstrap/        chạy MỘT LẦN: bucket chứa state + IAM role cho GitHub Actions (OIDC)
modules/stack     ghép toàn bộ hệ thống cho một môi trường
modules/*         database, storage, web, queues, compute, auth, api, monitoring, r2 (T12)
envs/dev          gọi modules/stack với biến của dev
envs/prod         như dev, khác biến (protect_data = true), dựng ở Tuần 3
scripts/          build-apigw.ts: openapi.yaml → modules/api/apigw.openapi.json
```

Hướng dẫn từng bước lần đầu (cài công cụ, bootstrap, apply, bật Google): **[docs/bootstrap.md](../docs/bootstrap.md)**.

## Hằng ngày

```bash
pnpm build && pnpm build:apigw          # Terraform đọc services/*/dist và apigw.openapi.json
cd infra/envs/dev
terraform init -backend-config=backend.hcl
terraform plan
terraform apply
```

Sau khi bật tự deploy, chỉ cần đẩy code lên `main`: `.github/workflows/deploy-dev.yml` làm mọi việc trên.

## Tài nguyên tạo ra (mỗi môi trường)

| Module     | Tài nguyên                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| database   | DynamoDB `clouddrive-{env}` (PK/SK + GSI1 + GSI2, TTL, on-demand)                                                            |
| storage    | S3 `clouddrive-{env}-private-{account}`: chặn public, chỉ HTTPS, CORS, huỷ multipart dở sau 1 ngày                           |
| web        | S3 web + CloudFront (OAC, SPA fallback 403/404 → index.html)                                                                 |
| queues     | SQS `thumbnail`, `move-storage` + DLQ (3 lần)                                                                                |
| compute    | 9 hàm Lambda `clouddrive-{env}-<tên>` (Node.js 22, arm64), IAM riêng từng hàm, log 14 ngày, SQS → worker, lịch dọn rác 02:00 |
| auth       | Cognito User Pool + Hosted UI + Google (khi có client id) + trigger gộp tài khoản                                            |
| api        | API Gateway REST từ OpenAPI, stage, throttle, Usage Plan 10 rps / 10.000 yêu cầu/tháng                                       |
| monitoring | Budget 10 USD (khi có email), cảnh báo DLQ                                                                                   |
| r2         | Khi có `cloudflare_account_id`: R2 `clouddrive-{env}-public` (r2.dev, CORS, huỷ multipart dở) + `-trash`, khoá S3 vào SSM    |

## Quy tắc

- Không sửa tài nguyên bằng tay trên console (trừ các bước trong `docs/bootstrap.md`).
- Không commit `*.tfstate`, `.terraform/`, `.build/`, token hay mật khẩu (đã có trong `.gitignore`).
- Commit `.terraform.lock.hcl` để cả nhóm và CI dùng cùng phiên bản provider.
- Bí mật truyền qua biến môi trường `TF_VAR_*` (trên CI: GitHub Secrets).
