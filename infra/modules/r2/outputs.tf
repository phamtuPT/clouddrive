output "public_bucket" {
  value = cloudflare_r2_bucket.public.name
}

output "trash_bucket" {
  value = cloudflare_r2_bucket.trash.name
}

output "public_base_url" {
  description = "Ví dụ https://files.clouddrive.io.vn, hoặc https://pub-xxxx.r2.dev khi chưa có tên miền riêng"
  value = (
    var.public_domain != "" ? "https://${cloudflare_r2_custom_domain.public[0].domain}"
    : "https://${cloudflare_r2_managed_domain.public.domain}"
  )
}

output "credentials_param" {
  value = aws_ssm_parameter.credentials.name
}
