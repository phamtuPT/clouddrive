# CI (deploy-dev.yml) và .env của web đọc các giá trị này: terraform output -json
output "web_url" { value = module.stack.web_url }
output "web_bucket" { value = module.stack.web_bucket }
output "cloudfront_distribution_id" { value = module.stack.cloudfront_distribution_id }
output "api_base_url" { value = module.stack.api_base_url }
output "developers_url" { value = module.stack.developers_url }
output "developers_bucket" { value = module.stack.developers_bucket }
output "developers_distribution_id" { value = module.stack.developers_distribution_id }
output "api_invoke_url" { value = module.stack.api_invoke_url }
output "cognito_user_pool_id" { value = module.stack.cognito_user_pool_id }
output "cognito_client_id" { value = module.stack.cognito_client_id }
output "cognito_domain" { value = module.stack.cognito_domain }
output "google_redirect_uri" { value = module.stack.google_redirect_uri }
output "table_name" { value = module.stack.table_name }
output "private_bucket" { value = module.stack.private_bucket }
output "r2_public_base_url" { value = module.stack.r2_public_base_url }
output "dashboard_url" { value = module.stack.dashboard_url }
