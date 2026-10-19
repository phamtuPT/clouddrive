# Điền bucket từ output "state_bucket" của infra/bootstrap
bucket       = "clouddrive-tfstate-ACCOUNT_ID"
key          = "prod/terraform.tfstate"
region       = "ap-southeast-1"
encrypt      = true
use_lockfile = true
