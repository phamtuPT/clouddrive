import { CodeWindow, PageHeader } from "@web/components/ui";
import { DocLayout } from "../components/Shell";

const TOC = [
  { id: "cai-dat", label: "Cài đặt" },
  { id: "khoi-tao", label: "Khởi tạo" },
  { id: "upload", label: "upload()" },
  { id: "list", label: "list()" },
  { id: "share", label: "share()" },
  { id: "geturl", label: "getUrl()" },
  { id: "delete", label: "delete()" },
  { id: "loi", label: "Xử lý lỗi" },
];

const METHODS = [
  {
    id: "upload",
    sig: "upload(file, { visibility, folder?, name?, onProgress?, signal? })",
    desc: "Tải Blob/File/Uint8Array lên. Tệp > 100 MB tự chia phần 10 MB, chạy 3 luồng song song, mỗi phần thử lại tới 3 lần. folder là đường dẫn, tự tạo nếu chưa có. Truyền signal của AbortController để huỷ.",
    code: `import fs from "node:fs/promises";

const file = await fs.openAsBlob("./banner.png"); // Node.js 20+
const result = await cd.upload(file, {
  name: "banner.png",
  folder: "/marketing/2026",
  visibility: "public", // "public" (R2 + CDN) hoặc "private" (S3)
  onProgress: (percent) => console.log(\`\${percent}%\`),
});

console.log(result.id, result.url); // url = null với tệp riêng tư`,
  },
  {
    id: "list",
    sig: 'list(folder = "/"): Promise<FileItem[]>',
    desc: "Lấy toàn bộ tệp và thư mục trong một đường dẫn, tự đi hết các trang. Thư mục không tồn tại thì trả mảng rỗng.",
    code: `const items = await cd.list("/marketing/2026");
for (const item of items) {
  console.log(item.type, item.name, item.sizeBytes ?? 0);
}`,
  },
  {
    id: "share",
    sig: "share(id, { expiresIn, password?, maxDownloads? }): Promise<ShareResult>",
    desc: 'Tạo link chia sẻ cho người không có tài khoản. expiresIn là "1h" | "1d" | "7d" | null.',
    code: `const share = await cd.share(result.id, {
  expiresIn: "7d",
  password: "mat-khau-bi-mat",
  maxDownloads: 5,
});
console.log(share.link, share.expiresAt);`,
  },
  {
    id: "geturl",
    sig: "getUrl(id): Promise<string>",
    desc: "Tệp công khai: trả URL cố định qua CDN. Tệp riêng tư: trả link ký sống 5 phút.",
    code: `const url = await cd.getUrl(result.id);`,
  },
  {
    id: "delete",
    sig: "delete(id): Promise<true>",
    desc: "Đưa tệp hoặc thư mục vào thùng rác; tự xoá hẳn sau 30 ngày, khôi phục được trong thời gian đó từ web.",
    code: `await cd.delete(result.id);`,
  },
];

/** Trang SDK (/sdk): hướng dẫn clouddrive-sdk cho JavaScript/TypeScript */
export function SdkPage() {
  return (
    <DocLayout toc={TOC}>
      <PageHeader
        title="SDK JavaScript"
        description={
          <>
            <code className="font-mono">clouddrive-sdk</code> cho Node.js 20+ và trình duyệt, có sẵn
            kiểu TypeScript, hỗ trợ cả ESM và CommonJS. Lo phần chia phần, thử lại và phân trang
            thay cho bạn.
          </>
        }
        actions={
          <a href="https://www.npmjs.com/package/clouddrive-sdk" className="btn btn-secondary">
            Xem trên npm
          </a>
        }
      />

      <div className="space-y-10">
        <section id="cai-dat" className="scroll-mt-20 space-y-3">
          <h3 className="section-title">Cài đặt</h3>
          <CodeWindow
            tabs={[
              { label: "npm", code: "npm install clouddrive-sdk" },
              { label: "pnpm", code: "pnpm add clouddrive-sdk" },
              { label: "yarn", code: "yarn add clouddrive-sdk" },
            ]}
          />
        </section>

        <section id="khoi-tao" className="scroll-mt-20 space-y-3">
          <h3 className="section-title">Khởi tạo</h3>
          <p className="text-sm text-ink-2">
            Mặc định SDK gọi môi trường prod. Đặt <code className="font-mono">baseUrl</code> để trỏ
            sang dev khi thử nghiệm.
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

        {METHODS.map((m) => (
          <section key={m.id} id={m.id} className="scroll-mt-20 space-y-3">
            <h3 className="section-title font-mono">{m.sig}</h3>
            <p className="text-sm text-ink-2">{m.desc}</p>
            <CodeWindow tabs={[{ label: "TypeScript", code: m.code }]} />
          </section>
        ))}

        <section id="loi" className="scroll-mt-20 space-y-3">
          <h3 className="section-title">Xử lý lỗi</h3>
          <p className="text-sm text-ink-2">
            Mọi lỗi từ API được ném ra dưới dạng <code className="font-mono">CloudDriveError</code>{" "}
            với <code className="font-mono">code</code>, <code className="font-mono">status</code>,{" "}
            <code className="font-mono">requestId</code>. Danh sách mã lỗi xem ở trang Tài liệu.
          </p>
          <CodeWindow
            tabs={[
              {
                label: "TypeScript",
                code: `try {
  await cd.upload(file, { visibility: "public" });
} catch (err) {
  if (err instanceof CloudDriveError && err.code === "STORAGE_QUOTA_EXCEEDED") {
    // báo người dùng dọn bớt tệp
  } else if (err instanceof CloudDriveError && err.status === 429) {
    // chờ rồi thử lại
  } else {
    throw err;
  }
}`,
              },
            ]}
          />
          <div className="alert">
            Chỉ dùng SDK trực tiếp trên trình duyệt cho bản demo hoặc trang nội bộ. Với sản phẩm
            thật, gọi SDK từ máy chủ của bạn để không lộ API key.
          </div>
        </section>
      </div>
    </DocLayout>
  );
}
