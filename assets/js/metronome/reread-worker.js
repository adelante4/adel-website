// The background part of reread.js: samples in, a line of notes out.
import { readLine } from "./line.js?v=20261224a";

onmessage = ({ data }) => postMessage({ id: data.id, line: readLine(data.samples, data.rate) });
