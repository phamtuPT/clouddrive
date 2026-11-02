import { useEffect } from "react";
import { config } from "../../config";

/** /developer/docs cũ: chuyển sang trang Tra cứu API của cổng developer */
export function DeveloperDocsRedirect() {
  const target = `${config.developersUrl}/reference`;
  useEffect(() => window.location.replace(target), [target]);
  return (
    <p className="p-8 text-sm text-ink-3">
      Tài liệu API đã chuyển sang <a href={target}>{target}</a>…
    </p>
  );
}
