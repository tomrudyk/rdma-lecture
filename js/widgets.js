(function (root) {
  'use strict';
  // Teaching widgets for the lecture. Every widget returns {el, destroy}. They are step-based
  // (press Step), so the lecturer controls the pace. No timers run unless "Auto" is switched on.
  var UI = root.UI || require('./ui.js');
  var h = UI.h;

  function btn(label, fn, cls) { return h('button', { type: 'button', class: 'wbtn' + (cls ? ' ' + cls : ''), onclick: fn }, label); }
  function range(label, min, max, step, value, fmt, onInput) {
    var out = h('output', null, fmt(value));
    var inp = h('input', { type: 'range', min: min, max: max, step: step, value: value, 'aria-label': label });
    inp.addEventListener('input', function () { var v = Number(inp.value); out.textContent = fmt(v); onInput(v); });
    return { row: h('label', { class: 'ctrl' }, h('span', null, label), inp, out), input: inp, out: out };
  }

  /* ---------------- 1. two buffers, two hops: lossy vs lossless ---------------- */
  var CAP = 4, TOTAL = 10, DRAIN_FROM = 10, DRAIN_EVERY = 3;

  function twoHopSim(lossless) {
    var s = { t: 0, next: 1, A: [], B: [], out: [], dropped: [], pauseBA: false, pauseAS: false, log: '' };
    s.step = function () {
      s.t += 1;
      var ev = [];
      if (s.t >= DRAIN_FROM && (s.t - DRAIN_FROM) % DRAIN_EVERY === 0 && s.B.length) {
        var d = s.B.shift(); s.out.push(d); ev.push('The receiver takes packet ' + d + ' out of B.');
      }
      s.pauseBA = lossless && s.B.length >= CAP;
      if (s.A.length) {
        if (s.B.length < CAP) { s.B.push(s.A.shift()); }
        else if (!lossless) { var x = s.A.shift(); s.dropped.push(x); ev.push('B is full, so packet ' + x + ' is dropped. The sender does not know yet.'); }
        else ev.push('B is full and has told A to stop (PAUSE). A holds its packet.');
      }
      s.pauseAS = lossless && s.A.length >= CAP;
      if (s.next <= TOTAL) {
        if (!s.pauseAS) { s.A.push(s.next); s.next += 1; }
        else ev.push('A is full and has told the sender to stop (PAUSE). Packet ' + s.next + ' waits at the sender.');
      }
      if (!ev.length) ev.push(s.t < 5 ? 'Packets flow: each one moves one hop per step.' : 'Packets keep flowing.');
      s.log = ev.join(' ');
      return s;
    };
    s.done = function () { return s.next > TOTAL && !s.A.length && !s.B.length; };
    return s;
  }

  function twoHop() {
    var mode = 'lossy', sim = twoHopSim(false), auto = null;
    var root_ = h('div', { class: 'widget' });
    var title = h('h3', null, 'Same overload, two networks');
    var tabs = h('div', { class: 'wrow' });
    var view = h('div');
    var note = h('p', { class: 'wnote', 'aria-live': 'polite' });
    var row = h('div', { class: 'wrow' });

    function slots(list) {
      var out = [];
      for (var i = 0; i < CAP; i++) out.push(h('span', { class: 'slot' + (list[i] != null ? ' full' : '') }, list[i] != null ? String(list[i]) : ''));
      return h('div', { class: 'buf' }, out);
    }
    function draw() {
      var senderLeft = []; for (var k = sim.next; k <= TOTAL; k++) senderLeft.push(k);
      UI.set(view, 
        h('div', { class: 'hop' },
          h('div', { class: 'node' }, 'Sender', h('span', { class: 'buflabel' }, senderLeft.length ? 'waiting: ' + senderLeft.slice(0, 4).join(' ') + (senderLeft.length > 4 ? ' …' : '') : 'all sent')),
          h('span', { class: 'arrow' }, '→'),
          h('div', null, h('span', { class: 'buflabel' }, 'Buffer A (switch A)'), slots(sim.A)),
          h('span', { class: 'arrow' }, '→'),
          h('div', null, h('span', { class: 'buflabel' }, 'Buffer B (switch B)'), slots(sim.B)),
          h('span', { class: 'arrow' }, '→'),
          h('div', { class: 'node' }, 'Receiver', h('span', { class: 'buflabel' }, 'got: ' + (sim.out.join(' ') || 'nothing yet')))),
        h('div', { class: 'hop' },
          h('span', { class: 'arrow pause' + (sim.pauseAS ? '' : ' off') }, '◄ PAUSE (A → sender)'),
          h('span', { class: 'arrow pause' + (sim.pauseBA ? '' : ' off') }, '◄ PAUSE (B → A)')),
        sim.dropped.length ? h('p', { class: 'dropped' }, 'Dropped: ' + sim.dropped.join(', ')) : null);
      note.textContent = sim.t === 0 ? 'Both buffers hold 4 packets. The receiver is busy, so B will fill up. Press Step.' : 'Step ' + sim.t + '. ' + sim.log;
      note.className = 'wnote' + (/dropped|PAUSE/.test(sim.log) ? ' sig' : '');
    }
    function reset(m) {
      stopAuto(); mode = m || mode; sim = twoHopSim(mode === 'lossless');
      tabBtns.forEach(function (b) { b.btn.setAttribute('aria-pressed', b.m === mode ? 'true' : 'false'); b.btn.className = 'wbtn' + (b.m === mode ? ' primary' : ''); });
      draw();
    }
    function stepOnce() { if (sim.t < 45 && !sim.done()) sim.step(); else stopAuto(); draw(); }
    function stopAuto() { if (auto) { auto.stop(); auto = null; autoBtn.textContent = 'Auto'; } }
    var autoBtn = btn('Auto', function () {
      if (auto) { stopAuto(); return; }
      auto = UI.ticker(stepOnce, 900); auto.start(); autoBtn.textContent = 'Pause';
    });
    var tabBtns = [{ m: 'lossy', label: 'Lossy network' }, { m: 'lossless', label: 'Lossless network' }].map(function (x) {
      return { m: x.m, btn: btn(x.label, function () { reset(x.m); }) };
    });
    tabBtns.forEach(function (b) { tabs.appendChild(b.btn); });
    row.appendChild(btn('Step ▸', stepOnce, 'primary')); row.appendChild(autoBtn); row.appendChild(btn('Reset', function () { reset(); }));
    root_.appendChild(title); root_.appendChild(tabs); root_.appendChild(view); root_.appendChild(note); root_.appendChild(row);
    reset('lossy');
    return { el: root_, destroy: stopAuto };
  }

  /* ---------------- 2. PFC on an ingress queue: threshold, headroom, resume ---------------- */
  function pfcQueue() {
    var TPFC = 16, HEAD = 15, RESUME_AT = 14, LAT = 4, ARR = 2, DRAIN = 1, MAX = TPFC + HEAD;
    var st, auto = null, noHead = false;
    function fresh() { return { t: 0, level: 0, sending: true, pauseSent: false, pauseCount: 0, resumeCount: 0, dropped: 0, peak: 0, log: '', p0: 0, p0drop: 0 }; }
    st = fresh();
    var wrap = h('div', { class: 'widget' });
    var bar = h('div', { class: 'qbar' });
    var fill = h('div', { class: 'qfill' }), head = h('div', { class: 'qhead' });
    var mT = h('div', { class: 'qmark' }), mR = h('div', { class: 'qmark', style: 'border-left-style:dotted;border-left-color:var(--muted)' });
    bar.appendChild(head); bar.appendChild(fill); bar.appendChild(mT); bar.appendChild(mR);
    var labels = h('div', { class: 'qlabels' });
    var gap = h('div', { class: 'qgap' }, h('span', null, '2 MTU'));
    var gaprow = h('div', { class: 'qgaprow' }, gap);
    var P0CAP = 10;
    var p0fill = h('div', { class: 'qfill' }), p0note = h('p', { class: 'wnote' });
    var p0 = h('div', { class: 'prio0' }, h('p', { class: 'prio' }, 'Priority 0 · lossy, ordinary traffic: no PFC, drops when full'), h('div', { class: 'qbar small' }, p0fill), p0note);
    var stats = h('p', { class: 'wnote', 'aria-live': 'polite' });
    var cap = function () { return noHead ? TPFC : MAX; };
    function pct(x) { return (x / MAX * 100) + '%'; }
    function layout() {
      head.style.left = pct(TPFC); head.style.width = (noHead ? 0 : HEAD / MAX * 100) + '%';
      mT.style.left = pct(TPFC); mR.style.left = pct(RESUME_AT);
      var gx = RESUME_AT / MAX * 100, gw = (TPFC - RESUME_AT) / MAX * 100;
      gap.style.left = gx + '%'; gap.style.width = gw + '%';
      UI.set(labels,
        h('span', { class: 'lab-r', style: 'right:' + (100 - TPFC / MAX * 100 + gw) + '%' }, 'RESUME', h('br'), 'queue ≤ t_PFC − 2 MTU'),
        h('span', { class: 'lab-p', style: 'left:' + pct(TPFC) + ';color:var(--signal-deep);font-weight:700' }, 'PAUSE', h('br'), 't_PFC = 24.5 KB'),
        noHead ? null : h('span', { style: 'left:' + pct(TPFC + HEAD / 2) }, 'headroom', h('br'), 't_flight = 22.4 KB'));
    }
    function draw() {
      fill.style.width = (Math.min(st.level, MAX) / MAX * 100) + '%';
      fill.className = 'qfill' + (st.level >= TPFC ? ' hot' : '');
      var state = st.pauseSent ? 'PAUSE is on' : (st.sending ? 'upstream is sending' : 'upstream stopped');
      stats.textContent = (st.t === 0 ? 'The ingress queue is empty. Upstream sends 2 packets per step; the switch drains 1. Press Step.' : 'Step ' + st.t + ': ' + st.log) +
        '  [queue ' + st.level + ' pkts · peak ' + st.peak + ' · ' + state + ' · lost ' + st.dropped + ']';
      stats.className = 'wnote' + (st.dropped ? ' sig' : '');
      p0fill.style.width = (st.p0 / P0CAP * 100) + '%';
      p0fill.className = 'qfill' + (st.p0 >= P0CAP ? ' hot' : '');
      p0note.textContent = 'Priority 0 queue ' + st.p0 + '/' + P0CAP + ' · dropped ' + st.p0drop + '.  ' + (st.pauseSent && !st.sending ? 'Priority 3 is paused, but priority 0 keeps sending: PAUSE names only priority 3.' : 'It never pauses: when full, it drops packets.');
    }
    function step() {
      st.t += 1; var ev = [];
      st.p0 += (st.t % 3 === 0 ? 1 : 2); if (st.p0 > P0CAP) { st.p0drop += st.p0 - P0CAP; st.p0 = P0CAP; } st.p0 = Math.max(0, st.p0 - 1);
      if (st.sending) st.level += ARR;
      if (st.level > cap()) { st.dropped += st.level - cap(); st.level = cap(); ev.push('The buffer overflowed: packets lost!'); }
      st.level = Math.max(0, st.level - DRAIN);
      st.peak = Math.max(st.peak, st.level);
      if (st.pauseSent && st.pauseCount > 0) { st.pauseCount -= 1; if (st.pauseCount === 0) { st.sending = false; ev.push('The PAUSE has reached upstream. It stops, but packets already in flight keep landing in the headroom.'); } }
      if (!st.pauseSent && st.level >= TPFC) { st.pauseSent = true; st.pauseCount = LAT; ev.push('Queue passed t_PFC: PAUSE sent upstream. It takes ' + LAT + ' steps to take effect.'); }
      else if (st.pauseSent && st.level <= RESUME_AT && st.resumeCount === 0 && !st.sending) { st.resumeCount = LAT; ev.push('Queue fell 2 MTU below t_PFC: RESUME sent.'); }
      if (st.resumeCount > 0) { st.resumeCount -= 1; if (st.resumeCount === 0) { st.pauseSent = false; st.sending = true; ev.push('RESUME arrived: upstream sends again.'); } }
      if (!ev.length) ev.push(st.sending ? 'Queue grows by 1 per step.' : 'Upstream is stopped; the queue drains.');
      st.log = ev.join(' '); draw();
    }
    function stop() { if (auto) { auto.stop(); auto = null; autoBtn.textContent = 'Auto'; } }
    function reset() { stop(); st = fresh(); layout(); draw(); }
    var autoBtn = btn('Auto', function () { if (auto) { stop(); return; } auto = UI.ticker(step, 700); auto.start(); autoBtn.textContent = 'Pause'; });
    var cb = h('input', { type: 'checkbox', id: 'nohead' });
    cb.addEventListener('change', function () { noHead = cb.checked; reset(); });
    wrap.appendChild(h('h3', null, 'One ingress port, one queue per priority'));
    wrap.appendChild(p0);
    wrap.appendChild(h('p', { class: 'prio' }, 'Priority 3 · lossless (RoCE): PFC applies here'));
    wrap.appendChild(gaprow); wrap.appendChild(bar); wrap.appendChild(labels); wrap.appendChild(stats);
    wrap.appendChild(h('div', { class: 'wrow' }, btn('Step ▸', step, 'primary'), autoBtn, btn('Reset', reset),
      h('label', { class: 'ctrl' }, cb, h('span', null, 'Remove the headroom (cap the queue at t_PFC)'))));
    layout(); draw();
    return { el: wrap, destroy: stop };
  }

  /* ---------------- 3. InfiniBand credits per virtual lane ---------------- */
  function credits() {
    var CAPV = 3, lanes = [{ name: 'VL0', buf: 0, sent: 0 }, { name: 'VL1', buf: 0, sent: 0 }];
    var wrap = h('div', { class: 'widget' }), body = h('div'), note = h('p', { class: 'wnote', 'aria-live': 'polite' });
    var msg = 'Each lane has its own receive buffer (3 slots). The sender holds one credit per free slot.';
    function draw() {
      UI.set(body, h('div', { class: 'cols' }, lanes.map(function (l, i) {
        var credit = CAPV - l.buf, slots = [];
        for (var k = 0; k < CAPV; k++) slots.push(h('span', { class: 'slot' + (k < l.buf ? ' full' : '') }, k < l.buf ? '■' : ''));
        return h('div', { class: 'card' + (credit === 0 ? ' warn' : '') },
          h('h3', null, l.name + ' · credits: ' + credit),
          h('span', { class: 'buflabel' }, 'receiver buffer on this lane'),
          h('div', { class: 'buf' }, slots),
          h('div', { class: 'wrow' },
            (function () { var b = btn('Send a packet', function () { l.buf += 1; l.sent += 1; msg = l.name + ': sent one packet, used one credit. Credits left: ' + (CAPV - l.buf) + '.'; if (l.buf === CAPV) msg = l.name + ' has 0 credits: the sender WAITS. Nothing can overflow, and nothing is dropped.'; draw(); }); if (credit === 0) b.disabled = true; return b; })(),
            (function () { var b = btn('Receiver frees a slot', function () { l.buf -= 1; msg = l.name + ': the receiver forwarded a packet and sends a credit update. The sender may send again.'; draw(); }); if (l.buf === 0) b.disabled = true; return b; })()),
          h('p', { class: 'src' }, 'sent so far: ' + l.sent));
      })));
      var blocked = lanes[0].buf === CAPV && lanes[1].buf < CAPV;
      note.textContent = msg + (blocked ? ' VL1 is unaffected: traffic on one lane cannot block another.' : '');
      note.className = 'wnote' + (lanes.some(function (l) { return l.buf === CAPV; }) ? ' sig' : '');
    }
    wrap.appendChild(h('h3', null, 'Credit-based flow control, per virtual lane'));
    wrap.appendChild(body); wrap.appendChild(note);
    wrap.appendChild(h('div', { class: 'wrow' }, btn('Reset', function () { lanes.forEach(function (l) { l.buf = 0; l.sent = 0; }); msg = 'Reset.'; draw(); })));
    draw();
    return { el: wrap, destroy: function () {} };
  }

  /* ---------------- 4. three stacks side by side ---------------- */
  function stacks() {
    var cols = [
      { name: 'Kernel TCP on Ethernet', rows: [['Application'], ['Sockets: syscall + copy', 'cpu'], ['TCP (kernel)', 'cpu'], ['IP (kernel)', 'cpu'], ['Ethernet: lossy, drops', 'hw']] },
      { name: 'Native InfiniBand', rows: [['Application'], ['Verbs: kernel bypass', 'hw'], ['IB transport', 'hw', 1], ['IB network (subnet manager)', 'hw'], ['IB link: credits per VL', 'hw']] },
      { name: 'RoCEv2 on Ethernet', rows: [['Application'], ['Verbs: kernel bypass', 'hw'], ['IB transport', 'hw', 1], ['UDP + IP (routing, ECMP)', 'hw'], ['Ethernet + PFC: lossless', 'hw']] },
    ];
    var wrap = h('div', { class: 'widget' });
    var grid = h('div', { class: 'stacks' });
    var layersByCol = [];
    cols.forEach(function (c) {
      var s = h('div', { class: 'stack' }, h('h3', null, c.name)), mine = [];
      layersByCol.push(mine);
      c.rows.forEach(function (r) {
        var cls = 'layer' + (r[1] ? ' ' + r[1] : '') + (r[2] ? ' ibt' : '');
        var lay = h('div', { class: cls }, r[0], r[1] ? h('span', { class: 'where ' + r[1] }, r[1] === 'cpu' ? 'RUNS ON THE CPU' : 'RUNS IN NIC / SWITCH HARDWARE') : null);
        mine.push(lay); s.appendChild(lay);
      });
      grid.appendChild(s);
    });
    var b1 = btn('Highlight the IB transport', function () { var on = grid.className.indexOf('hl') < 0; grid.className = 'stacks' + (on ? ' hl' : '') + (grid.className.indexOf('show-where') >= 0 ? ' show-where' : ''); b1.setAttribute('aria-pressed', String(on)); });
    var b2 = btn('Show where each layer runs', function () { var on = grid.className.indexOf('show-where') < 0; grid.className = 'stacks' + (grid.className.indexOf('hl') >= 0 ? ' hl' : '') + (on ? ' show-where' : ''); b2.setAttribute('aria-pressed', String(on)); });
    // Send-a-message animation: the message walks down every stack, one layer at a time
    var msgSteps = [
      'The application has a message to send.',
      'TCP: a system call copies the data into the kernel (CPU). RDMA: verbs hand it straight to the NIC, no kernel.',
      'TCP: the CPU runs TCP. RDMA: the NIC runs the IB transport.',
      'TCP: the CPU runs IP. IB: the IB network layer. RoCEv2: UDP/IP, in hardware.',
      'On the wire. Plain Ethernet may drop it. IB credits and RoCEv2 PFC make the link lossless.',
    ];
    var at = -1, tick = null;
    var cap = h('p', { class: 'wnote' }, 'Press “Send a message”.');
    var tally = h('p', { class: 'tally' });
    function show() {
      layersByCol.forEach(function (ls) { ls.forEach(function (l, k) { l.className = l.className.replace(/\s*\bpkt\b/g, ''); if (k === at) l.className += ' pkt'; }); });
      var cpu = 0; for (var k = 0; k <= at; k++) if (layersByCol[0][k].className.indexOf('cpu') >= 0) cpu++;
      cap.textContent = at < 0 ? 'Press “Send a message”.' : msgSteps[at];
      tally.textContent = at < 0 ? '' : 'CPU layers used so far:  kernel TCP ' + cpu + '   ·   InfiniBand 0   ·   RoCEv2 0';
    }
    function stopMsg() { if (tick) { tick.stop(); tick = null; b3.textContent = 'Send a message'; } }
    var b3 = btn('Send a message', function () {
      if (tick) { stopMsg(); return; }
      at = -1; show();
      tick = UI.ticker(function () { at += 1; show(); if (at >= msgSteps.length - 1) stopMsg(); }, 1800);
      tick.start(); b3.textContent = 'Stop';
    }, 'primary');
    wrap.appendChild(grid);
    wrap.appendChild(h('div', { class: 'wrow' }, b3, b1, b2));
    wrap.appendChild(cap); wrap.appendChild(tally);
    wrap.appendChild(h('div', { class: 'wlegend' }, h('span', null, h('i', { class: 'sw', style: 'background:var(--blue-soft);border:1px solid var(--blue)' }), 'IB transport: lives in the NIC, the layer RoCEv2 keeps')));
    return { el: wrap, destroy: stopMsg };
  }

  /* ---------------- 5. the DCQCN loop as a live animation: RP -> CP -> NP -> RP ---------------- */
  function dcqcnLoop() {
    var KMIN = 0.2, KMAX = 0.5, PMAX = 0.7, X_RP = 10, X_CP = 50, X_NP = 90;
    var st, timer = null, hold = 0;
    var lane = h('div', { class: 'anim' });
    var probOut = h('b', null, '0%'), rateOut = h('b', null, '100%'), rateFill = h('i'), qFill = h('i'), pfcTag = h('span', { class: 'pfcflag' }, 'PAUSE');
    function node(cls, x, title, sub, extra) { var n = h('div', { class: 'anode ' + cls, style: 'left:' + x + '%' }, h('h4', null, title), h('p', null, sub), extra); return n; }
    var rp = node('rp', X_RP, 'Sender NIC · RP', 'sets the rate R_C', h('div', { class: 'meter' }, h('span', null, 'rate ', rateOut), h('div', { class: 'bar' }, rateFill)));
    var cp = node('cp', X_CP, 'Switch · CP', 'marks ECN on the egress queue', h('div', { class: 'meter' }, h('span', null, 'queue'), h('div', { class: 'bar qbarx' }, qFill, h('em', { style: 'left:' + (KMIN * 100) + '%' }), h('em', { style: 'left:' + (KMAX * 100) + '%' })), h('div', { class: 'kl' }, h('span', { style: 'left:' + (KMIN * 100) + '%' }, 'K_min'), h('span', { style: 'left:' + (KMAX * 100) + '%' }, 'K_max')), h('span', null, 'ECN mark probability: ', probOut), pfcTag));
    var np = node('np', X_NP, 'Receiver NIC · NP', 'turns a mark into a CNP');
    lane.appendChild(rp); lane.appendChild(cp); lane.appendChild(np);
    lane.appendChild(h('div', { class: 'alane data' }, h('span', null, 'data  →')));
    lane.appendChild(h('div', { class: 'alane back' }, h('span', null, '←  CNP')));
    var cap = h('p', { class: 'wnote' }, 'Press Play. Blue = data, orange = ECN-marked data, green = CNP.');
    var legend = h('div', { class: 'wlegend' },
      h('span', null, h('i', { class: 'sw', style: 'background:var(--blue)' }), 'data packet'),
      h('span', null, h('i', { class: 'sw', style: 'background:var(--signal)' }), 'ECN-marked packet'),
      h('span', null, h('i', { class: 'sw', style: 'background:var(--good)' }), 'CNP (one per flow, at most every 50 µs)'));
    function clearPk() { if (st) st.pk.forEach(function (p) { if (p.el.parentNode) p.el.parentNode.removeChild(p.el); }); }
    function reset() {
      clearPk();
      st = { R: 1, q: 0, spawn: 0, pk: [], sinceRec: 0, npCool: 9, cuts: 0 };
      hold = 0; say('Press Play. Blue = data, orange = ECN-marked data, green = CNP.'); draw();
    }
    function prob(q) { return q <= KMIN ? 0 : (q > KMAX ? 1 : (q - KMIN) / (KMAX - KMIN) * PMAX); }
    function say(t) { cap.textContent = t; hold = 2.2; }
    function addPk(kind, x) {
      var el = h('div', { class: 'apkt ' + kind, style: 'left:' + x + '%' });
      lane.appendChild(el); st.pk.push({ kind: kind, x: x, el: el, marked: false });
    }
    function drop(p) { if (p.el.parentNode) p.el.parentNode.removeChild(p.el); p.dead = true; }
    function step(dt) {
      st.spawn += dt * st.R; st.sinceRec += dt; st.npCool += dt; hold -= dt;
      if (st.spawn >= 0.5) { st.spawn -= 0.5; addPk('data', X_RP); }
      st.q = Math.max(0, st.q - 0.14 * dt);
      st.pk.forEach(function (p) {
        var old = p.x;
        if (p.kind === 'cnp') {
          p.x -= 45 * dt;
          if (p.x <= X_RP) { drop(p); st.R = Math.max(0.1, st.R * 0.7); st.sinceRec = 0; st.cuts += 1; say('The sender cuts its rate: R_C = R_C · (1 − α/2).'); }
        } else {
          p.x += 40 * dt;
          if (old < X_CP && p.x >= X_CP) {
            st.q = Math.min(1, st.q + 0.12);
            if (Math.random() < prob(st.q)) { p.marked = true; p.el.className = 'apkt data marked'; if (hold <= 0) say('The queue is above K_min: the switch ECN-marks this packet with probability p(queue).'); }
            if (st.q >= 0.98) say('The queue reached t_PFC: PAUSE, the last resort.');
          }
          if (p.x >= X_NP) {
            drop(p);
            if (p.marked && st.npCool >= 2.5) { st.npCool = 0; addPk('cnp', X_NP); say('The receiver sees the mark and sends a CNP back to the sender.'); }
          }
        }
      });
      st.pk = st.pk.filter(function (p) { return !p.dead; });
      if (st.sinceRec >= 2.5 && st.R < 1) { st.R = Math.min(1, st.R + 0.08); st.sinceRec = 0; if (st.R > 0.97) st.R = 1; if (hold <= 0) say('No CNP: the sender recovers its rate step by step.'); }
      draw();
    }
    function draw() {
      st.pk.forEach(function (p) { p.el.style.left = p.x + '%'; });
      rateOut.textContent = Math.round(st.R * 100) + '%';
      rateFill.style.width = Math.round(st.R * 100) + '%';
      qFill.style.width = Math.round(st.q * 100) + '%';
      qFill.className = st.q > KMIN ? 'hot' : '';
      probOut.textContent = Math.round(prob(st.q) * 100) + '%';
      pfcTag.className = 'pfcflag' + (st.q >= 0.98 ? ' on' : '');
    }
    var play = btn('Play', function () { if (timer) stop(); else go(); }, 'primary');
    function go() { timer = UI.ticker(function () { step(0.05); }, 50); timer.start(); play.textContent = 'Pause'; }
    function stop() { if (timer) { timer.stop(); timer = null; } play.textContent = 'Play'; }
    var wrap = h('div', { class: 'widget' }, h('h3', null, 'The DCQCN loop, live'), lane, cap, legend,
      h('div', { class: 'wrow' }, play, btn('Restart', function () { reset(); })));
    reset();
    return { el: wrap, destroy: function () { stop(); clearPk(); } };
  }

  /* ---------------- 6. the reaction point: rate vs time ---------------- */
  // Model of the paper's RP algorithm (Sec. 3.1, Fig. 7) with the deployed parameters (Fig. 14).
  function rpModel() {
    var P = { line: 40, timerUs: 55, B: 10e6, F: 5, Rai: 0.04, Rhai: 0.2, g: 1 / 256 };
    var m = { t: 0, rc: P.line, rt: P.line, alpha: 1, T: 0, BC: 0, bytes: 0, cnps: 0, hist: [] };
    function increase() {
      var mx = Math.max(m.T, m.BC), mn = Math.min(m.T, m.BC);
      if (mx < P.F) { m.phase = 'fast recovery'; }
      else if (mn > P.F) { m.phase = 'hyper increase'; m.rt += P.Rhai; }
      else { m.phase = 'additive increase'; m.rt += P.Rai; }
      if (m.rt > P.line) m.rt = P.line;
      m.rc = (m.rt + m.rc) / 2;
    }
    m.phase = 'line rate';
    m.cnp = function () {
      m.rt = m.rc; m.rc = m.rc * (1 - m.alpha / 2); m.alpha = (1 - P.g) * m.alpha + P.g;
      m.T = 0; m.BC = 0; m.bytes = 0; m.cnps += 1; m.phase = 'rate cut';
    };
    m.tick = function (gotCnp) {
      m.t += P.timerUs / 1000;
      if (gotCnp) m.cnp();
      else { m.alpha = (1 - P.g) * m.alpha; m.T += 1; increase(); }
      m.bytes += m.rc * 1e9 / 8 * P.timerUs * 1e-6;
      while (m.bytes >= P.B) { m.bytes -= P.B; m.BC += 1; increase(); }
      m.hist.push({ t: m.t, rc: m.rc, rt: m.rt });
      if (m.hist.length > 120) m.hist.shift();
    };
    m.P = P;
    return m;
  }

  function rpSim() {
    var W = 760, H = 300, M = { l: 52, r: 14, t: 14, b: 34 };
    var wrap = h('div', { class: 'widget' });
    var cv = h('canvas', { class: 'canvas', width: W * 2, height: H * 2, role: 'img', 'aria-label': 'Sender rate over time: current rate R_C and target rate R_T' });
    var ctx = cv.getContext ? cv.getContext('2d') : null;
    var model = rpModel(), pending = 0, stats = h('p', { class: 'wnote', 'aria-live': 'polite' });
    var timer = null;
    function draw() {
      var hist = model.hist;
      if (ctx) {
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        var cs = typeof root.getComputedStyle === 'function' ? root.getComputedStyle(root.document.body) : null;
        var col = function (v, d) { return (cs && cs.getPropertyValue(v).trim()) || d; };
        var ink = col('--ink', '#0b1f4b'), muted = col('--muted', '#56637f'), line = col('--line', '#d6deea'), blue = col('--blue', '#2a5bd7'), sig = col('--signal', '#e8590c');
        ctx.clearRect(0, 0, W, H);
        var w = W - M.l - M.r, hh = H - M.t - M.b;
        var t1 = hist.length ? hist[hist.length - 1].t : 0, t0 = Math.max(0, t1 - 6.6), span = 6.6;
        function X(t) { return M.l + (t - t0) / span * w; }
        function Y(v) { return M.t + hh - v / 42 * hh; }
        ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.fillStyle = muted; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'right';
        [0, 10, 20, 30, 40].forEach(function (v) { ctx.beginPath(); ctx.moveTo(M.l, Y(v)); ctx.lineTo(W - M.r, Y(v)); ctx.stroke(); ctx.fillText(v + '', M.l - 8, Y(v) + 4); });
        ctx.textAlign = 'center';
        for (var tt = Math.ceil(t0); tt <= t0 + span; tt += 1) { ctx.fillText(tt + ' ms', X(tt), H - 12); }
        ctx.save(); ctx.translate(14, M.t + hh / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('Gbps', 0, 0); ctx.restore();
        ctx.setLineDash([2, 4]); ctx.strokeStyle = muted; ctx.beginPath(); ctx.moveTo(M.l, Y(40)); ctx.lineTo(W - M.r, Y(40)); ctx.stroke(); ctx.setLineDash([]);
        function plot(key, color, dash, lw) {
          ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.setLineDash(dash);
          hist.forEach(function (p, k) { var x = X(p.t), y = Y(p[key]); if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
          ctx.stroke(); ctx.setLineDash([]);
        }
        plot('rt', sig, [7, 5], 2.2); plot('rc', blue, [], 3);
        hist.forEach(function (p) { if (p.cnp) { ctx.fillStyle = sig; ctx.fillRect(X(p.t) - 1, M.t, 2, hh); } });
      }
      var m = model;
      stats.textContent = 'R_C = ' + m.rc.toFixed(2) + ' Gbps · R_T = ' + m.rt.toFixed(2) + ' Gbps · α = ' + m.alpha.toFixed(3) + ' · timer count T = ' + m.T + ' · byte count BC = ' + m.BC + ' · phase: ' + m.phase + ' · CNPs so far: ' + m.cnps;
    }
    function tick() {
      var got = pending > 0; if (got) pending -= 1;
      model.tick(got);
      if (got) model.hist[model.hist.length - 1].cnp = true;
      draw();
    }
    function start() { if (!timer) { timer = UI.ticker(tick, 90); timer.start(); } }
    function reset() { model = rpModel(); pending = 0; draw(); }
    wrap.appendChild(h('h3', null, 'Reaction point: what one CNP does to the sending rate'));
    wrap.appendChild(cv);
    wrap.appendChild(h('div', { class: 'wlegend' },
      h('span', null, h('i', { class: 'sw', style: 'background:var(--blue)' }), 'current rate R_C'),
      h('span', null, h('i', { class: 'sw', style: 'background:var(--signal)' }), 'target rate R_T (dashed)'),
      h('span', null, h('i', { class: 'sw', style: 'background:var(--signal)' }), 'orange bar = a CNP arrived')));
    wrap.appendChild(stats);
    wrap.appendChild(h('div', { class: 'wrow' }, btn('Send one CNP', function () { pending += 1; }, 'sig'), btn('Send 3 CNPs, one per 55 µs', function () { pending += 3; }, 'sig'), btn('Reset', reset),
      h('span', { class: 'src' }, 'One step = 55 µs, the timer of Fig. 14. Parameters: F = 5, R_AI = 40 Mbps, R_HAI = 200 Mbps, g = 1/256, B = 10 MB.')));
    for (var k = 0; k < 20; k++) model.tick(false);
    draw(); start();
    return { el: wrap, destroy: function () { if (timer) timer.stop(); timer = null; } };
  }

  /* ---------------- 7. ECN must fire before PFC ---------------- */
  function thresholds() {
    var MAXKB = 25;
    function pos(kb) { return (kb / MAXKB * 100) + '%'; }
    function row(title, limitKb, limitLabel, ok, tPFC) {
      var track = h('div', { class: 'qbar', style: 'height:2.6rem' });
      track.appendChild(h('div', { class: 'qfill', style: 'width:' + pos(limitKb) + ';background:var(--good-soft);border-right:3px solid var(--good)' }));
      track.appendChild(h('div', { class: 'qmark', style: 'left:' + pos(5) + ';border-left-color:var(--blue)' }));
      track.appendChild(h('div', { class: 'qmark', style: 'left:' + pos(tPFC) }));
      var labels = h('div', { class: 'qlabels' },
        h('span', { style: 'left:' + pos(Math.max(limitKb, 1.6)) + ';color:var(--good);font-weight:700' }, limitLabel),
        h('span', { style: 'left:' + pos(5) + ';top:1.5rem;color:var(--blue);font-weight:700' }, 'K_min = 5 KB'),
        h('span', { style: 'left:' + pos(tPFC) + ';color:var(--signal-deep);font-weight:700' }, 't_PFC = ' + tPFC + ' KB'));
      return h('div', { class: 'card ' + (ok ? 'good' : 'warn') },
        h('h3', null, title), track, labels,
        h('p', { class: 'wnote' + (ok ? '' : ' sig') }, ok ? 'K_min is below the limit: ECN fires first. PFC stays a backstop.' : 'K_min is above the limit: the queue would hit t_PFC before it ever gets marked. Infeasible.'));
    }
    var wrap = h('div', { class: 'widget' });
    wrap.appendChild(h('h3', null, 'Egress queue length (KB): where must ECN start marking?'));
    wrap.appendChild(row('Static t_PFC = 24.47 KB  →  t_ECN must stay under 0.85 KB (less than one MTU)', 0.85, 't_ECN < 0.85 KB', false, 24.47));
    wrap.appendChild(row('Dynamic t_PFC (grows with free shared buffer, β = 8)  →  t_ECN < 21.75 KB', 21.75, 't_ECN < 21.75 KB', true, 24.47));
    wrap.appendChild(h('p', { class: 'src' }, 'Worst case: every egress queue is fed by one ingress queue, so t_PFC > n × t_ECN (paper Sec. 4). The scale is linear, 0 to 25 KB.'));
    return { el: wrap, destroy: function () {} };
  }

  /* ---------------- 8. deadlock bridge: r > nB / TTL ---------------- */
  function loopCalc() {
    var n = 2, ttl = 16, B = 40, r = 6;
    var wrap = h('div', { class: 'widget' }), out = h('p', { class: 'wnote', 'aria-live': 'polite' }), barWrap = h('div');
    function draw() {
      var rd = n * B / ttl, dead = r > rd;
      var pr = Math.min(100, r / B * 100), pd = Math.min(100, rd / B * 100);
      UI.set(barWrap, h('div', { class: 'qbar', style: 'height:2.4rem' },
        h('div', { class: 'qfill' + (dead ? ' hot' : ''), style: 'width:' + pr + '%' }),
        h('div', { class: 'qmark', style: 'left:' + pd + '%' })),
        h('div', { class: 'qlabels' }, h('span', { style: 'left:' + Math.max(6, Math.min(94, pd)) + '%;color:var(--signal-deep);font-weight:700' }, 'r_d = nB/TTL = ' + rd.toFixed(2) + ' Gbps')));
      out.textContent = 'r_d = ' + n + ' × ' + B + ' / ' + ttl + ' = ' + rd.toFixed(2) + ' Gbps.  Injection rate r = ' + r.toFixed(1) + ' Gbps → ' + (dead ? 'r > r_d: the loop fills faster than TTL expiry drains it. DEADLOCK.' : 'r ≤ r_d: packets expire fast enough. No deadlock, even though the loop exists.');
      out.className = 'wnote' + (dead ? ' sig' : '');
    }
    var cN = range('loop length n (switches)', 2, 6, 1, n, function (v) { return v + ''; }, function (v) { n = v; draw(); });
    var cT = range('initial TTL', 4, 64, 1, ttl, function (v) { return v + ''; }, function (v) { ttl = v; draw(); });
    var cB = range('link bandwidth B', 10, 100, 10, B, function (v) { return v + ' Gbps'; }, function (v) { B = v; draw(); });
    var cR = range('flow injection rate r', 0, 40, 0.5, r, function (v) { return v.toFixed(1) + ' Gbps'; }, function (v) { r = v; draw(); });
    wrap.appendChild(h('h3', null, 'Deadlock in a routing loop: r > r_d = nB / TTL'));
    wrap.appendChild(barWrap); wrap.appendChild(out);
    [cN, cT, cB, cR].forEach(function (c) { wrap.appendChild(c.row); });
    draw();
    return { el: wrap, destroy: function () {} };
  }

  var W = { twoHop: twoHop, pfcQueue: pfcQueue, credits: credits, stacks: stacks, dcqcnLoop: dcqcnLoop, rpSim: rpSim, rpModel: rpModel, thresholds: thresholds, loopCalc: loopCalc, twoHopSim: twoHopSim };
  root.Widgets = W;
  if (typeof module !== 'undefined' && module.exports) module.exports = W;
})(typeof window !== 'undefined' ? window : globalThis);
