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

variable "budget_email" {
  description = "Để trống thì không tạo budget (budget tính cả tài khoản, chỉ cần ở một môi trường)"
  type        = string
  default     = ""
}

variable "log_level" {
  type    = string
  default = "INFO"
}
