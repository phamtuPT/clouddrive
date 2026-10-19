# API Gateway REST (mục 4.3, 4.5). Định nghĩa route sinh từ packages/contracts/openapi.yaml:
#   pnpm build:apigw  →  infra/modules/api/apigw.openapi.json  (không commit, không sửa tay)

locals {
  template_vars = merge(
    { for k, arn in var.invoke_arns : "${replace(k, "-", "_")}_invoke_arn" => arn },
    { user_pool_arn = var.user_pool_arn },
  )
  body = templatefile("${path.module}/apigw.openapi.json", local.template_vars)

  # Các hàm được API Gateway gọi (khớp x-cd-module trong openapi.yaml)
  api_functions = toset(["nodes", "transfer", "shares", "trash", "developer"])
}

resource "aws_api_gateway_rest_api" "main" {
  name              = var.name
  body              = local.body
  put_rest_api_mode = "overwrite"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_deployment" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  triggers = {
    redeployment = sha1(local.body)
  }
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_api_gateway_stage" "main" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  deployment_id = aws_api_gateway_deployment.main.id
  stage_name    = var.stage_name
}

# Giới hạn chung cho cả stage (chặn bùng nổ)
resource "aws_api_gateway_method_settings" "all" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  stage_name  = aws_api_gateway_stage.main.stage_name
  method_path = "*/*"
  settings {
    throttling_rate_limit  = var.stage_rate_limit
    throttling_burst_limit = var.stage_burst_limit
    metrics_enabled        = true
  }
}

# Trang người nhận link: không xác thực → giới hạn riêng (chống dò mật khẩu xử lý ở Lambda)
resource "aws_api_gateway_method_settings" "public" {
  for_each = toset([
    "v1/public/shares/{id}/GET",
    "v1/public/shares/{id}/download/POST",
  ])
  rest_api_id = aws_api_gateway_rest_api.main.id
  stage_name  = aws_api_gateway_stage.main.stage_name
  method_path = each.value
  settings {
    throttling_rate_limit  = 50
    throttling_burst_limit = 100
    metrics_enabled        = true
  }
}

# Usage Plan cho kênh /ext/v1: 10 yêu cầu/giây, burst 20, 10.000 yêu cầu/tháng (F14).
# Tên cố định để hàm developer tìm được bằng USAGE_PLAN_NAME.
resource "aws_api_gateway_usage_plan" "developer" {
  name = "${var.name}-developer"

  api_stages {
    api_id = aws_api_gateway_rest_api.main.id
    stage  = aws_api_gateway_stage.main.stage_name
  }

  throttle_settings {
    rate_limit  = 10
    burst_limit = 20
  }

  quota_settings {
    limit  = 10000
    period = "MONTH"
  }
}

resource "aws_lambda_permission" "api" {
  for_each      = local.api_functions
  statement_id  = "AllowApiGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = var.function_names[each.key]
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*/*"
}
