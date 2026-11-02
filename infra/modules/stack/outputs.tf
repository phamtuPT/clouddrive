output "web_url" {
  value = module.web.url
}

output "web_bucket" {
  value = module.web.bucket_name
}

output "cloudfront_distribution_id" {
  value = module.web.distribution_id
}

output "developers_url" {
  value = module.developers.url
}

output "developers_bucket" {
  value = module.developers.bucket_name
}

output "developers_distribution_id" {
  value = module.developers.distribution_id
}

output "api_base_url" {
  description = "Web dùng {api_base_url}/v1, SDK dùng {api_base_url}/ext/v1"
  value       = module.api.base_url
}

output "api_invoke_url" {
  description = "Địa chỉ execute-api của stage (vẫn dùng được khi đã có tên miền riêng)"
  value       = module.api.invoke_url
}

output "cognito_user_pool_id" {
  value = module.auth.user_pool_id
}

output "cognito_client_id" {
  value = module.auth.client_id
}

output "cognito_domain" {
  value = module.auth.domain
}

output "google_redirect_uri" {
  value = module.auth.google_redirect_uri
}

output "table_name" {
  value = module.database.table_name
}

output "private_bucket" {
  value = module.storage.bucket_name
}

output "r2_public_base_url" {
  description = "Rỗng khi chưa bật R2"
  value       = local.r2_enabled ? module.r2[0].public_base_url : ""
}

output "dashboard_url" {
  value = module.monitoring.dashboard_url
}
