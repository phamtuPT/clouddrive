import { CodeWindow, PageHeader } from "@web/components/ui";
import { DocLayout } from "../components/Shell";
import { useI18n } from "../lib/i18n";

/** Trang SDK (/sdk): hướng dẫn clouddrive-sdk cho JavaScript/TypeScript */
export function SdkPage() {
  const { lang } = useI18n();

  const toc = [
    { id: "cai-dat", label: lang === "vi" ? "Cài đặt" : "Installation" },
    { id: "khoi-tao", label: lang === "vi" ? "Khởi tạo" : "Initialization" },
    { id: "upload", label: "upload()" },
    { id: "list", label: "list()" },
    { id: "share", label: "share()" },
    { id: "geturl", label: "getUrl()" },
    { id: "delete", label: "delete()" },
    { id: "loi", label: lang === "vi" ? "Xử lý lỗi" : "Error Handling" },
  ];

  const methods = [
    {
      id: "upload",
      sig: "upload(file, { visibility, folder?, name?, onProgress?, signal? })",
      desc:
        lang === "vi"
          ? "Tải Blob/File/Uint8Array lên. Tệp > 100 MB tự chia phần 10 MB, chạy 3 luồng song song, mỗi phần thử lại tới 3 lần. folder là đường dẫn, tự tạo nếu chưa có. Truyền signal của AbortController để huỷ."
          : "Upload Blob/File/Uint8Array. Files > 100 MB automatically chunk into 10 MB parts, transferring across 3 parallel streams with 3 retries per chunk. folder path auto-created if nonexistent. Pass AbortController signal to cancel.",
      code: `import fs from "node:fs/promises";

const file = await fs.openAsBlob("./banner.png"); // Node.js 20+
const result = await cd.upload(file, {
  name: "banner.png",
  folder: "/marketing/2026",
  visibility: "public", // "public" (permanent CDN link) or "private" (owner only, expiring download links)
  onProgress: (percent) => console.log(\`\${percent}%\`),
});

console.log(result.id, result.url); // url = null for private files`,
    },
    {
      id: "list",
      sig: 'list(folder = "/"): Promise<FileItem[]>',
      desc:
        lang === "vi"
          ? "Lấy toàn bộ tệp và thư mục trong một đường dẫn, tự đi hết các trang. Thư mục không tồn tại thì trả mảng rỗng."
          : "Retrieves all files and folders in a specified path, automatically traversing all pages. Returns empty array if folder does not exist.",
      code: `const items = await cd.list("/marketing/2026");
for (const item of items) {
  console.log(item.type, item.name, item.sizeBytes ?? 0);
}`,
    },
    {
      id: "share",
      sig: "share(id, { expiresIn, password?, maxDownloads? }): Promise<ShareResult>",
      desc:
        lang === "vi"
          ? 'Tạo link chia sẻ cho người không có tài khoản. expiresIn là "1h" | "1d" | "7d" | null.'
          : 'Creates public share links for external recipients. expiresIn accepts "1h" | "1d" | "7d" | null.',
      code: `const share = await cd.share(result.id, {
  expiresIn: "7d",
  password: "secret-password",
  maxDownloads: 5,
});
console.log(share.link, share.expiresAt);`,
    },
    {
      id: "geturl",
      sig: "getUrl(id): Promise<string>",
      desc:
        lang === "vi"
          ? "Tệp công khai: trả URL cố định qua CDN. Tệp riêng tư: trả link ký sống 5 phút."
          : "Public files: returns permanent CDN URL. Private files: returns 5-minute presigned temporary URL.",
      code: `const url = await cd.getUrl(result.id);`,
    },
    {
      id: "delete",
      sig: "delete(id): Promise<true>",
      desc:
        lang === "vi"
          ? "Đưa tệp hoặc thư mục vào thùng rác; tự xoá hẳn sau 30 ngày, khôi phục được trong thời gian đó từ web."
          : "Moves file or folder to trash; permanently purged after 30 days, restorable from the web app before expiration.",
      code: `await cd.delete(result.id);`,
    },
  ];

  return (
    <DocLayout toc={toc}>
      <PageHeader
        title={lang === "vi" ? "SDK JavaScript" : "JavaScript SDK"}
        description={
          lang === "vi" ? (
            <>
              <code className="font-mono">clouddrive-sdk</code> cho Node.js 20+ và trình duyệt, có
              sẵn kiểu TypeScript, hỗ trợ cả ESM và CommonJS. Lo phần chia phần, thử lại và phân
              trang thay cho bạn.
            </>
          ) : (
            <>
              <code className="font-mono">clouddrive-sdk</code> for Node.js 20+ and modern browsers,
              complete with TypeScript types and ESM / CommonJS support. Handles multipart chunking,
              concurrency, retries, and pagination automatically.
            </>
          )
        }
        actions={
          <a href="https://www.npmjs.com/package/clouddrive-sdk" className="btn btn-secondary">
            {lang === "vi" ? "Xem trên npm" : "View on npm"}
          </a>
        }
      />

      <div className="space-y-10">
        <section id="cai-dat" className="scroll-mt-20 space-y-3">
          <h3 className="section-title">{lang === "vi" ? "Cài đặt" : "Installation"}</h3>
          <CodeWindow
            tabs={[
              { label: "npm", code: "npm install clouddrive-sdk" },
              { label: "pnpm", code: "pnpm add clouddrive-sdk" },
              { label: "yarn", code: "yarn add clouddrive-sdk" },
            ]}
          />
        </section>

        <section id="khoi-tao" className="scroll-mt-20 space-y-3">
          <h3 className="section-title">{lang === "vi" ? "Khởi tạo" : "Initialization"}</h3>
          <p className="text-sm text-ink-2">
            {lang === "vi"
              ? "Mặc định SDK gọi môi trường prod. Đặt baseUrl để trỏ sang dev khi thử nghiệm."
              : "By default, the SDK connects to production. Set baseUrl to point to dev during integration testing."}
          </p>
          <CodeWindow
            tabs={[
              {
                label: "ESM",
                code: `import { CloudDrive, CloudDriveError } from "clouddrive-sdk";

const cd = new CloudDrive({
  apiKey: process.env.CLOUDDRIVE_API_KEY,
  // baseUrl: "https://api-dev.clouddrive.io.vn/ext/v1",
});`,
              },
              {
                label: "CommonJS",
                code: `const { CloudDrive } = require("clouddrive-sdk");

const cd = new CloudDrive({ apiKey: process.env.CLOUDDRIVE_API_KEY });`,
              },
            ]}
          />
        </section>

        {methods.map((m) => (
          <section key={m.id} id={m.id} className="scroll-mt-20 space-y-3">
            <h3 className="section-title font-mono">{m.sig}</h3>
            <p className="text-sm text-ink-2">{m.desc}</p>
            <CodeWindow tabs={[{ label: "TypeScript", code: m.code }]} />
          </section>
        ))}

        <section id="loi" className="scroll-mt-20 space-y-3">
          <h3 className="section-title">{lang === "vi" ? "Xử lý lỗi" : "Error Handling"}</h3>
          <p className="text-sm text-ink-2">
            {lang === "vi" ? (
              <>
                Mọi lỗi từ API được ném ra dưới dạng{" "}
                <code className="font-mono">CloudDriveError</code> với{" "}
                <code className="font-mono">code</code>, <code className="font-mono">status</code>,{" "}
                <code className="font-mono">requestId</code>. Danh sách mã lỗi xem ở trang Tài liệu.
              </>
            ) : (
              <>
                All API errors are thrown as instances of{" "}
                <code className="font-mono">CloudDriveError</code> with{" "}
                <code className="font-mono">code</code>, <code className="font-mono">status</code>,{" "}
                and <code className="font-mono">requestId</code>. See the Documentation page for
                error code mappings.
              </>
            )}
          </p>
          <CodeWindow
            tabs={[
              {
                label: "TypeScript",
                code: `try {
  await cd.upload(file, { visibility: "public" });
} catch (err) {
  if (err instanceof CloudDriveError && err.code === "STORAGE_QUOTA_EXCEEDED") {
    // notify user to clear quota
  } else if (err instanceof CloudDriveError && err.status === 429) {
    // retry after cooldown
  } else {
    throw err;
  }
}`,
              },
            ]}
          />
          <div className="alert">
            {lang === "vi"
              ? "Chỉ dùng SDK trực tiếp trên trình duyệt cho bản demo hoặc trang nội bộ. Với sản phẩm thật, gọi SDK từ máy chủ của bạn để không lộ API key."
              : "Only use the SDK directly in client browsers for internal tools or demos. In production applications, call the SDK from your server to safeguard secret API keys."}
          </div>
        </section>
      </div>
    </DocLayout>
  );
}
