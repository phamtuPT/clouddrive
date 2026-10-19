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
