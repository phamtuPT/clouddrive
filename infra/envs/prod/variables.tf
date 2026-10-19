variable "env" {
  type = string
}

variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
}

variable "protect_data" {
  type    = bool
  default = false
}

variable "extra_callback_urls" {
  type    = list(string)
  default = []
}

variable "google_client_id" {
  description = "OAuth client id Google (không bí mật). Để trống thì chưa bật đăng nhập Google."
  type        = string
  default     = ""
}

variable "google_client_secret" {
  description = "Đặt qua TF_VAR_google_client_secret (GitHub secret GOOGLE_CLIENT_SECRET)"
  type        = string
  default     = ""
  sensitive   = true
}

variable "budget_email" {
  description = "Đặt qua TF_VAR_budget_email (GitHub variable BUDGET_EMAIL)"
  type        = string
  default     = ""
}
