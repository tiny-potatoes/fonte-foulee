// Copie brute du micro (échantillons) vers l'appli. Aucun format audio propre à un navigateur.
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const c = inputs[0]?.[0];
    if (c) this.port.postMessage(c.slice(0));
    return true;
  }
}
registerProcessor('ff-tap', Tap);
