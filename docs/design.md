# rdma-lecture design notes

**Intent:** a class screen for the lecturer's 70-minute DCQCN lecture, following "DCQCN lecture plan" block by block, with the papers' own quotes, plots and topologies on screen as screenshots, in the same design as rdma-prep.

**Calls made without asking (change any of them):**
- One slide at a time, Back/Next + arrow keys, plus a slide list and block-level progress bar (the facilitator needs to jump; the prep book did not).
- No gating or locked quizzes: this is for the lecturer. Plan questions become "Ask the class" boxes with the answer behind a button.
- Figures are cropped from the PDFs (3x), the course deck's slides are rendered whole; every image carries its source line.
- Interactive models are step-based so the lecturer sets the pace; none auto-run unless "Auto" is pressed (the RP curve is the exception: it animates, with a Reset).
- Short version = skip `long` slides and the bridge, Block 3 = 4 min. Computed total is 66 min, not 50.
- Optional deadlock bridge is its own block (dashed in the progress bar).

**Non-goals:** student assessment, backend, analytics, external dependencies.
**Unverified:** visual layout has not been checked in a browser (the sandbox does not allow launching one). Tests cover data integrity and the models only.
