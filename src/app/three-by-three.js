import { registerServiceWorker } from "../core/infrastructure/pwa-register.js";
import { byId } from "../core/presentation/dom-helpers.js";
import { getSavedSkin } from "../core/presentation/components/SkinSelector.js";
import { CameraScannerModal } from "../features/camera-scanner/presentation/CameraScannerModal.js";
import { ThreeByThreePageController } from "../features/three-by-three/application/ThreeByThreePageController.js";
import { validate3x3StickerState } from "../features/three-by-three/domain/three-by-three-validator.js";
import { ThreeByThreeCubeView } from "../features/three-by-three/infrastructure/three-by-three-cube-view.js";
import { ThreeByThreePageView } from "../features/three-by-three/presentation/ThreeByThreePageView.js";

registerServiceWorker();

new ThreeByThreePageController(document, {
  createWorker: () => new Worker(
    new URL("../features/three-by-three/infrastructure/three-by-three-solver.worker.js", import.meta.url),
    { type: "module" }
  ),
  createPageView: (callbacks) => new ThreeByThreePageView(document, callbacks),
  createCubeView: ({ onStickerClick, onSwipeMove }) => new ThreeByThreeCubeView({
    viewerEl: byId("viewer", document),
    onStickerClick,
    onSwipeMove,
    fpsCounterEl: byId("fpsCounter", document),
    skin: getSavedSkin()
  }),
  createCameraScanner: (options) => new CameraScannerModal({
    ...options,
    validateStickerState: validate3x3StickerState
  })
});
