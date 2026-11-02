import { PageHeader } from "@web/components/ui";

/** Các thay đổi người dùng API thấy được, mới nhất ở trên. Thêm mục mới mỗi khi API hoặc SDK đổi. */
const ENTRIES = [
  {
    date: "2026-11-02",
    title: "Cổng developers.clouddrive.io.vn",
    tags: ["portal"],
    items: [
      "Tài liệu, tra cứu API, SDK và nhật ký thay đổi chuyển sang tên miền riêng cho developer.",
      "Trang Tra cứu API sinh trực tiếp từ hợp đồng OpenAPI, gọi thử được mọi endpoint bằng API key.",
    ],
  },
  {
    date: "2026-11-02",
    title: "clouddrive-sdk 0.1.0 trên npm",
    tags: ["sdk"],
    items: [
      "npm install clouddrive-sdk: ESM + CommonJS, có kiểu TypeScript.",
      "Mặc định gọi https://api.clouddrive.io.vn/ext/v1.",
      "list() của thư mục không tồn tại trả mảng rỗng thay vì lỗi.",
    ],
  },
  {
    date: "2026-11-02",
    title: "Tên miền API cố định",
    tags: ["api"],
    items: [
      "API chạy ở api.clouddrive.io.vn (prod) và api-dev.clouddrive.io.vn (dev). Địa chỉ execute-api cũ vẫn dùng được.",
    ],
  },
  {
    date: "2026-11-02",
    title: "Tệp công khai và link chia sẻ",
    tags: ["api"],
    items: [
      "publicUrl chuyển sang files.clouddrive.io.vn, kèm ?v= để không bị cache cũ sau khi tệp đổi.",
      "Tệp đưa vào thùng rác hoặc chuyển riêng tư không còn xem được qua link công khai cũ.",
      "Link chia sẻ có hạn được dọn tự động sau khi hết hạn.",
      "Gọi complete đồng thời chỉ tính dung lượng một lần.",
    ],
  },
  {
    date: "2026-10-31",
    title: "Ảnh thu nhỏ và chuyển kho",
    tags: ["api"],
    items: [
      "Ảnh JPEG/PNG/WebP ≤ 20 MB có thumbnailUrl sau khi tải lên.",
      "Đổi công khai/riêng tư chạy nền; trong lúc chuyển, node có moving: true.",
    ],
  },
];

/** Trang Cập nhật mới (/changelog) */
export function ChangelogPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader
        title="Cập nhật mới"
        description="Thay đổi của Developer API và SDK, mới nhất ở trên."
      />
      <ol className="space-y-8">
        {ENTRIES.map((e) => (
          <li key={e.title} className="grid gap-2 sm:grid-cols-[8rem_1fr]">
            <time className="font-mono text-xs text-ink-3">{e.date}</time>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold text-ink">{e.title}</h3>
                {e.tags.map((t) => (
                  <span key={t} className="badge">
                    {t}
                  </span>
                ))}
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
                {e.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
