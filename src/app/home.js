import { registerServiceWorker } from "../core/infrastructure/pwa-register.js";
import { soundFX } from "../core/infrastructure/sound-fx.js";
import { mountCubePreview } from "../features/home/infrastructure/HomePreviewRenderer.js";
import { initHomePage } from "../features/home/presentation/HomePage.js";

registerServiceWorker();
initHomePage(document, {
  mountPreview: mountCubePreview,
  onCardSelect: () => soundFX.playPaint()
});
