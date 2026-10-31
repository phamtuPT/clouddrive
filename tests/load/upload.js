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
    // Thời gian phản hồi 95% số yêu cầu (p95) phải dưới 2000 mili-giây
    http_req_duration: ["p(95)<2000"],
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
    { headers: authHeaders },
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

  // BƯỚC 2: Gửi trực tiếp 1 MB dữ liệu lên kho lưu trữ AWS S3 bằng phương thức HTTP PUT
  const putRes = http.put(uploadUrl, payload, { headers: uploadHeaders });

  // Kiểm tra thao tác PUT lên S3 có thành công với mã 200 không
  if (!check(putRes, { "2. PUT lên S3 trả về mã 200": (r) => r.status === 200 })) {
    return;
  }

  // BƯỚC 3: Gọi API complete để máy chủ kiểm tra kích thước thật, cộng quota và hoàn tất metadata
  const completeRes = http.post(`${__ENV.API_URL}/v1/files/${fileId}/complete`, null, {
    headers: { Authorization: `Bearer ${__ENV.ID_TOKEN}` },
  });

  // Kiểm tra bước complete thành công
  check(completeRes, { "3. Complete trả về mã 200": (r) => r.status === 200 });

  // BƯỚC 4: Dọn dẹp tệp vừa tải lên để không làm đầy hạn mức quota của tài khoản test
  const completedNode = completeRes.json("data");
  if (completedNode && completedNode.id) {
    // Gọi DELETE /nodes/:id để đưa tệp vào thùng rác
    http.del(`${__ENV.API_URL}/v1/nodes/${completedNode.id}`, null, {
      headers: { Authorization: `Bearer ${__ENV.ID_TOKEN}` },
    });
  }

  // Nghỉ 1 giây trước khi người dùng ảo thực hiện lượt tải kế tiếp
  sleep(1);
}
