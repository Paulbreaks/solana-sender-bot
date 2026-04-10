# WebSocket Endpoints

## /ws/echo

- При подключении: `{ "type": "welcome", "endpoint": "echo" }`
- Текст: `ping` -> `{ "type": "pong" }`
- Текст: `hello` -> `{ "type": "echo", "payload": "hello" }`
- JSON: `{ "type": "ping" }` -> `{ "type": "pong" }`
- JSON: `{ "type": "echo", "payload": "hello" }` -> `{ "type": "echo", "payload": "hello" }`

## /ws/ping

- При подключении: `{ "type": "pong" }`
- Текст: `ping` или JSON `{ "type": "ping" }` -> `{ "type": "pong" }`
