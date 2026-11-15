# Biến KHÔNG bí mật. Bí mật đặt qua biến môi trường TF_VAR_*.
env                 = "dev"
aws_region          = "ap-southeast-1"
protect_data        = false
extra_callback_urls = ["http://localhost:5173/", "http://localhost:5175/console"]

# CloudFront: AWS Support đã xác minh account ngày 31/10/2026 (case 179311465300250).
web_cdn_enabled = true

# Tên miền riêng: DNS ở Cloudflare (zone clouddrive.io.vn), chứng chỉ ACM tự tạo (docs/bootstrap.md, mục Tên miền)
web_domains     = ["dev.clouddrive.io.vn"]
web_domain_zone = "clouddrive.io.vn"
# Link tệp công khai: https://files-dev.clouddrive.io.vn/f/... thay cho https://pub-….r2.dev/f/...
# (một cấp tên miền con để chứng chỉ miễn phí của Cloudflare phủ được)
r2_public_domain   = "files-dev.clouddrive.io.vn"
developers_domains = ["developers-dev.clouddrive.io.vn"]
api_domain         = "api-dev.clouddrive.io.vn"

# Điền sau khi tạo OAuth client trên Google Cloud (docs/bootstrap.md, bước 4)
google_client_id = "521326573841-vcq5ut91dlit1c0bripk9fu1jpjv6k4a.apps.googleusercontent.com"

# Điền sau khi bật R2 trên Cloudflare (docs/bootstrap.md, mục R2). Để trống thì chưa dùng R2.
cloudflare_account_id = "0860aee6a38f24effc18f7b440b11242"
