# TensorFlow.js

`tf-core.es2017.min.js`, `tf-converter.es2017.min.js`, `tf-backend-wasm.es2017.min.js` and the three `.wasm` files are from the npm packages `@tensorflow/tfjs-core`, `@tensorflow/tfjs-converter` and `@tensorflow/tfjs-backend-wasm` 4.22.0, Copyright Google LLC. Apache License 2.0 (see `LICENSE`). The source is at https://github.com/tensorflow/tfjs. The files are not changed.

The transcribe page uses them to run the note model in `assets/transcribe/notemodel/`, in a worker. They load only when the player asks the page to find the notes of a recording (about 1.2 MB, and 0.9 MB for the model).

To update: `npm pack` the three packages at the same version, then copy the files of the same names from their `dist/` folders over these.
