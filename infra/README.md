# infra/ — Terraform (Tú)

```
bootstrap/   chạy MỘT LẦN: bucket chứa state + IAM role cho GitHub Actions (OIDC)
modules/     các khối: database, storage, r2, auth, queues, compute, api, web, monitoring
envs/dev     ghép module cho môi trường dev
envs/prod    như dev, khác biến (dựng ở Tuần 3)
scripts/     build-apigw.ts: openapi.yaml → modules/api/apigw.openapi.json
```

## Lần đầu

```bash
# 1. Bootstrap (cần quyền admin AWS trên máy, chạy một lần)
cd infra/bootstrap
terraform init
terraform apply
# → điền output state_bucket vào envs/dev/backend.hcl và envs/prod/backend.hcl
# → đặt output deploy_role_arn làm GitHub Actions variable AWS_DEPLOY_ROLE_ARN

# 2. Môi trường dev
pnpm build              # build các hàm Lambda ra services/*/dist
pnpm build:apigw        # sinh modules/api/apigw.openapi.json
cd infra/envs/dev
export TF_VAR_cloudflare_api_token=...   # PowerShell: $env:TF_VAR_cloudflare_api_token="..."
terraform init -backend-config=backend.hcl
terraform plan
terraform apply
```

Sau lần đầu, CI (`.github/workflows/deploy-dev.yml`) tự `apply` khi merge vào `main`.

## Quy tắc

- Không sửa tài nguyên bằng tay trên console (trừ các việc bootstrap ở mục 4.5 của đặc tả).
- Không commit `*.tfstate`, `.terraform/`, token hay mật khẩu (đã có trong `.gitignore`).
- Commit `.terraform.lock.hcl` để cả nhóm dùng cùng phiên bản provider.
- Ghim phiên bản provider: `aws ~> 6.0`, `cloudflare ~> 5.0` (ví dụ cho v4 trên mạng không chạy với v5).
