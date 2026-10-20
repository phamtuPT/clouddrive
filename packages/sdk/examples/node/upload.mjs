// Ví dụ sử dụng CloudDrive SDK trên môi trường Node.js (>= 20)
// Nhập thư viện hệ thống fs/promises để mở tệp tin dưới dạng Blob
import fs from "node:fs/promises";
// Nhập lớp CloudDrive và lớp bắt lỗi CloudDriveError từ SDK
import { CloudDrive, CloudDriveError } from "clouddrive-sdk";

// Hàm chính thực thi luồng tải và quản lý tệp mẫu
async function main() {
  // Lấy API key từ biến môi trường của hệ thống
  const apiKey = process.env.CLOUDDRIVE_API_KEY || "cd_live_sample_key_12345";

  // Khởi tạo đối tượng CloudDrive SDK với API key
  const cd = new CloudDrive({ apiKey });

  try {
    // Tạo một tệp dữ liệu giả lập để thử nghiệm tải lên
    const sampleFilePath = "demo_sample.txt";
    // Ghi một đoạn văn bản vào tệp
    await fs.writeFile(sampleFilePath, "Xin chào! Đây là tệp thử nghiệm tải lên CloudDrive SDK.");

    // Mở tệp dưới dạng Blob theo chuẩn Node.js 20+
    const fileBlob = await fs.openAsBlob(sampleFilePath);

    // Gọi hàm upload để tải tệp lên thư mục /products với chế độ công khai
    const uploaded = await cd.upload(fileBlob, {
      name: "demo_sample.txt", // Tên tệp hiển thị
      folder: "/products", // Thư mục lưu trữ
      visibility: "public", // Đặt chế độ công khai để có URL xem trực tiếp
      onProgress: (percent) => {
        // In ra màn hình phần trăm tiến độ tải lên
        console.log(`Tiến độ tải lên: ${percent}%`);
      },
    });

    // In thông tin tệp vừa tải lên thành công
    console.log("Tải lên thành công:", uploaded);

    // Lấy danh sách các tệp trong thư mục /products
    const items = await cd.list("/products");
    console.log("Danh sách tệp trong thư mục /products:", items);

    // Tạo liên kết chia sẻ có thời hạn 1 ngày cho tệp vừa tải
    const shareInfo = await cd.share(uploaded.id, {
      expiresIn: "1d", // Hạn dùng 1 ngày
      maxDownloads: 5, // Tối đa 5 lượt tải
    });
    console.log("Liên kết chia sẻ đã tạo:", shareInfo.link);

    // Xoá tệp tạm trên máy sau khi chạy xong
    await fs.unlink(sampleFilePath);
  } catch (err) {
    // Bắt và phân loại lỗi từ CloudDriveError
    if (err instanceof CloudDriveError) {
      console.error(`Lỗi API [${err.code}]: ${err.message} (HTTP ${err.status})`);
    } else {
      console.error("Lỗi không mong muốn:", err);
    }
  }
}

// Gọi thực thi hàm chính
main();
