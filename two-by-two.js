import { TwoByTwoPageController } from "./src/two-by-two/application/TwoByTwoPageController.js";
import { registerServiceWorker } from "./src/shared/utils/pwa-register.js";

registerServiceWorker();
new TwoByTwoPageController(document);
