# domain/

Nghiệp vụ thuần của API, **không phụ thuộc API Gateway** (nhận tham số thường, trả kết quả thường),
để unit test không cần giả lập event. Handler trong `functions/*/handler.ts` chỉ parse đầu vào bằng
zod rồi gọi vào đây.

Dự kiến (mục 7.2 của đặc tả):

| Tệp         | Nội dung                                                                       | Hạng mục |
| ----------- | ------------------------------------------------------------------------------ | -------- |
| `tree.ts`   | breadcrumb, kiểm tra vòng lặp khi di chuyển, duyệt cây con, `assertAccessible` | T05      |
| `upload.ts` | chọn kho, single/multipart, kiểm tra kích thước thật                           | T06      |
| `quota.ts`  | giữ chỗ / cộng / trả lại dung lượng có điều kiện                               | T06, T11 |
| `share.ts`  | kiểm hạn, mật khẩu, đếm lượt, khoá sau 10 lần sai                              | T09      |
| `trash.ts`  | đưa vào thùng rác, khôi phục, dọn rác                                          | T11      |
