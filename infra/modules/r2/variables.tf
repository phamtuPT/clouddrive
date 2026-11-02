variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "account_id" {
  description = "Cloudflare account id"
  type        = string
}

variable "location" {
  description = "Gợi ý vùng đặt bucket (apac gần Việt Nam nhất)"
  type        = string
  default     = "apac"
}

variable "credentials_param" {
  description = "Tên tham số SSM chứa {\"accessKeyId\",\"secretAccessKey\"}, ví dụ /clouddrive-dev/r2-credentials"
  type        = string
}

variable "access_key_id" {
  description = "Access Key ID của R2 API token (Object Read & Write)"
  type        = string
  sensitive   = true
}

variable "secret_access_key" {
  description = "Secret Access Key của R2 API token"
  type        = string
  sensitive   = true
}

variable "public_domain" {
  description = "Tên miền riêng cho bucket công khai, vd. files.clouddrive.io.vn; rỗng = dùng r2.dev"
  type        = string
  default     = ""
}

variable "public_domain_zone" {
  description = "Zone Cloudflare chứa public_domain (cùng tài khoản với R2)"
  type        = string
  default     = ""
}
