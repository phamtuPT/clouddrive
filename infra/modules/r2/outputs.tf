output "public_bucket" {
  value = cloudflare_r2_bucket.public.name
}

output "trash_bucket" {
  value = cloudflare_r2_bucket.trash.name
}

output "public_base_url" {
  description = "Ví dụ https://pub-xxxx.r2.dev"
  value       = "https://${cloudflare_r2_managed_domain.public.domain}"
}

output "credentials_param" {
  value = aws_ssm_parameter.credentials.name
}
