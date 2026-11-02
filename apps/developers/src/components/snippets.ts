import { EXT_BASE } from "../config";

/** Ví dụ "liệt kê tệp ở thư mục gốc" bằng nhiều ngôn ngữ cho trang chủ */
export const LIST_SNIPPETS = [
  {
    label: "cURL",
    code: `curl "${EXT_BASE}/nodes?limit=10" \\
  -H "x-api-key: $CLOUDDRIVE_API_KEY"`,
  },
  {
    label: "Node.js",
    code: `// npm install clouddrive-sdk
import { CloudDrive } from "clouddrive-sdk";

const cd = new CloudDrive({ apiKey: process.env.CLOUDDRIVE_API_KEY });

const files = await cd.list("/");
console.log(files.map((f) => f.name));`,
  },
  {
    label: "Python",
    code: `import os, requests

res = requests.get(
    "${EXT_BASE}/nodes",
    params={"limit": 10},
    headers={"x-api-key": os.environ["CLOUDDRIVE_API_KEY"]},
)
for item in res.json()["data"]["items"]:
    print(item["name"])`,
  },
  {
    label: "PHP",
    code: `<?php
$ch = curl_init("${EXT_BASE}/nodes?limit=10");
curl_setopt($ch, CURLOPT_HTTPHEADER, ["x-api-key: " . getenv("CLOUDDRIVE_API_KEY")]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$page = json_decode(curl_exec($ch), true);

foreach ($page["data"]["items"] as $item) echo $item["name"], "\\n";`,
  },
];

/** Phản hồi mẫu của GET /nodes */
export const LIST_RESPONSE = `{
  "success": true,
  "data": {
    "items": [
      {
        "id": "fil_01JC8Q3W4K",
        "type": "file",
        "name": "banner.png",
        "parentId": null,
        "status": "ready",
        "moving": false,
        "sizeBytes": 248913,
        "mimeType": "image/png",
        "visibility": "public",
        "publicUrl": "https://files.clouddrive.io.vn/f/…/banner.png?v=1793600000",
        "thumbnailUrl": "https://files.clouddrive.io.vn/t/…",
        "createdAt": "2026-11-02T08:15:00.000Z",
        "updatedAt": "2026-11-02T08:15:02.000Z"
      }
    ],
    "nextCursor": null
  }
}`;
