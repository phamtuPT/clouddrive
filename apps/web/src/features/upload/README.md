# features/upload

Dropzone, hàng đợi upload, thanh tiến trình (T07, Lợi).

- Bộ máy upload (single / multipart 10 MB, 3 song song, thử lại 3 lần) **không viết ở đây** mà ở
  `packages/sdk/src/upload/`, import qua `clouddrive-sdk/upload`, để SDK dùng lại.
- Ở đây chỉ viết `transport` gọi API bằng JWT (`api.POST("/files/upload-url")`…) và phần giao diện.
- Lưu `fileId` của upload dở vào `localStorage` để tải tiếp sau khi tải lại trang
  (`resumeFileId` trong `UploadOptions`).
