import { useEffect } from "react";
import { config } from "../../config";

/**
 * Trang dành cho lập trình viên đã chuyển sang cổng developer (apps/developers):
 * /developer → <cổng>/console (quản lý API key), /developer/docs cũ → <cổng>/reference.
 */
export function PortalRedirect({ path }: { path: string }) {
  const target = `${config.developersUrl}${path}`;
  useEffect(() => window.location.replace(target), [target]);
  return (
    <p className="p-8 text-sm text-ink-3">
      Trang này đã chuyển sang cổng developer: <a href={target}>{target}</a>…
    </p>
  );
}
