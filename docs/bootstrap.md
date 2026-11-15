# Bootstrap môi trường AWS (Tú)

Các việc **làm tay một lần**, theo đúng thứ tự. Mọi thứ còn lại do Terraform và CI lo.
Lệnh viết cho PowerShell trên Windows; trên macOS/Linux đổi `$env:X="..."` thành `export X=...`.

## 0. Công cụ

```powershell
winget install Amazon.AWSCLI
winget install Hashicorp.Terraform
```

Mở terminal mới rồi kiểm tra: `aws --version`, `terraform version` (≥ 1.11).

## 1. Đăng nhập AWS trên máy

Không dùng tài khoản root để chạy lệnh. Chọn một trong hai:

- **IAM Identity Center (khuyên dùng):** `aws configure sso`, đặt profile `clouddrive`.
- **IAM user:** tạo user có quyền `AdministratorAccess`, tạo access key, rồi `aws configure --profile clouddrive`.

```powershell
$env:AWS_PROFILE="clouddrive"
aws sts get-caller-identity   # phải in ra account id
```

## 2. Kiểm tra hạn mức Lambda chạy đồng thời

Tài khoản mới có thể chỉ được 10 hàm chạy cùng lúc, không đủ cho load test (T19).

```powershell
aws service-quotas get-service-quota --service-code lambda --quota-code L-B99A9384 --region ap-southeast-1
# Nếu Value < 1000:
aws service-quotas request-service-quota-increase --service-code lambda --quota-code L-B99A9384 --desired-value 1000 --region ap-southeast-1
```

AWS duyệt trong vài giờ đến vài ngày, nên gửi ngay.

## 3. Bootstrap: bucket chứa state + quyền cho GitHub Actions

```powershell
cd infra/bootstrap
terraform init
terraform apply
```

Ghi lại hai output:

| Output | Điền vào |
|---|---|
| `state_bucket` | dòng `bucket = ...` trong `infra/envs/dev/backend.hcl` và `infra/envs/prod/backend.hcl` |
| `deploy_role_arn` | GitHub → Settings → Secrets and variables → Actions → **Variables** → `AWS_DEPLOY_ROLE_ARN` |

Thêm luôn GitHub variable `BUDGET_EMAIL` = email nhận cảnh báo chi phí (ngưỡng 10 USD).
Cảnh báo CloudWatch (lỗi Lambda, throttle, API 5xx, DLQ) gửi qua SNS tới `ALERT_EMAIL`; không đặt thì dùng
`BUDGET_EMAIL`. Sau lần apply đầu, AWS gửi email **"AWS Notification - Subscription Confirmation"** — bấm
**Confirm subscription** thì mới nhận được cảnh báo. Dashboard: output `dashboard_url`.

`infra/bootstrap/terraform.tfstate` nằm trên máy bạn và **không commit** (đã có trong `.gitignore`).
Đừng xoá file này: nếu mất, phải import lại bằng tay.

## 4. Lần apply đầu tiên cho dev (chưa có Google)

```powershell
# ở thư mục gốc repo
pnpm install
pnpm build          # build 9 hàm Lambda + SDK + web
pnpm build:apigw    # sinh infra/modules/api/apigw.openapi.json

cd infra/envs/dev
$env:TF_VAR_budget_email="email-cua-ban@example.com"
terraform init -backend-config=backend.hcl
terraform plan
terraform apply     # lâu nhất là CloudFront, khoảng 5–10 phút
terraform output
```

Kiểm tra nhanh:

```powershell
$api = terraform output -raw api_base_url
curl "$api/v1/nodes"     # phải trả 401 {"success":false,"error":{"code":"UNAUTHORIZED",...}}
```

Báo cho Minh và Lợi: `api_base_url`, `cognito_user_pool_id`, `cognito_client_id`, `cognito_domain`, `web_url`
(Lợi điền vào `apps/web/.env.local` khi chuyển từ mock sang API thật).

## 5. Bật đăng nhập Google

Cần `google_redirect_uri` từ bước 4.

1. Vào https://console.cloud.google.com → tạo project `clouddrive`.
2. **APIs & Services → OAuth consent screen:** User type *External*, chế độ **Testing**;
   ở *Test users* thêm email của 3 thành viên và giảng viên.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID:**
   - Application type: *Web application*
   - Authorized JavaScript origins: `https://<cognito_domain>`
   - Authorized redirect URIs: giá trị `google_redirect_uri`
4. Lấy **Client ID** điền vào `google_client_id` trong `infra/envs/dev/terraform.tfvars` (không bí mật, được commit).
5. **Client secret** là bí mật:
   - GitHub → Settings → Secrets and variables → Actions → **Secrets** → `GOOGLE_CLIENT_SECRET`
   - trên máy: `$env:TF_VAR_google_client_secret="..."`
6. `terraform apply` lại. Hosted UI sẽ có thêm nút Google.

## 6. Để CI tự deploy

1. Chạy tay một lần: GitHub → Actions → **Deploy dev** → *Run workflow*. Phải xanh.
2. Trong `.github/workflows/deploy-dev.yml`, bỏ comment khối `push:` để mỗi lần đẩy code lên `main` là dev tự cập nhật.

## 7. Sau này

- **R2 (T12):** chưa điền `cloudflare_account_id` thì R2 tắt, tệp công khai tạm lưu trên S3. Để bật:
  1. Cloudflare dashboard → **R2** → bật R2 (cần khai báo phương thức thanh toán; gói miễn phí 10 GB).
     Ghi lại **Account ID** (cột phải của trang R2).
  2. **My Profile → API Tokens → Create Token** → mẫu *Custom*, quyền **Account · Workers R2 Storage · Edit**.
     Token này cho Terraform tạo bucket: GitHub Secret `CLOUDFLARE_API_TOKEN`, trên máy `$env:CLOUDFLARE_API_TOKEN="..."`.
  3. **R2 → Manage R2 API Tokens → Create API token** → quyền **Object Read & Write**, áp dụng cho mọi bucket.
     Đây là khoá S3 cho Lambda: GitHub Secrets `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`;
     trên máy `$env:TF_VAR_r2_access_key_id="..."`, `$env:TF_VAR_r2_secret_access_key="..."`.
     Terraform lưu cặp khoá này vào SSM `/clouddrive-{env}/r2-credentials`.
  4. Điền `cloudflare_account_id` trong `infra/envs/dev/terraform.tfvars` (không bí mật), `terraform apply`.
     Output `r2_public_base_url` là địa chỉ `https://pub-….r2.dev` của bucket công khai.
- **Message kẹt trong DLQ:** xem log CloudWatch của hàm worker, sửa lỗi, rồi chuyển lại hàng đợi chính:

  ```powershell
  aws sqs start-message-move-task --source-arn <ARN của DLQ>
  ```

- **Prod (tuần 3):** làm lại bước 4 trong `infra/envs/prod`; thêm redirect URI của prod vào OAuth client Google.
  Deploy bằng GitHub Actions: Actions → **Deploy prod** → Run workflow trên `main`, gõ `prod` để xác nhận.
  Tuỳ chọn: bật **Required reviewers** cho Environment `prod` để job chờ duyệt (chỉ có với repo public hoặc
  gói Enterprise).
  Lưu ý: khi CloudFront chưa được AWS mở, đặt `web_cdn_enabled = false` trong `infra/envs/prod/terraform.tfvars`.
- **Tên miền `clouddrive.io.vn` (DNS ở Cloudflare):** prod dùng `clouddrive.io.vn` + `www.clouddrive.io.vn`,
  dev dùng `dev.clouddrive.io.vn`. Terraform tự tạo chứng chỉ ACM (us-east-1), bản ghi xác thực, alias
  CloudFront và bản ghi CNAME (DNS only); Cognito callback và link chia sẻ tự đổi theo. Làm tay một lần:
  1. Cloudflare dashboard → **Add a domain** → `clouddrive.io.vn` → gói **Free**. Ghi lại 2 nameserver
     Cloudflare đưa (dạng `xxx.ns.cloudflare.com`).
  2. iNET (portal.inet.vn) → Tên miền → `clouddrive.io.vn` → đổi **Nameserver** sang 2 nameserver trên
     (tắt DNSSEC trước nếu đang bật). Chờ Cloudflare báo zone **Active** (vài phút tới vài giờ với tên miền .vn).
  3. Sửa token đang dùng cho `CLOUDFLARE_API_TOKEN`: thêm **Zone · Zone · Read** và **Zone · DNS · Edit**,
     Zone Resources chọn `clouddrive.io.vn`. Sửa token cũ thì giá trị không đổi, không phải cập nhật GitHub Secret.
  4. Điền `web_domains` và `web_domain_zone = "clouddrive.io.vn"` trong `terraform.tfvars` của từng môi trường,
     deploy lại. Lần đầu chờ ACM xác thực và CloudFront cập nhật khoảng 5–15 phút.
  5. Tệp công khai dùng `files.clouddrive.io.vn` (prod) / `files-dev.clouddrive.io.vn` (dev): đặt `r2_public_domain`.
     Khoá R2 cho Lambda (Account API token `clouddrive-dev-lambda`, quyền Bucket Item Write) phải gồm cả
     `clouddrive-prod-public` và `clouddrive-prod-trash`.
  6. Đã chỉnh tay trên dashboard (02/11/2026): zone → **Caching → Configuration → Browser Cache TTL =
     Respect Existing Headers**. Mặc định 4 giờ ghi đè `Cache-Control: public, no-cache` của tệp công khai, khiến
     trình duyệt còn xem được tệp sau khi đã chuyển riêng tư / vào thùng rác.
  7. API dùng `api.clouddrive.io.vn` (prod) / `api-dev.clouddrive.io.vn` (dev): đặt `api_domain`. Terraform tạo
     chứng chỉ ACM cùng vùng với API (ap-southeast-1), custom domain REGIONAL của API Gateway, mapping gốc tới
     stage và bản ghi CNAME. Output `api_base_url` đổi sang tên miền này (web build lại theo), `api_invoke_url`
     vẫn là địa chỉ execute-api. SDK mặc định gọi `https://api.clouddrive.io.vn/ext/v1`.
  8. Cổng developer (`apps/developers`: tài liệu, tra cứu API, SDK, nhật ký thay đổi) ở
     `developers.clouddrive.io.vn` (prod) / `developers-dev.clouddrive.io.vn` (dev): đặt `developers_domains`.
     Terraform dựng bucket + CloudFront riêng bằng chính module `web`; CI build và đẩy lên cùng lúc với web.
     Web đọc `VITE_DEVELOPERS_URL` cho nút "Tài liệu API"; `/developer/docs` cũ chuyển sang `/reference`.
     Quản lý API key nằm ở `<cổng>/console`: đăng nhập bằng tài khoản CloudDrive qua Hosted UI của Cognito
     (cùng app client với web). Terraform tự thêm `<cổng>/console` vào callback URL của Cognito và origin của cổng
     vào `WEB_ORIGIN` (CORS kênh `/v1`); `/developer` của web chuyển sang `<cổng>/console`.
- **Phát hành SDK lên npm (tên `clouddrive-sdk`):** cần tài khoản npm (bật 2FA). Chỉ phát hành sau khi prod đã
  có `api.clouddrive.io.vn`, vì đó là địa chỉ mặc định của SDK. Tăng `version` trong `packages/sdk/package.json`, rồi:

  ```powershell
  npm login
  pnpm --filter clouddrive-sdk publish --access public
  ```

  `prepublishOnly` tự build và chạy test; `pnpm publish` thay `workspace:*` bằng số phiên bản thật.
- **PR:** CI chạy `terraform plan` cho dev (chỉ đọc) và in kết quả ở trang tóm tắt của job.
- **Sau khi nộp bài:** `terraform destroy` trong `infra/envs/dev` và `infra/envs/prod` để không phát sinh chi phí.
