// 50 người dùng ảo: xin upload-url rồi PUT 1 MB thẳng lên S3.
// TODO(T19): gọi complete và dọn tệp sau khi đo xong.
import http from "k6/http";
import { check, sleep } from "k6";

export const options = { vus: 50, duration: "3m" };

const payload = "x".repeat(1024 * 1024);

export default function () {
  const auth = { Authorization: `Bearer ${__ENV.ID_TOKEN}`, "Content-Type": "application/json" };
  const ticket = http.post(
    `${__ENV.API_URL}/v1/files/upload-url`,
    JSON.stringify({
      name: `k6-${__VU}-${__ITER}.bin`,
      sizeBytes: payload.length,
      mimeType: "application/octet-stream",
      parentId: null,
      visibility: "private",
    }),
    { headers: auth },
  );
  if (!check(ticket, { "upload-url 200": (r) => r.status === 200 })) return;

  const { url, headers } = ticket.json("data");
  const put = http.put(url, payload, { headers });
  check(put, { "PUT 200": (r) => r.status === 200 });
  sleep(1);
}
