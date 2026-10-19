# Module compute — T02a/T08. Cần dựng:
#   - data archive_file nén services/*/dist/<tên>/ → aws_lambda_function clouddrive-{env}-<tên>
#   - nodejs22.x, arm64, biến môi trường theo packages/contracts/env.md, log giữ 14 ngày
#   - IAM role tối thiểu cho từng hàm
#   - layer sharp (services/workers/layers/sharp/nodejs)
#   - event source mapping SQS (maximum_concurrency: thumbnail 5, move-storage 2, ReportBatchItemFailures)
#   - aws_scheduler_schedule 02:00 Asia/Ho_Chi_Minh → purge-job
