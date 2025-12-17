# API Testing with curl

## Authentication

### Register a new user
```bash
curl -X POST http://localhost/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test1234"
  }'
```

### Login
```bash
curl -X POST http://localhost/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test1234"
  }'
```

Save the token from the response for subsequent requests.

## Channels

### Create a channel
```bash
TOKEN="your-jwt-token-here"

curl -X POST http://localhost/api/channels \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "general"
  }'
```

### Get user's channels
```bash
curl -X GET http://localhost/api/channels \
  -H "Authorization: Bearer $TOKEN"
```

### Join a channel
```bash
CHANNEL_ID=1

curl -X POST http://localhost/api/channels/$CHANNEL_ID/join \
  -H "Authorization: Bearer $TOKEN"
```

### Leave a channel
```bash
curl -X POST http://localhost/api/channels/$CHANNEL_ID/leave \
  -H "Authorization: Bearer $TOKEN"
```

## Messages

### Get messages from a channel
```bash
curl -X GET "http://localhost/api/channels/$CHANNEL_ID/messages?limit=50" \
  -H "Authorization: Bearer $TOKEN"
```

### Get messages with cursor (pagination)
```bash
CURSOR="2024-01-01T12:00:00.000Z"

curl -X GET "http://localhost/api/channels/$CHANNEL_ID/messages?cursor=$CURSOR&limit=50" \
  -H "Authorization: Bearer $TOKEN"
```

## Health Check

### Check system health
```bash
curl http://localhost/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "services": {
    "database": "up",
    "redis": "up"
  }
}
```

## WebSocket Testing

### Using wscat (install: npm install -g wscat)

```bash
# Connect to WebSocket
TOKEN="your-jwt-token-here"
wscat -c "ws://localhost/socket.io/?EIO=4&transport=websocket" \
  -H "Authorization: Bearer $TOKEN"

# After connection, authenticate
{"type":"authenticate","token":"your-jwt-token"}

# Join a channel
{"type":"join_channel","channelId":1}

# Send a message
{"type":"send_message","channelId":1,"content":"Hello, World!"}

# Start typing
{"type":"typing_start","channelId":1}

# Stop typing
{"type":"typing_stop","channelId":1}
```

## Load Testing

### Using Apache Bench

```bash
# Test authentication endpoint
ab -n 1000 -c 10 \
  -p payload.json \
  -T "application/json" \
  http://localhost/api/auth/login

# payload.json content:
{
  "email": "test@example.com",
  "password": "Test1234"
}
```

### Using wrk

```bash
# Install wrk first
# macOS: brew install wrk
# Linux: apt-get install wrk

# Test health endpoint
wrk -t4 -c100 -d30s http://localhost/health

# Test with authorization
wrk -t4 -c100 -d30s \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost/api/channels
```

## Monitoring

### Check Docker stats
```bash
docker stats
```

### Check logs
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend

# Last 100 lines
docker-compose logs --tail=100 backend
```

### Database queries
```bash
# Connect to PostgreSQL
docker-compose exec postgres psql -U chatuser -d chatdb

# Example queries
SELECT COUNT(*) FROM users;
SELECT COUNT(*) FROM messages;
SELECT COUNT(*) FROM channels;

# Check indexes
\di
```

### Redis monitoring
```bash
# Connect to Redis
docker-compose exec redis redis-cli

# Monitor commands
MONITOR

# Get info
INFO

# Check pub/sub channels
PUBSUB CHANNELS

# Check online users
SMEMBERS online_users
```
