# Lambda layer: sharp

`sharp` có mã native nên không bundle bằng esbuild mà đóng thành layer riêng cho Linux arm64.

```bash
# chạy trong thư mục này
npm install --prefix nodejs --os=linux --cpu=arm64 --libc=glibc sharp@0.35.5
```

Terraform (`infra/modules/compute`) nén thư mục `nodejs/` thành layer và gắn vào
`clouddrive-{env}-thumbnail`. Thư mục `nodejs/node_modules` không được commit (đã có trong `.gitignore`).

Nếu sharp lỗi trên arm64: đổi `--cpu=x64` và chuyển riêng hàm thumbnail sang kiến trúc `x86_64`.
