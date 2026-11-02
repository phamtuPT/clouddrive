# Tên miền riêng cho API (vd. api.clouddrive.io.vn): địa chỉ cố định cho web và SDK, không đổi khi API Gateway
# bị tạo lại. API Gateway REGIONAL nên chứng chỉ ACM nằm cùng vùng với API. Mapping gốc (không base path) tới
# stage, nên https://api.clouddrive.io.vn/v1/... tương đương {invoke_url}/v1/...
# domain = "" thì bỏ qua, mọi nơi dùng địa chỉ execute-api.
locals {
  custom_domain = var.domain != ""
}

data "cloudflare_zone" "api" {
  count  = local.custom_domain ? 1 : 0
  filter = { name = var.domain_zone }
}

resource "aws_acm_certificate" "api" {
  count             = local.custom_domain ? 1 : 0
  domain_name       = var.domain
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "cloudflare_dns_record" "acm_validation" {
  for_each = local.custom_domain ? {
    for o in aws_acm_certificate.api[0].domain_validation_options : o.domain_name => o
  } : {}
  zone_id = data.cloudflare_zone.api[0].zone_id
  name    = trimsuffix(each.value.resource_record_name, ".")
  type    = each.value.resource_record_type
  content = trimsuffix(each.value.resource_record_value, ".")
  ttl     = 60
  proxied = false
  comment = "ACM validation (${var.name} API)"
}

resource "aws_acm_certificate_validation" "api" {
  count                   = local.custom_domain ? 1 : 0
  certificate_arn         = aws_acm_certificate.api[0].arn
  validation_record_fqdns = [for r in cloudflare_dns_record.acm_validation : r.name]

  timeouts {
    create = "20m"
  }
}

resource "aws_api_gateway_domain_name" "api" {
  count                    = local.custom_domain ? 1 : 0
  domain_name              = var.domain
  regional_certificate_arn = aws_acm_certificate_validation.api[0].certificate_arn
  security_policy          = "TLS_1_2"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_base_path_mapping" "api" {
  count       = local.custom_domain ? 1 : 0
  api_id      = aws_api_gateway_rest_api.main.id
  stage_name  = aws_api_gateway_stage.main.stage_name
  domain_name = aws_api_gateway_domain_name.api[0].domain_name
}

# DNS only: TLS do API Gateway lo bằng chứng chỉ ACM ở trên
resource "cloudflare_dns_record" "api" {
  count   = local.custom_domain ? 1 : 0
  zone_id = data.cloudflare_zone.api[0].zone_id
  name    = var.domain
  type    = "CNAME"
  content = aws_api_gateway_domain_name.api[0].regional_domain_name
  ttl     = 300
  proxied = false
  comment = "CloudDrive API (${var.name})"
}
