# Biến môi trường

Terraform (`infra/modules/compute`) đặt các biến này cho từng hàm Lambda. Code đọc chúng qua
`env()` trong `packages/core/src/config.ts`; tên nào chưa có trong bảng thì phải thêm vào cả ba chỗ.

| Biến                      | Hàm dùng                                    | Ý nghĩa                                                                 |
| ------------------------- | ------------------------------------------- | ----------------------------------------------------------------------- |
| `STAGE`                   | tất cả                                      | `dev` hoặc `prod`                                                       |
| `TABLE_NAME`              | tất cả                                      | Bảng DynamoDB `clouddrive-{env}`                                        |
| `WEB_ORIGIN`              | API                                         | Origin của web (CloudFront) cho header CORS kênh `web`                  |
| `S3_PRIVATE_BUCKET`       | transfer, shares, trash, purge-job, workers | Bucket S3 tệp riêng tư                                                  |
| `R2_ENABLED`              | transfer, shares, trash, purge-job, workers | `false` thì tệp công khai tạm lưu trên S3                               |
| `R2_ACCOUNT_ID`           | như trên                                    | Cloudflare account id (dựng endpoint R2)                                |
| `R2_PUBLIC_BUCKET`        | như trên                                    | Bucket R2 công khai                                                     |
| `R2_TRASH_BUCKET`         | như trên                                    | Bucket R2 thùng rác (riêng tư)                                          |
| `R2_PUBLIC_BASE_URL`      | như trên                                    | Ví dụ `https://pub-xxxx.r2.dev`                                         |
| `R2_CREDENTIALS_PARAM`    | như trên                                    | Tên tham số SSM (SecureString) chứa `{"accessKeyId","secretAccessKey"}` |
| `THUMBNAIL_QUEUE_URL`     | transfer                                    | URL hàng đợi `thumbnail`                                                |
| `MOVE_QUEUE_URL`          | nodes, shares, trash                        | URL hàng đợi `move-storage`                                             |
| `PURGE_FUNCTION_NAME`     | trash                                       | Tên hàm `purge-job` để gọi bất đồng bộ khi xoá vĩnh viễn                |
| `SHARE_BASE_URL`          | shares                                      | Ví dụ `https://dxxxx.cloudfront.net/s`                                  |
| `USAGE_PLAN_ID`           | developer                                   | Usage Plan gắn khoá API                                                 |
| `USER_POOL_ID`            | cognito-presignup                           | Cognito User Pool                                                       |
| `POWERTOOLS_SERVICE_NAME` | tất cả                                      | Tên service trong log (`clouddrive-<hàm>`)                              |
| `POWERTOOLS_LOG_LEVEL`    | tất cả                                      | `INFO` (dev có thể đặt `DEBUG`)                                         |
