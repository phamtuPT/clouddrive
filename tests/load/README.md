# tests/load — k6 (Lợi, T19)

Cài k6: https://grafana.com/docs/k6/latest/set-up/install-k6/

```bash
k6 run -e API_URL=https://xxxx.execute-api.ap-southeast-1.amazonaws.com/dev -e ID_TOKEN=... list.js
k6 run -e API_URL=... -e ID_TOKEN=... upload.js
```

Kết quả (`--summary-export results/<tên>.json`) lưu ở `results/` (không commit). Ghi p95, tỉ lệ lỗi và
số Lambda chạy đồng thời (CloudWatch `ConcurrentExecutions`) vào báo cáo.

Lưu ý: tài khoản AWS mới có thể chỉ cho 10 Lambda chạy đồng thời — kiểm tra Service Quotas trước.
