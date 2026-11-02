terraform {
  required_providers {
    # aws.us_east_1: chứng chỉ ACM cho CloudFront bắt buộc nằm ở us-east-1
    aws        = { source = "hashicorp/aws", configuration_aliases = [aws.us_east_1] }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.0" }
  }
}
