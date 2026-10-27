output "dashboard_url" {
  value = "https://${var.region}.console.aws.amazon.com/cloudwatch/home?region=${var.region}#dashboards/dashboard/${aws_cloudwatch_dashboard.main.dashboard_name}"
}

output "alerts_topic_arn" {
  description = "Rỗng khi chưa đặt alert_email"
  value       = local.alerts_enabled ? aws_sns_topic.alerts[0].arn : ""
}
