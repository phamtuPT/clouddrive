// Import hằng số kích thước phần, số luồng tối đa và số lần thử lại từ contracts
import { PART_SIZE, UPLOAD_CONCURRENCY, UPLOAD_PART_RETRIES } from "@clouddrive/contracts";
// Import các kiểu dữ liệu liên quan từ file index cùng thư mục
import type { PartUrl, SignedParts, UploadProgress, UploadTransport } from "./index";

/**
 * Tải lên một phần cụ thể (part) bằng phương thức HTTP PUT
 * @param url Đường dẫn presigned URL của phần này
 * @param headers Các tiêu đề HTTP đi kèm
 * @param chunk Mảnh dữ liệu nhị phân cần tải lên
 * @param signal Tín hiệu huỷ
 */
async function uploadPartChunk(
  url: string, // URL ký sẵn của riêng phần này
  headers: Record<string, string>, // Header gửi kèm
  chunk: Blob, // Mảnh tệp cắt nhỏ
  signal?: AbortSignal, // Tín hiệu hủy nếu có
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<void> {
  // Kiểm tra nếu chạy trên trình duyệt có XMLHttpRequest
  if (typeof XMLHttpRequest !== "undefined") {
    // Trả về một Promise bất đồng bộ
    return new Promise<void>((resolve, reject) => {
      // Tạo kết nối mạng XMLHttpRequest
      const xhr = new XMLHttpRequest();
      // Khởi tạo phương thức PUT
      xhr.open("PUT", url);

      // Gắn các tiêu đề HTTP vào request
      for (const [k, v] of Object.entries(headers)) {
        xhr.setRequestHeader(k, v);
      }

      // Xử lý khi tải lên phần này hoàn tất
      xhr.onload = () => {
        // Kiểm tra mã HTTP 2xx
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(); // Báo thành công
        } else {
          // Báo lỗi nếu mã HTTP thất bại
          reject(new Error(`Tải phần thất bại với HTTP ${xhr.status}`));
        }
      };

      // Xử lý khi xảy ra lỗi mạng
      xhr.onerror = () => reject(new Error("Lỗi mạng khi tải phần"));
      // Xử lý khi người dùng huỷ
      xhr.onabort = () => reject(new Error("Tải phần đã bị huỷ"));

      // Lắng nghe tín hiệu huỷ bỏ nếu có
      if (signal) {
        if (signal.aborted) {
          xhr.abort();
          return reject(new Error("Tải phần đã bị huỷ"));
        }
        signal.addEventListener("abort", () => xhr.abort());
      }

      // Bắt đầu gửi dữ liệu của phần này đi
      xhr.send(chunk);
    });
  }

  // Chạy trên môi trường Node.js thì dùng hàm fetch
  const actualFetch = fetchFn ?? globalThis.fetch;
  const res = await actualFetch(url, { method: "PUT", headers, body: chunk, signal });
  // Kiểm tra kết quả phản hồi của fetch
  if (!res.ok) {
    throw new Error(`Tải phần thất bại với HTTP ${res.status}`);
  }
}

/**
 * Hàm điều phối tải lên nhiều phần song song (Multipart Upload) với cơ chế thử lại và tải tiếp
 */
export async function uploadMultipart<TNode>(
  file: Blob, // Toàn bộ tệp lớn cần tải
  fileId: string, // Định danh tệp do server cấp
  partSize: number = PART_SIZE, // Kích thước mỗi phần (mặc định 10 MB)
  initialParts: PartUrl[], // Danh sách các presigned URL cho từng phần ban đầu
  transport: UploadTransport<TNode>, // Đối tượng giao tiếp API với server
  headers: Record<string, string>, // Tiêu đề HTTP chung
  alreadyUploadedPartNumbers: Set<number>, // Tập hợp các phần đã tải lên trước đó (dùng khi tải tiếp)
  onProgress?: (p: UploadProgress) => void, // Hàm báo tiến độ cho giao diện
  signal?: AbortSignal, // Tín hiệu cho phép huỷ
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<void> {
  // Tính tổng dung lượng tệp theo số byte
  const totalBytes = file.size;
  // Tính tổng số phần cần tải lên
  const totalParts = Math.ceil(totalBytes / partSize);

  // Bản đồ lưu trữ URL hiện tại cho từng phần theo số thứ tự (partNumber)
  const partUrlMap = new Map<number, string>();
  // Nạp các URL ban đầu vào bản đồ
  for (const p of initialParts) {
    partUrlMap.set(p.partNumber, p.url);
  }

  // Mảng lưu số byte đã tải xong của từng phần (chỉ số 1 tới totalParts)
  const partLoadedBytes = new Array<number>(totalParts + 1).fill(0);

  // Đánh dấu dung lượng cho các phần đã tải lên thành công từ trước đó (khi tải tiếp)
  for (let pNum = 1; pNum <= totalParts; pNum++) {
    // Nếu phần này đã có trong danh sách đã tải
    if (alreadyUploadedPartNumbers.has(pNum)) {
      // Tính dung lượng của phần này (phần cuối có thể nhỏ hơn partSize)
      const thisPartBytes = Math.min(partSize, totalBytes - (pNum - 1) * partSize);
      // Ghi nhận số byte đã tải của phần này
      partLoadedBytes[pNum] = thisPartBytes;
    }
  }

  // Hàm tính tổng số byte đã tải và gọi callback thông báo tiến độ
  const notifyProgress = () => {
    // Nếu không có hàm nhận tiến độ thì bỏ qua
    if (!onProgress) return;
    // Tính tổng số byte của tất cả các phần đã hoàn thành
    const loaded = partLoadedBytes.reduce((sum, b) => sum + b, 0);
    // Tính phần trăm làm tròn từ 0 đến 100
    const percent = Math.min(100, Math.round((loaded / totalBytes) * 100));
    // Gửi đối tượng tiến độ về cho giao diện
    onProgress({ loaded, total: totalBytes, percent });
  };

  // Thông báo tiến độ ban đầu (có thể lớn hơn 0 nếu tải tiếp)
  notifyProgress();

  // Danh sách các số thứ tự phần chưa được tải lên
  const pendingPartNumbers: number[] = [];
  for (let i = 1; i <= totalParts; i++) {
    // Nếu phần này chưa được tải thành công thì đưa vào hàng đợi
    if (!alreadyUploadedPartNumbers.has(i)) {
      pendingPartNumbers.push(i);
    }
  }

  // Hàm thực hiện tải một phần đơn lẻ kèm cơ chế tự động thử lại 3 lần
  const uploadSinglePartWithRetry = async (partNumber: number): Promise<void> => {
    // Tính vị trí bắt đầu cắt byte trong tệp
    const startByte = (partNumber - 1) * partSize;
    // Tính vị trí kết thúc cắt byte trong tệp
    const endByte = Math.min(startByte + partSize, totalBytes);
    // Cắt ra một mảnh Blob nhỏ cho phần này
    const chunkBlob = file.slice(startByte, endByte);
    // Dung lượng chính xác của mảnh này
    const chunkSize = endByte - startByte;

    // Vòng lặp thử lại tối đa UPLOAD_PART_RETRIES lần (mặc định 3 lần)
    for (let attempt = 1; attempt <= UPLOAD_PART_RETRIES; attempt++) {
      // Kiểm tra nếu người dùng đã bấm huỷ thì ném lỗi dừng ngay
      if (signal?.aborted) {
        throw new Error("Quá trình tải tệp đã bị hủy");
      }

      // Lấy URL hiện tại của phần này từ bản đồ
      let currentUrl = partUrlMap.get(partNumber);

      // Nếu chưa có URL hoặc đã thử lại sau lần đầu (có thể URL hết hạn)
      if (!currentUrl || attempt > 1) {
        try {
          // Gọi API xin cấp lại presigned URL mới cho phần này
          const signed: SignedParts = await transport.signParts(fileId, [partNumber]);
          // Tìm URL mới trong danh sách trả về
          const found = signed.parts.find((p) => p.partNumber === partNumber);
          if (found) {
            // Cập nhật URL mới vào bản đồ
            partUrlMap.set(partNumber, found.url);
            currentUrl = found.url;
          }
        } catch {
          // Nếu xin lại URL thất bại thì vẫn giữ nguyên URL cũ để thử lại
        }
      }

      // Nếu vẫn không có URL để tải thì ném lỗi
      if (!currentUrl) {
        throw new Error(`Không có URL hợp lệ cho phần số ${partNumber}`);
      }

      try {
        // Thực hiện tải mảnh dữ liệu lên kho S3/R2
        await uploadPartChunk(currentUrl, headers, chunkBlob, signal, fetchFn);
        // Ghi nhận số byte đã tải xong cho phần này
        partLoadedBytes[partNumber] = chunkSize;
        // Cập nhật lại thanh tiến độ
        notifyProgress();
        // Hoàn thành phần này thành công, thoát vòng lặp retry
        return;
      } catch (err) {
        // Nếu đã hết số lần thử lại thì ném lỗi ra ngoài
        if (attempt === UPLOAD_PART_RETRIES) {
          throw new Error(
            `Thất bại khi tải phần ${partNumber} sau ${UPLOAD_PART_RETRIES} lần thử: ${String(err)}`,
            { cause: err },
          );
        }
        // Đợi 1 giây trước khi thử lại ở lần tiếp theo
        await new Promise((res) => setTimeout(res, 1000));
      }
    }
  };

  // Cơ chế thực thi đồng thời tối đa UPLOAD_CONCURRENCY luồng (mặc định 3 luồng song song)
  let currentIndex = 0; // Con trỏ chỉ tới phần tiếp theo trong mảng pendingPartNumbers

  // Hàm worker nhận nhiệm vụ liên tục cho đến khi hết hàng đợi
  const worker = async (): Promise<void> => {
    // Vòng lặp tiếp tục khi vẫn còn phần chưa được xử lý
    while (currentIndex < pendingPartNumbers.length) {
      // Kiểm tra nếu có lệnh huỷ thì dừng ngay
      if (signal?.aborted) throw new Error("Quá trình tải tệp đã bị hủy");

      // Lấy chỉ số hiện tại và tăng con trỏ lên 1
      const myIndex = currentIndex++;
      // Lấy số thứ tự phần cần tải
      const partNumber = pendingPartNumbers[myIndex];
      if (partNumber === undefined) {
        break;
      }

      // Thực hiện tải phần này kèm retry
      await uploadSinglePartWithRetry(partNumber);
    }
  };

  // Xác định số luồng worker thực tế cần chạy (không vượt quá số phần còn lại và không quá 3)
  const workersCount = Math.min(UPLOAD_CONCURRENCY, pendingPartNumbers.length);
  // Tạo mảng các promise worker chạy song song
  const workerPromises: Promise<void>[] = [];
  for (let w = 0; w < workersCount; w++) {
    workerPromises.push(worker());
  }

  // Chờ cho tất cả các worker hoàn thành toàn bộ các phần
  await Promise.all(workerPromises);

  // Đảm bảo thông báo 100% khi toàn bộ các phần đã xong
  notifyProgress();
}
