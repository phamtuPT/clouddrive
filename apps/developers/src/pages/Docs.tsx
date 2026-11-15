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
import { useI18n } from "../lib/i18n";

const MB = 1024 * 1024;

/** Ý nghĩa mã lỗi; HTTP status lấy từ ERROR_STATUS của contracts nên luôn khớp với API */
const ERROR_HINTS: Record<keyof typeof ERROR_STATUS, { vi: string; en: string }> = {
  VALIDATION_ERROR: {
    vi: "Tham số hoặc body sai; xem error.details để biết trường nào",
    en: "Invalid parameter or body; check error.details for details",
  },
  UNAUTHORIZED: {
    vi: "Thiếu hoặc sai x-api-key, hoặc key đã bị thu hồi",
    en: "Missing or invalid x-api-key, or key has been revoked",
  },
  SHARE_PASSWORD_REQUIRED: {
    vi: "Link chia sẻ cần mật khẩu",
    en: "Share link requires a password",
  },
  FORBIDDEN: {
    vi: "Không có quyền với tài nguyên này",
    en: "Forbidden: No permission for this resource",
  },
  SHARE_PASSWORD_INVALID: {
    vi: "Sai mật khẩu link chia sẻ",
    en: "Incorrect password for share link",
  },
  NOT_FOUND: {
    vi: "Không tìm thấy tệp, thư mục hoặc link (hoặc không thuộc tài khoản của key)",
    en: "File, folder, or link not found (or outside key account)",
  },
  INVALID_MOVE: {
    vi: "Không thể chuyển thư mục vào chính nó hoặc thư mục con",
    en: "Cannot move a folder into itself or its subfolder",
  },
  NODE_BUSY: {
    vi: "Tệp đang được chuyển kho, thử lại sau ít giây",
    en: "File is currently moving storage, retry shortly",
  },
  UPLOAD_INCOMPLETE: {
    vi: "Gọi complete khi dữ liệu chưa lên đủ",
    en: "Called complete before all parts were uploaded",
  },
  API_KEY_LIMIT: {
    vi: "Dự án đã có số API key tối đa (5 khoá đang hoạt động)",
    en: "Maximum number of active API keys reached for this project (5)",
  },
  PROJECT_LIMIT: {
    vi: "Tài khoản đã có số dự án tối đa (5)",
    en: "Maximum number of projects reached for this account (5)",
  },
  PROJECT_NOT_EMPTY: {
    vi: "Dự án còn tệp nên chưa xoá được",
    en: "Project still contains files and cannot be deleted",
  },
  SHARE_EXPIRED: {
    vi: "Link chia sẻ đã hết hạn",
    en: "Share link has expired",
  },
  SHARE_EXHAUSTED: {
    vi: "Link chia sẻ đã hết lượt tải",
    en: "Share link download limit reached",
  },
  SHARE_REVOKED: {
    vi: "Link chia sẻ đã bị thu hồi",
    en: "Share link has been revoked",
  },
  STORAGE_QUOTA_EXCEEDED: {
    vi: "Vượt dung lượng còn lại của tài khoản",
    en: "Account storage quota exceeded",
  },
  FILE_TOO_LARGE: {
    vi: `Tệp lớn hơn ${MAX_FILE_SIZE / 1024 / MB} GB`,
    en: `File larger than ${MAX_FILE_SIZE / 1024 / MB} GB`,
  },
  SIZE_MISMATCH: {
    vi: "Kích thước thật khác sizeBytes đã khai báo",
    en: "Actual size does not match declared sizeBytes",
  },
  VISIBILITY_SIZE_LIMIT: {
    vi: `Chỉ đổi công khai/riêng tư cho tệp ≤ ${VISIBILITY_MOVE_LIMIT / MB} MB`,
    en: `Visibility change only allowed for files ≤ ${VISIBILITY_MOVE_LIMIT / MB} MB`,
  },
  TREE_TOO_LARGE: {
    vi: "Thư mục có quá nhiều mục để thao tác một lần",
    en: "Folder contains too many items to operate at once",
  },
  RATE_LIMITED: {
    vi: "Gọi quá nhanh; chờ rồi thử lại",
    en: "Rate limited; back off and retry",
  },
  API_QUOTA_EXCEEDED: {
    vi: "Hết hạn mức lượt gọi của tháng",
    en: "Monthly API request quota exceeded",
  },
  SHARE_LOCKED: {
    vi: "Nhập sai mật khẩu quá nhiều lần, link tạm khoá",
    en: "Temporarily locked due to too many failed password attempts",
  },
  INTERNAL_ERROR: {
    vi: "Lỗi phía máy chủ; gửi kèm requestId khi báo lỗi",
    en: "Server error; include requestId when reporting",
  },
  NOT_IMPLEMENTED: {
    vi: "Tính năng chưa có",
    en: "Feature not implemented",
  },
};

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
  const { lang } = useI18n();

  const toc = [
    { id: "bat-dau", label: lang === "vi" ? "Bắt đầu nhanh" : "Quickstart" },
    { id: "xac-thuc", label: lang === "vi" ? "Xác thực" : "Authentication" },
    { id: "dinh-dang", label: lang === "vi" ? "Định dạng phản hồi" : "Response Format" },
    { id: "phan-trang", label: lang === "vi" ? "Phân trang" : "Pagination" },
    { id: "tai-len", label: lang === "vi" ? "Tải tệp lên" : "Uploading Files" },
    { id: "cong-khai", label: lang === "vi" ? "Công khai & riêng tư" : "Public & Private" },
    { id: "chia-se", label: lang === "vi" ? "Chia sẻ" : "Sharing" },
    { id: "gioi-han", label: lang === "vi" ? "Giới hạn" : "Limits" },
    { id: "ma-loi", label: lang === "vi" ? "Mã lỗi" : "Error Codes" },
  ];

  return (
    <DocLayout toc={toc}>
      <PageHeader
        title={lang === "vi" ? "Tài liệu" : "Documentation"}
        description={
          lang === "vi"
            ? "Mọi thứ cần để tích hợp CloudDrive vào ứng dụng: xác thực, tải tệp, chia sẻ và xử lý lỗi."
            : "Everything you need to integrate CloudDrive: authentication, uploads, sharing, and error handling."
        }
      />

      <Section id="bat-dau" title={lang === "vi" ? "Bắt đầu nhanh" : "Quickstart"}>
        {lang === "vi" ? (
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Đăng nhập{" "}
              <a href={CONSOLE_URL} className="text-ink underline underline-offset-2">
                Developer Console
              </a>{" "}
              bằng tài khoản CloudDrive, tạo dự án rồi tạo API key trong dự án. Key dạng{" "}
              <C>cd_live_…</C> chỉ hiện một lần, hãy lưu ngay. Mọi tệp tải lên bằng key nằm trong
              kho của dự án (hạn mức 1 GB), không lẫn với Drive cá nhân, và xem được ở tab Tệp của
              dự án.
            </li>
            <li>
              Gọi thử: liệt kê tệp ở thư mục gốc. Có thể dùng{" "}
              <Link to="/sdk" className="text-ink underline underline-offset-2">
                SDK JavaScript
              </Link>{" "}
              hoặc bất kỳ thư viện HTTP nào.
            </li>
          </ol>
        ) : (
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Sign in to{" "}
              <a href={CONSOLE_URL} className="text-ink underline underline-offset-2">
                Developer Console
              </a>{" "}
              with your CloudDrive account, create a project, then an API key in it. Keys start with{" "}
              <C>cd_live_…</C> and are shown once. Files uploaded with the key live in the project's
              own store (1 GB quota), apart from your personal Drive, and show up in the project's
              Files tab.
            </li>
            <li>
              Make a test call: list files at root. You can use the official{" "}
              <Link to="/sdk" className="text-ink underline underline-offset-2">
                JavaScript SDK
              </Link>{" "}
              or any HTTP client library.
            </li>
          </ol>
        )}
        <CodeWindow
          tabs={[
            {
              label: "cURL",
              code: `export CLOUDDRIVE_API_KEY="cd_live_..."\n\ncurl "${EXT_BASE}/nodes" \\\n  -H "x-api-key: $CLOUDDRIVE_API_KEY"`,
            },
          ]}
        />
        <p>
          {lang === "vi" ? "Gốc API: " : "Base URL: "}
          <C>{EXT_BASE}</C>.{" "}
          {lang === "vi" ? (
            <>
              Mọi endpoint và tham số xem ở{" "}
              <Link to="/reference" className="text-ink underline underline-offset-2">
                Tra cứu API
              </Link>
              .
            </>
          ) : (
            <>
              Browse all endpoints and parameters in{" "}
              <Link to="/reference" className="text-ink underline underline-offset-2">
                API Reference
              </Link>
              .
            </>
          )}
        </p>
      </Section>

      <Section id="xac-thuc" title={lang === "vi" ? "Xác thực" : "Authentication"}>
        <p>
          {lang === "vi"
            ? "Gửi key trong header x-api-key ở mọi yêu cầu. Key gắn với tài khoản tạo ra nó: chỉ thấy và sửa được tệp của tài khoản đó. Thu hồi key trong Developer Console thì key mất hiệu lực ngay."
            : "Include your key in the x-api-key header on every request. Keys are bound to the creating account: only files belonging to that account are accessible. Revoking a key in Developer Console invalidates it immediately."}
        </p>
        <div className="alert">
          {lang === "vi"
            ? "Không nhúng key vào mã chạy trên trình duyệt hoặc app di động công khai, vì ai xem mã nguồn cũng lấy được. Gọi API từ máy chủ của bạn, hoặc tạo link ký có hạn rồi trả cho client."
            : "Never expose secret API keys in browser frontend code or public client-side apps. Route requests through your backend server, or issue short-lived presigned URLs for client downloads."}
        </div>
      </Section>

      <Section id="dinh-dang" title={lang === "vi" ? "Định dạng phản hồi" : "Response Format"}>
        <p>
          {lang === "vi" ? (
            <>
              Phản hồi luôn là JSON. Thành công có <C>success: true</C> và <C>data</C>; lỗi có{" "}
              <C>success: false</C> và <C>error</C> với <C>code</C> ổn định để xử lý trong mã,{" "}
              <C>message</C> để hiển thị, <C>requestId</C> để tra log khi báo lỗi.
            </>
          ) : (
            <>
              All responses are returned as JSON envelopes. Success responses return{" "}
              <C>success: true</C> with <C>data</C>; error responses return <C>success: false</C>{" "}
              with <C>error</C> containing an actionable <C>code</C>, user-facing <C>message</C>,
              and a unique <C>requestId</C> for tracing.
            </>
          )}
        </p>
        <CodeWindow
          tabs={[
            { label: "200", code: `{\n  "success": true,\n  "data": { "...": "..." }\n}` },
            {
              label: "4xx / 5xx",
              code: `{\n  "success": false,\n  "error": {\n    "code": "NOT_FOUND",\n    "message": "${lang === "vi" ? "Không tìm thấy tệp" : "File not found"}",\n    "requestId": "fe80426b-3e74-4926-958b-cf1f94ff2317"\n  }\n}`,
            },
          ]}
        />
      </Section>

      <Section id="phan-trang" title={lang === "vi" ? "Phân trang" : "Pagination"}>
        <p>
          {lang === "vi" ? (
            <>
              Các danh sách trả <C>items</C> và <C>nextCursor</C>. Gửi lại <C>cursor=nextCursor</C>{" "}
              để lấy trang kế; <C>nextCursor: null</C> là hết. <C>limit</C> từ 1 tới 100, mặc định
              50. Thư mục đứng trước tệp, sắp theo tên.
            </>
          ) : (
            <>
              List endpoints return an <C>items</C> array and a <C>nextCursor</C> string. Pass{" "}
              <C>cursor=nextCursor</C> to fetch subsequent pages; <C>nextCursor: null</C> indicates
              the last page. <C>limit</C> ranges from 1 to 100 (default 50). Folders precede files.
            </>
          )}
        </p>
      </Section>

      <Section id="tai-len" title={lang === "vi" ? "Tải tệp lên" : "Uploading Files"}>
        <p>
          {lang === "vi"
            ? "Tải lên gồm ba bước; dữ liệu đi thẳng lên kho lưu trữ, không qua máy chủ API:"
            : "File uploads follow a direct 3-step pattern; file binary transfers directly to storage without passing through the API:"}
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <C>POST /files/upload-url</C>{" "}
            {lang === "vi"
              ? `với tên, kích thước, MIME, thư mục và chế độ. API giữ chỗ dung lượng và trả URL đã ký (có hạn ${PUT_URL_TTL_SECONDS / 3600} giờ).`
              : `with name, size, MIME type, folder, and storage mode. API reserves quota and returns presigned PUT URL(s) valid for ${PUT_URL_TTL_SECONDS / 3600}h.`}
          </li>
          <li>
            {lang === "vi" ? (
              <>
                Tệp ≤ {MULTIPART_THRESHOLD / MB} MB: <C>mode: "single"</C>, PUT cả tệp lên{" "}
                <C>url</C> kèm đúng các <C>headers</C> trả về. Lớn hơn: <C>mode: "multipart"</C>,
                chia tệp thành phần {PART_SIZE / MB} MB và PUT từng phần lên <C>parts[n].url</C>.
              </>
            ) : (
              <>
                Files ≤ {MULTIPART_THRESHOLD / MB} MB: <C>mode: "single"</C>, PUT entire file to{" "}
                <C>url</C> with matching headers. Larger files: <C>mode: "multipart"</C>, chunk into{" "}
                {PART_SIZE / MB} MB parts and PUT each part to <C>parts[n].url</C>.
              </>
            )}
          </li>
          <li>
            <C>POST /files/{"{id}"}/complete</C>:{" "}
            {lang === "vi"
              ? "API kiểm tra kích thước thật, chốt dung lượng và tạo ảnh thu nhỏ cho ảnh. Gọi lại nhiều lần vẫn an toàn."
              : "API verifies binary size, commits storage quota, and generates thumbnails for images. Safe to retry."}
          </li>
        </ol>
        <p>
          {lang === "vi" ? (
            <>
              Mất mạng giữa chừng: <C>POST /files/{"{id}"}/parts</C> trả các phần đã lên và URL mới
              cho phần còn thiếu, nên chỉ cần tải tiếp. Upload dở bị dọn sau{" "}
              {PENDING_UPLOAD_TTL_HOURS} giờ; huỷ chủ động bằng <C>DELETE /files/{"{id}"}/upload</C>{" "}
              để trả lại dung lượng ngay. SDK làm sẵn cả quy trình này trong <C>cd.upload()</C>.
            </>
          ) : (
            <>
              Interrupted transfers: <C>POST /files/{"{id}"}/parts</C> returns already uploaded
              parts and new URLs for missing parts, enabling resume. Incomplete uploads purged after{" "}
              {PENDING_UPLOAD_TTL_HOURS}h; abort with <C>DELETE /files/{"{id}"}/upload</C> to
              release quota. Handled automatically by SDK <C>cd.upload()</C>.
            </>
          )}
        </p>
      </Section>

      <Section id="cong-khai" title={lang === "vi" ? "Công khai & riêng tư" : "Public & Private"}>
        <p>
          <strong className="text-ink">{lang === "vi" ? "Công khai" : "Public"}</strong>:{" "}
          {lang === "vi" ? (
            <>
              ai có link cũng xem được, có <C>publicUrl</C> cố định phân phối qua CDN để nhúng web,
              blog. URL có <C>?v=</C> đổi khi tệp đổi nên không bị cache cũ.
            </>
          ) : (
            <>
              anyone with the link can view; provides a permanent <C>publicUrl</C> served over a
              CDN. Appends <C>?v=</C> cache-busting token on updates.
            </>
          )}
        </p>
        <p>
          <strong className="text-ink">{lang === "vi" ? "Riêng tư" : "Private"}</strong>:{" "}
          {lang === "vi" ? (
            <>
              chỉ truy cập được bằng khoá API của bạn, mã hoá khi lưu. Lấy link tải bằng{" "}
              <C>GET /files/{"{id}"}/download-url</C>, link sống {DOWNLOAD_URL_TTL_SECONDS / 60}{" "}
              phút.
            </>
          ) : (
            <>
              only reachable with your API key, encrypted at rest. Obtain short-lived download URLs
              via <C>GET /files/{"{id}"}/download-url</C> ({DOWNLOAD_URL_TTL_SECONDS / 60} min TTL).
            </>
          )}
        </p>
        <p>
          {lang === "vi"
            ? `Xoá đưa tệp vào thùng rác, tự xoá hẳn sau ${TRASH_RETENTION_DAYS} ngày; tệp công khai trong thùng rác không còn truy cập được qua publicUrl.`
            : `Deletion moves files to trash, purged after ${TRASH_RETENTION_DAYS} days; public files in trash are inaccessible via publicUrl.`}
        </p>
      </Section>

      <Section id="chia-se" title={lang === "vi" ? "Chia sẻ" : "Sharing"}>
        <p>
          {lang === "vi" ? (
            <>
              <C>POST /files/{"{id}"}/shares</C> tạo link cho người không có tài khoản: thời hạn{" "}
              <C>1h</C>, <C>1d</C>, <C>7d</C> hoặc <C>null</C> (không hạn), tuỳ chọn mật khẩu và số
              lượt tải tối đa. Trả về <C>link</C> dạng <C>/s/{"{id}"}</C> để gửi cho người nhận.
            </>
          ) : (
            <>
              <C>POST /files/{"{id}"}/shares</C> creates public share links for non-authenticated
              recipients: expirations of <C>1h</C>, <C>1d</C>, <C>7d</C> or <C>null</C> (never),
              optional password protection and download limits. Returns shareable <C>/s/{"{id}"}</C>{" "}
              links.
            </>
          )}
        </p>
      </Section>

      <Section id="gioi-han" title={lang === "vi" ? "Giới hạn" : "Limits & Quotas"}>
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <tbody className="divide-y divide-line">
              {(lang === "vi"
                ? [
                    ["Tốc độ mỗi key", "10 yêu cầu/giây, chịu được đợt 20 yêu cầu"],
                    ["Lượt gọi mỗi key", "10.000 yêu cầu/tháng"],
                    ["Kích thước tệp", `tối đa ${MAX_FILE_SIZE / 1024 / MB} GB`],
                    ["Dung lượng tài khoản", "1 GB (gói miễn phí)"],
                    ["Đổi chế độ tệp", `tệp ≤ ${VISIBILITY_MOVE_LIMIT / MB} MB`],
                  ]
                : [
                    ["Rate limit per key", "10 req/s, burst up to 20 requests"],
                    ["Monthly request quota", "10,000 requests/month"],
                    ["Maximum file size", `Up to ${MAX_FILE_SIZE / 1024 / MB} GB`],
                    ["Account storage quota", "1 GB (Free Tier)"],
                    ["Visibility change limit", `Files ≤ ${VISIBILITY_MOVE_LIMIT / MB} MB`],
                  ]
              ).map(([k, v]) => (
                <tr key={k}>
                  <td className="px-4 py-2.5 text-ink">{k}</td>
                  <td className="px-4 py-2.5">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {lang === "vi"
            ? "Vượt giới hạn trả 429 (RATE_LIMITED hoặc API_QUOTA_EXCEEDED). Thử lại sau với độ trễ tăng dần. Số lượt đã dùng xem ở Developer Console."
            : "Exceeding quotas returns HTTP 429 (RATE_LIMITED or API_QUOTA_EXCEEDED). Implement exponential backoff retry. View usage in Developer Console."}
        </p>
      </Section>

      <Section id="ma-loi" title={lang === "vi" ? "Mã lỗi" : "Error Codes"}>
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-2">HTTP</th>
                <th className="px-4 py-2">code</th>
                <th className="px-4 py-2">{lang === "vi" ? "Ý nghĩa" : "Description"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Object.entries(ERROR_STATUS).map(([code, status]) => (
                <tr key={code}>
                  <td className="px-4 py-2 font-mono text-xs text-ink-3">{status}</td>
                  <td className="px-4 py-2 font-mono text-xs text-ink">{code}</td>
                  <td className="px-4 py-2">
                    {ERROR_HINTS[code as keyof typeof ERROR_STATUS]?.[lang] ??
                      ERROR_HINTS[code as keyof typeof ERROR_STATUS]?.vi}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </DocLayout>
  );
}
