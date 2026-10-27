/** Khung trang chưa làm: ghi rõ hạng mục và người phụ trách. */
export function Placeholder({ title, task }: { title: string; task: string }) {
  return (
    <section>
      <h2 className="mb-2 text-2xl font-semibold text-ink">{title}</h2>
      <p className="text-ink-2">Đang phát triển ({task}).</p>
    </section>
  );
}
