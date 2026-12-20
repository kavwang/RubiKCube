import { AppHeader } from "../../../core/presentation/components/AppHeader.js";
import { prefersReducedMotion } from "../../../core/infrastructure/motion-helpers.js";
import i18n from "../../../core/i18n/i18n.js";

const MAX_TILT_DEG = 4;

export function initHomePage(doc = document, { mountPreview, onCardSelect } = {}) {
  i18n.init();
  i18n.updateDOM(doc);

  const headerContainer = doc.getElementById("header-container");
  if (headerContainer) {
    new AppHeader(headerContainer, {
      titleKey: "home.title",
      showBackBtn: false
    });
  }

  doc.querySelectorAll("article[data-href]").forEach((card) => {
    card.addEventListener("pointerdown", () => {
      onCardSelect?.();
    });

    card.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      window.location.href = card.dataset.href;
    });

    // Smooth mouse-only 3D tilt + specular glare tracking
    card.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || prefersReducedMotion()) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const tiltY = (px - 0.5) * 2 * MAX_TILT_DEG;
      const tiltX = (0.5 - py) * 2 * MAX_TILT_DEG;
      card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      card.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
    });

    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--tilt-x", "0deg");
      card.style.setProperty("--tilt-y", "0deg");
    });
  });

  if (typeof mountPreview === "function") {
    mountPreview(doc.getElementById("preview2"), 2, 0);
    mountPreview(doc.getElementById("preview3"), 3, 950);
  }
}
