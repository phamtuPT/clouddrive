variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "account_id" {
  description = "AWS account id (gắn vào tên bucket cho duy nhất)"
  type        = string
}

variable "force_destroy" {
  description = "Cho phép terraform destroy xoá bucket còn tệp (chỉ bật cho dev)"
  type        = bool
  default     = false
}
