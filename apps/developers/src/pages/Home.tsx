import { Link } from "react-router";
import operations from "virtual:ext-api";
import { Icon, type IconName } from "@web/components/Icon";
import { CodeWindow } from "@web/components/ui";
import { useAccount } from "../account";
import { CONSOLE_URL } from "../config";
import { LIST_RESPONSE, LIST_SNIPPETS } from "../components/snippets";
import { TAGS } from "./Reference";
import { useI18n } from "../lib/i18n";

const GROUP_ICONS: Record<string, IconName> = {
  nodes: "folder",
  transfer: "upload",
  shares: "share",
  trash: "harddrive",
};

export function HomePage() {
  const { lang } = useI18n();
  const account = useAccount();
  const groups = Object.entries(
    operations.reduce<Record<string, typeof operations>>((acc, op) => {
      (acc[op.tag] ??= []).push(op);
      return acc;
    }, {}),
  );

  const features =
    lang === "vi"
      ? [
          "REST + JSON, mọi phản hồi cùng dạng { success, data } hoặc { success, error }",
          "Một header x-api-key là đủ, không cần OAuth",
          "Tệp tới 1 GB: tự chia phần 10 MB, tải tiếp được khi mất mạng",
          "Tệp công khai có URL cố định qua CDN; tệp riêng tư dùng link ký có hạn",
          "Mã lỗi rõ ràng, kèm requestId để tra log",
        ]
      : [
          "REST + JSON, all responses follow standard { success, data } or { success, error }",
          "One x-api-key header is all you need, no OAuth required",
          "Files up to 1 GB: automatic 10 MB chunking, resumable on network interruption",
          "Public files get permanent CDN URLs; private files use temporary signed links",
          "Clear error codes with requestId for fast log tracing",
        ];

  const steps =
    lang === "vi"
      ? [
          {
            title: "Tạo dự án và API key",
            body: "Đăng nhập Developer Console bằng tài khoản CloudDrive, tạo dự án (kho tệp riêng, tách khỏi Drive cá nhân) rồi tạo key cd_live_…. Key chỉ hiện một lần.",
          },
          {
            title: "Cài SDK hoặc dùng HTTP",
            body: "npm install clouddrive-sdk cho JavaScript/TypeScript, hoặc gọi thẳng REST API từ bất kỳ ngôn ngữ nào.",
          },
          {
            title: "Gọi API đầu tiên",
            body: "Liệt kê tệp, tải tệp lên, tạo link chia sẻ. Thử ngay trong trang Tra cứu API bằng key của bạn.",
          },
        ]
      : [
          {
            title: "Create a project and API key",
            body: "Sign in to Developer Console with your CloudDrive account, create a project (its own file store, apart from your personal Drive), then a cd_live_… key. Shown once.",
          },
          {
            title: "Install SDK or use HTTP",
            body: "npm install clouddrive-sdk for JS/TS, or call the REST API directly from any language.",
          },
          {
            title: "Make your first call",
            body: "List files, upload files, create share links. Try it interactively in the API Reference page.",
          },
        ];

  return (
    <>
      {/* Phần mở đầu */}
      <section className="dot-grid relative overflow-hidden border-b border-line">
        {/* Nền: hai quầng sáng mờ và vài vệt sáng chạy chéo (chỉ trang trí) */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="hero-glow -top-48 -left-40 h-[36rem] w-[36rem]" />
          <div className="hero-glow -right-32 -bottom-56 h-[40rem] w-[40rem] opacity-70" />
          <div className="hero-beam top-[18%]" />
          <div className="hero-beam top-[52%] [animation-delay:-4s] [animation-duration:14s]" />
          <div className="hero-beam top-[80%] [animation-delay:-9s] [animation-duration:18s]" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-2">
          <div>
            <span className="badge">Developer API · REST / JSON</span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-balance text-ink md:text-5xl">
              {lang === "vi"
                ? "Lưu trữ và chia sẻ tệp từ ứng dụng của bạn"
                : "Store and share files from your applications"}
            </h1>
            <p className="mt-5 max-w-xl text-base text-ink-2">
              {lang === "vi"
                ? "Một API key để tải tệp lên, quản lý thư mục, tạo link chia sẻ có hạn và mật khẩu. Tệp công khai phục vụ qua CDN, tệp riêng tư nằm trên kho mã hoá."
                : "One API key to upload files, manage folders, and create expiring, password-protected share links. Public files served via CDN, private files encrypted at rest."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={CONSOLE_URL} className="btn btn-primary">
                <Icon name="key" size={16} />{" "}
                {account ? "Developer Console" : lang === "vi" ? "Lấy API key" : "Get API key"}
              </Link>
              <Link to="/docs" className="btn btn-secondary">
                <Icon name="book" size={16} /> {lang === "vi" ? "Đọc tài liệu" : "Read docs"}
              </Link>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6">
              {[
                [String(operations.length), lang === "vi" ? "endpoint" : "endpoints"],
                ["1 GB", lang === "vi" ? "mỗi tệp" : "per file"],
                ["x-api-key", lang === "vi" ? "xác thực" : "auth header"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="font-display text-xl font-bold text-ink">{value}</dt>
                  <dd className="text-xs text-ink-3">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="min-w-0">
            <CodeWindow tabs={LIST_SNIPPETS} typing maxHeight="20rem" />
          </div>
        </div>
      </section>

      {/* Nhóm API, sinh từ openapi.yaml */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="section-title text-2xl">
            {lang === "vi" ? "Các nhóm API" : "API Groups"}
          </h2>
          <p className="mt-2 text-sm text-ink-2">
            {lang === "vi"
              ? "Toàn bộ endpoint dưới /ext/v1, sinh trực tiếp từ hợp đồng OpenAPI của hệ thống."
              : "All endpoints under /ext/v1, generated directly from the system OpenAPI spec."}
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {groups.map(([tag, ops]) => {
              const tagInfo = TAGS[tag]?.[lang] ?? TAGS[tag]?.vi ?? { title: tag, blurb: "" };
              return (
                <Link
                  key={tag}
                  to={`/reference#${tag}`}
                  className="card group p-5 transition hover:border-ink"
                >
                  <span className="flex h-9 w-9 items-center justify-center border border-line-strong text-ink">
                    <Icon name={GROUP_ICONS[tag] ?? "code"} size={18} />
                  </span>
                  <h3 className="mt-4 font-display text-base font-bold text-ink">
                    {tagInfo.title}
                  </h3>
                  <p className="mt-1 text-sm text-ink-2">{tagInfo.blurb}</p>
                  <ul className="mt-4 space-y-1">
                    {ops.map((op) => (
                      <li
                        key={op.operationId}
                        className="truncate font-mono text-[11px] text-ink-3"
                      >
                        <span className="text-ink-2">{op.method}</span> {op.path}
                      </li>
                    ))}
                  </ul>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Đặc điểm + phản hồi mẫu */}
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-16 lg:grid-cols-2">
          <div>
            <h2 className="section-title text-2xl">
              {lang === "vi" ? "Thiết kế cho developer" : "Designed for Developers"}
            </h2>
            <ul className="mt-8 space-y-4">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-3 text-sm text-ink-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center bg-ink text-inverse">
                    <Icon name="check" size={12} strokeWidth={3} />
                  </span>
                  {f}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <CodeWindow
              tabs={[{ label: "GET /ext/v1/nodes · 200 OK", code: LIST_RESPONSE }]}
              maxHeight="26rem"
            />
          </div>
        </div>
      </section>

      {/* Ba bước bắt đầu */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="section-title text-2xl">
            {lang === "vi" ? "Bắt đầu trong vài phút" : "Get Started in Minutes"}
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="card p-5">
                <span className="font-mono text-xs text-ink-3">0{i + 1}</span>
                <h3 className="mt-2 font-display text-base font-bold text-ink">{s.title}</h3>
                <p className="mt-2 text-sm text-ink-2">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Lời kêu gọi */}
      <section className="dot-grid">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink">
            {lang === "vi" ? "Sẵn sàng tích hợp?" : "Ready to Integrate?"}
          </h2>
          <p className="mt-3 text-ink-2">
            {lang === "vi"
              ? "Tài khoản CloudDrive miễn phí đi kèm 1 GB dung lượng và 10.000 lượt gọi API mỗi tháng."
              : "Free CloudDrive accounts include 1 GB storage and 10,000 API requests per month."}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href={CONSOLE_URL} className="btn btn-primary">
              {lang === "vi" ? "Mở Developer Console" : "Open Developer Console"}
            </a>
            <Link to="/reference" className="btn btn-secondary">
              {lang === "vi" ? "Tra cứu API" : "API Reference"}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
