# Biến KHÔNG bí mật. Bí mật đặt qua biến môi trường TF_VAR_*.
env          = "prod"
aws_region   = "ap-southeast-1"
protect_data = true

# Điền sau khi tạo OAuth client trên Google Cloud (có thể dùng chung client với dev,
# nhớ thêm redirect URI của prod vào client đó)
google_client_id = ""

# Điền sau khi bật R2 trên Cloudflare (docs/bootstrap.md, mục R2). Để trống thì chưa dùng R2.
cloudflare_account_id = ""
