output "state_bucket" {
  description = "Điền vào infra/envs/*/backend.hcl"
  value       = aws_s3_bucket.tfstate.bucket
}

output "deploy_role_arn" {
  description = "Đặt làm GitHub Actions variable AWS_DEPLOY_ROLE_ARN"
  value       = aws_iam_role.github_deploy.arn
}
