# Cloudflare R2 (mục 4.2): bucket công khai (bật r2.dev) cho tệp public, bucket thùng rác riêng tư.
# Khoá S3 của R2 tạo tay một lần trên dashboard (docs/bootstrap.md) rồi lưu vào SSM cho Lambda đọc.

resource "cloudflare_r2_bucket" "public" {
  account_id = var.account_id
  name       = "${var.name}-public"
  location   = var.location
}

resource "cloudflare_r2_bucket" "trash" {
  account_id = var.account_id
  name       = "${var.name}-trash"
  location   = var.location
}

# URL công khai https://pub-<hash>.r2.dev — bị giới hạn tốc độ, không cache, chỉ hợp cho demo.
resource "cloudflare_r2_managed_domain" "public" {
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.public.name
  enabled     = true
}

# Tên miền riêng cho bucket công khai (vd. files.clouddrive.io.vn): link ngắn, đúng thương hiệu, có cache
# CDN và không bị giới hạn tốc độ như r2.dev. Zone phải nằm cùng tài khoản Cloudflare. r2.dev vẫn bật để
# link cũ đã chia sẻ không chết; app luôn trả link theo public_base_url mới.
data "cloudflare_zone" "public" {
  count  = var.public_domain != "" ? 1 : 0
  filter = { name = var.public_domain_zone }
}

resource "cloudflare_r2_custom_domain" "public" {
  count       = var.public_domain != "" ? 1 : 0
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.public.name
  domain      = var.public_domain
  zone_id     = data.cloudflare_zone.public[0].zone_id
  enabled     = true
  min_tls     = "1.2"
}

# CORS "*" an toàn vì mọi thao tác ghi đều cần URL đã ký; cần "*" cho SDK chạy trên tên miền của developer.
resource "cloudflare_r2_bucket_cors" "public" {
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.public.name
  rules = [{
    allowed = {
      methods = ["PUT", "GET", "HEAD"]
      origins = ["*"]
      headers = ["*"]
    }
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }]
}

resource "cloudflare_r2_bucket_lifecycle" "public" {
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.public.name
  rules = [{
    id         = "abort-incomplete-multipart"
    enabled    = true
    conditions = { prefix = "" }
    abort_multipart_uploads_transition = {
      condition = { type = "Age", max_age = 86400 } # 1 ngày
    }
  }]
}

resource "aws_ssm_parameter" "credentials" {
  name        = var.credentials_param
  description = "Khoá S3 của Cloudflare R2 cho Lambda (packages/storage/src/r2.ts)"
  type        = "SecureString"
  value = jsonencode({
    accessKeyId     = var.access_key_id
    secretAccessKey = var.secret_access_key
  })
}
