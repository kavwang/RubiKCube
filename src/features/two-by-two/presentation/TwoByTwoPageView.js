import { SolverPageBaseView } from "../../../core/presentation/components/SolverPageBaseView.js";

export class TwoByTwoPageView extends SolverPageBaseView {
  constructor(doc, controllerCallbacks) {
    super(doc, {
      size: 2,
      titleKey: "home.card2x2.title",
      method2Key: "solver.fastest2x2",
      initialStatusKey: "status.initializing",
      hasScrambleInput: true
    }, controllerCallbacks);
  }
}
