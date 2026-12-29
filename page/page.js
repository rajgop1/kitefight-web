// The piece of browser the game uses on the web and, in a small hidden view, on Android:
// lines straight to friends (kfLink) and a hand in front of the camera (kfEyes).
// Everything it has to say goes to kfHear(what, number, text), which the game sets.
(() => {
	const say = (what, n = 0, text = '') => window.kfHear && window.kfHear(what, n, text);

	// --- lines to friends ---
	const lines = {};
	const pack = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
	const drop = (n) => { const l = lines[n]; if (!l) return; delete lines[n]; l.pc.close(); say('down', n); };
	window.kfLink = {
		open(n, offer) {
			const pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] });
			const l = lines[n] = { pc, ch: {}, late: [] };
			for (const [k, id, o] of [['r', 1, {}], ['u', 2, { maxRetransmits: 0 }]]) {
				const c = l.ch[k] = pc.createDataChannel(k, { negotiated: true, id, ...o });
				c.binaryType = 'arraybuffer';
				c.onopen = () => l.ch.r.readyState === 'open' && l.ch.u.readyState === 'open' && say('up', n);
				c.onmessage = (e) => say(k, n, pack(e.data));
				c.onclose = () => drop(n);
			}
			pc.onicecandidate = (e) => e.candidate && say('ice', n, JSON.stringify(e.candidate));
			pc.onconnectionstatechange = () => pc.connectionState === 'failed' && drop(n);
			if (offer) pc.createOffer().then((d) => pc.setLocalDescription(d)).then(() => say('sdp', n, JSON.stringify(pc.localDescription))).catch(() => drop(n));
		},
		async hear(n, text) {
			const l = lines[n]; if (!l) return;
			try {
				const m = JSON.parse(text);
				if (m.sdp) {
					await l.pc.setRemoteDescription(m);
					if (m.type === 'offer') { await l.pc.setLocalDescription(await l.pc.createAnswer()); say('sdp', n, JSON.stringify(l.pc.localDescription)); }
					for (const c of l.late.splice(0)) await l.pc.addIceCandidate(c);
				} else if (l.pc.remoteDescription) await l.pc.addIceCandidate(m); else l.late.push(m);
			} catch (e) { console.warn('kfLink', e); }
		},
		send(n, k, text) {
			const c = lines[n] && lines[n].ch[k]; if (!c || c.readyState !== 'open' || (k === 'u' && c.bufferedAmount > 20000)) return;
			c.send(Uint8Array.from(atob(text), (x) => x.charCodeAt(0)));
		},
		shut() { for (const n in lines) { const l = lines[n]; delete lines[n]; l.pc.close(); } },
	};

	// --- a hand in front of the camera; the pictures stay in here ---
	const here = document.currentScript.src.replace(/[^/]*$/, '');
	let run = 0, stream, video, worker;
	const D = (a, b, wide) => Math.hypot((a.x - b.x) * wide, a.y - b.y);
	const stop = () => {
		run++; if (stream) stream.getTracks().forEach((t) => t.stop());
		if (worker) worker.terminate(); if (video) video.remove(); stream = worker = video = null;
	};
	window.kfEyes = {
		stop,
		async start() {
			stop(); const me = run; say('eyes', 0, 'asking');
			try {
				if (!navigator.mediaDevices) throw new Error('no camera here');
				const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30 } } });
				if (me !== run) { s.getTracks().forEach((t) => t.stop()); return; }
				stream = s; s.getTracks()[0].onended = () => me === run && (stop(), say('eyes', 0, 'broken'));
			} catch (e) { if (me === run) say('eyes', 0, e.name === 'NotAllowedError' ? 'denied' : 'broken'); return; }
			say('eyes', 0, 'loading');
			video = document.createElement('video'); video.muted = video.playsInline = true; video.srcObject = stream;
			video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none'; document.body.append(video);
			video.play().catch(() => {});
			worker = new Worker(here + 'eyes/worker.js');
			let busy = true, last = -1;
			worker.onerror = () => me === run && (stop(), say('eyes', 0, 'broken'));
			worker.onmessage = (e) => {
				if (me !== run) return; busy = false; const m = e.data;
				if (m.ready) return say('eyes', 0, 'on');
				if (m.broken) { console.warn('kfEyes', m.broken); stop(); return say('eyes', 0, 'broken'); }
				if (!m.p) return say('hand', 0, '');
				const p = m.p, wide = video.videoWidth / video.videoHeight, tip = [8, 12, 16, 20], root = [5, 9, 13, 17];
				const open = tip.reduce((a, t, i) => a + D(p[t], p[0], wide) / D(p[root[i]], p[0], wide), 0) / 4;      // a fist 0.8, straight fingers 1.8
				const apart = D(p[8], p[20], wide) / D(p[5], p[17], wide);                                                // fingers together 1.2, at ease 1.45, spread 1.8 and more
				say('hand', wide * 1000 | 0, [open, apart, ...p.flatMap((q) => [q.x, q.y])].map((x) => x.toFixed(4)).join());
			};
			const tick = async () => {
				if (me !== run) return;
				if (!busy && video.readyState >= 2 && video.currentTime !== last && !document.hidden) {
					busy = true; last = video.currentTime;
					try { const f = await createImageBitmap(video); if (me === run) worker.postMessage(f, [f]); } catch (e) { busy = false; }
				}
				setTimeout(tick, 12);
			};
			tick();
		},
	};
})();
