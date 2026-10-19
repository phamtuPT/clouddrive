variable "env" {
  type = string
}

variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
}

variable "cloudflare_account_id" {
  type = string
}

variable "cloudflare_api_token" {
  description = "Đặt qua TF_VAR_cloudflare_api_token"
  type        = string
  sensitive   = true
}
