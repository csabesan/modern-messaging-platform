# System Architecture

## Overview

This document describes the system architecture of the Chat Platform, a production-ready real-time messaging application designed for horizontal scalability and high performance.

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Internet / Users                         │
└───────────────────────────┬─────────────────────────────────────┘
                            │
                    HTTPS / WebSocket
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Nginx Load Balancer                          │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ - SSL Termination                                         │  │
│  │ - Rate Limiting                                           │  │
│  │ - Load Balancing (Least Connections)                     │  │
│  │ - WebSocket Sticky Sessions (IP Hash)                    │  │
│  │ - Static Asset Serving                                   │  │
│  └──────────────────────────────────────────────────────────┘  │
└───────────────────────┬───────────────┬─────────────────────────┘
                        │               │
              ┌─────────┴───┐   ┌───────┴─────┐
              │             │   │             │
              ▼             ▼   ▼             ▼
    ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
    │   Backend   │ │   Backend   │ │   Backend   │
    │  Instance 1 │ │  Instance 2 │ │  Instance N │
    └──────┬──────┘ └──────┬──────┘ └──────┬──────┘
           │               │               │
           └───────────────┼───────────────┘
                           │
                ┌──────────┴──────────┐
                │                     │
                ▼                     ▼
        ┌───────────────┐     ┌─────────────┐
        │  PostgreSQL   │     │    Redis    │
        │   Database    │     │  Cluster    │
        │               │     │             │
        │ - Users       │     │ - Pub/Sub   │
        │ - Channels    │     │ - Cache     │
        │ - Messages    │     │ - Sessions  │
        │ - Members     │     │ - Presence  │
        └───────────────┘     └─────────────┘
```

## Component Details

### 1. Frontend (React SPA)

**Technology**: React + TypeScript + Tailwind CSS

**Responsibilities**:
- User interface rendering
- WebSocket connection management
- State management (Zustand)
- Client-side routing
- JWT token storage (in-memory only)

**Key Features**:
- Real-time message updates via WebSocket
- Optimistic UI updates
- Automatic reconnection handling
- Token refresh mechanism

**Communication**:
- REST API for CRUD operations
- WebSocket for real-time events
- All requests include JWT in Authorization header

### 2. Nginx Reverse Proxy

**Purpose**: Load balancing, SSL termination, and traffic management

**Configuration**:
```nginx
# REST API Load Balancing
upstream backend_servers {
    least_conn;  # Distribute by least connections
    server backend:4000;
    server backend-2:4000;
}

# WebSocket Load Balancing
upstream websocket_servers {
    ip_hash;  # Sticky sessions for WebSocket
    server backend:4000;
    server backend-2:4000;
}
```

**Features**:
- Rate limiting (100 req/min per IP for API, 20 req/min for auth)
- Connection limiting (20 concurrent per IP)
- Request buffering
- Gzip compression
- Security headers

### 3. Backend API Servers

**Technology**: Node.js + Express + TypeScript

**Architecture Pattern**: Stateless microservice

**Layers**:
```
┌─────────────────────────────────┐
│      Controllers (HTTP)          │  ← Request/Response handling
├─────────────────────────────────┤
│     Middleware (Auth, etc.)      │  ← JWT verification, validation
├─────────────────────────────────┤
│    Services (Business Logic)     │  ← Core logic
├─────────────────────────────────┤
│  Data Access Layer (Database)    │  ← Database queries
└─────────────────────────────────┘
```

**Key Services**:

1. **Auth Service**
   - User registration
   - Login with JWT generation
   - Password hashing with bcrypt (12 rounds)
   - Token verification

2. **Channel Service**
   - Channel creation
   - Member management (join/leave)
   - Permission checking

3. **Message Service**
   - Message creation
   - Pagination (cursor-based)
   - Message retrieval with caching

4. **WebSocket Service**
   - Socket.IO server
   - Event handling
   - Room management
   - Redis Pub/Sub integration

### 4. PostgreSQL Database

**Version**: PostgreSQL 16

**Schema Design**:

```sql
users (1) ──── (N) channel_members (N) ──── (1) channels
                                                    │
                                                    │
                                              (1)   │
                                                    │
                                              messages (N)
```

**Optimization Strategies**:

1. **Indexes**:
   ```sql
   -- Users
   CREATE INDEX idx_users_email ON users(email);
   
   -- Messages (composite index for pagination)
   CREATE INDEX idx_messages_channel_created 
   ON messages(channel_id, created_at DESC);
   
   -- Channel Members
   CREATE INDEX idx_channel_members_user ON channel_members(user_id);
   CREATE INDEX idx_channel_members_channel ON channel_members(channel_id);
   ```

2. **Connection Pooling**:
   - Max 20 connections per instance
   - Idle timeout: 30 seconds
   - Connection timeout: 2 seconds

3. **Query Optimization**:
   - Prepared statements (SQL injection protection)
   - LIMIT clauses on all queries
   - Cursor-based pagination (avoid OFFSET)

### 5. Redis

**Version**: Redis 7

**Usage Patterns**:

1. **Pub/Sub for Message Distribution**:
   ```
   Backend-1 ──► Redis Pub/Sub ──► Backend-1
   Backend-2 ──►   (Channel:     ──► Backend-2
   Backend-3 ──►   messages)     ──► Backend-3
   ```

2. **Caching Strategy**:
   ```
   Cache Key Pattern:
   - channel:{id}:recent_messages → Recent 50 messages (TTL: 1h)
   - online_users → Set of user IDs
   - channel:{id}:typing → Set of typing user IDs (TTL: 5s)
   ```

3. **Rate Limiting**:
   - Token bucket algorithm using sorted sets
   - Key: `ratelimit:{user|ip}:{identifier}`
   - Sliding window: 1 minute

**Data Structures**:
- **Strings**: Cached JSON data
- **Sets**: Online users, typing users
- **Sorted Sets**: Rate limiting counters
- **Pub/Sub**: Message broadcasting

## Data Flow

### 1. User Registration Flow

```
1. User submits form
   │
   ▼
2. Frontend validates input
   │
   ▼
3. POST /auth/register
   │
   ▼
4. Backend validates (email, password strength)
   │
   ▼
5. Hash password (bcrypt, 12 rounds)
   │
   ▼
6. Insert into PostgreSQL
   │
   ▼
7. Generate JWT token
   │
   ▼
8. Return user + token
   │
   ▼
9. Frontend stores token in memory
   │
   ▼
10. Connect WebSocket with token
```

### 2. Message Sending Flow

```
1. User types message and clicks Send
   │
   ▼
2. Frontend emits 'send_message' via WebSocket
   │
   ▼
3. Backend receives event
   │
   ├─► Validate JWT
   ├─► Validate user is channel member
   ├─► Sanitize input
   │
   ▼
4. Insert message into PostgreSQL
   │
   ▼
5. Publish to Redis Pub/Sub channel
   │
   ├─► Backend-1 receives
   ├─► Backend-2 receives
   └─► Backend-N receives
   │
   ▼
6. Each backend broadcasts to its Socket.IO clients
   │
   ▼
7. All connected users in channel receive message
   │
   ▼
8. Invalidate Redis cache for channel
```

### 3. Message Retrieval Flow

```
1. User opens channel
   │
   ▼
2. GET /channels/:id/messages
   │
   ▼
3. Check Redis cache
   │
   ├─► Cache HIT: Return cached messages
   │
   └─► Cache MISS:
       │
       ▼
       Query PostgreSQL with index
       │
       ▼
       Cache result in Redis (TTL: 1h)
       │
       ▼
       Return messages
```

## Scalability Strategies

### Horizontal Scaling

**Stateless Design**:
- No session data stored on backend instances
- JWT tokens eliminate server-side session storage
- Redis handles all shared state

**Load Balancing**:
- Nginx distributes HTTP requests across backends
- IP hash for WebSocket sticky sessions
- Health checks ensure only healthy instances receive traffic

**Message Distribution**:
- Redis Pub/Sub broadcasts messages to all instances
- Each instance only handles its connected clients
- Supports unlimited backend replicas

### Vertical Scaling

**Database**:
- Increase PostgreSQL connection pool size
- Add read replicas for query distribution
- Use pgBouncer for connection pooling

**Redis**:
- Redis Cluster for distributed cache
- Separate Redis instances for cache vs pub/sub
- Redis Sentinel for high availability

### Performance Optimizations

**Database**:
- Indexed queries: < 50ms response time
- Connection pooling: Reuse connections
- Cursor pagination: O(1) instead of O(n)

**Caching**:
- Cache recent messages per channel
- 80% cache hit rate reduces database load
- TTL prevents stale data

**WebSocket**:
- Binary protocol (Socket.IO)
- Message compression
- Heartbeat pings prevent idle disconnections

## Security Architecture

### Authentication & Authorization

**JWT Flow**:
```
1. User logs in
   ↓
2. Backend verifies credentials
   ↓
3. Generate JWT with payload:
   {
     userId: number,
     email: string,
     role: 'user' | 'admin',
     iat: timestamp,
     exp: timestamp
   }
   ↓
4. Frontend stores in memory (NOT localStorage)
   ↓
5. Every request includes: Authorization: Bearer <token>
   ↓
6. Backend verifies signature and expiration
```

**Security Measures**:

1. **Password Security**:
   - bcrypt with 12 salt rounds
   - Minimum 8 characters
   - Must include uppercase, lowercase, and number

2. **Token Security**:
   - Stored in memory only (XSS protection)
   - Short expiration (7 days default)
   - HTTPS-only transmission

3. **Rate Limiting**:
   - 100 requests/minute for API
   - 20 requests/minute for auth endpoints
   - IP-based and user-based limits

4. **Input Validation**:
   - express-validator on all inputs
   - SQL injection prevention (parameterized queries)
   - XSS prevention (content sanitization)

5. **Network Security**:
   - CORS with whitelist
   - Helmet.js security headers
   - HTTPS enforcement (production)

## Monitoring & Observability

### Health Checks

```javascript
GET /health
Response:
{
  "status": "healthy",
  "services": {
    "database": "up",
    "redis": "up"
  }
}
```

### Logging Strategy

**Log Levels**:
- ERROR: Application errors, exceptions
- WARN: Deprecations, unusual behavior
- INFO: Important events (login, registration)
- DEBUG: Detailed flow (development only)

**Log Format** (JSON):
```json
{
  "timestamp": "2024-01-01T00:00:00.000Z",
  "level": "info",
  "message": "User logged in",
  "userId": 123,
  "ip": "192.168.1.1"
}
```

## Disaster Recovery

### Backup Strategy

**Database**:
- Automated daily backups
- Point-in-time recovery enabled
- Backup retention: 30 days

**Redis**:
- AOF (Append-Only File) persistence
- RDB snapshots every 6 hours
- Backup to S3 or equivalent

### High Availability

**Database**:
- Primary-replica setup
- Automatic failover with Patroni
- Read replicas for query distribution

**Redis**:
- Redis Sentinel for monitoring
- Automatic failover
- 3-node minimum for quorum

**Backend**:
- Multiple instances behind load balancer
- Health checks with automatic removal
- Rolling deployments for zero downtime

## Future Enhancements

1. **Voice/Video Calls**: WebRTC integration
2. **File Uploads**: S3 + CDN for media
3. **Message Search**: Elasticsearch integration
4. **Push Notifications**: Service workers
5. **Message Reactions**: Real-time emoji reactions
6. **Thread Replies**: Nested message structure
7. **Analytics**: User activity tracking
8. **Metrics**: Prometheus + Grafana

---

This architecture is designed to handle:
- 1,000+ concurrent users
- Sub-100ms message latency
- 99.9% uptime
- Horizontal scalability
- Data consistency
- Security best practices
