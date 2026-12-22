// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The regex child's watchdog (spec §10.4 time budget; lead's note D-275). A worker thread inside the child process:
// it keeps running while the child's main thread is busy inside one long regex, and kills the child as soon as the
// parent that started it is gone (the child has been re-parented). Without it, a parent that dies from a signal
// (SIGINT, SIGTERM, SIGHUP; no `exit` hook runs) would leave a child spinning on a quadratic pattern. It reads only
// process ids; it receives no data.

const parent = Number(process.env.RP_CORE_REGEX_PARENT ?? process.ppid);

const POLL_MS = 100;

setInterval(() => {
  if (process.ppid !== parent) process.kill(process.pid, 'SIGKILL');
}, POLL_MS);
