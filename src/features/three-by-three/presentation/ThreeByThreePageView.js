import { SolverPageBaseView } from "../../../core/presentation/components/SolverPageBaseView.js";

export class ThreeByThreePageView extends SolverPageBaseView {
  constructor(doc, controllerCallbacks) {
    super(doc, {
      size: 3,
      titleKey: "home.card3x3.title",
      method2Key: "solver.fastest3x3",
      initialStatusKey: "status.pleaseScramble",
      hasScrambleInput: true
    }, controllerCallbacks);
  }
}
