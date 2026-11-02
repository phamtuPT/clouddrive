output "rest_api_id" {
  value = aws_api_gateway_rest_api.main.id
}

output "base_url" {
  description = "https://api.clouddrive.io.vn hoặc https://abc123.execute-api.ap-southeast-1.amazonaws.com/dev (web thêm /v1, SDK thêm /ext/v1)"
  value       = local.custom_domain ? "https://${aws_api_gateway_base_path_mapping.api[0].domain_name}" : aws_api_gateway_stage.main.invoke_url
}

output "invoke_url" {
  description = "Địa chỉ execute-api gốc của stage (vẫn dùng được khi đã có tên miền riêng)"
  value       = aws_api_gateway_stage.main.invoke_url
}

output "usage_plan_id" {
  value = aws_api_gateway_usage_plan.developer.id
}
