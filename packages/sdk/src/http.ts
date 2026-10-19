import { CloudDriveError } from "./errors";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type Http = <T>(method: HttpMethod, path: string, body?: unknown) => Promise<T>;

/** Gọi API, đọc vỏ { success, data | error }, ném CloudDriveError khi lỗi. */
export function createHttp(opts: {
  baseUrl: string;
  headers: Record<string, string>;
  fetch?: typeof fetch;
}): Http {
  const doFetch = opts.fetch ?? globalThis.fetch;
  const base = opts.baseUrl.replace(/\/$/, "");

  return async <T>(method: HttpMethod, path: string, body?: unknown): Promise<T> => {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: {
        ...opts.headers,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const payload = (await res.json().catch(() => null)) as
      | { success: true; data: T }
      | {
          success: false;
          error: { code: string; message: string; requestId?: string; details?: unknown };
        }
      | null;

    if (payload?.success === true) return payload.data;
    throw new CloudDriveError({
      code: payload?.success === false ? payload.error.code : "INTERNAL_ERROR",
      message: payload?.success === false ? payload.error.message : `HTTP ${res.status}`,
      status: res.status,
      requestId: payload?.success === false ? payload.error.requestId : undefined,
      details: payload?.success === false ? payload.error.details : undefined,
    });
  };
}
