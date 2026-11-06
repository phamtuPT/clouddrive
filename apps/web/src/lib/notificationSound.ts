// Khoá lưu trữ trạng thái bật/tắt chuông thông báo trong localStorage
export const NOTIF_STORAGE_KEY = "cd_notifications";

// Đường dẫn tệp âm thanh thông báo chuẩn trong thư mục public/sounds
export const SOUND_NOTIFICATION_URL = "/sounds/sound_notification.mp3";

/**
 * Kiểm tra xem người dùng có kích hoạt âm thanh thông báo tải lên hay không.
 * Mặc định trả về true nếu người dùng chưa từng tắt trong cài đặt.
 */
export function isUploadNotificationEnabled(): boolean {
  try {
    const val = localStorage.getItem(NOTIF_STORAGE_KEY);
    return val !== null ? val === "true" : true;
  } catch {
    return true;
  }
}

/**
 * Cập nhật trạng thái bật/tắt thông báo tải lên vào localStorage.
 */
export function setUploadNotificationEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, String(enabled));
  } catch {
    // Bỏ qua lỗi nếu trình duyệt chặn quyền ghi localStorage
  }
}

/**
 * Tạo âm thanh chuông nhẹ bằng Web Audio API phòng trường hợp
 * tệp âm thanh bị lỗi mạng hoặc bị hạn chế tải.
 */
function playFallbackChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    // Nốt nhạc chuông: chuyển từ 587.33 Hz (D5) sang 880 Hz (A5)
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

    // Hiệu ứng âm lượng giảm dần mềm mại (decay/envelope)
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.45);

    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Môi trường test không hỗ trợ Web Audio
  }
}

/**
 * Phát âm thanh thông báo khi hoàn tất tải lên tệp tin.
 * - Kiểm tra cài đặt người dùng: nếu đã tắt thông báo thì không phát.
 * - Tự động phát âm thanh từ tệp /sounds/sound_notification.mp3.
 * - Tự động chuyển qua Web Audio fallback nếu tải file thất bại.
 */
export function playUploadNotificationSound(): void {
  if (!isUploadNotificationEnabled()) return;

  try {
    if (typeof Audio === "undefined") return;

    const audio = new Audio(SOUND_NOTIFICATION_URL);
    audio.volume = 0.7;

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Nếu trình duyệt chặn hoặc file mp3 gặp sự cố, thử phát bằng Web Audio API
        playFallbackChime();
      });
    }
  } catch {
    playFallbackChime();
  }
}
