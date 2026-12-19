import { registerServiceWorker } from "../core/infrastructure/pwa-register.js";
import { mountCubePreview } from "../features/home/infrastructure/HomePreviewRenderer.js";
import { initHomePage } from "../features/home/presentation/HomePage.js";

registerServiceWorker();
initHomePage(document, { mountPreview: mountCubePreview });
