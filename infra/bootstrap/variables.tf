variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
}

variable "github_repo_subjects" {
  description = "Repo trong claim sub của GitHub OIDC: dạng owner/repo và dạng owner@ownerId/repo@repoId (xem CloudTrail AssumeRoleWithWebIdentity)"
  type        = list(string)
  default = [
    "phamtuPT/clouddrive",
    "phamtuPT@107177749/clouddrive@1425017267",
  ]
}
