# RDMA lecture: class screen

Facilitator screen for the 70-minute lecture on RDMA, PFC and DCQCN, built from the "DCQCN lecture plan".
Students are expected to have done the [rdma-prep](https://github.com/tomrudyk/rdma-prep) site first; every block opens with a one-minute check on the matching prep step.

Same look as rdma-prep (white paper, navy ink, one orange signal colour for PAUSE and warnings), plus a dark mode.

## Open it

Open `index.html`, or serve the folder:

```
python3 -m http.server
```

then visit http://localhost:8000. No build step, no external scripts, works offline.

## Running the class

- **Next / Back** or the arrow keys. **G** (or the Slides button) opens the full slide list.
- The top bar shows the block, its planned minutes (0-5 hook, 5-12 lossy vs lossless, 12-22 PFC, 22-30 InfiniBand, 30-38 stacks, 38-53 DCQCN, 53-62 results, 62-68 today, 68-70 wrap) and a timer that turns orange when you run past the block's planned end.
- **Ask the class** boxes: the question is always visible, the answer sits behind a button.
- **Short version** skips the optional deadlock bridge and the InfiniBand transport slide (Block 3 shrinks to 4 minutes). The plan says this fits 50 minutes; the arithmetic gives 66, and the button shows the real number.
- Click any quote or figure to enlarge it.

## What is on screen

- Quotes cropped from the two papers (`assets/quotes`), each with its section and page.
- Figures cropped from the DCQCN and deadlock papers (`assets/figures`), each labelled with its figure number.
- Slides from Haggai Eran's DCQCN deck (`assets/slides`), used where the plan asks for them (RoCEv2 header, topologies with direction arrows, the rate-increase example, the clamp).
- Interactive models: two buffers / two hops (lossy and lossless), a PFC ingress queue with headroom, InfiniBand credits per virtual lane, the three stacks, one CNP through the DCQCN loop, the reaction-point rate curve, ECN-before-PFC thresholds, and the deadlock condition r > nB/TTL. They are teaching models, not reproductions of the papers' experiments.

## Rebuilding the images

The PDFs live one folder up (`DataCenters/`), not in this repo. With PyMuPDF installed:

```
python3 tools/crop_assets.py     # figures (tools/figures.json) and course slides
python3 tools/crop_quotes.py     # quotes (tools/quotes.json)
python3 tools/gen_excerpts.py    # js/excerpts.js
```

## Tests

```
node --test "tests/**/*.test.js"
```

## Credits

- Y. Zhu et al., "Congestion Control for Large-Scale RDMA Deployments", ACM SIGCOMM 2015.
- C. Hu et al., "Deadlocks in Datacenter Networks: Why Do They Form, and How to Avoid Them", ACM HotNets 2016.
- Haggai Eran, DCQCN slides for the BGU class, December 2025.

Quotes and figures are short excerpts shown for teaching, each with its source. Please read the papers themselves.
