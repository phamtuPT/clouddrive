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
