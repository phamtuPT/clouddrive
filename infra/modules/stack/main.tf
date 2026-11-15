# Ghép toàn bộ hệ thống cho một môi trường. envs/dev và envs/prod chỉ gọi module này với biến khác nhau.

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  name       = "clouddrive-${var.env}"
  account_id = data.aws_caller_identity.current.account_id
  region     = data.aws_region.current.region

  # R2 bật khi đã điền cloudflare_account_id; trước đó tệp công khai tạm lưu trên S3.
  r2_enabled           = var.cloudflare_account_id != ""
  r2_credentials_param = "/${local.name}/r2-credentials"
}

module "database" {
  source              = "../database"
  name                = local.name
  deletion_protection = var.protect_data
}

module "storage" {
  source        = "../storage"
  name          = local.name
  account_id    = local.account_id
  force_destroy = !var.protect_data
}

module "web" {
  source        = "../web"
  name          = local.name
  account_id    = local.account_id
  force_destroy = true
  cdn_enabled   = var.web_cdn_enabled
  domains       = var.web_domains
  domain_zone   = var.web_domain_zone
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
}

# Cổng tài liệu cho developer (apps/developers): cùng module với web, bucket + CloudFront riêng.
module "developers" {
  source        = "../web"
  name          = "${local.name}-developers"
  account_id    = local.account_id
  force_destroy = true
  cdn_enabled   = var.web_cdn_enabled
  domains       = var.developers_domains
  domain_zone   = var.web_domain_zone
  fallback_url  = "http://localhost:5175"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
}

module "queues" {
  source = "../queues"
  name   = local.name
}

module "r2" {
  count             = local.r2_enabled ? 1 : 0
  source            = "../r2"
  name              = local.name
  account_id        = var.cloudflare_account_id
  credentials_param = local.r2_credentials_param
  access_key_id     = var.r2_access_key_id
  secret_access_key = var.r2_secret_access_key
  # Dùng chung zone với web (web_domain_zone)
  public_domain      = var.r2_public_domain
  public_domain_zone = var.web_domain_zone
}

module "compute" {
  source              = "../compute"
  name                = local.name
  env                 = var.env
  region              = local.region
  account_id          = local.account_id
  services_root       = var.services_root
  table_name          = module.database.table_name
  table_arn           = module.database.table_arn
  private_bucket_name = module.storage.bucket_name
  private_bucket_arn  = module.storage.bucket_arn
  queue_urls          = module.queues.queue_urls
  queue_arns          = module.queues.queue_arns
  web_origin          = module.web.url
  # Cổng developer (trang /console quản lý API key) và callback phụ của Cognito (vd. http://localhost:5173/)
  # cũng là origin được gọi API kênh web
  extra_web_origins = distinct(concat(
    [module.developers.url],
    [for url in var.extra_callback_urls : regex("^https?://[^/]+", url)],
  ))
  log_level = var.log_level

  r2 = {
    enabled           = local.r2_enabled
    account_id        = var.cloudflare_account_id
    public_bucket     = local.r2_enabled ? module.r2[0].public_bucket : ""
    trash_bucket      = local.r2_enabled ? module.r2[0].trash_bucket : ""
    public_base_url   = local.r2_enabled ? module.r2[0].public_base_url : ""
    credentials_param = local.r2_credentials_param
  }
}

module "auth" {
  source        = "../auth"
  name          = local.name
  domain_prefix = "${local.name}-${local.account_id}"
  # Web và trang /console của cổng developer cùng đăng nhập bằng một app client
  callback_urls = distinct(concat(
    ["${module.web.url}/", "${module.developers.url}/console"],
    var.extra_callback_urls,
  ))
  presignup_function_arn  = module.compute.function_arns["cognito-presignup"]
  presignup_function_name = module.compute.function_names["cognito-presignup"]
  google_client_id        = var.google_client_id
  google_client_secret    = var.google_client_secret
  deletion_protection     = var.protect_data
}

module "api" {
  source         = "../api"
  name           = local.name
  stage_name     = var.env
  invoke_arns    = module.compute.invoke_arns
  function_names = module.compute.function_names
  user_pool_arn  = module.auth.user_pool_arn
  # Dùng chung zone với web (web_domain_zone)
  domain      = var.api_domain
  domain_zone = var.web_domain_zone
}

module "monitoring" {
  source         = "../monitoring"
  name           = local.name
  region         = local.region
  budget_email   = var.budget_email
  alert_email    = var.alert_email != "" ? var.alert_email : var.budget_email
  function_names = module.compute.function_names
  api_name       = local.name
  api_stage      = var.env
  table_name     = module.database.table_name
  queue_names    = module.queues.queue_names
  dlq_names      = module.queues.dlq_names
}
