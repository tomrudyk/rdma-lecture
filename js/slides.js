(function (root) {
  'use strict';
  // The lecture, block by block, following "DCQCN lecture plan" (70-minute slot).
  // A slide is {id, block, title, kicker, long?, build(ctx)}; build returns a DOM node and may call ctx.own(widget)
  // so the widget is cleaned up when the lecturer leaves the slide. `long: true` slides are skipped in the short version.
  var UI = root.UI || require('./ui.js');
  var W = root.Widgets || require('./widgets.js');
  var h = UI.h, t = UI.t, p = UI.p, pts = UI.pts, quote = UI.quote, fig = UI.fig, ask = UI.ask, points = UI.points, source = UI.source, say = UI.say, cols = UI.cols, table = UI.table, card = UI.card, link = UI.link;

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
  // Equation box: one formula per line, shown large (the math, with no commentary)
  function eq(title, lines) {
    return h('div', { class: 'formula' }, title ? h('h3', null, title) : null, lines.map(function (l) { return h('p', null, l); }));
  }
  function widget(ctx, w) { ctx.own(w); return w.el; }

  var CHAIN = [
    ['Lossy vs lossless is a design choice, not a quality grade.', 'Drop and recover, or hold back hop by hop.'],
    ['InfiniBand is lossless by construction; Ethernet by reaction.', 'Credits versus PFC PAUSE.'],
    ['The stack picture explains everything.', 'Where the transport runs, and what sits under it.'],
    ['PFC is necessary but harmful.', 'Unfair, spreads congestion, can deadlock.'],
    ['DCQCN is DCTCP’s idea moved into the NIC.', 'Marks, CNPs, rate cuts.'],
    ['DCQCN is the deployed baseline, not the frontier.', 'Newer schemes refine it.'],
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
          points([
            '**ACM SIGCOMM Test of Time award**, listed for 2025. It goes to papers 10 to 12 years old that are still useful.',
            'About **70%** of Azure traffic was RDMA in February 2023, and about **85%** by November 2025.',
            'Not a lab idea: it is the transport under cloud storage.',
          ]),
          ask('Who has seen a dropped packet hurt an application?')),
        fig('hg03', { note: 'RDMA share of Azure traffic, February 2023.' })),
      source('ACM SIGCOMM Test of Time award page; Haggai Eran’s DCQCN presentation (NVIDIA), slide 3, from the NSDI 2023 paper; Azure blog, January 2026.'));
  });

  S('hook', 'chain', 'The chain this lecture builds', 'Hook · the goals on one slide', function () {
    return h('div', null,
      UI.lead('Six takeaways. Each block lands one of them.'),
      chainList(),
      h('h2', { class: 'sub' }, 'Already covered in the prep'),
      points([
        'What RDMA is, and the TCP vs RDMA CPU and latency numbers.',
        'PAUSE/RESUME, per-port PAUSE and head-of-line blocking.',
        'The warning-level game and the deadlock ring.',
      ], 'row'));
  });

  /* ======================== BLOCK 1: LOSSY VS LOSSLESS ======================== */
  S('b1', 'b1-hops', 'Lossy vs lossless: two buffers, two hops', 'Block 1 · 5–12 min', function (ctx) {
    return h('div', null,
      UI.lead('The same overload, twice. A lossy network moves the cost of congestion to the **endpoint** (retransmit). A lossless network moves it **backwards into the network** (waiting).'),
      widget(ctx, W.twoHop()),
      ask('Why and when would you use a lossless network, and why is the internet lossy?',
        h('div', null,
          p('**Why the internet is lossy:** it is best-effort IP across many independent owners. Switches keep small buffers and drop, and TCP recovers the loss end to end. That is cheap and needs no coordination.'),
          p('**When lossless pays:** inside one owner’s fabric (storage, HPC, AI), where a drop means a retransmission burst and a latency spike.'))));
  });

  S('b1', 'b1-why', 'Why RDMA wants a lossless network', 'Block 1 · 5–12 min', function () {
    return h('div', null,
      h('h2', { class: 'sub' }, 'Why we want RDMA lossless'),
      points([
        '**Overhead:** PFC pauses cost less than a lossy network that needs reordering buffers and per-packet tracking.',
        '**Predictable latency:** AI clusters are latency-sensitive, and avoiding loss keeps tail latency predictable.',
        '**Synchronization:** distributed jobs need packets in order, and retransmission makes ordering hard.',
      ], 'row'),
      h('h2', { class: 'sub' }, 'What packet loss costs RDMA'),
      cols('wide-left',
        h('div', null,
          pts([
            'A hardware transport must be **small**. RoCE NICs use **go-back-N**: one lost packet means resending everything after it.',
            'Throughput collapses once the loss rate passes about **0.1%** (paper Fig. 21).',
            'Lossless removes **only congestion loss**. Bit flips, link failures and routing changes still drop packets, so the NIC still needs some recovery.',
          ]),
          quote('n15')),
        h('div', null,
          fig('fig21', { note: 'Normalized throughput vs packet loss rate. It falls fast above 0.1%.' }),
          fig('hg09'))),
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
          ask('Is this communication fair? All four hosts want the same thing, but H4 gets the highest throughput. Why?',
            h('div', null, p('**No, it is not fair.** PAUSE shares bandwidth **per port, not per flow**. H4 is alone on P2, so it gets a whole port’s share (up to **20 Gbps**), while H1–H3 split P3 and P4 between them.'), fig('fig03')),
            { btn: 'Reveal answer and Fig. 3' }),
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
          ask('T4’s buffer overflows, so T4 sends PAUSE. Who gets hurt?',
            'Everyone sending through the paused ports, **including flows that never touch the congested receiver**. T4 pauses L3/L4, they pause L1/L2, and T1 pauses its uplinks. VS is the **victim**.'),
          quote('q04')),
        h('div', null, fig('victim_topo', { note: 'Purple: H11–H14 to R. Red: VS to VR. Green: H31–H32 to R. The purple and green flows congest T4’s port to R.' }))));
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
      points([
        '**RoCEv2** carries IB’s transport over ordinary Ethernet and IP, so RDMA runs on the network we already have.',
        '**NIC vs RNIC:** a NIC moves packets and the CPU runs the transport. A **RNIC** (RDMA NIC) runs the IB transport itself: queue pairs, ACKs and retransmission in hardware.',
      ]));
  });

  /* ======================== BLOCK 4: STACKS AND OFFLOAD ======================== */
  S('b4', 'b4-stacks', 'Kernel TCP vs native InfiniBand vs RoCEv2', 'Block 4 · 30–38 min', function (ctx) {
    return h('div', null,
      UI.lead('RoCEv2 keeps InfiniBand’s transport in the NIC and replaces only the layers below it. So Ethernet gets RDMA’s CPU and latency savings, **and inherits IB’s need for a lossless link**.'),
      widget(ctx, W.stacks()),
      ask('Which layer does RoCEv2 keep from IB?', 'The **IB transport** (BTH header): queue pairs, sequence numbers, ACKs, READ/WRITE/SEND, all in the NIC.'));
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
  S('b5', 'b5-need', 'What DCQCN had to do', 'Block 5 · 38–53 min', function () {
    return h('div', null,
      UI.lead('Slow the guilty flows **early**, per flow, so the blunt per-port PAUSE is rarely needed.'),
      cols('',
        points([
          'Works on a **lossless, L3-routed** network.',
          '**Low CPU**: it lives in the NIC.',
          '**Fast start**: no slow start.',
          '**No new switch features.**',
        ]),
        quote('n20')),
      ask('DCQCN has no slow start. What protects the network on the very first burst?', 'PFC. A new flow starts at line rate, and the lossless fabric absorbs the burst while ECN and CNPs catch up.'));
  });

  S('b5', 'b5-loop', 'The three roles, and one CNP through the loop', 'Block 5 · 38–53 min', function (ctx) {
    return h('div', null,
      widget(ctx, W.dcqcnLoop()),
      points([
        '**K_min and K_max** are two thresholds on the switch’s egress queue. Below K_min nothing is marked.',
        'The **switch** computes the marking probability from the queue length: 0 below K_min, rising linearly to P_max at K_max, 1 above.',
        'Each **ECN-marked** packet makes the receiver send a **CNP**, and the sender cuts its rate. A longer queue means more marks, more CNPs and a bigger cut.',
      ]),
      cols('', fig('fig05'), quote('n22')));
  });

  S('b5', 'b5-rate', 'The rate equations at the sender', 'Block 5 · 38–53 min', function (ctx) {
    return h('div', null,
      widget(ctx, W.rpSim()),
      cols('',
        eq('On each CNP', ['R_T = R_C', 'R_C = R_C · (1 − α/2)', 'α = (1 − g) · α + g']),
        eq('No CNP for 55 µs', ['α = (1 − g) · α', 'Fast recovery:  R_C = (R_T + R_C) / 2', 'Additive increase:  R_T = R_T + R_AI'])),
      points(['g = 1/256,   R_AI = 40 Mbps,   F = 5 fast-recovery steps'], 'row'),
      fig('fig07'));
  }, { hidden: true });

  S('b5', 'b5-vs-dctcp', 'DCQCN vs DCTCP', 'Block 5 · 38–53 min', function () {
    return h('div', null,
      table(['', 'DCTCP (2010)', 'DCQCN (2015)'], [
        ['Controls', 'Window W', 'Rate R_C'],
        ['Cut', 'W × (1 − α/2)', 'R_C × (1 − α/2)'],
        ['Switch marking', 'Step: nothing below K, everything above', 'Slope: 0 below K_min, linear to P_max at K_max, then 1'],
        ['Runs in', 'Host OS (CPU)', 'NIC hardware'],
        ['Network', 'Lossy', 'Lossless (PFC underneath)'],
      ]),
      points([
        '**RED** (Random Early Detection) is a standard switch feature: it marks a packet with a probability that grows with the queue length, instead of one fixed cut-off.',
        '**DCTCP marks like a step function.** The paper mimics it with K_min = K_max = K and P_max = 1.',
        '**DCQCN marks like a slope (RED-like):** the fuller the queue, the higher the chance a packet is marked, so fast flows get marked more.',
      ]));
  });

  /* ============================ BLOCK 6: RESULTS ============================ */
  S('b6', 'b6-pause-load', 'Results 1 and 2: PAUSE becomes rare, load goes up 16×', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      cols('',
        fig('fig15', { note: 'Total PAUSE messages at S1 and S2 (log scale).' }),
        fig('fig17', { note: '5 pairs without DCQCN match 80 pairs with it.' })),
      points([
        '**Result 1:** PAUSE frames at the spines fall from over 6 million to about 3,000. PFC becomes a rare backstop.',
        '**Result 2:** 5 pairs without DCQCN perform like 80 pairs with it: **16× more load** on the same fabric.',
        '**Incast:** many senders send to one receiver at the same moment, for example a disk rebuild reading from many servers. It overflows one egress queue.',
        '**Incast in Fig. 17(b):** without DCQCN the disk-rebuild flows are very uneven, from about 1 to 12 Gbps. With DCQCN they all sit at about 3–4 Gbps, close to the fair share of 4 Gbps (40 Gbps over 10 senders).',
      ]));
  });

  S('b6', 'b6-tails', 'Result 3: fair tails under incast', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      fig('fig16', { note: 'Median and 10th-percentile throughput of user flows (a, b) and incast flows (c, d), as the incast degree grows from 2 to 10.' }),
      points([
        '**User flows** are the regular traffic between machines, taken from storage traces. **Incast flows** are a disk rebuild: many senders send to one receiver at once. The **incast degree** is the number of those senders.',
        '**What “10th percentile” means:** 10% of the flows get less than this value. It shows the unluckiest flows (the tail), not the average, so a higher bar means fewer starved flows.',
      ]),
      points([
        '**(a) User flows, median:** without DCQCN it falls from about 20 Gbps to about 2, because PAUSEs from the incast hit unrelated flows. With DCQCN it stays high, about 11–19.',
        '**(b) User flows, 10th percentile:** the unluckiest flows drop below 1 Gbps without DCQCN. With DCQCN they keep about 7–10 Gbps.',
        '**(c) Incast flows, median:** both fall as more senders share one link (the fair share at degree 10 is 4 Gbps). Without DCQCN the median looks better at degrees 6–10, but this is misleading: some flows grab more than their fair share and lift the median while others starve, as (d) shows.',
        '**(d) Incast flows, 10th percentile:** DCQCN is higher from degree 4 on. At degree 10: 3.43 Gbps with it vs 1.12 without (ideal 4).',
      ], 'grid2'),
      points([
        '**This is the fairness that was missing in PFC** (the H4 vs H1–H3 unfairness in Block 2).',
        'In one word, for user flows: **isolation**. The incast no longer drags down unrelated traffic.',
        'In one word, for incast flows: **fairness**. They share the link evenly and the tail comes up.',
      ]),
      ask('In Fig. 16(c) the incast median looks lower with DCQCN. Why?', 'Without DCQCN some flows grab more than their share, which lifts the median while the tail starves. With DCQCN, median and 10th percentile are nearly equal.'));
  });

  S('b6', 'b6-limits', 'Limitations', 'Block 6 · 53–62 min', function () {
    return h('div', null,
      cols('',
        points([
          '**Multi-bottleneck (parking lot):** in Fig. 20(a), flow F2 (H2→R2) crosses two bottlenecks: the T1 uplink it shares with F1, and the T4→R2 port it shares with F3. F1 and F3 cross only one.',
          '**The problem:** F2 is marked at both bottlenecks, so it cuts its rate more. With cut-off ECN, F2 gets about 7 Gbps while F1 and F3 get about 27, though the fair share is 20.',
          '**The point:** RED-like marking lifts F2 to about 14 Gbps. It **mitigates** the unfairness but **does not solve it completely** (Fig. 20b).',
          '**NIC limit:** the receiver NIC must send a CNP for each marked flow, at most every 50 µs. At 40 Gbps that is about 166 packets per 50 µs. The ConnectX-3 Pro generates a CNP only every 1–5 µs overall, enough for about **10–20 congested flows**. The newer ConnectX-4 handles over 200.',
          '**Deadlock:** the paper argues a Clos network has no cyclic buffer dependency. Paper 2 shows that routing loops can still cause deadlock.',
        ]),
        h('div', null, fig('fig20'), quote('n23'))),
      cols('', quote('n21'), quote('n16')));
  });

  /* ============================= BLOCK 7: TODAY ============================= */
  S('b7', 'b7-short', 'Where it falls short, and what replaced it', 'Block 7 · 62–68 min', function () {
    return h('div', null,
      table(['Who', 'What they did', 'Signal'], [
        ['Meta, SIGCOMM 2024', 'Tried DCQCN for AI training, then moved congestion control into the collective library', 'Application-level scheduling'],
        ['NVIDIA Spectrum-X', 'Calls DCQCN hard to tune for synchronized AI bursts; uses switch telemetry and adaptive routing', 'In-network telemetry'],
        ['HPCC, Alibaba, 2019', 'Up to 95% shorter flow completion times than DCQCN and TIMELY', 'In-band telemetry (INT)'],
        ['Ultra Ethernet 1.0, 2025', 'New transport: delay + ECN + packet trimming (NSCC) and receiver credits (RCCC)', 'Delay, ECN, credits'],
      ]),
      points([
        'AI traffic has few, huge, synchronized flows, and a one-bit ECN signal tunes poorly.',
        'DCQCN left behind a **fast blunt loop** plus a **slow precise loop**, in the NIC. It was made for RoCEv2: IP ECN bits and the CNP.',
      ]),
      ask('Is DCQCN state of the art?', '**State of the art in deployment, and the baseline every new scheme beats, but no longer the research frontier.**'),
      source('Links are on the Sources slide.'));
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
