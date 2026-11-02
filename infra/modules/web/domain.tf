# Tên miền riêng cho web (vd. clouddrive.io.vn): DNS ở Cloudflare, chứng chỉ ACM (us-east-1) xác thực qua DNS.
# domains = [] thì bỏ qua, web dùng địa chỉ https://dxxxx.cloudfront.net.
# Bản ghi trỏ tới CloudFront để proxied = false (DNS only): TLS do CloudFront lo, Cloudflare chỉ trả lời DNS.
# Tên miền gốc (apex) đặt CNAME được vì Cloudflare tự "CNAME flattening".
locals {
  custom_domain = var.cdn_enabled && length(var.domains) > 0
}

data "cloudflare_zone" "web" {
  count  = local.custom_domain ? 1 : 0
  filter = { name = var.domain_zone }
}

resource "aws_acm_certificate" "web" {
  count                     = local.custom_domain ? 1 : 0
  provider                  = aws.us_east_1
  domain_name               = var.domains[0]
  subject_alternative_names = slice(var.domains, 1, length(var.domains))
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "cloudflare_dns_record" "acm_validation" {
  for_each = local.custom_domain ? {
    for o in aws_acm_certificate.web[0].domain_validation_options : o.domain_name => o
  } : {}
  zone_id = data.cloudflare_zone.web[0].zone_id
  name    = trimsuffix(each.value.resource_record_name, ".")
  type    = each.value.resource_record_type
  content = trimsuffix(each.value.resource_record_value, ".")
  ttl     = 60
  proxied = false
  comment = "ACM validation (${var.name})"
}

resource "aws_acm_certificate_validation" "web" {
  count                   = local.custom_domain ? 1 : 0
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.web[0].arn
  validation_record_fqdns = [for r in cloudflare_dns_record.acm_validation : r.name]

  timeouts {
    create = "20m"
  }
}

resource "cloudflare_dns_record" "web" {
  for_each = local.custom_domain ? toset(var.domains) : toset([])
  zone_id  = data.cloudflare_zone.web[0].zone_id
  name     = each.value
  type     = "CNAME"
  content  = aws_cloudfront_distribution.web[0].domain_name
  ttl      = 300
  proxied  = false
  comment  = "CloudDrive web (${var.name})"
}
