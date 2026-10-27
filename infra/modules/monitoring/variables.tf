variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "region" {
  description = "Region của các metric trên dashboard"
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

variable "alert_email" {
  description = "Email nhận cảnh báo CloudWatch qua SNS; để trống thì alarm vẫn tạo nhưng không gửi đi đâu"
  type        = string
  default     = ""
}

variable "function_names" {
  description = "{ khoá → tên Lambda } từ module compute"
  type        = map(string)
}

variable "api_name" {
  description = "Tên REST API (dimension ApiName của metric API Gateway)"
  type        = string
}

variable "api_stage" {
  type = string
}

variable "table_name" {
  type = string
}

variable "queue_names" {
  description = "{ thumbnail, move-storage } → tên hàng đợi chính"
  type        = map(string)
  default     = {}
}

variable "dlq_names" {
  description = "Tên các DLQ cần cảnh báo"
  type        = map(string)
  default     = {}
}

variable "lambda_error_threshold" {
  description = "Số lỗi trong 5 phút của một hàm thì báo"
  type        = number
  default     = 1
}

variable "api_5xx_threshold" {
  description = "Số phản hồi 5xx trong 5 phút thì báo"
  type        = number
  default     = 5
}
