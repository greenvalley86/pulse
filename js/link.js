/*
 * PULSE link: pairs the laptop trainer with the phone (WebRTC data channel via PeerJS).
 * -----------------------------------------------------------------------------------
 * The laptop hosts under a 6-digit code; the phone connects to it with that code.
 * PeerJS's free signalling server only introduces the two devices (it sees the code);
 * after that, small JSON messages (step, rep count, feedback line) go directly between them.
 * Video is sent only when the phone asks for it (the form view): a small, low-frame-rate stream
 * of the camera image with the skeleton drawn on, straight from the trainer to that phone.
 * No audio is ever sent.
 *
 * Both sides ping every 4 s and drop a link that has gone quiet for 12 s
 * (iOS can suspend the phone without closing the channel cleanly).
 */
(function (global) {
  'use strict';

  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  const SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  const PREFIX = 'pulse-trainer-';
  const PING = 4000, DEAD = 12000;
  const NET = ['network', 'server-error', 'socket-error', 'socket-closed'];

  let libP = null;
  function lib() {
    if (global.Peer) return Promise.resolve();
    if (!libP) libP = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous';
      s.onload = ok; s.onerror = () => { libP = null; s.remove(); no(new Error('Could not load the pairing library. Check the internet connection.')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  const newCode = () => String(Math.floor(100000 + Math.random() * 900000));
  const validCode = c => /^\d{6}$/.test(String(c || ''));

  // keep-alive on one connection; calls dead() once if nothing arrives for DEAD ms
  function watch(c, onData, dead) {
    let last = Date.now(), done = false;
    const iv = setInterval(() => {
      if (done) return;
      if (Date.now() - last > DEAD) { stop(); dead(); return; }
      try { if (c.open) c.send({ t: 'ping' }); } catch (e) { /* closing */ }
    }, PING);
    function stop() { done = true; clearInterval(iv); }
    c.on('data', d => { last = Date.now(); if (d && d.t !== 'ping') onData(d); });
    return stop;
  }

  // Laptop side. o: { code, onCode(code), onConnect(), onMessage(msg), onClose(), onError(err) }
  function host(o) {
    const h = {
      code: validCode(o.code) ? String(o.code) : newCode(), peer: null, conn: null, closed: false, online: false,
      get connected() { return !!(this.conn && this.conn.open); },
      send(m) { try { if (this.connected) this.conn.send(m); } catch (e) { /* closing */ } },
      media: null,
      // start sending a video stream to the connected phone (replaces any earlier one)
      video(stream) {
        this.stopVideo();
        if (!this.connected || !this.peer || !stream) return;
        try { this.media = this.peer.call(this.conn.peer, stream); } catch (e) { this.media = null; }
      },
      stopVideo() { if (this.media) { try { this.media.close(); } catch (e) { /* gone */ } this.media = null; } },
      close() { this.closed = true; this.stopVideo(); clearTimeout(timer); try { if (this.peer) this.peer.destroy(); } catch (e) { /* gone */ } }
    };
    let timer = null, taken = 0;
    const later = (fn, ms) => { clearTimeout(timer); if (!h.closed) timer = setTimeout(fn, ms); };
    const drop = c => { if (h.conn === c) { h.conn = null; h.stopVideo(); if (o.onClose) o.onClose(); } try { c.close(); } catch (e) { /* gone */ } };

    function open() {
      lib().then(() => {
        if (h.closed) return;
        const peer = h.peer = new global.Peer(PREFIX + h.code, { debug: 0 });
        peer.on('open', () => { taken = 0; h.online = true; if (o.onCode) o.onCode(h.code); });
        peer.on('connection', c => {
          c.on('open', () => {
            // one phone at a time: a new phone replaces the old one
            const old = h.conn; h.conn = c;
            if (old && old !== c) { try { old.close(); } catch (e) { /* gone */ } }
            if (o.onConnect) o.onConnect();
          });
          const stop = watch(c, d => { if (h.conn === c && o.onMessage) o.onMessage(d); }, () => drop(c));
          c.on('close', () => { stop(); drop(c); });
          c.on('error', () => {});
        });
        // lost the signalling server: the open data channel keeps working, but reconnect for new phones
        peer.on('disconnected', () => { h.online = false; if (!h.closed && !peer.destroyed) later(() => { try { peer.reconnect(); } catch (e) { /* retry below */ } }, 2000); });
        peer.on('error', err => {
          if (h.closed) return;
          if (err.type === 'unavailable-id') {
            // the code is still held by a page we just reloaded (or, rarely, someone else): wait, then a new code
            try { peer.destroy(); } catch (e) { /* gone */ }
            if (++taken > 3) { h.code = newCode(); taken = 0; }
            later(open, 3000);
          } else if (NET.includes(err.type)) {
            h.online = false; if (o.onError) o.onError(err);
            try { peer.destroy(); } catch (e) { /* gone */ }
            later(open, 5000);
          } else if (o.onError) o.onError(err);
        });
      }).catch(err => { if (o.onError) o.onError(err); later(open, 8000); });
    }
    open();
    return h;
  }

  // Phone side. o: { onOpen(), onMessage(msg), onClose(), onError(err), onVideo(stream|null) }. Keeps retrying until close().
  function join(code, o) {
    const j = {
      code: String(code), peer: null, conn: null, closed: false,
      get connected() { return !!(this.conn && this.conn.open); },
      send(m) { try { if (this.connected) this.conn.send(m); } catch (e) { /* closing */ } },
      close() {
        this.closed = true; clearTimeout(timer);
        try { if (this.conn) this.conn.send({ t: 'bye' }); } catch (e) { /* gone */ }
        setTimeout(() => { try { if (j.peer) j.peer.destroy(); } catch (e) { /* gone */ } }, 150);
      }
    };
    let timer = null, wait = 1500;
    const retry = () => { clearTimeout(timer); if (j.closed) return; timer = setTimeout(connect, wait); wait = Math.min(6000, Math.round(wait * 1.5)); };
    const lost = c => {
      if (j.conn === c) { j.conn = null; if (o.onClose) o.onClose(); }
      try { c.close(); } catch (e) { /* gone */ }
      retry();
    };

    function dial() {
      if (j.closed || j.connected) return;
      const c = j.peer.connect(PREFIX + j.code, { reliable: true, serialization: 'json' });
      const to = setTimeout(() => { if (!c.open) lost(c); }, 10000);
      c.on('open', () => { clearTimeout(to); wait = 1500; j.conn = c; if (o.onOpen) o.onOpen(); });
      const stop = watch(c, d => { if (o.onMessage) o.onMessage(d); }, () => lost(c));
      c.on('close', () => { clearTimeout(to); stop(); if (j.conn === c || !c.open) lost(c); });
      c.on('error', () => {});
    }
    function connect() {
      if (j.closed || j.connected) return;
      if (j.peer && j.peer.open && !j.peer.destroyed) { dial(); return; }
      lib().then(() => {
        if (j.closed) return;
        try { if (j.peer) j.peer.destroy(); } catch (e) { /* gone */ }
        const peer = j.peer = new global.Peer({ debug: 0 });
        peer.on('open', dial);
        // the trainer's form video: receive only (the phone sends nothing back)
        peer.on('call', call => {
          if (j.peer !== peer) { try { call.close(); } catch (e) { /* gone */ } return; }
          try { call.answer(); } catch (e) { return; }
          call.on('stream', s => { if (o.onVideo) o.onVideo(s); });
          call.on('close', () => { if (o.onVideo) o.onVideo(null); });
          call.on('error', () => { if (o.onVideo) o.onVideo(null); });
        });
        peer.on('disconnected', () => { if (!j.closed && !peer.destroyed) setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { /* retry */ } }, 2000); });
        peer.on('error', err => {
          if (j.closed) return;
          if (o.onError) o.onError(err);
          if (err.type === 'peer-unavailable') retry(); // trainer page not open (yet)
          else if (NET.includes(err.type)) { try { peer.destroy(); } catch (e) { /* gone */ } retry(); }
        });
      }).catch(err => { if (o.onError) o.onError(err); retry(); });
    }
    connect();
    return j;
  }

  global.PulseLink = { host, join, newCode, validCode };
})(typeof window !== 'undefined' ? window : globalThis);
