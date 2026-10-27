output "queue_urls" {
  description = "{ thumbnail, move-storage } → URL"
  value       = { for k, q in aws_sqs_queue.main : k => q.url }
}

output "queue_arns" {
  value = { for k, q in aws_sqs_queue.main : k => q.arn }
}

output "dlq_names" {
  value = { for k, q in aws_sqs_queue.dlq : k => q.name }
}

output "queue_names" {
  value = { for k, q in aws_sqs_queue.main : k => q.name }
}
