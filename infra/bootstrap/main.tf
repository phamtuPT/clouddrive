# Chạy MỘT LẦN bằng tay (state lưu cục bộ, không commit terraform.tfstate):
#   cd infra/bootstrap && terraform init && terraform apply
# Tạo: bucket S3 chứa Terraform state + IAM role cho GitHub Actions (OIDC, không dùng access key).

terraform {
  required_version = ">= 1.11"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = { Project = "clouddrive", ManagedBy = "terraform-bootstrap" }
  }
}

data "aws_caller_identity" "current" {}

# ---------------------------------------------------------------- Terraform state
resource "aws_s3_bucket" "tfstate" {
  bucket = "clouddrive-tfstate-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_versioning" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "tfstate" {
  bucket                  = aws_s3_bucket.tfstate.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# ---------------------------------------------------------------- GitHub Actions OIDC
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_assume" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Chỉ nhánh main (deploy) và pull request (terraform plan) của repo này.
    # GitHub có thể gửi sub dạng cũ (owner/repo) hoặc dạng mới kèm ID (owner@id/repo@id) — chấp nhận cả hai.
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = flatten([
        for repo in var.github_repo_subjects : [
          "repo:${repo}:ref:refs/heads/main",
          "repo:${repo}:pull_request",
          "repo:${repo}:environment:*",
        ]
      ])
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  name                 = "clouddrive-github-deploy"
  assume_role_policy   = data.aws_iam_policy_document.github_assume.json
  max_session_duration = 3600
}

# Đơn giản cho đồ án: quyền quản trị cho role deploy. Thu hẹp lại nếu còn thời gian.
resource "aws_iam_role_policy_attachment" "github_deploy_admin" {
  role       = aws_iam_role.github_deploy.name
  policy_arn = "arn:aws:iam::aws:policy/AdministratorAccess"
}
