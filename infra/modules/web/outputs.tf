output "bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "distribution_id" {
  value = aws_cloudfront_distribution.web.id
}

output "url" {
  description = "Ví dụ https://dxxxx.cloudfront.net (không có / ở cuối)"
  value       = "https://${aws_cloudfront_distribution.web.domain_name}"
}
