// 100 người dùng ảo gọi GET /v1/nodes trong 5 phút.
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 100,
  duration: "5m",
  thresholds: { http_req_failed: ["rate<0.01"], http_req_duration: ["p(95)<800"] },
};

export default function () {
  const res = http.get(`${__ENV.API_URL}/v1/nodes`, {
    headers: { Authorization: `Bearer ${__ENV.ID_TOKEN}` },
  });
  check(res, { "status 200": (r) => r.status === 200 });
  sleep(1);
}
