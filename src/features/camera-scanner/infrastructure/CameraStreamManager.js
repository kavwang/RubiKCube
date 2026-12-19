export class CameraStreamManager {
  constructor() {
    this.stream = null;
    this.videoEl = null;
    this.devices = [];
    this.currentDeviceIndex = 0;
    this.facingMode = "environment";
    this.torchEnabled = false;
    this.wakeLock = null;
  }

  static isSupported() {
    return Boolean(navigator?.mediaDevices?.getUserMedia);
  }

  async start(videoEl, options = {}) {
    this.stop();
    this.videoEl = videoEl;

    if (!CameraStreamManager.isSupported()) {
      const err = new Error("Camera API unavailable");
      err.code = window?.isSecureContext === false ? "INSECURE_CONTEXT" : "NOT_SUPPORTED";
      throw err;
    }

    const constraints = options.deviceId
      ? {
          video: {
            deviceId: { exact: options.deviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        }
      : {
          video: {
            facingMode: { ideal: options.facingMode || this.facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        };

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      // Fallback for browsers/devices that reject ideal resolution or facingMode
      if (err?.name === "OverconstrainedError" || err?.name === "ConstraintNotSatisfiedError") {
        this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } else {
        throw err;
      }
    }

    videoEl.setAttribute("playsinline", "");
    videoEl.setAttribute("muted", "");
    videoEl.muted = true;
    videoEl.autoplay = true;
    videoEl.srcObject = this.stream;

    await new Promise((resolve) => {
      if (videoEl.readyState >= 1) {
        resolve();
        return;
      }
      const onLoaded = () => {
        videoEl.removeEventListener("loadedmetadata", onLoaded);
        resolve();
      };
      videoEl.addEventListener("loadedmetadata", onLoaded);
    });

    await videoEl.play().catch(() => {});
    await this.refreshDevices();
    await this.requestWakeLock();

    return this.stream;
  }

  async refreshDevices() {
    if (!navigator?.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    this.devices = all.filter((d) => d.kind === "videoinput");

    const activeTrack = this.getVideoTrack();
    const activeId = activeTrack?.getSettings?.().deviceId;
    if (activeId) {
      const idx = this.devices.findIndex((d) => d.deviceId === activeId);
      if (idx !== -1) this.currentDeviceIndex = idx;
    }
    return this.devices;
  }

  getVideoTrack() {
    return this.stream?.getVideoTracks?.()[0] || null;
  }

  canSwitchCamera() {
    return this.devices.length > 1;
  }

  async switchCamera() {
    if (!this.videoEl) return;
    if (this.devices.length > 1) {
      this.currentDeviceIndex = (this.currentDeviceIndex + 1) % this.devices.length;
      const nextDevice = this.devices[this.currentDeviceIndex];
      await this.start(this.videoEl, { deviceId: nextDevice.deviceId });
    } else {
      this.facingMode = this.facingMode === "environment" ? "user" : "environment";
      await this.start(this.videoEl, { facingMode: this.facingMode });
    }
  }

  isTorchSupported() {
    const track = this.getVideoTrack();
    if (!track || typeof track.getCapabilities !== "function") return false;
    try {
      const caps = track.getCapabilities();
      return Boolean(caps?.torch);
    } catch {
      return false;
    }
  }

  async toggleTorch() {
    const track = this.getVideoTrack();
    if (!track || !this.isTorchSupported()) return false;
    const next = !this.torchEnabled;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      this.torchEnabled = next;
    } catch {
      this.torchEnabled = false;
    }
    return this.torchEnabled;
  }

  async requestWakeLock() {
    if (!navigator?.wakeLock?.request || this.wakeLock) return;
    try {
      this.wakeLock = await navigator.wakeLock.request("screen");
      this.wakeLock.addEventListener?.("release", () => {
        this.wakeLock = null;
      });
    } catch {
      // Wake lock is optional and may fail on low battery or unsupported browsers
    }
  }

  async releaseWakeLock() {
    if (!this.wakeLock) return;
    try {
      await this.wakeLock.release();
    } catch {
      // ignore
    }
    this.wakeLock = null;
  }

  stop() {
    this.torchEnabled = false;
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.pause?.();
      this.videoEl.srcObject = null;
    }
    this.releaseWakeLock();
  }
}
