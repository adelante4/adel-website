// The background part of notemodel.js: runs the note model (Basic Pitch, with TensorFlow.js) on one piece of sound at a time.
// A classic worker, because TensorFlow.js comes as plain scripts.
const V = "?v=20261225y", LIB = "../vendor/tfjs/", MODEL = "../../transcribe/notemodel/model.json";
let model = null;

async function load() {
  importScripts(`${LIB}tf-core.es2017.min.js${V}`, `${LIB}tf-converter.es2017.min.js${V}`, `${LIB}tf-backend-wasm.es2017.min.js${V}`);
  const at = (name) => new URL(`${LIB}${name}${V}`, self.location.href).href;
  tf.wasm.setWasmPaths({ "tfjs-backend-wasm.wasm": at("tfjs-backend-wasm.wasm"), "tfjs-backend-wasm-simd.wasm": at("tfjs-backend-wasm-simd.wasm"), "tfjs-backend-wasm-threaded-simd.wasm": at("tfjs-backend-wasm-threaded-simd.wasm") });
  if (!(await tf.setBackend("wasm"))) throw new Error("no wasm");
  await tf.ready();
  return tf.loadGraphModel(new URL(`${MODEL}${V}`, self.location.href).href);
}

onmessage = async ({ data }) => {
  try {
    model ??= load();
    const net = await model;
    if (!data.piece) return postMessage({ id: data.id }); // only asked to get ready
    const input = tf.tensor(data.piece, [1, data.piece.length, 1]);
    // Identity_1: how likely each key sounds. Identity_2: how likely a note starts.
    const [a, b] = net.execute(input, ["Identity_1", "Identity_2"]);
    const sounds = await a.data(), starts = await b.data();
    tf.dispose([input, a, b]);
    postMessage({ id: data.id, sounds, starts }, [sounds.buffer, starts.buffer]);
  } catch (e) {
    model = null;
    postMessage({ id: data.id, error: String(e?.message ?? e) });
  }
};
