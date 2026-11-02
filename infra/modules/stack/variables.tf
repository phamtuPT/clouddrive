variable "env" {
  description = "dev hoặc prod"
  type        = string
}

variable "services_root" {
  description = "Đường dẫn tuyệt đối tới thư mục services/ của repo"
  type        = string
}

variable "protect_data" {
  description = "true cho prod: chặn xoá bảng, user pool và bucket còn dữ liệu"
  type        = bool
  default     = false
}

variable "web_cdn_enabled" {
  description = "false khi account chưa được AWS cho tạo CloudFront; web khi đó chạy ở localhost"
  type        = bool
  default     = true
}

variable "extra_callback_urls" {
  description = "URL đăng nhập thêm ngoài CloudFront, ví dụ http://localhost:5173/ cho dev"
  type        = list(string)
  default     = []
}

variable "google_client_id" {
  type    = string
  default = ""
}

variable "google_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "cloudflare_account_id" {
  description = "Để trống thì chưa bật R2 (tệp công khai tạm lưu trên S3)"
  type        = string
  default     = ""
}

variable "r2_access_key_id" {
  type      = string
  default   = ""
  sensitive = true
}

variable "r2_secret_access_key" {
  type      = string
  default   = ""
  sensitive = true
}

variable "budget_email" {
  description = "Để trống thì không tạo budget (budget tính cả tài khoản, chỉ cần ở một môi trường)"
  type        = string
  default     = ""
}

variable "alert_email" {
  description = "Email nhận cảnh báo CloudWatch; để trống thì dùng budget_email"
  type        = string
  default     = ""
}

variable "log_level" {
  type    = string
  default = "INFO"
}

variable "web_domains" {
  description = "Tên miền riêng cho web (tên đầu là chính); rỗng = dùng *.cloudfront.net"
  type        = list(string)
  default     = []
}

variable "web_domain_zone" {
  description = "Zone Cloudflare chứa web_domains"
  type        = string
  default     = ""
}

variable "r2_public_domain" {
  description = "Tên miền riêng cho tệp công khai trên R2 (nằm trong web_domain_zone); rỗng = r2.dev"
  type        = string
  default     = ""
}

variable "api_domain" {
  description = "Tên miền riêng cho API (nằm trong web_domain_zone); rỗng = địa chỉ execute-api"
  type        = string
  default     = ""
}

variable "developers_domains" {
  description = "Tên miền cho cổng developer (nằm trong web_domain_zone); rỗng = *.cloudfront.net"
  type        = list(string)
  default     = []
}
