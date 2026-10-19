/** Khung trang chưa làm: ghi rõ hạng mục và người phụ trách. */
export function Placeholder({ title, task }: { title: string; task: string }) {
  return (
    <section>
      <h2 className="mb-2 text-2xl font-semibold">{title}</h2>
      <p className="text-gray-500">Đang phát triển ({task}).</p>
    </section>
  );
}
