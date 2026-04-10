export async function cleanup(): Promise<void> {
  // Demo job: replace with real cleanup logic (DB, cache, files, etc.)
  const startedAt = Date.now();

  // Simulate work
  await new Promise((resolve) => setTimeout(resolve, 50));

  const durationMs = Date.now() - startedAt;
  console.log(`[job:cleanup] done in ${durationMs}ms`);
}
