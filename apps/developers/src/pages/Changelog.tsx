import { PageHeader } from "@web/components/ui";
import { useI18n } from "../lib/i18n";

/** Các thay đổi người dùng API thấy được, mới nhất ở trên. Thêm mục mới mỗi khi API hoặc SDK đổi. */
const ENTRIES = [
  {
    date: "2026-11-15",
    title: {
      vi: "Dự án và Developer Console",
      en: "Projects and Developer Console",
    },
    tags: ["api", "portal"],
    items: {
      vi: [
        "Developer Console chuyển về cổng (/console): đăng nhập bằng tài khoản CloudDrive.",
        "Dự án: mỗi dự án có kho tệp, hạn mức 1 GB, khoá API và thống kê riêng, tách khỏi Drive cá nhân; tối đa 5 dự án.",
        "Khoá API thuộc một dự án: gọi /ext/v1 bằng khoá đó là thao tác trên kho của dự án. Khoá tạo trước đây vẫn chạy như cũ (Drive cá nhân), nên chuyển sang khoá của dự án.",
        "Thư viện tệp của dự án ngay trong console: duyệt, tải lên, lấy link, đổi chế độ, xoá, thùng rác.",
        "API mới: /developer/projects; mã lỗi PROJECT_LIMIT, PROJECT_NOT_EMPTY.",
      ],
      en: [
        "Developer Console moved into the portal (/console): sign in with your CloudDrive account.",
        "Projects: each has its own file store, 1 GB quota, API keys and usage, apart from your personal Drive; up to 5 projects.",
        "API keys belong to a project: calling /ext/v1 with a key operates on that project's store. Existing keys keep working on your personal Drive; switch to project keys.",
        "Project file library in the console: browse, upload, copy links, change visibility, delete, trash.",
        "New API: /developer/projects; error codes PROJECT_LIMIT, PROJECT_NOT_EMPTY.",
      ],
    },
  },
  {
    date: "2026-11-02",
    title: {
      vi: "Cổng developers.clouddrive.io.vn",
      en: "Portal developers.clouddrive.io.vn",
    },
    tags: ["portal"],
    items: {
      vi: [
        "Tài liệu, tra cứu API, SDK và nhật ký thay đổi chuyển sang tên miền riêng cho developer.",
        "Trang Tra cứu API sinh trực tiếp từ hợp đồng OpenAPI, gọi thử được mọi endpoint bằng API key.",
      ],
      en: [
        "Documentation, API reference, SDK guides, and changelog moved to dedicated developer domain.",
        "Interactive API Reference generated directly from OpenAPI contract, supporting live test calls.",
      ],
    },
  },
  {
    date: "2026-11-02",
    title: {
      vi: "clouddrive-sdk 0.1.0 trên npm",
      en: "clouddrive-sdk 0.1.0 on npm",
    },
    tags: ["sdk"],
    items: {
      vi: [
        "npm install clouddrive-sdk: ESM + CommonJS, có kiểu TypeScript.",
        "Mặc định gọi https://api.clouddrive.io.vn/ext/v1.",
        "list() của thư mục không tồn tại trả mảng rỗng thay vì lỗi.",
      ],
      en: [
        "npm install clouddrive-sdk: ESM + CommonJS with bundled TypeScript types.",
        "Defaults to https://api.clouddrive.io.vn/ext/v1.",
        "list() on non-existent folders returns an empty array instead of throwing an error.",
      ],
    },
  },
  {
    date: "2026-11-02",
    title: {
      vi: "Tên miền API cố định",
      en: "Dedicated API Domains",
    },
    tags: ["api"],
    items: {
      vi: [
        "API chạy ở api.clouddrive.io.vn (prod) và api-dev.clouddrive.io.vn (dev). Địa chỉ execute-api cũ vẫn dùng được.",
      ],
      en: [
        "API running on api.clouddrive.io.vn (prod) and api-dev.clouddrive.io.vn (dev). Previous execute-api endpoints remain functional.",
      ],
    },
  },
  {
    date: "2026-11-02",
    title: {
      vi: "Tệp công khai và link chia sẻ",
      en: "Public Files and Share Links",
    },
    tags: ["api"],
    items: {
      vi: [
        "publicUrl chuyển sang files.clouddrive.io.vn, kèm ?v= để không bị cache cũ sau khi tệp đổi.",
        "Tệp đưa vào thùng rác hoặc chuyển riêng tư không còn xem được qua link công khai cũ.",
        "Link chia sẻ có hạn được dọn tự động sau khi hết hạn.",
        "Gọi complete đồng thời chỉ tính dung lượng một lần.",
      ],
      en: [
        "publicUrl routes through files.clouddrive.io.vn with ?v= query token to prevent stale CDN cache.",
        "Files trashed or changed to private are immediately blocked from public access.",
        "Expired share links are automatically purged.",
        "Concurrent complete calls calculate storage quota strictly once (idempotent).",
      ],
    },
  },
  {
    date: "2026-10-31",
    title: {
      vi: "Ảnh thu nhỏ và chuyển kho",
      en: "Thumbnails and Storage Tier Migration",
    },
    tags: ["api"],
    items: {
      vi: [
        "Ảnh JPEG/PNG/WebP ≤ 20 MB có thumbnailUrl sau khi tải lên.",
        "Đổi công khai/riêng tư chạy nền; trong lúc chuyển, node có moving: true.",
      ],
      en: [
        "JPEG/PNG/WebP images ≤ 20 MB generate a thumbnailUrl asynchronously after upload.",
        "Public/private tier switching runs in background; nodes indicate moving: true during migration.",
      ],
    },
  },
];

/** Trang Cập nhật mới (/changelog) */
export function ChangelogPage() {
  const { lang } = useI18n();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader
        title={lang === "vi" ? "Cập nhật mới" : "Changelog"}
        description={
          lang === "vi"
            ? "Thay đổi của Developer API và SDK, mới nhất ở trên."
            : "Recent updates and release notes for CloudDrive API and SDK."
        }
      />
      <ol className="space-y-8">
        {ENTRIES.map((e) => {
          const title = e.title[lang];
          const items = e.items[lang];
          return (
            <li key={title} className="grid gap-2 sm:grid-cols-[8rem_1fr]">
              <time className="font-mono text-xs text-ink-3">{e.date}</time>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-bold text-ink">{title}</h3>
                  {e.tags.map((t) => (
                    <span key={t} className="badge">
                      {t}
                    </span>
                  ))}
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
                  {items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
