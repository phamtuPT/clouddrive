// Kịch bản k6: 100 người dùng ảo đồng thời gọi GET /v1/nodes trong 5 phút để đo thời gian phản hồi p95 và độ ổn định của API danh sách tệp
// Nhập module giao tiếp HTTP từ công cụ k6
import http from "k6/http";
// Nhập các hàm kiểm tra điều kiện check và hàm tạm dừng sleep từ k6
import { check, sleep } from "k6";

// Cấu hình các tham số tải cho bài kiểm thử
export const options = {
  vus: 100, // Khởi chạy đồng thời 100 người dùng ảo (Virtual Users)
  duration: __ENV.DURATION || "5m", // Duy trì tải liên tục trong vòng 5 phút theo đặc tả T19
  thresholds: {
    // Tiêu chí thành công: tỉ lệ lỗi phải nhỏ hơn 1%
    http_req_failed: ["rate<0.01"],
    // Tiêu chí tốc độ: 95% số yêu cầu phải hoàn thành dưới 800 mili-giây
    http_req_duration: ["p(95)<800"],
  },
};

// Hàm mặc định được mỗi người dùng ảo lặp lại liên tục trong suốt 5 phút
export default function () {
  // Gửi yêu cầu HTTP GET tới endpoint lấy danh sách tệp của người dùng
  const res = http.get(`${__ENV.API_URL}/v1/nodes`, {
    headers: {
      // Truyền token JWT xác thực người dùng trong tiêu đề Authorization
      Authorization: `Bearer ${__ENV.ID_TOKEN}`,
    },
  });

  // Kiểm tra xem phản hồi trả về có mã trạng thái HTTP 200 (Thành công) hay không
  check(res, {
    "yêu cầu GET /v1/nodes thành công với mã 200": (r) => r.status === 200,
  });

  // Tạm dừng 1 giây trước khi gửi yêu cầu tiếp theo để mô phỏng hành vi người dùng thật
  sleep(1);
}
