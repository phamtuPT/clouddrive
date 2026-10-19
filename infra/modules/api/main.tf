# Module api — T02c. Cần dựng:
#   - aws_api_gateway_rest_api body = templatefile("apigw.openapi.json", { <module>_invoke_arn, user_pool_arn })
#   -   (apigw.openapi.json sinh bởi: pnpm build:apigw)
#   - aws_api_gateway_deployment (triggers = sha1 của body) + aws_api_gateway_stage
#   - method settings throttle /v1/public/* 50 rps burst 100
#   - aws_api_gateway_usage_plan 10 rps, burst 20, 10.000 yêu cầu/tháng
#   - aws_lambda_permission cho API Gateway gọi từng hàm
