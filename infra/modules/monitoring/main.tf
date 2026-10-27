# Giám sát. T02a: ngân sách. T17: dashboard + cảnh báo (lỗi Lambda, throttle, 5xx, DLQ) gửi email qua SNS.

locals {
  alerts_enabled = var.alert_email != ""
  alarm_actions  = local.alerts_enabled ? [aws_sns_topic.alerts[0].arn] : []

  # Tên Lambda sắp theo khoá để thứ tự trên dashboard và trong metric math cố định
  fn_keys = sort(keys(var.function_names))
}

# Budget tính cho cả tài khoản → chỉ bật ở một môi trường (dev).
resource "aws_budgets_budget" "monthly" {
  count        = var.budget_email == "" ? 0 : 1
  name         = "${var.name}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.budget_limit_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "notification" {
    for_each = [50, 80, 100]
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.budget_email]
    }
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_email]
  }
}

# ---------------------------------------------------------------- kênh gửi cảnh báo
# Sau lần apply đầu, AWS gửi email "Subscription Confirmation" — phải bấm xác nhận thì mới nhận cảnh báo.
resource "aws_sns_topic" "alerts" {
  count = local.alerts_enabled ? 1 : 0
  name  = "${var.name}-alerts"
}

resource "aws_sns_topic_subscription" "email" {
  count     = local.alerts_enabled ? 1 : 0
  topic_arn = aws_sns_topic.alerts[0].arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# ---------------------------------------------------------------- cảnh báo
# Có message trong DLQ nghĩa là worker đang lỗi
resource "aws_cloudwatch_metric_alarm" "dlq" {
  for_each            = var.dlq_names
  alarm_name          = "${each.value}-not-empty"
  alarm_description   = "Worker ${each.key} lỗi 3 lần với cùng một message; xem log của Lambda ${each.key}"
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = each.value }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions
}

# Mỗi hàm Lambda: có lỗi (exception, timeout) trong 5 phút là báo
resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  for_each            = var.function_names
  alarm_name          = "${each.value}-errors"
  alarm_description   = "Lambda ${each.key} lỗi; xem CloudWatch Logs /aws/lambda/${each.value}"
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = each.value }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.lambda_error_threshold
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}

# Tổng throttle của mọi hàm trong môi trường (quota đồng thời của account đang thấp)
resource "aws_cloudwatch_metric_alarm" "lambda_throttles" {
  alarm_name          = "${var.name}-lambda-throttles"
  alarm_description   = "Lambda bị throttle: chạm giới hạn đồng thời của account (Service Quotas → Lambda → Concurrent executions)"
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions

  metric_query {
    id          = "total"
    expression  = join(" + ", [for i, _ in local.fn_keys : "m${i}"])
    label       = "Throttles"
    return_data = true
  }

  dynamic "metric_query" {
    for_each = local.fn_keys
    content {
      id = "m${metric_query.key}"
      metric {
        namespace   = "AWS/Lambda"
        metric_name = "Throttles"
        dimensions  = { FunctionName = var.function_names[metric_query.value] }
        stat        = "Sum"
        period      = 300
      }
    }
  }
}

# API Gateway trả 5xx (Lambda lỗi, timeout 29 giây, cấu hình sai)
resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  alarm_name          = "${var.name}-api-5xx"
  alarm_description   = "API ${var.api_name}/${var.api_stage} trả lỗi 5xx"
  namespace           = "AWS/ApiGateway"
  metric_name         = "5XXError"
  dimensions          = { ApiName = var.api_name, Stage = var.api_stage }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.api_5xx_threshold
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
}

# ---------------------------------------------------------------- dashboard
locals {
  api_dims = ["ApiName", var.api_name, "Stage", var.api_stage]

  lambda_metric = { for stat in ["Invocations", "Errors", "Throttles", "Duration"] : stat => [
    for k in local.fn_keys : ["AWS/Lambda", stat, "FunctionName", var.function_names[k], { label = k }]
  ] }

  widgets = [
    {
      type = "text", x = 0, y = 0, width = 24, height = 2
      properties = {
        markdown = "# CloudDrive · ${var.api_stage}\nAPI Gateway → Lambda → DynamoDB / S3 / R2 · hàng đợi thumbnail & move-storage · cảnh báo gửi qua SNS `${var.name}-alerts`"
      }
    },
    {
      type = "metric", x = 0, y = 2, width = 8, height = 6
      properties = {
        title = "API · số yêu cầu và lỗi", region = var.region, view = "timeSeries", stat = "Sum", period = 300
        metrics = [
          concat(["AWS/ApiGateway", "Count"], local.api_dims, [{ label = "Yêu cầu" }]),
          concat(["AWS/ApiGateway", "4XXError"], local.api_dims, [{ label = "4xx" }]),
          concat(["AWS/ApiGateway", "5XXError"], local.api_dims, [{ label = "5xx" }]),
        ]
      }
    },
    {
      type = "metric", x = 8, y = 2, width = 8, height = 6
      properties = {
        title = "API · độ trễ (ms)", region = var.region, view = "timeSeries", period = 300
        metrics = [
          concat(["AWS/ApiGateway", "Latency"], local.api_dims, [{ stat = "p50", label = "p50" }]),
          concat(["AWS/ApiGateway", "Latency"], local.api_dims, [{ stat = "p95", label = "p95" }]),
          concat(["AWS/ApiGateway", "IntegrationLatency"], local.api_dims, [{ stat = "p95", label = "Lambda p95" }]),
        ]
      }
    },
    {
      type = "metric", x = 16, y = 2, width = 8, height = 6
      properties = {
        title   = "Lambda · số hàm chạy đồng thời (cả account)", region = var.region, view = "timeSeries", period = 60
        metrics = [["AWS/Lambda", "ConcurrentExecutions", { stat = "Maximum", label = "Đồng thời" }]]
      }
    },
    {
      type = "metric", x = 0, y = 8, width = 12, height = 6
      properties = {
        title   = "Lambda · lượt gọi", region = var.region, view = "timeSeries", stacked = true, stat = "Sum", period = 300
        metrics = local.lambda_metric["Invocations"]
      }
    },
    {
      type = "metric", x = 12, y = 8, width = 12, height = 6
      properties = {
        title   = "Lambda · thời gian chạy p95 (ms)", region = var.region, view = "timeSeries", stat = "p95", period = 300
        metrics = local.lambda_metric["Duration"]
      }
    },
    {
      type = "metric", x = 0, y = 14, width = 12, height = 6
      properties = {
        title   = "Lambda · lỗi", region = var.region, view = "timeSeries", stat = "Sum", period = 300
        metrics = local.lambda_metric["Errors"]
      }
    },
    {
      type = "metric", x = 12, y = 14, width = 12, height = 6
      properties = {
        title   = "Lambda · throttle", region = var.region, view = "timeSeries", stat = "Sum", period = 300
        metrics = local.lambda_metric["Throttles"]
      }
    },
    {
      type = "metric", x = 0, y = 20, width = 12, height = 6
      properties = {
        title = "SQS · message đang chờ", region = var.region, view = "timeSeries", stat = "Maximum", period = 60
        metrics = concat(
          [for k, q in var.queue_names : ["AWS/SQS", "ApproximateNumberOfMessagesVisible", "QueueName", q, { label = k }]],
          [for k, q in var.dlq_names : ["AWS/SQS", "ApproximateNumberOfMessagesVisible", "QueueName", q, { label = "${k} (DLQ)" }]],
        )
      }
    },
    {
      type = "metric", x = 12, y = 20, width = 12, height = 6
      properties = {
        title   = "SQS · tuổi message cũ nhất (giây)", region = var.region, view = "timeSeries", stat = "Maximum", period = 60
        metrics = [for k, q in var.queue_names : ["AWS/SQS", "ApproximateAgeOfOldestMessage", "QueueName", q, { label = k }]]
      }
    },
    {
      type = "metric", x = 0, y = 26, width = 12, height = 6
      properties = {
        title = "DynamoDB · capacity đã dùng", region = var.region, view = "timeSeries", stat = "Sum", period = 300
        metrics = [
          ["AWS/DynamoDB", "ConsumedReadCapacityUnits", "TableName", var.table_name, { label = "Đọc (RCU)" }],
          ["AWS/DynamoDB", "ConsumedWriteCapacityUnits", "TableName", var.table_name, { label = "Ghi (WCU)" }],
        ]
      }
    },
    {
      type = "alarm", x = 12, y = 26, width = 12, height = 6
      properties = {
        title = "Trạng thái cảnh báo"
        alarms = concat(
          [aws_cloudwatch_metric_alarm.api_5xx.arn, aws_cloudwatch_metric_alarm.lambda_throttles.arn],
          [for a in aws_cloudwatch_metric_alarm.dlq : a.arn],
          [for a in aws_cloudwatch_metric_alarm.lambda_errors : a.arn],
        )
      }
    },
  ]
}

resource "aws_cloudwatch_dashboard" "main" {
  dashboard_name = var.name
  dashboard_body = jsonencode({ widgets = local.widgets })
}
