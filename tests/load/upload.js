// Kịch bản k6: 50 người dùng ảo (VUs) liên tục xin upload-url, PUT 1 MB thẳng lên kho S3, gọi complete và xoá dọn dẹp
// Nhập module http từ công cụ kiểm thử tải k6
import http from "k6/http";
// Nhập các hàm kiểm tra kết quả (check) và tạm dừng (sleep) từ k6
import { check, sleep } from "k6";

// Cấu hình thông số kiểm thử tải cho k6
export const options = {
  vus: 50, // Giả lập 50 người dùng ảo đồng thời
  duration: __ENV.DURATION || "5m", // Mặc định chạy 5 phút theo đặc tả T19 (có thể ghi đè qua DURATION)
  thresholds: {
    // Tỉ lệ yêu cầu thất bại phải dưới 1%
    http_req_failed: ["rate<0.01"],
    // p95 các yêu cầu tới API CloudDrive phải dưới 2000 mili-giây. Bước PUT 1 MB lên S3 không tính vào
    // ngưỡng: thời gian của nó phụ thuộc băng thông đường lên của máy chạy k6, không phải hệ thống.
    "http_req_duration{type:api}": ["p(95)<2000"],
  },
};

// Tạo một chuỗi dữ liệu giả lập có dung lượng đúng 1 MB (1024 * 1024 ký tự 'x')
const payload = "x".repeat(1024 * 1024);

// Hàm kịch bản chính được từng VU thực thi lặp đi lặp lại
export default function () {
  // Tiêu đề xác thực kèm token JWT lấy từ biến môi trường
  const authHeaders = {
    Authorization: `Bearer ${__ENV.ID_TOKEN}`,
    "Content-Type": "application/json",
  };

  // BƯỚC 1: Gọi API xin cấp URL tải lên
  const ticketRes = http.post(
    `${__ENV.API_URL}/v1/files/upload-url`,
    JSON.stringify({
      // Đặt tên tệp theo số thứ tự VU và lượt lặp để không trùng tên
      name: `k6-${__VU}-${__ITER}.bin`,
      // Khai báo dung lượng tệp
      sizeBytes: payload.length,
      // Định dạng nhị phân
      mimeType: "application/octet-stream",
      // Thư mục gốc
      parentId: null,
      // Tải lên kho riêng tư S3
      visibility: "private",
    }),
    { headers: authHeaders, tags: { type: "api" } },
  );

  // Kiểm tra mã phản hồi có phải là 200 không, nếu thất bại thì dừng lượt này
  if (!check(ticketRes, { "1. upload-url trả về mã 200": (r) => r.status === 200 })) {
    return;
  }

  // Bóc tách URL đã ký và các header đi kèm từ dữ liệu trả về
  const ticket = ticketRes.json("data");
  const fileId = ticket.fileId;
  const uploadUrl = ticket.url;
  const uploadHeaders = ticket.headers;

  // Header xác thực cho các lệnh không có body. Mỗi URL chứa id riêng nên gắn tag name để k6 gộp
  // số liệu theo loại yêu cầu (tránh hàng chục nghìn chuỗi số liệu, và đọc được p95 của từng bước).
  const auth = { Authorization: `Bearer ${__ENV.ID_TOKEN}` };
  const abortUpload = () =>
    http.del(`${__ENV.API_URL}/v1/files/${fileId}/upload`, null, {
      headers: auth,
      tags: { name: "DELETE /v1/files/{id}/upload", type: "api" },
    });

  // BƯỚC 2: Gửi trực tiếp 1 MB dữ liệu lên kho lưu trữ AWS S3 bằng phương thức HTTP PUT
  const putRes = http.put(uploadUrl, payload, {
    headers: uploadHeaders,
    tags: { name: "PUT presigned S3", type: "storage" },
  });

  // Kiểm tra thao tác PUT lên S3 có thành công với mã 200 không; lỗi thì huỷ để trả dung lượng giữ chỗ
  if (!check(putRes, { "2. PUT lên S3 trả về mã 200": (r) => r.status === 200 })) {
    abortUpload();
    return;
  }

  // BƯỚC 3: Gọi API complete để máy chủ kiểm tra kích thước thật, cộng quota và hoàn tất metadata
  const completeRes = http.post(`${__ENV.API_URL}/v1/files/${fileId}/complete`, null, {
    headers: auth,
    tags: { name: "POST /v1/files/{id}/complete", type: "api" },
  });

  // Kiểm tra bước complete thành công; lỗi thì huỷ lượt tải dở
  if (!check(completeRes, { "3. Complete trả về mã 200": (r) => r.status === 200 })) {
    abortUpload();
    return;
  }

  // BƯỚC 4: Dọn dẹp. Hạn mức 1 GB tính cả thùng rác, nên phải xoá vĩnh viễn chứ không chỉ đưa vào
  // thùng rác, nếu không sau khoảng 1.000 lượt tài khoản test sẽ đầy và mọi lượt sau báo 413.
  const completedNode = completeRes.json("data");
  if (completedNode && completedNode.id) {
    // DELETE /nodes/:id đưa tệp vào thùng rác, DELETE /trash/:id xoá vĩnh viễn
    http.del(`${__ENV.API_URL}/v1/nodes/${completedNode.id}`, null, {
      headers: auth,
      tags: { name: "DELETE /v1/nodes/{id}", type: "api" },
    });
    http.del(`${__ENV.API_URL}/v1/trash/${completedNode.id}`, null, {
      headers: auth,
      tags: { name: "DELETE /v1/trash/{id}", type: "api" },
    });
  }

  // Nghỉ 1 giây trước khi người dùng ảo thực hiện lượt tải kế tiếp
  sleep(1);
}
