import { registerServiceWorker } from "../core/infrastructure/pwa-register.js";
import { byId } from "../core/presentation/dom-helpers.js";
import { getSavedSkin } from "../core/presentation/components/SkinSelector.js";
import { CameraScannerModal } from "../features/camera-scanner/presentation/CameraScannerModal.js";
import { TwoByTwoPageController } from "../features/two-by-two/application/TwoByTwoPageController.js";
import { CORNERS, POS_FACES } from "../features/two-by-two/domain/two-by-two-constants.js";
import { decodeCubeFromStickers, makeSolvedStickerState } from "../features/two-by-two/domain/two-by-two-cube-state.js";
import { CubeView } from "../features/two-by-two/infrastructure/two-by-two-cube-view.js";
import { TwoByTwoPageView } from "../features/two-by-two/presentation/TwoByTwoPageView.js";

registerServiceWorker();

new TwoByTwoPageController(document, {
  createWorker: () => new Worker(
    new URL("../features/two-by-two/infrastructure/two-by-two-solver.worker.js", import.meta.url),
    { type: "module" }
  ),
  createPageView: (callbacks) => new TwoByTwoPageView(document, callbacks),
  createCubeView: ({ onStickerClick, onSwipeMove }) => {
    const view = new CubeView({
      viewerEl: byId("viewer", document),
      corners: CORNERS,
      posFaces: POS_FACES,
      onStickerClick,
      onSwipeMove,
      fpsCounterEl: byId("fpsCounter", document),
      skin: getSavedSkin()
    });
    view.buildCubeFromState(makeSolvedStickerState());
    return view;
  },
  createCameraScanner: (options) => new CameraScannerModal({
    ...options,
    validateStickerState: decodeCubeFromStickers
  })
});
