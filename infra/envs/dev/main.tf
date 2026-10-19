terraform {
  required_version = ">= 1.11"
  required_providers {
    aws        = { source = "hashicorp/aws", version = "~> 6.0" }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.0" }
    archive    = { source = "hashicorp/archive", version = "~> 2.7" }
  }
  # Cấu hình nằm ở backend.hcl:  terraform init -backend-config=backend.hcl
  backend "s3" {}
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = local.tags
  }
}

# Token lấy từ biến môi trường TF_VAR_cloudflare_api_token (không ghi vào file)
provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

locals {
  name = "clouddrive-${var.env}"
  tags = { Project = "clouddrive", Env = var.env, ManagedBy = "terraform" }
}

# Thứ tự dựng (T02a → T02c → T12): xem docs/CloudDrive_DacTa_v2.md mục 4.5 và 7.2
module "database" {
  source = "../../modules/database"
  name   = local.name
}

module "storage" {
  source = "../../modules/storage"
  name   = local.name
}

module "r2" {
  source     = "../../modules/r2"
  name       = local.name
  account_id = var.cloudflare_account_id
}

module "auth" {
  source = "../../modules/auth"
  name   = local.name
}

module "queues" {
  source = "../../modules/queues"
  name   = local.name
}

module "compute" {
  source = "../../modules/compute"
  name   = local.name
}

module "api" {
  source = "../../modules/api"
  name   = local.name
}

module "web" {
  source = "../../modules/web"
  name   = local.name
}

module "monitoring" {
  source = "../../modules/monitoring"
  name   = local.name
}
