(function (root) {
  'use strict';
  // The lecture, block by block, following "DCQCN lecture plan" (70-minute slot).
  // A slide is {id, block, title, kicker, long?, build(ctx)}; build returns a DOM node and may call ctx.own(widget)
  // so the widget is cleaned up when the lecturer leaves the slide. `long: true` slides are skipped in the short version.
  var UI = root.UI || require('./ui.js');
  var W = root.Widgets || require('./widgets.js');
  var h = UI.h, t = UI.t, p = UI.p, pts = UI.pts, quote = UI.quote, fig = UI.fig, ask = UI.ask, say = UI.say, cols = UI.cols, table = UI.table, card = UI.card, link = UI.link;

  var BLOCKS = [
    { id: 'hook',  label: 'Hook',                         minutes: 5 },
    { id: 'b1',    label: '1 · Lossy vs lossless',        minutes: 7 },
    { id: 'b2',    label: '2 · PFC and what it costs',    minutes: 10 },
    { id: 'b3',    label: '3 · InfiniBand',               minutes: 8, shortMinutes: 4 },
    { id: 'b4',    label: '4 · Stacks and offload',       minutes: 8 },
    { id: 'b5',    label: '5 · DCQCN',                    minutes: 15 },
    { id: 'b6',    label: '6 · Results',                  minutes: 9 },
    { id: 'b7',    label: '7 · Today',                    minutes: 6 },
    { id: 'wrap',  label: 'Wrap',                         minutes: 2 },
    { id: 'bridge', label: 'Optional: deadlock bridge',   minutes: 5, optional: true },
  ];

  var SLIDES = [];
  function S(block, id, title, kicker, build, opts) {
    var s = { block: block, id: id, title: title, kicker: kicker, build: build };
    if (opts) Object.keys(opts).forEach(function (k) { s[k] = opts[k]; });
    SLIDES.push(s);
  }
  function widget(ctx, w) { ctx.own(w); return w.el; }

  var CHAIN = [
    ['Lossy vs lossless is a design choice, not a quality grade.', 'Lossy networks drop and let the endpoint recover. Lossless networks hold packets back hop by hop. RDMA NICs chose lossless because it keeps the hardware transport simple.'],
    ['InfiniBand is lossless by construction; Ethernet is lossless by reaction.', 'IB uses credits (send only what the next hop has room for). Ethernet uses PFC (send until told to PAUSE).'],
    ['The stack picture explains everything.', 'Kernel TCP on the CPU, native IB, and RoCEv2 differ in where the transport runs and what sits under it. RoCEv2 keeps the IB transport and swaps the lower layers for UDP/IP/Ethernet.'],
    ['PFC is necessary but harmful.', 'It is per port and priority, not per flow: unfairness, victim flows, congestion spreading, and (paper 2) deadlock.'],
    ['DCQCN is DCTCP’s idea moved into the NIC.', 'ECN marks at the switch, a CNP from the receiver, a DCTCP-style rate cut and a QCN-style recovery at the sender. ECN must fire before PFC.'],
    ['DCQCN is the deployed baseline, not the research frontier.', 'It still runs Azure’s RDMA, but AI training clusters and new standards are moving to richer signals, multipath and loss-tolerant transports.'],
  ];
  function chainList(hl) {
    return h('ol', { class: 'chain' }, CHAIN.map(function (c, i) { return h('li', { class: hl && hl.indexOf(i + 1) >= 0 ? 'hl' : '' }, h('b', null, c[0]), c[1]); }));
  }

  /* =============================== HOOK =============================== */
  S('hook', 'cover', 'RDMA, PFC and DCQCN', 'Lecture · 70 minutes', function () {
    return h('div', { class: 'cover' },
      h('p', { class: 'kicker' }, 'Datacenter networks · MSc lecture'),
      h('h1', null, 'How do you run a network that never drops a packet, and why does it need DCQCN?'),
      UI.lead('You have already done the prep: what RDMA is, per-port PAUSE, head-of-line blocking, the warning-level game and the deadlock ring. Today we go one level deeper, in six blocks, with the papers’ own figures on screen.'),
      h('div', { class: 'badges' },
        h('div', { class: 'paper-pill' }, h('b', null, 'Paper 1'), h('small', null, 'Zhu et al., “Congestion Control for Large-Scale RDMA Deployments”, SIGCOMM 2015')),
        h('div', { class: 'paper-pill' }, h('b', null, 'Paper 2'), h('small', null, 'Hu et al., “Deadlocks in Datacenter Networks: Why Do They Form, and How to Avoid Them”, HotNets 2016'))),
      h('p', { class: 'muted' }, 'Use Next and Back or the arrow keys. The list button (top right) jumps to any slide. Dashed bar segment = optional block.'));
  });

  S('hook', 'hook', 'A Test of Time paper, and most of Azure’s traffic', 'Hook · 0–5 min', function () {
    return h('div', null,
      cols('wide-left',
        h('div', null,
          pts([
            '**ACM SIGCOMM Test of Time award**, listed for 2025. The award goes to papers 10 to 12 years old that are still a useful contribution.',
            'About **70%** of Azure traffic was RDMA in February 2023 (Haggai’s slide 3, from the NSDI 2023 paper), and about **85%** by November 2025 (Azure blog, January 2026).',
            'This is not a lab idea. It is the transport under cloud storage.',
          ]),
          ask('Who has seen a dropped packet hurt an application?', null, { label: 'Poll' }),
          say('By the end you will be able to explain one chain, from “RDMA saves CPU” to “DCQCN fires before PFC”.')),
        fig('hg03', { note: 'RDMA share of Azure traffic, February 2023.' })));
  });

  S('hook', 'chain', 'The chain this lecture builds', 'Hook · the goals on one slide', function () {
    return h('div', null,
      UI.lead('Six takeaways. Each block lands one of them.'),
      chainList(),
      card('What the prep already covered, so we build on it', pts([
        'What RDMA is; the TCP vs RDMA CPU and latency numbers.',
        'PAUSE/RESUME, per-port PAUSE, head-of-line blocking on the victim-flow topology.',
        'The warning-level game and the deadlock ring.',
        '**Open each block with a one-minute check on the prep step, then go deeper.**',
      ]), 'blue'));
  });

  /* ======================== BLOCK 1: LOSSY VS LOSSLESS ======================== */
  S('b1', 'b1-hops', 'Lossy vs lossless: two buffers, two hops', 'Block 1 · 5–12 min', function (ctx) {
    return h('div', null,
      UI.lead('The same overload, twice. A lossy network moves the cost of congestion to the **endpoint** (retransmit). A lossless network moves it **backwards into the network** (waiting).'),
      widget(ctx, W.twoHop()),
      ask('Buffer B is full. In a lossy network, who finds out first that packet 5 is gone?', 'The receiver, by a gap in the sequence numbers. The sender only learns later, from duplicate ACKs or a timeout.'),
      cols('',
        card('Lossy', pts(['B’s buffer fills, packet 5 is dropped.', 'The sender resends and the application sees a **latency spike**.', 'TCP was built for this, and its retransmission logic runs on the **CPU**.'])),
        card('Lossless', pts(['Before B fills, B tells A to stop. Then A tells the sender.', 'Nothing is dropped, but the **waiting spreads hop by hop** toward the source.']))));
  });

  S('b1', 'b1-why', 'Why RDMA wants a lossless network', 'Block 1 · 5–12 min', function () {
    return h('div', null,
      cols('wide-left',
        h('div', null,
          pts([
            'A hardware transport must be **small**. RoCE NICs use **go-back-N**: one lost packet means resending everything after it (Haggai’s slide 8).',
            'Throughput collapses once the loss rate passes about **0.1%** (paper Fig. 21).',
            'Lossless removes **only congestion loss**. Bit flips, link failures and routing changes still drop packets (Haggai’s slide 9), so the NIC still needs some recovery.',
          ]),
          quote('n15')),
        fig('fig21', { note: 'Normalized throughput vs packet loss rate. It falls fast above 0.1%.' })),
      cols('', fig('hg08'), fig('hg09')),
      say('Ethernet was born lossy. How do we make it hold packets instead of dropping them?'));
  });

  /* ============================ BLOCK 2: PFC ============================ */
  S('b2', 'b2-pfc', 'PFC: threshold, headroom, PAUSE, RESUME', 'Block 2 · 12–22 min', function (ctx) {
    return h('div', null,
      UI.lead('PFC is a fast emergency brake that works **per port and priority**, so it cannot tell a guilty flow from an innocent one.'),
      cols('wide-right',
        h('div', null,
          pts([
            '**IEEE 802.1Qbb**, part of Data Center Bridging. Up to **8 priority classes**; each PAUSE names its class.',
            'The trigger is the **ingress** queue (per port, per priority). Past **t_PFC** the switch sends PAUSE to the device upstream. RESUME comes when the queue falls **2 MTU** below the threshold.',
            '**Headroom:** a PAUSE takes time to arrive, so the switch keeps room for packets already in flight: **t_flight = 22.4 KB** per port per priority (40 Gbps, 1500 B MTU).',
            'Ethernet’s older 802.3x PAUSE stops the whole link. PFC narrows it to one class, **not to one flow**.',
          ]),
          quote('n03')),
        h('div', null, widget(ctx, W.pfcQueue()))),
      cols('', quote('n05'), quote('n06')),
      ask('Why is PAUSE triggered on ingress queues and not egress?', 'PAUSE goes to the upstream device on that input port, and only the ingress queue knows which port to stop. (ECN marking, by contrast, is egress-based: paper Sec. 4.)'));
  });

  S('b2', 'b2-unfair', 'Cost 1: unfairness (the parking lot)', 'Block 2 · 12–22 min', function () {
    return h('div', null,
      cols('',
        h('div', null,
          ask('Four senders, three ports, equal PAUSE per port. Who wins? Predict H4’s throughput before we reveal Fig. 3.',
            h('div', null, p('**H4**, alone on P2. It gets up to **20 Gbps**, and its minimum beats the maximum of H1–H3. P3 and P4 are shared by H1–H3.'), fig('fig03')),
            { btn: 'Reveal Fig. 3' }),
          quote('n04')),
        fig('hg12', { note: 'Same topology with a direction arrow on every flow (H1–H3 share P3 and P4; H4 owns P2).' })));
  });

  S('b2', 'b2-victim', 'Cost 2: the victim flow', 'Block 2 · 12–22 min', function () {
    return h('div', null,
      cols('',
        h('div', null,
          pts([
            'VS sends to VR and shares T1’s uplinks with an incast to R.',
            'Expected **20 Gbps**, got **10**. Adding two senders under T3 drops it to **4.5 Gbps**, with **no shared links** on its path.',
            'Cascading PAUSEs: T4 pauses L3/L4, they pause L1/L2, and T1 pauses *everything* on those uplinks.',
          ]),
          quote('q04')),
        h('div', null, fig('fig04'), fig('hg14'))));
  });

  S('b2', 'b2-bill', 'The bill, and why more priorities do not fix it', 'Block 2 · 12–22 min', function () {
    return h('div', null,
      table(['Problem', 'Setup', 'Result'], [
        ['Unfairness (parking lot)', 'H1–H4 send to R; T4 pauses ports P2–P4 equally, but P2 carries only H4', 'H4 gets up to 20 Gbps; its minimum beats H1–H3’s maximum (Fig. 3)'],
        ['Victim flow', 'VS → VR shares T1 uplinks with an incast to R', 'Expected 20 Gbps, got 10; two senders under T3 → 4.5 Gbps, no shared links (Fig. 4)'],
        ['Deadlock (paper 2)', 'Paused links form a cycle', 'Throughput goes to zero and stays there after the cause is fixed'],
      ]),
      cols('',
        h('div', null,
          h('h3', null, 'Why more priorities do not fix it'),
          pts(['Only **8** classes exist.', 'Flows inside a class still share fate.', 'Commodity switches support about **2** lossless classes (paper 2).'])),
        quote('n07')),
      say('InfiniBand has been lossless for 20 years without these PAUSE storms. What does it do differently?'));
  });

  /* ========================== BLOCK 3: INFINIBAND ========================== */
  S('b3', 'b3-credits', 'InfiniBand link layer: credits, not PAUSE', 'Block 3 · 22–30 min', function (ctx) {
    return h('div', null,
      cols('',
        h('div', null,
          pts([
            'The receiver on each link advertises how much buffer it has free. The sender may transmit only up to that **credit limit**, then waits for a credit update.',
            'Credits are kept per **virtual lane** (up to 15 data VLs per physical link), each with its own buffers. Traffic on one VL cannot block another VL.',
            'PFC is **reactive** (send until told to stop, so you need headroom). Credits are **proactive** (never send what has no room), so no headroom is needed and overflow is impossible by design.',
          ]),
          ask('Why does InfiniBand need no PAUSE headroom?', 'Credits mean the sender never sends without reserved space at the receiver.')),
        widget(ctx, W.credits())),
      card('Be honest about the limit', p('Credits stop **drops**, but backpressure still spreads when a hotspot forms. So IB also has end-to-end congestion control: switches set a **FECN** bit, the receiver returns a **BECN** or a **Congestion Notification Packet**, and the sender slows down. **DCQCN’s CNP comes from this IB design.**'), 'warn'));
  });

  S('b3', 'b3-transport', 'InfiniBand network and transport layers', 'Block 3 · 22–30 min', function () {
    return h('div', null,
      cols('',
        h('div', null,
          card('Network layer (L3)', p('IB has its own addressing and routing inside a subnet, set up by a central **subnet manager**. It is not IP, which is why IB cannot simply plug into a datacenter’s IP fabric.')),
          card('Transport layer (L4), in the NIC (HCA)', pts([
            'Applications talk to the NIC through **verbs** in user space: no system call per message (kernel bypass).',
            'Endpoints are **queue pairs** (send queue + receive queue). Service types: Reliable Connection, Unreliable Connection, Unreliable Datagram.',
            'Memory is **registered** with the NIC in advance, so the NIC copies directly into it (zero copy).',
            '**One-sided** READ/WRITE: the remote CPU is not involved at all. **Two-sided** SEND/RECEIVE: the remote side posts a receive buffer first.',
          ]))),
        h('div', null, quote('n01'), fig('hg06'))));
  }, { long: true });

  S('b3', 'b3-why-not', 'Why datacenters did not just adopt InfiniBand', 'Block 3 · 22–30 min', function () {
    return h('div', null,
      cols('wide-left',
        h('div', null,
          UI.lead('IB needs its own switches, cables and management. In the paper’s words, operators are reluctant to run two separate networks in one datacenter.'),
          quote('n02')),
        card('So the question becomes', p('Can we keep **IB’s transport** but run it on the **Ethernet and IP network we already own**?'), 'blue')),
      say('Can we keep IB’s transport but run it on the Ethernet and IP network we already own?'));
  });

  /* ======================== BLOCK 4: STACKS AND OFFLOAD ======================== */
  S('b4', 'b4-stacks', 'Kernel TCP vs native InfiniBand vs RoCEv2', 'Block 4 · 30–38 min', function (ctx) {
    return h('div', null,
      UI.lead('RoCEv2 keeps InfiniBand’s transport in the NIC and replaces only the layers below it. So Ethernet gets RDMA’s CPU and latency savings, **and inherits IB’s need for a lossless link**.'),
      widget(ctx, W.stacks()),
      ask('Which layer does RoCEv2 keep from IB?', 'The **IB transport** (BTH header): queue pairs, sequence numbers, ACKs, READ/WRITE/SEND, all in the NIC.'),
      cols('',
        card('What each layer does in RoCEv2 (paper Sec. 1)', pts([
          '**IB transport** stays.',
          '**UDP** is added for ECMP: switches hash the 5-tuple, so the UDP source port gives flow entropy. Destination port is fixed (4791).',
          '**IP** replaces IB’s network layer, so packets route across a normal L3 Clos. RoCEv1 had no IP header and stayed inside one L2 domain.',
          '**Ethernet + PFC** replaces IB’s credit-based link.',
        ])),
        quote('q09')));
  });

  S('b4', 'b4-wire', 'RoCEv2 on the wire', 'Block 4 · 30–38 min', function () {
    return h('div', null,
      cols('wide-left',
        fig('hg07'),
        h('div', null,
          ask('RoCEv2 adds a UDP header that carries no application ports. Why?', 'ECMP hashing. Switches hash on the 5-tuple, so the UDP source port gives the flow entropy needed for load balancing across the Clos.'),
          pts(['**Ethernet** header: hop-by-hop.', '**IP** header: routable, and carries the ECN bits DCQCN needs.', '**UDP**: port 4791 says “next header is IB BTH”.', '**IB BTH + payload + ICRC**: the transport, handled by the NIC.']))));
  });

  S('b4', 'b4-offload', 'What offloading buys, and what it costs', 'Block 4 · 30–38 min', function () {
    return h('div', null,
      fig('fig01', { note: 'Paper Sec. 2.1, 40 Gbps: throughput, CPU use and latency of TCP vs RDMA.' }),
      table(['Metric', 'Kernel TCP (LSO, RSS, zero-copy, 16 threads)', 'RDMA (RoCEv2)'], [
        ['CPU to reach line rate, 4 MB messages', 'over 20% of all cores', 'client under 3%, server near 0'],
        ['Small messages', 'CPU-bound, cannot fill the link', 'one thread fills the link'],
        ['Latency, 2 KB transfer', '25.4 µs', '1.7 µs READ/WRITE, 2.8 µs SEND'],
      ]),
      cols('',
        card('Where the savings come from', pts(['No system call per message, no copy between kernel and user buffers, no interrupt per packet.', 'Segmentation and ACKs in hardware; one-sided operations leave the remote CPU idle.', '“A core spent on TCP is a core that cannot be sold as a VM.”'])),
        card('What offloading costs', pts(['The transport is **frozen in silicon and firmware**.', 'Loss recovery is simple **go-back-N**; congestion control must fit NIC hardware with little state per flow. **That shapes every DCQCN design choice.**', 'iWARP (RDMA over a full TCP stack in the NIC) tolerates loss, but the paper argues it lagged: 40 Gbps iWARP vs 100 Gbps RoCE NICs at the time.']), 'warn')),
      cols('', quote('q01'), quote('q02')));
  });

  /* =========================== BLOCK 5: DCQCN =========================== */
  S('b5', 'b5-need', 'What DCQCN had to do, and why the alternatives failed', 'Block 5 · 38–53 min', function () {
    return h('div', null,
      UI.lead('DCQCN slows the guilty flows **early**, with a **per-flow** ECN signal, so the blunt per-port PAUSE is rarely needed. In the plan’s words: a threshold before PAUSE.'),
      cols('',
        card('Requirements (paper Sec. 1, 3)', pts([
          'Work on a **lossless, L3-routed** network.',
          '**Low CPU**, so it must live in the NIC.',
          '**Hyper-fast start**: most flows are short and the network is usually idle.',
          '**No new switch features**: changing a switch ASIC takes years.',
        ])),
        table(['Option', 'Why it failed here'], [
          ['QCN', 'Identifies flows by MAC address, which routers rewrite: cannot cross L3. Extending it needs switch ASIC changes.'],
          ['DCTCP', 'Runs in host software (CPU cost), has slow start, is window-based.'],
        ])),
      cols('', quote('n08'), quote('n09')),
      quote('n20'),
      ask('DCQCN has no slow start. What protects the network on the very first burst?', 'PFC. A new flow starts at line rate, and the lossless fabric absorbs the burst while ECN and CNPs catch up.', { label: 'Think first' }));
  });

  S('b5', 'b5-loop', 'The three roles, and one CNP through the loop', 'Block 5 · 38–53 min', function (ctx) {
    return h('div', null,
      cols('wide-left',
        widget(ctx, W.dcqcnLoop()),
        h('div', null,
          card('Congestion Point (switch)', p('RED/ECN marking on the **egress** queue. Probability 0 below K_min, linear up to P_max at K_max, 1 above K_max.')),
          card('Notification Point (receiver NIC)', p('On an ECN-marked packet, send a CNP back, at most once per **50 µs** per flow. Today’s NICs default to **4 µs** (Haggai’s slide 20).')),
          card('Reaction Point (sender NIC)', p('Keeps per-flow current rate **R_C**, target rate **R_T** and **α**, and runs a hardware rate limiter.')))),
      cols('', fig('fig05'), fig('fig06')),
      cols('', quote('q13'), quote('q05')));
  });

  S('b5', 'b5-rate', 'The rate equations at the sender', 'Block 5 · 38–53 min', function (ctx) {
    return h('div', null,
      widget(ctx, W.rpSim()),
      cols('',
        card('On each CNP', h('div', null,
          h('p', { style: 'font-family:var(--serif);font-size:1.3rem;color:var(--ink)' }, 'R_T = R_C,   R_C = R_C (1 − α/2),   α = (1 − g) α + g'),
          p('If no CNP arrives for **55 µs**, α decays: α = (1 − g) α. Recovery uses QCN’s **timer** (every T) and **byte counter** (every B bytes) in three phases: **fast recovery** for F = 5 steps (R_C moves halfway to R_T), **additive increase** (R_T rises by R_AI = 40 Mbps in the paper), then **hyper increase**.'),
          p('There is **no slow start**: a new flow starts at line rate.'))),
        quote('q06')),
      cols('wide-left', fig('fig07'), h('div', null, fig('hg24', { note: 'Haggai’s slide 24: the rate-increase example, step by step.' }), fig('hg26', { note: 'Slide 26: the optional target-rate clamp.' }))));
  });

  S('b5', 'b5-vs-dctcp', 'DCQCN vs DCTCP', 'Block 5 · 38–53 min', function () {
    return h('div', null,
      table(['Aspect', 'DCTCP (2010)', 'DCQCN (2015)'], [
        ['Congestion signal', 'ECN mark at the switch', 'Same'],
        ['Switch marking', 'Step: mark all above K', 'RED-like: K_min 5 KB, K_max 200 KB, P_max 1%'],
        ['Feedback to sender', 'ECN-Echo on every ACK', 'CNP, at most one per 50 µs per flow'],
        ['α estimate and cut', 'α = (1−g)α + gF;  W × (1 − α/2)', 'Same form;  R_C × (1 − α/2)'],
        ['Controls', 'Window', 'Rate, by hardware rate limiter'],
        ['Increase', 'Additive per RTT, after slow start', 'QCN timer + byte counter, no slow start'],
        ['Runs in', 'Host OS (CPU)', 'NIC hardware'],
        ['Network', 'Lossy', 'Lossless (PFC underneath)'],
      ]),
      cols('',
        h('div', null,
          ask('Why does step marking (DCTCP style) hurt fairness when CNPs are timer-driven?', 'Fast and slow flows get the **same number of CNPs**. RED-like marking with a small P_max makes the faster flow collect more CNPs and back off more, which fixes convergence (Fig. 11, Fig. 13).'),
          p('**Second difference:** DCTCP needed a **160 KB** threshold to absorb OS/NIC burstiness. DCQCN’s hardware pacing allows **K_min = 5 KB**, so queues are shorter (Block 6).')),
        fig('fig13', { note: 'Fig. 13(c): enabling RED-ECN; (d) RED-ECN plus the timer fix.' })),
      fig('fig11', { note: 'Fig. 11: parameter sweeps. Lower throughput difference (z-axis) means better convergence.' }));
  });

  S('b5', 'b5-ecn-pfc', 'ECN must fire before PFC', 'Block 5 · 38–53 min', function (ctx) {
    return h('div', null,
      UI.lead('ECN is checked on **egress** queues and PFC on **ingress** queues. In the worst case every egress queue is fed by one ingress queue, so **t_PFC > n × t_ECN**.'),
      widget(ctx, W.thresholds()),
      cols('',
        quote('q07'),
        card('The fix', pts(['A **static** t_PFC of 24.47 KB forces t_ECN under 0.85 KB: less than one packet. Infeasible.', 'A **dynamic** PFC threshold that grows with free shared buffer (β = 8) allows **t_ECN < 21.75 KB**.']), 'good')));
  });

  S('b5', 'b5-params', 'Deployed parameters, and the design idea', 'Block 5 · 38–53 min', function () {
    return h('div', null,
      cols('',
        h('div', null,
          pts(['**Deployed (Fig. 14):** timer 55 µs, byte counter 10 MB, K_max 200 KB, K_min 5 KB, P_max 1%, g = 1/256.',
            'They came from a **fluid model** that matched the hardware (Fig. 10). The stock QCN and DCTCP settings did not converge.']),
          fig('fig14')),
        fig('fig10')),
      quote('n10'),
      card('One line to remember (paper Sec. 9)', p('PFC is the **fast, blunt** loop that prevents loss right now. DCQCN is the **slow, precise** loop that keeps PFC from firing again and again.'), 'blue'));
  });

  /* ============================ BLOCK 6: RESULTS ============================ */
  S('b6', 'b6-four', 'Four headline results', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      UI.lead('The point to land: DCQCN makes PFC **rare** instead of removing it, and that alone turns a fragile network into one that carries far more load. Benchmark: storage traces from a 480-machine cluster plus a disk-rebuild incast, 3-tier testbed.'),
      table(['#', 'Result', 'Figure', 'Why it matters'], [
        ['1', 'PAUSE frames at the two spines: over 6 million without DCQCN, about 3,000 with it (incast degree 10)', 'Fig. 15', 'The mechanism works: PFC becomes a rare backstop'],
        ['2', 'Same user performance at 80 communicating pairs with DCQCN as at 5 pairs without: 16× more load', 'Fig. 17', 'The business result: the same fabric carries far more traffic'],
        ['3', 'Incast 10th-percentile throughput at degree 10: 1.12 Gbps without, 3.43 Gbps with (ideal 4)', 'Fig. 16(d)', 'Fairness and predictable tails'],
        ['4', 'Without PFC, DCQCN’s 10th-percentile incast throughput is zero; with misconfigured thresholds it lands between PFC-only and DCQCN', 'Fig. 18', 'DCQCN complements PFC; thresholds must put ECN before PFC'],
      ]),
      ask('Which of the four would a cloud CFO care about most?', 'Result 2. Sixteen times more load on the same fabric is revenue, and a core not spent on TCP is a core sold as a VM.', { label: 'Discuss' }));
  });

  S('b6', 'b6-pause-load', 'Results 1 and 2: PAUSE becomes rare, load goes up 16×', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      cols('',
        h('div', null, fig('fig15', { note: 'Total PAUSE messages received at S1 and S2 (log scale): over 6 million without, about 3,000 with DCQCN.' })),
        h('div', null, fig('fig17', { note: 'User traffic: 5 pairs without DCQCN match 80 pairs with it.' }))));
  });

  S('b6', 'b6-tails', 'Result 3: fair tails under incast', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      fig('fig16', { note: 'Fig. 16: median and 10th-percentile throughput of user flows (a, b) and incast flows (c, d) as the incast degree grows.' }),
      ask('In Fig. 16(c) the incast median looks lower with DCQCN. Why?', h('div', null, p('Without DCQCN some flows grab more than their fair share, which lifts the median while the tail starves. With DCQCN, median and 10th percentile are nearly the same.'), quote('n11')), { label: 'Teaching moment', btn: 'Show why' }));
  });

  S('b6', 'b6-complement', 'Result 4 and the supporting results', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      cols('',
        h('div', null, fig('fig18', { note: 'Fig. 18: 10th-percentile throughput of four configurations, 8:1 incast.' }), quote('n13')),
        h('div', null, fig('fig19', { note: 'Fig. 19: queue length CDF under 20:1 incast.' }), quote('n14'))),
      card('Supporting results, one line each', pts([
        'Unfairness and victim flow fixed: equal shares for H1–H4 and a flat victim throughput as senders are added (Fig. 8, Fig. 9).',
        'User-flow median and tail stay flat as the incast degree grows; without DCQCN they fall, because cascading PAUSEs hit unrelated traffic (Fig. 16a, b).',
        'Shorter queues than DCTCP under 20:1 incast: 95th percentile **76.6 KB vs 162.9 KB** (Fig. 19). This ties back to the DCTCP comparison.',
        'K:1 incast up to 19 senders: total throughput above 39 Gbps and queue under 100 KB (Sec. 6.1).',
      ])),
      cols('', fig('fig08'), fig('fig09')));
  });

  S('b6', 'b6-limits', 'Honest limits', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      cols('',
        h('div', null,
          pts([
            '**Multi-bottleneck (parking lot):** RED-like marking only mitigates the bias against the two-bottleneck flow (Fig. 20).',
            '**Loss sensitivity:** go-back-N throughput falls fast above 0.1% loss (Fig. 21).',
            '**Small testbed;** the large-scale results are simulations the paper omits.',
            '**NIC limits:** ConnectX-3 Pro could generate CNPs for only 10–20 congested flows; ConnectX-4 for over 200.',
            '**The deadlock claim** (Sec. 7: no cyclic dependency in Clos without misconfiguration) is **overturned a year later by paper 2**.',
          ]),
          quote('n21')),
        h('div', null, fig('fig20'))),
      quote('n16'));
  });

  /* ============================= BLOCK 7: TODAY ============================= */

  S('b7', 'b7-deployed', 'Still deployed at scale', 'Block 7 · 62–68 min', function () {
    return h('div', null,
      cols('wide-left',
        h('ul', { class: 'pts' },
          h('li', null, link('https://www.sigcomm.org/awards/acm-sigcomm-test-of-time-paper-award', 'ACM SIGCOMM Test of Time award'), ', listed for 2025. The award goes to papers 10 to 12 years old that are still a useful contribution.'),
          h('li', null, 'Azure: about ', h('b', null, '70%'), ' of traffic was RDMA in February 2023 (Haggai’s slide 3, from the ', link('https://www.usenix.org/conference/nsdi23/presentation/bai', 'NSDI 2023 paper'), '), and about ', h('b', null, '85%'), ' by November 2025 (', link('https://techcommunity.microsoft.com/blog/azurenetworkingblog/-/4468417', 'Azure blog, January 2026'), '). It still runs DCQCN plus PFC across three NIC generations.'),
          h('li', null, 'Real-world wrinkles from that blog, good for discussion: each NIC generation implements DCQCN differently (firmware vs hardware, CNP coalescing at sender vs receiver), which caused interoperability problems. Azure uses sparse ECN marking for long-RTT flows and one global parameter set.'),
          h('li', null, 'Implementations have drifted from the paper: CNP interval 4 µs, additive step 5 Mbps, hyper step 50 Mbps, and a target-rate clamp option (Haggai’s slides 20, 23, 25–26).')),
        fig('hg03')));
  });

  S('b7', 'b7-short', 'Where it falls short, and what replaced it', 'Block 7 · 62–68 min', function () {
    return h('div', null,
      table(['Who', 'What they did', 'Signal'], [
        [link('https://engineering.fb.com/wp-content/uploads/2024/08/sigcomm24-final246.pdf', 'Meta, SIGCOMM 2024'), 'Tried DCQCN for AI training, then moved congestion management into the collective library', 'Application-level scheduling'],
        [h('span', null, 'DeepSeek (per ', link('https://arxiv.org/html/2504.17307v2', 'UCCL'), ')'), 'Disabled NIC congestion control for MoE all-to-all', 'None in the NIC'],
        [link('https://developer.nvidia.com/blog/giga-scale-ai-ethernet-evolution-spectrum-x-ethernet-rewrites-rules/', 'NVIDIA Spectrum-X'), 'Calls DCQCN hard to tune for synchronized AI bursts; uses switch telemetry, adaptive routing and plane load balancing', 'In-network telemetry'],
        [link('https://minlanyu.seas.harvard.edu/writeup/sigcomm19.pdf', 'HPCC, Alibaba, SIGCOMM 2019'), 'Up to 95% shorter flow completion times than DCQCN and TIMELY', 'In-band telemetry (INT)'],
        ['Swift, Google, SIGCOMM 2020', 'Delay-based control', 'RTT'],
        [link('https://www.linuxfoundation.org/press/uec-launches-spec-1.0', 'Ultra Ethernet 1.0, June 2025'), h('span', null, 'New transport with NSCC (delay + ECN + packet trimming) and RCCC (receiver credits); ', link('https://www.networkworld.com/article/4235340/ultra-ethernet-1-1-extends-the-specification-to-scale-up-networks-and-adds-programmable-congestion-control.html', '1.1 adds programmable CC')), 'Multiple'],
      ]),
      cols('wide-left',
        card('The shared reasons, in one line each', h('ul', { class: 'pts' },
          h('li', null, 'AI traffic has few, huge, synchronized flows (low ECMP entropy), which a one-bit ECN signal tunes poorly.'),
          h('li', null, 'PFC’s spreading and deadlock risk push designs toward loss tolerance (for example ', link('https://cse.hkust.edu.hk/~kaichen/papers/dcp-sigcomm25.pdf', 'DCP, SIGCOMM 2025'), ').'),
          h('li', null, 'Baked-in NIC algorithms are hard to evolve, so vendors now offer programmable congestion control (Haggai’s slide 33).'))),
        fig('hg33')));
  });

  S('b7', 'b7-sota', 'Is DCQCN state of the art?', 'Block 7 · 62–68 min', function () {
    return h('div', null,
      ask('Vote: is DCQCN state of the art?', h('div', null, p('**State of the art in deployment, and the baseline every RDMA congestion-control paper beats, but no longer the research frontier.** For AI training the field is moving to richer signals, multipath and loss-tolerant transports.')), { label: 'Vote', btn: 'Give the verdict' }),
      cols('',
        card('What DCQCN left behind', p('Ultra Ethernet’s algorithms still **start at line rate**, like DCQCN, and NVIDIA’s RoCE guidance still presents DCQCN as the **ECN-based reference algorithm**. Its design point (fast blunt loop plus slow precise loop, everything in the NIC) is what newer schemes refine.'), 'blue'),
        card('Is it exclusive to RoCEv2?', p('DCQCN was designed for RoCEv2: it relies on **IP ECN bits** and the RoCEv2 **CNP**. Native InfiniBand has its own FECN/BECN congestion control, which DCQCN borrowed from. The control idea (ECN plus rate-based NIC reaction) is general.'))));
  });

  /* ================================ WRAP ================================ */
  S('wrap', 'wrap', 'Back to the chain', 'Wrap · 68–70 min', function () {
    return h('div', null,
      chainList(),
      ask('Name one thing PFC does that DCQCN cannot, and one thing DCQCN does that PFC cannot.', 'PFC prevents loss **right now**, hop by hop, in microseconds. DCQCN cannot react that fast. DCQCN slows **only the guilty flow**, end to end. PFC cannot tell guilty from innocent.', { label: 'Exit question' }),
      say('One more thing: the 2015 paper said Clos networks cannot deadlock. A year later, paper 2 showed they can.'));
  });

  S('wrap', 'sources', 'Sources', 'Wrap', function () {
    var L = [
      ['https://www.sigcomm.org/awards/acm-sigcomm-test-of-time-paper-award', 'ACM SIGCOMM Test of Time Paper Award'],
      ['https://www.usenix.org/conference/nsdi23/presentation/bai', 'Empowering Azure Storage with RDMA, NSDI 2023'],
      ['https://techcommunity.microsoft.com/blog/azurenetworkingblog/-/4468417', 'Azure Networking blog on DCQCN at regional scale, January 2026'],
      ['https://engineering.fb.com/wp-content/uploads/2024/08/sigcomm24-final246.pdf', 'RDMA over Ethernet for Distributed AI Training at Meta Scale, SIGCOMM 2024'],
      ['https://arxiv.org/html/2504.17307v2', 'UCCL: An Extensible Software Transport Layer (Meta and DeepSeek examples)'],
      ['https://minlanyu.seas.harvard.edu/writeup/sigcomm19.pdf', 'HPCC: High Precision Congestion Control, SIGCOMM 2019'],
      ['https://developer.nvidia.com/blog/giga-scale-ai-ethernet-evolution-spectrum-x-ethernet-rewrites-rules/', 'NVIDIA: Spectrum-X Ethernet control loops'],
      ['https://developer.nvidia.com/blog/?p=41691', 'NVIDIA: Zero Touch RoCE and DCQCN'],
      ['https://www.linuxfoundation.org/press/uec-launches-spec-1.0', 'UEC Specification 1.0 launch'],
      ['https://arxiv.org/html/2508.08906v1', 'Ultra Ethernet design principles (NSCC, RCCC)'],
      ['https://www.networkworld.com/article/4235340/ultra-ethernet-1-1-extends-the-specification-to-scale-up-networks-and-adds-programmable-congestion-control.html', 'Ultra Ethernet 1.1 adds programmable congestion control'],
      ['https://www.ieee802.org/1/files/public/docs2006/new-cm-capabilities-of-various-fabrics-0106.pdf', 'InfiniBand congestion management: credits per VL, FECN/BECN (IEEE 802.1 slides)'],
      ['https://cse.hkust.edu.hk/~kaichen/papers/dcp-sigcomm25.pdf', 'Revisiting RDMA Reliability for Lossy Fabrics (DCP), SIGCOMM 2025'],
    ];
    return h('div', null,
      p('**Course materials:** Zhu et al., “Congestion Control for Large-Scale RDMA Deployments”, SIGCOMM 2015 (figure numbers refer to it); Hu et al., “Deadlocks in Datacenter Networks”, HotNets 2016; Haggai Eran, DCQCN slides for the BGU class, December 2025; the Unit 7 plan; the rdma-prep site.'),
      h('ul', { class: 'pts' }, L.map(function (l) { return h('li', null, link(l[0], l[1])); })),
      p('Quotes and figures are short excerpts of the papers shown for teaching, each with its source and page. Please read the papers themselves.', 'muted'));
  });

  /* ======================= OPTIONAL: DEADLOCK BRIDGE ======================= */
  S('bridge', 'd-claim', 'The 2015 claim vs the 2016 result', 'Optional bridge · +5 min', function () {
    return h('div', null,
      cols('',
        h('div', null, h('h3', null, 'DCQCN, 2015 (Sec. 7)'), quote('n16')),
        h('div', null, h('h3', null, 'Deadlock paper, 2016'), quote('n17'))),
      cols('wide-left',
        h('div', null, pts(['Transient loops come from **BGP re-routes, SDN updates and bugs**.', 'They create a **cyclic buffer dependency**. Once PFC deadlocks, it does **not** break even after the cause is fixed.'])),
        fig('dl1', { note: 'Deadlock paper Fig. 1: three switch buffers, each paused by the next.' })));
  });

  S('bridge', 'd-rate', 'Deadlock needs r > nB / TTL', 'Optional bridge · +5 min', function (ctx) {
    return h('div', null,
      cols('',
        h('div', null,
          pts(['A deadlock in a routing loop needs an injection rate **r > nB/TTL**: with n = 2, TTL = 16 and 40 Gbps links, **5 Gbps**.', '**Rate limiting prevents it**, which is why paper 2 names DCQCN as a mitigation.', 'But because of the **feedback delay**, DCQCN cannot detect congestion instantly, so it cannot remove PFC entirely.']),
          quote('n18')),
        widget(ctx, W.loopCalc())),
      cols('', quote('n19'), fig('dl5')));
  }, { optional: true });

  var API = { BLOCKS: BLOCKS, SLIDES: SLIDES };
  root.Lecture = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
