# Điền bucket từ output "state_bucket" của infra/bootstrap
bucket       = "clouddrive-tfstate-ACCOUNT_ID"
key          = "dev/terraform.tfstate"
region       = "ap-southeast-1"
encrypt      = true
use_lockfile = true
