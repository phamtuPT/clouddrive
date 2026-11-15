// Đặt tên dễ dùng cho các kiểu sinh từ openapi.yaml.
import type { components, operations, paths } from "./generated/api";

type Schemas = components["schemas"];

export type { components, operations, paths };

export type Visibility = Schemas["Visibility"];
export type NodeType = Schemas["NodeType"];
export type NodeStatus = Schemas["NodeStatus"];
export type Node = Schemas["Node"];
export type NodePage = Schemas["NodePage"];
export type NodeDetail = Schemas["NodeDetail"];
export type BreadcrumbItem = Schemas["BreadcrumbItem"];
export type CreateFolderRequest = Schemas["CreateFolderRequest"];
export type UpdateNodeRequest = Schemas["UpdateNodeRequest"];
export type ResolveFolderRequest = Schemas["ResolveFolderRequest"];

export type UploadUrlRequest = Schemas["UploadUrlRequest"];
export type SingleUpload = Schemas["SingleUpload"];
export type MultipartUpload = Schemas["MultipartUpload"];
export type UploadUrlResponse = SingleUpload | MultipartUpload;
export type PartUrl = Schemas["PartUrl"];
export type UploadedPart = Schemas["UploadedPart"];
export type SignPartsRequest = Schemas["SignPartsRequest"];
export type SignPartsResponse = Schemas["SignPartsEnvelope"]["data"];
export type SignedUrl = Schemas["SignedUrl"];

export type SetVisibilityRequest = Schemas["SetVisibilityRequest"];
export type ShareExpiresIn = Schemas["ShareExpiresIn"];
export type CreateShareRequest = Schemas["CreateShareRequest"];
export type Share = Schemas["Share"];
export type PublicShare = Schemas["PublicShare"];
export type PublicDownloadRequest = Schemas["PublicDownloadRequest"];

export type TrashItem = Schemas["TrashItem"];
export type Usage = Schemas["Usage"];
export type Profile = Schemas["Profile"];
export type UpdateProfileRequest = Schemas["UpdateProfileRequest"];
export type AvatarUploadRequest = Schemas["AvatarUploadRequest"];
export type AvatarUpload = Schemas["AvatarUpload"];

export type Project = Schemas["Project"];
export type ProjectNameRequest = Schemas["ProjectNameRequest"];
export type CreateApiKeyRequest = Schemas["CreateApiKeyRequest"];
export type ApiKey = Schemas["ApiKey"];
export type CreatedApiKey = Schemas["CreatedApiKey"];
export type UsagePoint = Schemas["UsagePoint"];

/** Vỏ phản hồi chung. */
export type SuccessEnvelope<T> = { success: true; data: T };
export type ErrorEnvelope = Schemas["ErrorEnvelope"];
export type Envelope<T> = SuccessEnvelope<T> | ErrorEnvelope;
