output "bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "distribution_id" {
  description = "Rỗng khi chưa bật CloudFront"
  value       = var.cdn_enabled ? aws_cloudfront_distribution.web[0].id : ""
}

output "url" {
  description = "Ví dụ https://clouddrive.io.vn hoặc https://dxxxx.cloudfront.net (không có / ở cuối)"
  value = (
    local.custom_domain ? "https://${var.domains[0]}" :
    var.cdn_enabled ? "https://${aws_cloudfront_distribution.web[0].domain_name}" : var.fallback_url
  )
}

output "cloudfront_domain" {
  description = "Tên miền gốc của CloudFront (rỗng khi chưa bật CloudFront)"
  value       = var.cdn_enabled ? aws_cloudfront_distribution.web[0].domain_name : ""
}
