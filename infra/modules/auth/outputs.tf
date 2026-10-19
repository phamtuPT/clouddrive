output "user_pool_id" {
  value = aws_cognito_user_pool.main.id
}

output "user_pool_arn" {
  value = aws_cognito_user_pool.main.arn
}

output "client_id" {
  value = aws_cognito_user_pool_client.web.id
}

output "domain" {
  description = "Ví dụ clouddrive-dev-123456789012.auth.ap-southeast-1.amazoncognito.com"
  value       = "${aws_cognito_user_pool_domain.main.domain}.auth.${data.aws_region.current.region}.amazoncognito.com"
}

output "google_redirect_uri" {
  description = "Dán vào 'Authorized redirect URIs' của OAuth client trên Google Cloud"
  value       = "https://${aws_cognito_user_pool_domain.main.domain}.auth.${data.aws_region.current.region}.amazoncognito.com/oauth2/idpresponse"
}

data "aws_region" "current" {}
