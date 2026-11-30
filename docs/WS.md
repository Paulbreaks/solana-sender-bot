# WebSocket Endpoints

All WebSocket routes require the authenticated session cookie.

| Endpoint | Behavior |
| --- | --- |
| `/ws/echo` | Sends a welcome message and echoes text or `{ "type": "echo" }`. |
| `/ws/ping` | Replies `{ "type": "pong" }`. |
| `/ws/logs` | Sends `logs:init` on connection and `logs:update` when the newest log ID changes. |

Every endpoint accepts `ping` text or `{ "type": "ping" }` and replies with
`{ "type": "pong" }`.
