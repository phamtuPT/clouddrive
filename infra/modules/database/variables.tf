variable "name" {
  description = "Tiền tố tên tài nguyên, ví dụ clouddrive-dev"
  type        = string
}

variable "deletion_protection" {
  description = "Chặn xoá bảng (bật cho prod)"
  type        = bool
  default     = false
}

variable "point_in_time_recovery" {
  type    = bool
  default = false
}
