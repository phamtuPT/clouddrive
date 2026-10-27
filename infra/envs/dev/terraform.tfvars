# Biến KHÔNG bí mật. Bí mật đặt qua biến môi trường TF_VAR_*.
env                 = "dev"
aws_region          = "ap-southeast-1"
protect_data        = false
extra_callback_urls = ["http://localhost:5173/"]

# Tạm tắt CloudFront: AWS báo account phải được Support xác minh mới tạo được.
# Khi AWS duyệt, đổi thành true rồi apply — web sẽ có URL https://dxxxx.cloudfront.net.
web_cdn_enabled = false

# Điền sau khi tạo OAuth client trên Google Cloud (docs/bootstrap.md, bước 4)
google_client_id = ""

# Điền sau khi bật R2 trên Cloudflare (docs/bootstrap.md, mục R2). Để trống thì chưa dùng R2.
cloudflare_account_id = ""
