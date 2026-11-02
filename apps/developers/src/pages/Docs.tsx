import {
  DOWNLOAD_URL_TTL_SECONDS,
  ERROR_STATUS,
  MAX_FILE_SIZE,
  MULTIPART_THRESHOLD,
  PART_SIZE,
  PENDING_UPLOAD_TTL_HOURS,
  PUT_URL_TTL_SECONDS,
  TRASH_RETENTION_DAYS,
  VISIBILITY_MOVE_LIMIT,
} from "@clouddrive/contracts";
import { Link } from "react-router";
import { CodeWindow, PageHeader } from "@web/components/ui";
import { CONSOLE_URL, EXT_BASE } from "../config";
import { DocLayout } from "../components/Shell";

const MB = 1024 * 1024;

/** Ý nghĩa mã lỗi; HTTP status lấy từ ERROR_STATUS của contracts nên luôn khớp với API */
const ERROR_HINTS: Record<keyof typeof ERROR_STATUS, string> = {
  VALIDATION_ERROR: "Tham số hoặc body sai; xem error.details để biết trường nào",
  UNAUTHORIZED: "Thiếu hoặc sai x-api-key, hoặc key đã bị thu hồi",
  SHARE_PASSWORD_REQUIRED: "Link chia sẻ cần mật khẩu",
  FORBIDDEN: "Không có quyền với tài nguyên này",
  SHARE_PASSWORD_INVALID: "Sai mật khẩu link chia sẻ",
  NOT_FOUND: "Không tìm thấy tệp, thư mục hoặc link (hoặc không thuộc tài khoản của key)",
  INVALID_MOVE: "Không thể chuyển thư mục vào chính nó hoặc thư mục con",
  NODE_BUSY: "Tệp đang được chuyển kho, thử lại sau ít giây",
  UPLOAD_INCOMPLETE: "Gọi complete khi dữ liệu chưa lên đủ",
  API_KEY_LIMIT: "Đã đạt số API key tối đa của tài khoản",
  SHARE_EXPIRED: "Link chia sẻ đã hết hạn",
  SHARE_EXHAUSTED: "Link chia sẻ đã hết lượt tải",
  SHARE_REVOKED: "Link chia sẻ đã bị thu hồi",
  STORAGE_QUOTA_EXCEEDED: "Vượt dung lượng còn lại của tài khoản",
  FILE_TOO_LARGE: `Tệp lớn hơn ${MAX_FILE_SIZE / 1024 / MB} GB`,
  SIZE_MISMATCH: "Kích thước thật khác sizeBytes đã khai báo",
  VISIBILITY_SIZE_LIMIT: `Chỉ đổi công khai/riêng tư cho tệp ≤ ${VISIBILITY_MOVE_LIMIT / MB} MB`,
  TREE_TOO_LARGE: "Thư mục có quá nhiều mục để thao tác một lần",
  RATE_LIMITED: "Gọi quá nhanh; chờ rồi thử lại",
  API_QUOTA_EXCEEDED: "Hết hạn mức lượt gọi của tháng",
  SHARE_LOCKED: "Nhập sai mật khẩu quá nhiều lần, link tạm khoá",
  INTERNAL_ERROR: "Lỗi phía máy chủ; gửi kèm requestId khi báo lỗi",
  NOT_IMPLEMENTED: "Tính năng chưa có",
};

const TOC = [
  { id: "bat-dau", label: "Bắt đầu nhanh" },
  { id: "xac-thuc", label: "Xác thực" },
  { id: "dinh-dang", label: "Định dạng phản hồi" },
  { id: "phan-trang", label: "Phân trang" },
  { id: "tai-len", label: "Tải tệp lên" },
  { id: "cong-khai", label: "Công khai & riêng tư" },
  { id: "chia-se", label: "Chia sẻ" },
  { id: "gioi-han", label: "Giới hạn" },
  { id: "ma-loi", label: "Mã lỗi" },
];

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 border-b border-line py-8 first:pt-0">
      <h3 className="section-title mb-4">{title}</h3>
      <div className="space-y-4 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

const C = ({ children }: { children: React.ReactNode }) => (
  <code className="bg-muted px-1 py-0.5 font-mono text-xs text-ink">{children}</code>
);

/** Trang Tài liệu (/docs): hướng dẫn tích hợp từ đầu tới cuối */
export function DocsPage() {
  return (
    <DocLayout toc={TOC}>
      <PageHeader
        title="Tài liệu"
        description="Mọi thứ cần để tích hợp CloudDrive vào ứng dụng: xác thực, tải tệp, chia sẻ và xử lý lỗi."
      />

      <Section id="bat-dau" title="Bắt đầu nhanh">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Đăng nhập CloudDrive, mở{" "}
            <a href={CONSOLE_URL} className="text-ink underline underline-offset-2">
              Developer Console
            </a>{" "}
            và tạo API key. Key dạng <C>cd_live_…</C> chỉ hiện một lần, hãy lưu ngay.
          </li>
          <li>
            Gọi thử: liệt kê tệp ở thư mục gốc. Có thể dùng{" "}
            <Link to="/sdk" className="text-ink underline underline-offset-2">
              SDK JavaScript
            </Link>{" "}
            hoặc bất kỳ thư viện HTTP nào.
          </li>
        </ol>
        <CodeWindow
          tabs={[
            {
              label: "cURL",
              code: `export CLOUDDRIVE_API_KEY="cd_live_..."\n\ncurl "${EXT_BASE}/nodes" \\\n  -H "x-api-key: $CLOUDDRIVE_API_KEY"`,
            },
          ]}
        />
        <p>
          Gốc API: <C>{EXT_BASE}</C>. Mọi endpoint và tham số xem ở{" "}
          <Link to="/reference" className="text-ink underline underline-offset-2">
            Tra cứu API
          </Link>
          .
        </p>
      </Section>

      <Section id="xac-thuc" title="Xác thực">
        <p>
          Gửi key trong header <C>x-api-key</C> ở mọi yêu cầu. Key gắn với tài khoản tạo ra nó: chỉ
          thấy và sửa được tệp của tài khoản đó. Thu hồi key trong Developer Console thì key mất
          hiệu lực ngay.
        </p>
        <div className="alert">
          Không nhúng key vào mã chạy trên trình duyệt hoặc app di động công khai, vì ai xem mã
          nguồn cũng lấy được. Gọi API từ máy chủ của bạn, hoặc tạo link ký có hạn rồi trả cho
          client.
        </div>
      </Section>

      <Section id="dinh-dang" title="Định dạng phản hồi">
        <p>
          Phản hồi luôn là JSON. Thành công có <C>success: true</C> và <C>data</C>; lỗi có{" "}
          <C>success: false</C> và <C>error</C> với <C>code</C> ổn định để xử lý trong mã,{" "}
          <C>message</C> để hiển thị, <C>requestId</C> để tra log khi báo lỗi.
        </p>
        <CodeWindow
          tabs={[
            { label: "200", code: `{\n  "success": true,\n  "data": { "...": "..." }\n}` },
            {
              label: "4xx / 5xx",
              code: `{\n  "success": false,\n  "error": {\n    "code": "NOT_FOUND",\n    "message": "Không tìm thấy tệp",\n    "requestId": "fe80426b-3e74-4926-958b-cf1f94ff2317"\n  }\n}`,
            },
          ]}
        />
      </Section>

      <Section id="phan-trang" title="Phân trang">
        <p>
          Các danh sách trả <C>items</C> và <C>nextCursor</C>. Gửi lại <C>cursor=nextCursor</C> để
          lấy trang kế; <C>nextCursor: null</C> là hết. <C>limit</C> từ 1 tới 100, mặc định 50. Thư
          mục đứng trước tệp, sắp theo tên.
        </p>
      </Section>

      <Section id="tai-len" title="Tải tệp lên">
        <p>Tải lên gồm ba bước; dữ liệu đi thẳng lên kho lưu trữ, không qua máy chủ API:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <C>POST /files/upload-url</C> với tên, kích thước, MIME, thư mục và chế độ. API giữ chỗ
            dung lượng và trả URL đã ký (có hạn {PUT_URL_TTL_SECONDS / 3600} giờ).
          </li>
          <li>
            Tệp ≤ {MULTIPART_THRESHOLD / MB} MB: <C>mode: "single"</C>, PUT cả tệp lên <C>url</C>{" "}
            kèm đúng các <C>headers</C> trả về. Lớn hơn: <C>mode: "multipart"</C>, chia tệp thành
            phần {PART_SIZE / MB} MB và PUT từng phần lên <C>parts[n].url</C>.
          </li>
          <li>
            <C>POST /files/{"{id}"}/complete</C>: API kiểm tra kích thước thật, chốt dung lượng và
            tạo ảnh thu nhỏ cho ảnh. Gọi lại nhiều lần vẫn an toàn.
          </li>
        </ol>
        <p>
          Mất mạng giữa chừng: <C>POST /files/{"{id}"}/parts</C> trả các phần đã lên và URL mới cho
          phần còn thiếu, nên chỉ cần tải tiếp. Upload dở bị dọn sau {PENDING_UPLOAD_TTL_HOURS} giờ;
          huỷ chủ động bằng <C>DELETE /files/{"{id}"}/upload</C> để trả lại dung lượng ngay. SDK làm
          sẵn cả quy trình này trong <C>cd.upload()</C>.
        </p>
      </Section>

      <Section id="cong-khai" title="Công khai & riêng tư">
        <p>
          <strong className="text-ink">Công khai</strong>: lưu trên Cloudflare R2, có{" "}
          <C>publicUrl</C> cố định qua CDN để nhúng web, blog. URL có <C>?v=</C> đổi khi tệp đổi nên
          không bị cache cũ.
        </p>
        <p>
          <strong className="text-ink">Riêng tư</strong>: lưu trên Amazon S3, mã hoá. Lấy link tải
          bằng <C>GET /files/{"{id}"}/download-url</C>, link sống {DOWNLOAD_URL_TTL_SECONDS / 60}{" "}
          phút.
        </p>
        <p>
          Xoá đưa tệp vào thùng rác, tự xoá hẳn sau {TRASH_RETENTION_DAYS} ngày; tệp công khai trong
          thùng rác không còn truy cập được qua <C>publicUrl</C>.
        </p>
      </Section>

      <Section id="chia-se" title="Chia sẻ">
        <p>
          <C>POST /files/{"{id}"}/shares</C> tạo link cho người không có tài khoản: thời hạn{" "}
          <C>1h</C>, <C>1d</C>, <C>7d</C> hoặc <C>null</C> (không hạn), tuỳ chọn mật khẩu và số lượt
          tải tối đa. Trả về <C>link</C> dạng <C>/s/{"{id}"}</C> để gửi cho người nhận.
        </p>
      </Section>

      <Section id="gioi-han" title="Giới hạn">
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <tbody className="divide-y divide-line">
              {[
                ["Tốc độ mỗi key", "10 yêu cầu/giây, chịu được đợt 20 yêu cầu"],
                ["Lượt gọi mỗi key", "10.000 yêu cầu/tháng"],
                ["Kích thước tệp", `tối đa ${MAX_FILE_SIZE / 1024 / MB} GB`],
                ["Dung lượng tài khoản", "1 GB (gói miễn phí)"],
                ["Đổi chế độ tệp", `tệp ≤ ${VISIBILITY_MOVE_LIMIT / MB} MB`],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td className="px-4 py-2.5 text-ink">{k}</td>
                  <td className="px-4 py-2.5">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Vượt giới hạn trả <C>429</C> (<C>RATE_LIMITED</C> hoặc <C>API_QUOTA_EXCEEDED</C>). Thử lại
          sau với độ trễ tăng dần. Số lượt đã dùng xem ở Developer Console.
        </p>
      </Section>

      <Section id="ma-loi" title="Mã lỗi">
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-2">HTTP</th>
                <th className="px-4 py-2">code</th>
                <th className="px-4 py-2">Ý nghĩa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Object.entries(ERROR_STATUS).map(([code, status]) => (
                <tr key={code}>
                  <td className="px-4 py-2 font-mono text-xs text-ink-3">{status}</td>
                  <td className="px-4 py-2 font-mono text-xs text-ink">{code}</td>
                  <td className="px-4 py-2">{ERROR_HINTS[code as keyof typeof ERROR_STATUS]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </DocLayout>
  );
}
