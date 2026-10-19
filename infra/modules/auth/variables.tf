variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "domain_prefix" {
  description = "Tiền tố Hosted UI, duy nhất trong region (không chứa 'aws', 'cognito')"
  type        = string
}

variable "callback_urls" {
  description = "URL web nhận code sau khi đăng nhập (có / ở cuối)"
  type        = list(string)
}

variable "presignup_function_arn" {
  type = string
}

variable "presignup_function_name" {
  type = string
}

variable "google_client_id" {
  description = "OAuth client id của Google; để trống thì chưa bật đăng nhập Google"
  type        = string
  default     = ""
}

variable "google_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "deletion_protection" {
  type    = bool
  default = false
}
