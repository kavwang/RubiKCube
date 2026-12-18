import { ThreeByThreePageController } from "./src/three-by-three/application/ThreeByThreePageController.js";
import { registerServiceWorker } from "./src/shared/utils/pwa-register.js";

registerServiceWorker();
new ThreeByThreePageController(document);
