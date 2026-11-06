import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  isUploadNotificationEnabled,
  setUploadNotificationEnabled,
  playUploadNotificationSound,
  NOTIF_STORAGE_KEY,
  SOUND_NOTIFICATION_URL,
} from "../src/lib/notificationSound";

describe("Upload notification sound", () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalAudio = globalThis.Audio;

  beforeEach(() => {
    const storage: Record<string, string> = {};
    globalThis.localStorage = {
      getItem: (k: string) => storage[k] ?? null,
      setItem: (k: string, v: string) => {
        storage[k] = v;
      },
      removeItem: (k: string) => {
        delete storage[k];
      },
      clear: () => {},
      key: () => null,
      length: 0,
    };
  });

  afterEach(() => {
    globalThis.localStorage = originalLocalStorage;
    globalThis.Audio = originalAudio;
    vi.restoreAllMocks();
  });

  it("should have correct storage key and audio url", () => {
    expect(NOTIF_STORAGE_KEY).toBe("cd_notifications");
    expect(SOUND_NOTIFICATION_URL).toBe("/sounds/sound_notification.mp3");
  });

  it("should default to enabled (true) when not set in localStorage", () => {
    expect(isUploadNotificationEnabled()).toBe(true);
  });

  it("should return false when set to false in localStorage", () => {
    localStorage.setItem(NOTIF_STORAGE_KEY, "false");
    expect(isUploadNotificationEnabled()).toBe(false);
  });

  it("should return true when set to true in localStorage", () => {
    localStorage.setItem(NOTIF_STORAGE_KEY, "true");
    expect(isUploadNotificationEnabled()).toBe(true);
  });

  it("should correctly update localStorage with setUploadNotificationEnabled", () => {
    setUploadNotificationEnabled(false);
    expect(localStorage.getItem(NOTIF_STORAGE_KEY)).toBe("false");
    expect(isUploadNotificationEnabled()).toBe(false);

    setUploadNotificationEnabled(true);
    expect(localStorage.getItem(NOTIF_STORAGE_KEY)).toBe("true");
    expect(isUploadNotificationEnabled()).toBe(true);
  });

  it("should not play sound when notifications are disabled", () => {
    setUploadNotificationEnabled(false);
    const playMock = vi.fn().mockResolvedValue(undefined);
    class MockAudio {
      src: string;
      volume = 1;
      constructor(src: string) {
        this.src = src;
      }
      play = playMock;
    }
    globalThis.Audio = MockAudio as unknown as typeof Audio;

    playUploadNotificationSound();

    expect(playMock).not.toHaveBeenCalled();
  });

  it("should play sound when notifications are enabled", () => {
    setUploadNotificationEnabled(true);
    const playMock = vi.fn().mockResolvedValue(undefined);
    let createdSrc = "";
    class MockAudio {
      src: string;
      volume = 1;
      constructor(src: string) {
        this.src = src;
        createdSrc = src;
      }
      play = playMock;
    }
    globalThis.Audio = MockAudio as unknown as typeof Audio;

    playUploadNotificationSound();

    expect(createdSrc).toBe(SOUND_NOTIFICATION_URL);
    expect(playMock).toHaveBeenCalled();
  });
});
