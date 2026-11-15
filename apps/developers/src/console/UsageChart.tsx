// Lượt gọi API theo ngày trong 30 ngày (mọi khoá của một dự án), từ Usage Plan của API Gateway.
import { useQuery } from "@tanstack/react-query";
import { StatusLine } from "@web/components/ui";
import { useI18n } from "@web/lib/i18n";
import { api, unwrap } from "../api";

export const usageQuery = (projectId: string) => ({
  queryKey: ["developer-usage", projectId],
  queryFn: () =>
    unwrap(api.GET("/developer/usage", { params: { query: { days: 30, projectId } } })),
});

export function UsageChart({ projectId }: { projectId: string }) {
  const { t, lang } = useI18n();
  const { data, isLoading } = useQuery(usageQuery(projectId));
  const points = data?.items ?? [];
  const total = points.reduce((sum, p) => sum + p.count, 0);
  const max = Math.max(1, ...points.map((p) => p.count));
  const locale = lang === "vi" ? "vi-VN" : "en-US";

  return (
    <section className="card p-5">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="section-title text-base">{t("developer.usageChartTitle")}</h3>
          <p className="mt-0.5 text-xs text-ink-3">
            {lang === "vi"
              ? "Mọi khoá của dự án. Hạn mức mỗi khoá: 10 yêu cầu/giây, 10.000 yêu cầu/tháng."
              : "All keys of this project. Per-key limit: 10 req/s, 10,000 req/month."}
          </p>
        </div>
        <span className="font-display text-3xl font-extrabold tracking-tight text-ink tabular-nums">
          {total.toLocaleString(locale)}
          <span className="ml-1 text-sm font-normal text-ink-3">
            {lang === "vi" ? "lượt gọi" : "calls"}
          </span>
        </span>
      </div>
      {isLoading ? (
        <StatusLine loading={lang === "vi" ? "Đang tải biểu đồ..." : "Loading chart..."} />
      ) : total > 0 ? (
        <div>
          <div className="flex h-40 items-end gap-1 border-b border-line-strong">
            {points.map((pt) => (
              <div
                key={pt.date}
                className="group relative flex h-full flex-1 flex-col items-center justify-end"
              >
                <div className="pointer-events-none absolute -top-8 z-10 hidden rounded bg-ink px-2 py-1 text-[11px] whitespace-nowrap text-inverse group-hover:block">
                  {pt.date}: {pt.count.toLocaleString(locale)}
                </div>
                <div
                  className="w-full rounded-t-sm bg-ink/80 transition group-hover:bg-ink"
                  style={{ height: `${Math.max(pt.count ? 2 : 0, (pt.count / max) * 100)}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-ink-3">
            <span>{points[0]?.date}</span>
            <span>{points[points.length - 1]?.date}</span>
          </div>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-ink-3">
          {lang === "vi"
            ? "Chưa có lượt gọi API nào trong 30 ngày qua."
            : "No API calls in the past 30 days."}
        </p>
      )}
    </section>
  );
}
