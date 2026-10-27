variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "account_id" {
  description = "AWS account id (gắn vào tên bucket cho duy nhất)"
  type        = string
}

variable "force_destroy" {
  type    = bool
  default = false
}

variable "cdn_enabled" {
  description = "false khi account chưa được AWS cho tạo CloudFront"
  type        = bool
  default     = true
}

variable "fallback_url" {
  description = "Origin của web khi chưa có CloudFront (không có / ở cuối)"
  type        = string
  default     = "http://localhost:5173"
}
