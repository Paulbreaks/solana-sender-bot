# Cron

## Общее

- Cron worker запускается отдельным контейнером (`worker`).
- Расписание читается из `apps/api/src/worker/crontab.txt`.
- Есть локер: следующий тик пропускается, если предыдущий еще выполняется.

## Как добавлять задачи

1. Создаем файл задачи в `apps/api/src/worker/jobs/`.
2. Экспортируем функцию и добавляем ее в `apps/api/src/worker/jobs/index.ts`.
3. В `apps/api/src/worker/index.ts` вызываем эту функцию внутри `onTick`.

### Пример

Файл `apps/api/src/worker/jobs/cleanup.ts`:

```ts
export async function cleanup(): Promise<void> {
  // тут логика очистки
}
```

Файл `apps/api/src/worker/index.ts`:

```ts
import { cleanup } from "./jobs/index.js";

// внутри onTick
await cleanup();
```

## Как менять расписание

1. cron-выражения писать тут `apps/api/src/worker/crontab.txt`.
2. В dev-режиме `worker` с `tsx watch` перечитает код автоматически, контейнер перезапускать не нужно.
