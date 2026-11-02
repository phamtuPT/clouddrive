# Biến KHÔNG bí mật. Bí mật đặt qua biến môi trường TF_VAR_*.
env          = "prod"
aws_region   = "ap-southeast-1"
protect_data = true

# CloudFront: AWS Support đã xác minh account ngày 31/10/2026 (case 179311465300250).
web_cdn_enabled = true

# Tên miền riêng: DNS ở Cloudflare (zone clouddrive.io.vn), chứng chỉ ACM tự tạo (docs/bootstrap.md, mục Tên miền)
web_domains     = ["clouddrive.io.vn", "www.clouddrive.io.vn"]
web_domain_zone = "clouddrive.io.vn"
# Link tệp công khai: https://files.clouddrive.io.vn/f/... thay cho https://pub-….r2.dev/f/...
# (một cấp tên miền con để chứng chỉ miễn phí của Cloudflare phủ được)
r2_public_domain   = "files.clouddrive.io.vn"
developers_domains = ["developers.clouddrive.io.vn"]
api_domain         = "api.clouddrive.io.vn"

# Dùng chung OAuth client với dev. Sau lần apply đầu, thêm redirect URI của prod
# (https://<output cognito_domain>/oauth2/idpresponse) vào client đó trên Google Cloud.
google_client_id = "521326573841-vcq5ut91dlit1c0bripk9fu1jpjv6k4a.apps.googleusercontent.com"

# Cùng tài khoản Cloudflare với dev; Terraform tạo bucket R2 riêng cho prod (clouddrive-prod-*).
cloudflare_account_id = "0860aee6a38f24effc18f7b440b11242"
