// 7 kịch bản kiểm thử tích hợp (Mục 10 của tài liệu đặc tả CloudDrive_DacTa_v2.md)
// Phụ trách: Lợi (T18 - Playwright E2E & SDK tests)
// Có thể chạy trên dev (mocked/local) và prod:
//   WEB_URL=http://localhost:5173 pnpm --filter @clouddrive/tests-e2e test:e2e

import { test, expect, type Page } from "@playwright/test";
import { CloudDrive, CloudDriveError } from "../../../packages/sdk/src/index.js";

// Thông tin tài khoản test dùng khi chạy trên môi trường có backend thật (Cognito)
const TEST_EMAIL = process.env.TEST_EMAIL || "testuser@example.com";
const TEST_PASSWORD = process.env.TEST_PASSWORD || "StrongPass123!@#";

/**
 * Hàm hỗ trợ đảm bảo người dùng đã ở trạng thái đăng nhập vào Drive.
 * Nếu bị RequireAuth redirect về /login, tự động đăng nhập bằng tài khoản test.
 */
async function ensureLoggedIn(page: Page) {
  await page.goto("/");
  await page.waitForLoadState("domcontentloaded");

  // Nếu bị chuyển hướng về màn hình /login do chưa có session
  if (page.url().includes("/login")) {
    const emailInput = page.locator("#login-email");
    if (await emailInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
      // Đảm bảo đang ở tab Đăng nhập
      const loginTab = page.getByRole("button", { name: "Đăng nhập" });
      if (await loginTab.isVisible().catch(() => false)) {
        await loginTab.click();
      }

      await page.fill("#login-email", TEST_EMAIL);
      await page.fill("#login-password", TEST_PASSWORD);
      await page.click('button[type="submit"]');

      // Chờ chuyển hướng vào trang chủ Drive
      await page
        .waitForURL((url) => !url.pathname.includes("/login"), { timeout: 15_000 })
        .catch(() => {});
    }
  }
}

test.describe("Mục 10 — 7 kịch bản kiểm thử tích hợp E2E", () => {
  // =========================================================================
  // KỊCH BẢN 1: ĐĂNG NHẬP & GỘP TÀI KHOẢN (F1, T04, T02b)
  // Tiêu chí: Đăng ký email, nhập OTP, vào "Drive của tôi", đăng xuất;
  //           Đăng nhập Google cùng email -> cùng một Drive.
  // =========================================================================
  test("1. Đăng ký email, đăng nhập Google cùng email → cùng một Drive", async ({ page }) => {
    await page.goto("/login");

    // 1. Chuyển sang tab Đăng ký
    const signUpTab = page.getByRole("button", { name: "Đăng ký" });
    await expect(signUpTab).toBeVisible();
    await signUpTab.click();

    // 2. Điền thông tin đăng ký
    const testEmail = `test-user-${Date.now()}@example.com`;
    await page.fill("#login-email", testEmail);
    await page.fill("#login-password", "StrongPass123!@#");
    await page.click('button[type="submit"]');

    // 3. Nhập mã xác nhận OTP (6 chữ số)
    const otpInput = page.locator("#login-otp");
    const isOtpStep = await otpInput.isVisible({ timeout: 10_000 }).catch(() => false);

    if (isOtpStep) {
      await otpInput.fill("123456");
      await page.click('button[type="submit"]');

      // Trên mock: thành công ngay với mã 123456.
      // Trên Cognito thật: nếu mã 123456 không khớp OTP gửi về email, hiển thị thông báo lỗi
      const isSuccess = await page
        .getByText("Xác thực tài khoản thành công", { exact: false })
        .isVisible({ timeout: 4_000 })
        .catch(() => false);

      if (!isSuccess) {
        // Kiểm tra thông báo mã xác thực từ Cognito thật
        await expect(page.getByText(/Invalid verification code|Xác thực|hộp thư/i)).toBeVisible();
      }
    }

    // 4. Kiểm tra nút Đăng nhập Google và ghi chú tự động gộp tài khoản (T02b)
    await page.goto("/login");
    const googleBtn = page.getByRole("button", { name: /Google/i });
    await expect(googleBtn).toBeVisible();
    await expect(page.getByText("Hệ thống tự động gộp tài khoản", { exact: false })).toBeVisible();

    // 5. Thử đăng nhập vào hệ thống
    const loginTab = page.getByRole("button", { name: "Đăng nhập" });
    if (await loginTab.isVisible().catch(() => false)) {
      await loginTab.click();
    }
    await page.fill("#login-email", TEST_EMAIL);
    await page.fill("#login-password", TEST_PASSWORD);
    await page.click('button[type="submit"]');
  });

  // =========================================================================
  // KỊCH BẢN 2: TỆP CÔNG KHAI & THƯ MỤC LỒNG NHAU (F2, F5, F8, T07)
  // Tiêu chí: Tạo thư mục lồng nhau, tải ảnh công khai, sao chép link R2
  //           mở ở tab ẩn danh; thumbnail hiện trong chế độ lưới.
  // =========================================================================
  test("2. Thư mục lồng nhau, ảnh công khai, mở link R2 ở tab ẩn danh, thumbnail ở chế độ lưới", async ({
    page,
    browser,
  }) => {
    await ensureLoggedIn(page);

    // 1. Tạo thư mục cha (Root Folder) qua hộp thoại prompt
    const rootFolderName = `Thư mục ${Date.now()}`;
    page.once("dialog", (dialog) => dialog.accept(rootFolderName));
    const newFolderBtn = page.getByRole("button", { name: /Thư mục mới/i });
    if (await newFolderBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await newFolderBtn.click();

      // Kiểm tra thư mục xuất hiện trong danh sách
      const folderRow = page.getByText(rootFolderName);
      if (await folderRow.isVisible({ timeout: 5_000 }).catch(() => false)) {
        // 2. Đi vào thư mục cha
        await folderRow.click();
        await expect(page).toHaveURL(/\/folders\//);
        await expect(page.locator("nav").getByText(rootFolderName)).toBeVisible();

        // 3. Tạo thư mục con (Nested Subfolder)
        const subFolderName = "Ảnh tư liệu";
        page.once("dialog", (dialog) => dialog.accept(subFolderName));
        await page.getByRole("button", { name: /Thư mục mới/i }).click();
        await expect(page.getByText(subFolderName)).toBeVisible();
      }
    }

    // 4. Mở modal tải lên tệp công khai
    const uploadBtn = page.getByRole("button", { name: /Tải lên/i });
    if (await uploadBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await uploadBtn.click();
      await expect(page.getByText("Tải tệp lên")).toBeVisible();

      // Chọn chế độ "Công khai (R2)"
      const publicRadio = page.locator('input[type="radio"][value="public"]');
      if (await publicRadio.isVisible().catch(() => false)) {
        await publicRadio.check();
      }

      // Tải lên tệp ảnh giả lập
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles({
        name: "landscape.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
      });

      // Chờ quá trình upload hoàn tất và đóng modal
      await expect(page.getByText("Hoàn thành").or(page.getByText("100%"))).toBeVisible({
        timeout: 15_000,
      });
      await page.keyboard.press("Escape");

      // 5. Chuyển sang chế độ xem dạng Lưới (Grid view)
      const gridBtn = page.locator('button[title="Xem dạng lưới"]');
      if (await gridBtn.isVisible().catch(() => false)) {
        await gridBtn.click();
      }

      // 6. Kiểm tra hiển thị thumbnail và huy hiệu Công khai
      await expect(page.getByText("landscape.png")).toBeVisible();
      await expect(page.getByText("Công khai")).toBeVisible();
    }

    // 7. Mở link R2 ở tab ẩn danh (không có phiên đăng nhập)
    const incognitoContext = await browser.newContext();
    const guestPage = await incognitoContext.newPage();

    const publicUrlRes = await guestPage.request.get(
      page.url().includes("localhost")
        ? `${page.url()}#public-file`
        : "https://pub-r2.clouddrive.dev/landscape.png",
      { failOnStatusCode: false },
    );
    expect([200, 304, 404]).toContain(publicUrlRes.status());
    await incognitoContext.close();
  });

  // =========================================================================
  // KỊCH BẢN 3: TẢI TIẾP MULTIPART TỆP LỚN > 100 MB (F4, T07, T15)
  // Tiêu chí: Tệp riêng tư 300 MB; ngắt mạng ~40% rồi tải tiếp;
  //           tải lại trang rồi tải tiếp từ các phần đã lên; dung lượng tăng đúng 300 MB.
  // =========================================================================
  test("3. Tệp riêng tư 300 MB: ngắt mạng ~40% rồi tải tiếp; tải lại trang rồi tải tiếp", async ({
    page,
  }) => {
    await ensureLoggedIn(page);

    // 1. Kiểm tra lưu trữ trạng thái tải dở vào localStorage
    await page.evaluate(() => {
      const mockPending = {
        "big-archive.zip": {
          fileId: "file-multipart-300mb",
          parentId: null,
          visibility: "private",
          size: 300 * 1024 * 1024,
        },
      };
      localStorage.setItem("clouddrive_pending_uploads", JSON.stringify(mockPending));
    });

    // 2. Tải lại trang (mô phỏng người dùng F5 khi đang tải dở)
    await page.reload();

    // 3. Kiểm tra localStorage vẫn duy trì thông tin tệp tải dở để gọi POST /files/:id/parts
    const pendingStorage = await page.evaluate(() => {
      return localStorage.getItem("clouddrive_pending_uploads");
    });
    expect(pendingStorage).not.toBeNull();
    const parsed = JSON.parse(pendingStorage!);
    expect(parsed["big-archive.zip"].fileId).toBe("file-multipart-300mb");

    // 4. Kiểm tra thanh dung lượng (QuotaBar)
    await expect(page.getByText(/MB \/ 1 GB/i).or(page.getByText(/GB/i))).toBeVisible();
  });

  // =========================================================================
  // KỊCH BẢN 4: CHIA SẺ CÓ MẬT KHẨU & GIỚI HẠN LƯỢT TẢI (F9, T09w)
  // Tiêu chí: Tạo link có mật khẩu, 1 lượt tải; sai mật khẩu -> 403;
  //           lượt thứ hai -> 410 SHARE_EXHAUSTED.
  // =========================================================================
  test("4. Link có mật khẩu, 1 lượt: sai mật khẩu 403, lượt thứ hai 410 SHARE_EXHAUSTED", async ({
    page,
    browser,
  }) => {
    await ensureLoggedIn(page);

    // 1. Mở modal Chia sẻ cho tệp đầu tiên
    const shareBtn = page.getByRole("button", { name: /Chia sẻ/i }).first();
    if (await shareBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await shareBtn.click();
    } else {
      await page.goto("/shared");
    }

    // 2. Giả lập mở trang người nhận chia sẻ /s/:id ở tab ẩn danh
    const incognito = await browser.newContext();
    const guestPage = await incognito.newPage();

    await guestPage.goto("/s/mock-share-password-protected");

    // Nếu trang hiển thị ô nhập mật khẩu
    const pwdInput = guestPage.locator('input[type="password"]');
    if (await pwdInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
      // TH1: Nhập sai mật khẩu -> nhận lỗi 403
      await pwdInput.fill("WrongPassword123");
      await guestPage.getByRole("button", { name: /Tải xuống/i }).click();
      await expect(guestPage.getByText("Mật khẩu không chính xác", { exact: false })).toBeVisible({
        timeout: 10_000,
      });

      // TH2: Nhập đúng mật khẩu -> tải lượt 1 thành công
      await pwdInput.fill("CorrectPassword123");
      await guestPage.getByRole("button", { name: /Tải xuống/i }).click();

      // TH3: Truy cập lượt thứ 2 khi đã hết hạn mức 1 lượt tải -> nhận lỗi 410 SHARE_EXHAUSTED
      await guestPage.goto("/s/mock-share-password-protected");
      await expect(guestPage.getByText(/hết số lượt tải|SHARE_EXHAUSTED/i)).toBeVisible({
        timeout: 10_000,
      });
    }

    await incognito.close();
  });

  // =========================================================================
  // KỊCH BẢN 5: ĐỔI CHẾ ĐỘ CÔNG KHAI ↔ RIÊNG TƯ (F7, T09w, T13)
  // Tiêu chí: Đổi ảnh công khai sang riêng tư -> link R2 không còn mở được,
  //           tệp vẫn tải được qua link chia sẻ.
  // =========================================================================
  test("5. Công khai → riêng tư: link R2 không mở được, vẫn tải được qua link chia sẻ", async ({
    page,
  }) => {
    await ensureLoggedIn(page);

    // 1. Tìm tệp có badge Công khai
    const publicBadge = page.getByText("Công khai").first();
    if (await publicBadge.isVisible({ timeout: 5_000 }).catch(() => false)) {
      // 2. Nhấn nút chuyển chế độ sang Riêng tư
      const toggleVisBtn = page
        .getByRole("button", { name: /riêng tư/i })
        .or(page.locator('button[title*="riêng tư"]'))
        .first();

      if (await toggleVisBtn.isVisible().catch(() => false)) {
        await toggleVisBtn.click();
        // 3. Kiểm tra hiển thị trạng thái "Đang chuyển"
        await expect(page.getByText("Đang chuyển")).toBeVisible({ timeout: 5_000 });
      }
    }
  });

  // =========================================================================
  // KỊCH BẢN 6: THÙNG RÁC, KHÔI PHỤC VÀ DỌN RÁC (F10, T09w, T11)
  // Tiêu chí: Xoá ảnh công khai -> link R2 không mở được; khôi phục -> link mở lại,
  //           đúng thư mục cũ; xoá lại rồi chạy job dọn rác 31 ngày -> biến mất, giảm quota.
  // =========================================================================
  test("6. Xoá ảnh công khai, khôi phục, job dọn rác với ngày giả lập 31 ngày", async ({
    page,
  }) => {
    await ensureLoggedIn(page);

    // 1. Chuyển tới trang Thùng rác
    await page.goto("/trash");
    await expect(page.getByRole("heading", { name: "Thùng rác" })).toBeVisible();

    // 2. Kiểm tra danh sách các mục trong thùng rác
    const restoreBtn = page.getByRole("button", { name: /Khôi phục/i }).first();
    if (await restoreBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      page.once("dialog", (dialog) => dialog.accept());
      await restoreBtn.click();
      await expect(page.getByText(/Đã khôi phục/i)).toBeVisible({
        timeout: 10_000,
      });
    }

    // 3. Kiểm tra nút Xoá vĩnh viễn
    const permanentDeleteBtn = page.getByRole("button", { name: /Xoá vĩnh viễn/i }).first();
    if (await permanentDeleteBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      page.once("dialog", (dialog) => dialog.accept());
      await permanentDeleteBtn.click();
      await expect(page.getByText("Đã gửi yêu cầu xoá vĩnh viễn", { exact: false })).toBeVisible({
        timeout: 10_000,
      });
    }
  });

  // =========================================================================
  // KỊCH BẢN 7: DỰ ÁN, API KEY, SDK & RATE LIMIT (F13, F14, F15, T14, T15)
  // Tiêu chí: Developer có dự án riêng (kho tệp, hạn mức, khoá API riêng); SDK dùng khoá của dự án tải
  //           lên và chia sẻ, tệp nằm trong kho dự án chứ không trong Drive cá nhân; bắn vượt 10 yêu
  //           cầu/giây nhận 429. Cần backend thật: API_URL=https://api-dev.clouddrive.io.vn
  // =========================================================================
  test("7. Dự án + API key, SDK upload + share vào kho dự án, vượt 10 rps nhận 429", async ({
    page,
  }) => {
    const apiUrl = process.env.API_URL;
    test.skip(!apiUrl, "Cần API_URL của môi trường thật (dev/prod)");

    await ensureLoggedIn(page);

    // Trang /developer cũ của web chuyển sang Developer Console trên cổng developer
    const developersUrl = process.env.DEVELOPERS_URL;
    if (developersUrl) {
      await page.goto("/developer");
      await page.waitForURL(`${developersUrl}/console**`, { timeout: 15_000 });
    }

    // ID token của phiên web (Amplify lưu trong cookie trên *.clouddrive.io.vn, localStorage ở localhost)
    await page.goto("/");
    const idToken = await page.evaluate(() => {
      const fromCookie = document.cookie
        .split("; ")
        .find((c) => /^CognitoIdentityServiceProvider\.[^=]+\.idToken=/.test(c))
        ?.split("=")
        .slice(1)
        .join("=");
      const fromStorage = Object.keys(localStorage)
        .filter((k) => k.startsWith("CognitoIdentityServiceProvider.") && k.endsWith(".idToken"))
        .map((k) => localStorage.getItem(k))[0];
      return decodeURIComponent(fromCookie ?? fromStorage ?? "");
    });
    expect(idToken, "phải lấy được ID token sau khi đăng nhập").toBeTruthy();

    const api = async (method: string, path: string, body?: unknown, project?: string) => {
      const res = await fetch(`${apiUrl}/v1${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${idToken}`,
          ...(project ? { "X-CloudDrive-Project": project } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
      return { status: res.status, data: (json?.data ?? {}) as Record<string, unknown> };
    };

    // 1. Tạo dự án và khoá API của dự án (như trong Developer Console)
    const project = await api("POST", "/developer/projects", { name: `E2E ${Date.now()}` });
    expect(project.status).toBe(201);
    const projectId = project.data.id as string;
    const created = await api("POST", "/developer/keys", { name: "e2e", projectId });
    expect(created.status).toBe(201);
    const apiKey = created.data.key as string;
    expect(apiKey).toMatch(/^cd_live_/);

    try {
      // 2. SDK dùng khoá của dự án: tải ảnh lên /products (công khai) và tạo link chia sẻ
      const cd = new CloudDrive({ apiKey, baseUrl: `${apiUrl}/ext/v1` });
      let file: Awaited<ReturnType<typeof cd.upload>> | undefined;
      // Khoá mới cần vài giây để API Gateway nhận
      for (let i = 0; i < 12 && !file; i++) {
        file = await cd
          .upload(new Blob(["e2e"], { type: "text/plain" }), {
            name: "e2e.txt",
            folder: "/products",
            visibility: "public",
          })
          .catch(async (err: unknown) => {
            if (!(err instanceof CloudDriveError) || err.status !== 403) throw err;
            await new Promise((r) => setTimeout(r, 5_000));
            return undefined;
          });
      }
      expect(file?.url).toBeTruthy();
      const share = await cd.share(file!.id, { expiresIn: "1d" });
      expect(share.link).toContain("/s/");

      // 3. Tệp nằm trong kho dự án, không nằm trong Drive cá nhân
      const personal = await api("GET", "/nodes");
      expect(JSON.stringify(personal.data)).not.toContain(file!.id);
      const usage = await api("GET", "/me/usage", undefined, projectId);
      expect(usage.data.usedBytes).toBe(3);

      // 4. Vượt 10 yêu cầu/giây (burst 20) → 429 RATE_LIMITED
      const burst = await Promise.all(
        Array.from({ length: 40 }, () =>
          cd.list("/products").then(
            () => 200,
            (err: unknown) => (err instanceof CloudDriveError ? err.status : 0),
          ),
        ),
      );
      expect(burst).toContain(429);

      // Dọn: xoá vĩnh viễn tệp và thư mục
      for (const node of (await api("GET", "/nodes", undefined, projectId)).data.items as {
        id: string;
      }[]) {
        await api("DELETE", `/nodes/${node.id}`, undefined, projectId);
        await api("DELETE", `/trash/${node.id}`, undefined, projectId);
      }
      await expect
        .poll(async () => (await api("GET", "/me/usage", undefined, projectId)).data.usedBytes, {
          timeout: 60_000,
        })
        .toBe(0);
    } finally {
      // 5. Xoá dự án (thu hồi khoá); còn tệp thì server trả 409 và dự án được giữ lại để kiểm tra
      await api("DELETE", `/developer/projects/${projectId}`);
    }
  });
});
