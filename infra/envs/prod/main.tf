terraform {
  required_version = ">= 1.11"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
    # T12: thêm cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.0" } khi bật R2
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

module "stack" {
  source               = "../../modules/stack"
  env                  = var.env
  services_root        = abspath("${path.root}/../../../services")
  protect_data         = var.protect_data
  extra_callback_urls  = var.extra_callback_urls
  google_client_id     = var.google_client_id
  google_client_secret = var.google_client_secret
  budget_email         = var.budget_email
}
