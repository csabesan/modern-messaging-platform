# Real-Time Chat Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue.svg)](https://www.docker.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)](https://www.typescriptlang.org/)

A real-time chat application with channels, direct messages, reactions, and file sharing. Built with React, TypeScript, Node.js, Socket.IO, PostgreSQL, and Redis.

## Screenshots

### Login Screen
![Login](docs/images/login.png)

### Chat Interface
![Chat Interface](docs/images/chat-interface.png)

### Direct Messages
![Direct Messages](docs/images/direct-messages.png)

### Reactions & Attachments
![Reactions](docs/images/reactions.png)

## Architecture Overview

```
┌─────────────────┐
│  React Client   │
│   (TypeScript)  │
└────────┬────────┘
         │ HTTPS/WSS
         ▼
┌─────────────────┐
│  Nginx Proxy    │
│ Load Balancer   │
└────────┬────────┘
         │
    ┌────┴────┐
    ▼         ▼
┌───────┐ ┌───────┐
│Node.js│ │Node.js│  (Horizontally Scalable)
│ API 1 │ │ API 2 │
└───┬───┘ └───┬───┘
    │         │
    └────┬────┘
         │
    ┌────┴─────┐
    ▼          ▼
┌──────────┐ ┌──────┐
│PostgreSQL│ │Redis │
│          │ │Pub/Sub│
└──────────┘ └──────┘
```

## Features

- Real-time messaging with WebSockets
- Channel-based and direct messaging
- Message reactions with emojis
- File attachments with image previews
- Message editing and deletion
- Typing indicators
- JWT authentication
- Minimal UI design
- Docker deployment

## Tech Stack

**Frontend:** React, TypeScript, Tailwind CSS, Socket.IO, Zustand  
**Backend:** Node.js, Express, Socket.IO, PostgreSQL, Redis  
**Infrastructure:** Docker, Nginx

## Quick Start

```bash
# Clone and start
git clone https://github.com/csabesan/modern-messaging-platform.git
cd modern-messaging-platform
docker-compose up -d

# Visit http://localhost
```

Register an account and start chatting. Stop with `docker-compose down`.

## Development

See [SETUP.md](SETUP.md) for local development setup.

## Documentation

- [API Documentation](docs/API_TESTING.md)
- [Architecture](docs/ARCHITECTURE.md)

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.
