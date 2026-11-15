import type { ErrorCode } from "@clouddrive/contracts";

/** API Error code -> English error message for user display */
export const errorMessagesEn: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "Invalid input data.",
  UNAUTHORIZED: "Session has expired. Please sign in again.",
  SHARE_PASSWORD_REQUIRED: "This link requires a password.",
  FORBIDDEN: "You do not have permission to perform this action.",
  SHARE_PASSWORD_INVALID: "Incorrect password.",
  NOT_FOUND: "File or folder not found.",
  INVALID_MOVE: "Cannot move a folder into itself or its subfolder.",
  NODE_BUSY: "File is currently moving storage, please try again shortly.",
  UPLOAD_INCOMPLETE: "Upload has not finished.",
  API_KEY_LIMIT:
    "This project already has 5 active API keys. Please revoke one before creating another.",
  PROJECT_LIMIT:
    "You already have 5 projects. Delete one you no longer use before creating another.",
  PROJECT_NOT_EMPTY:
    "This project still has files. Delete all files (including trash) before deleting the project.",
  SHARE_EXPIRED: "This link has expired.",
  SHARE_EXHAUSTED: "This link has reached its download limit.",
  SHARE_REVOKED: "This link has been revoked or the file has been deleted.",
  STORAGE_QUOTA_EXCEEDED: "Storage quota exceeded. Please delete files or empty trash.",
  FILE_TOO_LARGE: "File exceeds 1 GB limit.",
  SIZE_MISMATCH: "File size mismatch, please re-upload.",
  VISIBILITY_SIZE_LIMIT: "Storage mode can only be changed for files under 200 MB.",
  TREE_TOO_LARGE: "Folder is too large (over 1,000 items), please delete in smaller parts.",
  RATE_LIMITED: "Too many requests, please slow down and try again.",
  API_QUOTA_EXCEEDED: "Monthly API request quota exceeded.",
  SHARE_LOCKED: "Too many failed password attempts. Please try again in 15 minutes.",
  INTERNAL_ERROR: "System error, please try again.",
  NOT_IMPLEMENTED: "This feature is currently under development.",
};
