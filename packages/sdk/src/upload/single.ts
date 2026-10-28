// Import kiểu dữ liệu tiến độ upload từ index
import type { UploadProgress } from "./index";

/**
 * Hàm upload một tệp đơn (dung lượng <= 100 MB) bằng phương thức HTTP PUT thẳng lên S3/R2
 * @param url Đường dẫn presigned URL đã được máy chủ ký sẵn quyền tải lên
 * @param headers Các tiêu đề HTTP đi kèm bắt buộc như Content-Type, Content-Disposition
 * @param body Dữ liệu nhị phân của tệp (Blob hoặc File)
 * @param onProgress Hàm gọi lại (callback) để cập nhật phần trăm tiến độ tải lên
 * @param signal Tín hiệu cho phép hủy bỏ tải lên giữa chừng (AbortSignal)
 */
export async function uploadSingle(
  url: string, // URL đích của S3/R2 nhận dữ liệu tải lên
  headers: Record<string, string>, // Danh sách các cặp key-value header cần gửi
  body: Blob, // Dữ liệu tệp cần tải lên
  onProgress?: (p: UploadProgress) => void, // Hàm thông báo tiến độ cho giao diện
  signal?: AbortSignal, // Tín hiệu nhận lệnh huỷ từ người dùng
  fetchFn: typeof fetch = globalThis.fetch, // Hàm fetch tuỳ biến (nếu dùng trong môi trường Node/test)
): Promise<void> {
  // Trả về Promise hoàn thành khi tải lên xong thành công
  // Kiểm tra nếu môi trường hiện tại có đối tượng XMLHttpRequest (thường là trình duyệt web)
  if (typeof XMLHttpRequest !== "undefined") {
    // Trả về một Promise bất đồng bộ để bao bọc quá trình gọi XMLHttpRequest
    return new Promise<void>((resolve, reject) => {
      // Khởi tạo một đối tượng XMLHttpRequest mới để gửi yêu cầu mạng
      const xhr = new XMLHttpRequest();

      // Mở kết nối HTTP với phương thức PUT tới đường dẫn presigned URL
      xhr.open("PUT", url);

      // Lặp qua từng tiêu đề HTTP được máy chủ yêu cầu trong headers
      for (const [key, value] of Object.entries(headers)) {
        // Thiết lập từng tiêu đề HTTP vào yêu cầu gửi đi
        xhr.setRequestHeader(key, value);
      }

      // Lắng nghe sự kiện tiến độ tải lên của đối tượng upload
      xhr.upload.onprogress = (event: ProgressEvent) => {
        // Kiểm tra xem trình duyệt có tính toán được tổng dung lượng tệp không
        if (event.lengthComputable && onProgress) {
          // Tính toán phần trăm hoàn thành làm tròn số nguyên từ 0 đến 100
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          // Gọi hàm onProgress để truyền số byte đã tải và phần trăm về cho giao diện
          onProgress({ loaded: event.loaded, total: event.total, percent });
        }
      };

      // Xử lý sự kiện khi yêu cầu tải lên hoàn thành thành công từ máy chủ
      xhr.onload = () => {
        // Kiểm tra mã trạng thái HTTP có nằm trong khoảng thành công 200-299 không
        if (xhr.status >= 200 && xhr.status < 300) {
          // Báo hoàn thành 100% nếu có hàm theo dõi tiến độ
          if (onProgress) onProgress({ loaded: body.size, total: body.size, percent: 100 });
          // Kết thúc Promise thành công
          resolve();
        } else {
          // Báo lỗi nếu mã phản hồi HTTP không phải là thành công (ví dụ 403, 500)
          reject(new Error(`Tải lên tệp thất bại với mã lỗi HTTP: ${xhr.status}`));
        }
      };

      // Xử lý sự kiện khi xảy ra lỗi kết nối mạng
      xhr.onerror = () => {
        // Từ chối Promise với thông báo lỗi mất kết nối mạng
        reject(new Error("Lỗi mạng trong quá trình tải tệp lên kho lưu trữ"));
      };

      // Xử lý sự kiện khi yêu cầu tải lên bị hủy bỏ giữa chừng
      xhr.onabort = () => {
        // Từ chối Promise với thông báo yêu cầu đã bị hủy
        reject(new Error("Quá trình tải tệp lên đã bị hủy"));
      };

      // Kiểm tra nếu người dùng truyền vào tín hiệu huỷ AbortSignal
      if (signal) {
        // Nếu tín hiệu đã ở trạng thái bị huỷ từ trước đó
        if (signal.aborted) {
          // Huỷ ngay lập tức yêu cầu mạng
          xhr.abort();
          // Báo lỗi huỷ bỏ
          return reject(new Error("Quá trình tải tệp lên đã bị hủy"));
        }
        // Đăng ký lắng nghe sự kiện huỷ bỏ từ tín hiệu signal
        signal.addEventListener("abort", () => {
          // Gọi hàm huỷ của đối tượng XMLHttpRequest khi nhận tín hiệu
          xhr.abort();
        });
      }

      // Bắt đầu gửi dữ liệu nhị phân của tệp đi
      xhr.send(body);
    });
  }

  // Trường hợp chạy trên Node.js hoặc môi trường không có XMLHttpRequest (dùng fetch)
  const actualFetch = fetchFn ?? globalThis.fetch;
  const res = await actualFetch(url, {
    method: "PUT", // Sử dụng phương thức PUT
    headers, // Gắn các tiêu đề HTTP
    body, // Đưa dữ liệu tệp vào phần thân
    signal, // Gắn tín hiệu huỷ
  });

  // Kiểm tra nếu phản hồi của fetch không thành công
  if (!res.ok) {
    // Ném ra lỗi kèm theo mã trạng thái HTTP
    throw new Error(`Tải lên tệp thất bại với mã lỗi HTTP: ${res.status}`);
  }

  // Báo tiến độ 100% khi fetch hoàn tất
  if (onProgress) {
    onProgress({ loaded: body.size, total: body.size, percent: 100 });
  }
}
