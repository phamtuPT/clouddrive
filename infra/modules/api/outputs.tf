output "rest_api_id" {
  value = aws_api_gateway_rest_api.main.id
}

output "base_url" {
  description = "Ví dụ https://abc123.execute-api.ap-southeast-1.amazonaws.com/dev (web thêm /v1, SDK thêm /ext/v1)"
  value       = aws_api_gateway_stage.main.invoke_url
}

output "usage_plan_id" {
  value = aws_api_gateway_usage_plan.developer.id
}
