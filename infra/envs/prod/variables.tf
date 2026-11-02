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

variable "web_cdn_enabled" {
  type    = bool
  default = true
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

variable "cloudflare_account_id" {
  description = "Cloudflare account id (không bí mật). Để trống thì chưa bật R2."
  type        = string
  default     = ""
}

variable "r2_access_key_id" {
  description = "Đặt qua TF_VAR_r2_access_key_id (GitHub secret R2_ACCESS_KEY_ID)"
  type        = string
  default     = ""
  sensitive   = true
}

variable "r2_secret_access_key" {
  description = "Đặt qua TF_VAR_r2_secret_access_key (GitHub secret R2_SECRET_ACCESS_KEY)"
  type        = string
  default     = ""
  sensitive   = true
}

variable "alert_email" {
  description = "Đặt qua TF_VAR_alert_email (GitHub variable ALERT_EMAIL); để trống thì dùng budget_email"
  type        = string
  default     = ""
}

variable "web_domains" {
  type    = list(string)
  default = []
}

variable "web_domain_zone" {
  type    = string
  default = ""
}

variable "r2_public_domain" {
  type    = string
  default = ""
}

variable "api_domain" {
  type    = string
  default = ""
}

variable "developers_domains" {
  type    = list(string)
  default = []
}
