variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "budget_email" {
  description = "Email nhận cảnh báo ngân sách; để trống thì không tạo budget"
  type        = string
  default     = ""
}

variable "budget_limit_usd" {
  type    = number
  default = 10
}

variable "dlq_names" {
  description = "Tên các DLQ cần cảnh báo"
  type        = map(string)
  default     = {}
}
