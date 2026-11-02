variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "stage_name" {
  description = "dev hoặc prod"
  type        = string
}

variable "invoke_arns" {
  description = "Tên hàm → invoke ARN (output của module compute)"
  type        = map(string)
}

variable "function_names" {
  type = map(string)
}

variable "user_pool_arn" {
  type = string
}

variable "stage_rate_limit" {
  type    = number
  default = 100
}

variable "stage_burst_limit" {
  type    = number
  default = 200
}

variable "domain" {
  description = "Tên miền riêng cho API, vd. api.clouddrive.io.vn; rỗng = chỉ dùng địa chỉ execute-api"
  type        = string
  default     = ""
}

variable "domain_zone" {
  description = "Zone Cloudflare chứa domain"
  type        = string
  default     = ""
}
