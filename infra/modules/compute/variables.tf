variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "env" {
  type = string
}

variable "region" {
  type = string
}

variable "account_id" {
  type = string
}

variable "services_root" {
  description = "Đường dẫn tuyệt đối tới thư mục services/ của repo"
  type        = string
}

variable "table_name" {
  type = string
}

variable "table_arn" {
  type = string
}

variable "private_bucket_name" {
  type = string
}

variable "private_bucket_arn" {
  type = string
}

variable "queue_urls" {
  description = "{ thumbnail, move-storage } → URL"
  type        = map(string)
}

variable "queue_arns" {
  type = map(string)
}

variable "web_origin" {
  description = "Ví dụ https://dxxxx.cloudfront.net"
  type        = string
}

variable "r2" {
  description = "Cấu hình Cloudflare R2 (T12). enabled = false thì tệp công khai tạm lưu trên S3."
  type = object({
    enabled           = bool
    account_id        = string
    public_bucket     = string
    trash_bucket      = string
    public_base_url   = string
    credentials_param = string
  })
}

variable "log_level" {
  type    = string
  default = "INFO"
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "extra_web_origins" {
  description = "Origin khác được gọi API kênh web (vd. http://localhost:5173 khi chạy web ở máy với API dev)"
  type        = list(string)
  default     = []
}
