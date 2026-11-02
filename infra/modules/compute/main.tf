# Mọi hàm Lambda (mục 3 + 4.5). Mã lấy từ services/<service>/dist/<hàm>/ (chạy `pnpm build` trước).
# Mỗi hàm một IAM role, chỉ có đúng quyền ghi trong "caps".

locals {
  # caps: ddb | s3 | send_move | send_thumbnail | consume_thumbnail | consume_move
  #       | invoke_purge | ssm_r2 | apigw_keys | cognito_link
  functions = {
    nodes = {
      service = "api", memory = 512, timeout = 29
      caps    = ["ddb", "s3", "send_move", "ssm_r2"]
    }
    transfer = {
      service = "api", memory = 512, timeout = 29
      caps    = ["ddb", "s3", "send_thumbnail", "ssm_r2"]
    }
    shares = {
      service = "api", memory = 512, timeout = 29
      caps    = ["ddb", "s3", "send_move", "ssm_r2"]
    }
    trash = {
      service = "api", memory = 512, timeout = 29
      caps    = ["ddb", "s3", "send_move", "invoke_purge", "ssm_r2"]
    }
    purge-job = {
      service = "api", memory = 512, timeout = 900
      caps    = ["ddb", "s3", "ssm_r2"]
    }
    developer = {
      service = "platform", memory = 256, timeout = 29
      caps    = ["ddb", "apigw_keys"]
    }
    cognito-presignup = {
      service = "platform", memory = 256, timeout = 5
      caps    = ["cognito_link"]
    }
    thumbnail = {
      service = "workers", memory = 1024, timeout = 60
      caps    = ["ddb", "s3", "consume_thumbnail", "ssm_r2"]
    }
    move-storage = {
      service = "workers", memory = 1024, timeout = 900
      caps    = ["ddb", "s3", "consume_move", "ssm_r2"]
    }
  }

  fn_name = { for k, _ in local.functions : k => "${var.name}-${k}" }

  # Biến môi trường chung (packages/contracts/env.md)
  common_env = {
    STAGE                = var.env
    TABLE_NAME           = var.table_name
    WEB_ORIGIN           = join(",", distinct(concat([var.web_origin], var.extra_web_origins)))
    S3_PRIVATE_BUCKET    = var.private_bucket_name
    R2_ENABLED           = tostring(var.r2.enabled)
    R2_ACCOUNT_ID        = var.r2.account_id
    R2_PUBLIC_BUCKET     = var.r2.public_bucket
    R2_TRASH_BUCKET      = var.r2.trash_bucket
    R2_PUBLIC_BASE_URL   = var.r2.public_base_url
    R2_CREDENTIALS_PARAM = var.r2.credentials_param
    THUMBNAIL_QUEUE_URL  = var.queue_urls["thumbnail"]
    MOVE_QUEUE_URL       = var.queue_urls["move-storage"]
    PURGE_FUNCTION_NAME  = local.fn_name["purge-job"]
    SHARE_BASE_URL       = "${var.web_origin}/s"
    USAGE_PLAN_NAME      = "${var.name}-developer"
    POWERTOOLS_LOG_LEVEL = var.log_level
    NODE_OPTIONS         = "--enable-source-maps"
  }

  arn_prefix = "arn:aws:%s:${var.region}:${var.account_id}"

  # Quyền ứng với từng "cap"
  cap_statements = {
    ddb = [{
      actions = [
        "dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem",
        "dynamodb:Query", "dynamodb:BatchGetItem", "dynamodb:BatchWriteItem", "dynamodb:ConditionCheckItem",
      ]
      resources = [var.table_arn, "${var.table_arn}/index/*"]
    }]
    s3 = [
      {
        actions = [
          "s3:GetObject", "s3:PutObject", "s3:DeleteObject",
          "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts",
        ]
        resources = ["${var.private_bucket_arn}/*"]
      },
      # ListBucket để HeadObject trả 404 (thay vì 403) khi đối tượng chưa có
      { actions = ["s3:ListBucket"], resources = [var.private_bucket_arn] },
    ]
    send_move      = [{ actions = ["sqs:SendMessage"], resources = [var.queue_arns["move-storage"]] }]
    send_thumbnail = [{ actions = ["sqs:SendMessage"], resources = [var.queue_arns["thumbnail"]] }]
    consume_thumbnail = [{
      actions   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:ChangeMessageVisibility"]
      resources = [var.queue_arns["thumbnail"]]
    }]
    consume_move = [{
      actions   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:ChangeMessageVisibility"]
      resources = [var.queue_arns["move-storage"]]
    }]
    invoke_purge = [{
      actions   = ["lambda:InvokeFunction"]
      resources = ["${format(local.arn_prefix, "lambda")}:function:${local.fn_name["purge-job"]}"]
    }]
    ssm_r2 = [{
      actions   = ["ssm:GetParameter"]
      resources = ["${format(local.arn_prefix, "ssm")}:parameter/${trimprefix(var.r2.credentials_param, "/")}"]
    }]
    apigw_keys = [{
      actions = ["apigateway:GET", "apigateway:POST", "apigateway:PATCH", "apigateway:DELETE"]
      resources = [
        "arn:aws:apigateway:${var.region}::/apikeys",
        "arn:aws:apigateway:${var.region}::/apikeys/*",
        "arn:aws:apigateway:${var.region}::/usageplans",
        "arn:aws:apigateway:${var.region}::/usageplans/*",
      ]
    }]
    # Dùng userpool/* để tránh vòng phụ thuộc với module auth (pool cần ARN của hàm này)
    cognito_link = [{
      actions   = ["cognito-idp:ListUsers", "cognito-idp:AdminLinkProviderForUser"]
      resources = ["${format(local.arn_prefix, "cognito-idp")}:userpool/*"]
    }]
  }
}

# ---------------------------------------------------------------- IAM
data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "fn" {
  for_each           = local.functions
  name               = local.fn_name[each.key]
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

resource "aws_iam_role_policy_attachment" "logs" {
  for_each   = local.functions
  role       = aws_iam_role.fn[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "fn" {
  for_each = local.functions
  dynamic "statement" {
    for_each = flatten([for cap in each.value.caps : local.cap_statements[cap]])
    content {
      actions   = statement.value.actions
      resources = statement.value.resources
    }
  }
}

resource "aws_iam_role_policy" "fn" {
  for_each = local.functions
  name     = "app"
  role     = aws_iam_role.fn[each.key].id
  policy   = data.aws_iam_policy_document.fn[each.key].json
}

# ---------------------------------------------------------------- Mã và hàm
data "archive_file" "fn" {
  for_each    = local.functions
  type        = "zip"
  source_dir  = "${var.services_root}/${each.value.service}/dist/${each.key}"
  output_path = "${path.module}/.build/${each.key}.zip"
}

resource "aws_cloudwatch_log_group" "fn" {
  for_each          = local.functions
  name              = "/aws/lambda/${local.fn_name[each.key]}"
  retention_in_days = var.log_retention_days
}

# Layer sharp cho hàm thumbnail — chỉ tạo khi đã cài (services/workers/layers/sharp/README.md)
locals {
  sharp_dir     = "${var.services_root}/workers/layers/sharp"
  sharp_enabled = fileexists("${local.sharp_dir}/nodejs/package.json")
}

data "archive_file" "sharp" {
  count       = local.sharp_enabled ? 1 : 0
  type        = "zip"
  source_dir  = local.sharp_dir
  excludes    = ["README.md"]
  output_path = "${path.module}/.build/sharp-layer.zip"
}

resource "aws_lambda_layer_version" "sharp" {
  count                    = local.sharp_enabled ? 1 : 0
  layer_name               = "${var.name}-sharp"
  filename                 = data.archive_file.sharp[0].output_path
  source_code_hash         = data.archive_file.sharp[0].output_base64sha256
  compatible_runtimes      = ["nodejs22.x"]
  compatible_architectures = ["arm64"]
}

resource "aws_lambda_function" "fn" {
  for_each         = local.functions
  function_name    = local.fn_name[each.key]
  role             = aws_iam_role.fn[each.key].arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.fn[each.key].output_path
  source_code_hash = data.archive_file.fn[each.key].output_base64sha256
  memory_size      = each.value.memory
  timeout          = each.value.timeout
  layers           = each.key == "thumbnail" && local.sharp_enabled ? [aws_lambda_layer_version.sharp[0].arn] : []

  environment {
    variables = merge(local.common_env, { POWERTOOLS_SERVICE_NAME = local.fn_name[each.key] })
  }

  depends_on = [aws_cloudwatch_log_group.fn, aws_iam_role_policy_attachment.logs]
}

# ---------------------------------------------------------------- SQS → worker
resource "aws_lambda_event_source_mapping" "thumbnail" {
  event_source_arn        = var.queue_arns["thumbnail"]
  function_name           = aws_lambda_function.fn["thumbnail"].arn
  batch_size              = 5
  function_response_types = ["ReportBatchItemFailures"]
  scaling_config {
    maximum_concurrency = 5
  }
}

resource "aws_lambda_event_source_mapping" "move_storage" {
  event_source_arn        = var.queue_arns["move-storage"]
  function_name           = aws_lambda_function.fn["move-storage"].arn
  batch_size              = 1
  function_response_types = ["ReportBatchItemFailures"]
  scaling_config {
    maximum_concurrency = 2
  }
}

# ---------------------------------------------------------------- Lịch dọn rác 02:00 giờ Việt Nam
data "aws_iam_policy_document" "scheduler_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "scheduler" {
  name               = "${var.name}-scheduler"
  assume_role_policy = data.aws_iam_policy_document.scheduler_assume.json
}

resource "aws_iam_role_policy" "scheduler" {
  name = "invoke-purge"
  role = aws_iam_role.scheduler.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "lambda:InvokeFunction"
      Resource = aws_lambda_function.fn["purge-job"].arn
    }]
  })
}

resource "aws_scheduler_schedule" "purge" {
  name                         = "${var.name}-purge-trash"
  schedule_expression          = "cron(0 2 * * ? *)"
  schedule_expression_timezone = "Asia/Ho_Chi_Minh"
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = aws_lambda_function.fn["purge-job"].arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ source = "schedule" })
  }
}
