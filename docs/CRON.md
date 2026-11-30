# Worker Scheduling

The `worker` service owns scheduling; no system cron is required.

- It reads `status` and `time_sec` from `settings` every three seconds.
- A setting change recreates the interval without restarting the process.
- An in-process guard prevents overlapping ticks in one process.
- A MySQL named lock (`usdtx_worker_tick`) prevents multiple replicas from
  executing the same tick concurrently.

The worker executes one transfer attempt per tick. Keep a single worker replica
unless the shared database lock remains available and monitored.
