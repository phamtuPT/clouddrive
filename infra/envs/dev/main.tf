terraform {
  required_version = ">= 1.11"
  required_providers {
    aws        = { source = "hashicorp/aws", version = "~> 6.0" }
    archive    = { source = "hashicorp/archive", version = "~> 2.7" }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.0" }
  }
  # Cấu hình nằm ở backend.hcl:  terraform init -backend-config=backend.hcl
  backend "s3" {}
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = { Project = "clouddrive", Env = var.env, ManagedBy = "terraform" }
  }
}

# Chứng chỉ ACM cho CloudFront phải tạo ở us-east-1
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags {
    tags = { Project = "clouddrive", Env = var.env, ManagedBy = "terraform" }
  }
}

# Token đọc từ biến môi trường CLOUDFLARE_API_TOKEN: quyền Workers R2 Storage: Edit;
# có web_domains thì thêm Zone: Read và DNS: Edit cho zone đó (docs/bootstrap.md, mục Tên miền).
# Chỉ cần khi đã điền cloudflare_account_id.
provider "cloudflare" {}

module "stack" {
  source = "../../modules/stack"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
  env                   = var.env
  services_root         = abspath("${path.root}/../../../services")
  protect_data          = var.protect_data
  extra_callback_urls   = var.extra_callback_urls
  web_cdn_enabled       = var.web_cdn_enabled
  web_domains           = var.web_domains
  web_domain_zone       = var.web_domain_zone
  r2_public_domain      = var.r2_public_domain
  api_domain            = var.api_domain
  developers_domains    = var.developers_domains
  google_client_id      = var.google_client_id
  google_client_secret  = var.google_client_secret
  budget_email          = var.budget_email
  alert_email           = var.alert_email
  cloudflare_account_id = var.cloudflare_account_id
  r2_access_key_id      = var.r2_access_key_id
  r2_secret_access_key  = var.r2_secret_access_key
}
