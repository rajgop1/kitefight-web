// Finds one hand in each picture. Works beside the game so that flying stays smooth.
var exports = {}, module = { exports };
importScripts('vision.js');
let hand;
(async () => {
	try {
		hand = await module.exports.HandLandmarker.createFromOptions({ wasmLoaderPath: 'vision_wasm_internal.js', wasmBinaryPath: 'vision_wasm_internal.wasm' },
			{ baseOptions: { modelAssetPath: 'hand.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, canvas: new OffscreenCanvas(1, 1) });
		postMessage({ ready: 1 });
	} catch (e) { postMessage({ broken: String(e) }); }
})();
onmessage = (e) => {
	try { const r = hand.detectForVideo(e.data, performance.now()); e.data.close(); postMessage({ p: r.landmarks[0] }); }
	catch (x) { postMessage({ broken: String(x) }); }
};
