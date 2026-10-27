output "bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "distribution_id" {
  description = "Rỗng khi chưa bật CloudFront"
  value       = var.cdn_enabled ? aws_cloudfront_distribution.web[0].id : ""
}

output "url" {
  description = "Ví dụ https://dxxxx.cloudfront.net (không có / ở cuối)"
  value       = var.cdn_enabled ? "https://${aws_cloudfront_distribution.web[0].domain_name}" : var.fallback_url
}
