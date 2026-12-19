import { AppHeader } from "../../../core/presentation/components/AppHeader.js";
import i18n from "../../../core/i18n/i18n.js";

export function initHomePage(doc = document, { mountPreview } = {}) {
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
    card.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      window.location.href = card.dataset.href;
    });
  });

  if (typeof mountPreview === "function") {
    mountPreview(doc.getElementById("preview2"), 2, 0);
    mountPreview(doc.getElementById("preview3"), 3, 950);
  }
}
