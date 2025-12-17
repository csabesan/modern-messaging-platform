# Setup Guide

Complete guide to set up and run the Chat Platform locally or in production.

## Table of Contents
- [Prerequisites](#prerequisites)
- [Local Development Setup](#local-development-setup)
- [Docker Setup (Recommended)](#docker-setup-recommended)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Software
- **Docker Desktop** (Easiest option)
  - [Download for Mac](https://www.docker.com/products/docker-desktop)
  - [Download for Windows](https://www.docker.com/products/docker-desktop)
  - [Download for Linux](https://docs.docker.com/desktop/install/linux-install/)

### Alternative (Without Docker)
- **Node.js** >= 20.x ([Download](https://nodejs.org/))
- **PostgreSQL** >= 15.x ([Download](https://www.postgresql.org/download/))
- **Redis** >= 7.x ([Download](https://redis.io/download))
- **npm** >= 10.x (comes with Node.js)

## Docker Setup (Recommended)

This is the easiest way to get started. Everything runs in containers.

### 1. Clone the Repository

```bash
git clone https://github.com/yourusername/chat-platform.git
cd chat-platform
```

### 2. Start All Services

```bash
# Start everything
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### 3. Access the Application

- **Frontend**: http://localhost
- **Backend API**: http://localhost/api
- **Health Check**: http://localhost/health

### 4. Create Your First Account

1. Go to http://localhost/register
2. Register with any email (e.g., `test@example.com`)
3. Password requirements: uppercase, lowercase, and number
4. Login and start chatting!

## Local Development Setup

For development without Docker (faster hot-reload).

### 1. Start Infrastructure Services

```bash
# Start only Postgres and Redis
docker-compose up -d postgres redis
```

### 2. Backend Setup

```bash
cd server

# Install dependencies
npm install

# Create .env file
cat > .env << EOF
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://chatuser:chatpassword@localhost:5432/chatdb
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-secret-key-change-in-production
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5173
EOF

# Run migrations (first time only)
npm run migrate

# Start development server
npm run dev
```

Backend will be running at http://localhost:4000

### 3. Frontend Setup

```bash
# Open a new terminal
cd client

# Install dependencies
npm install

# Start development server
npm run dev
```

Frontend will be running at http://localhost:5173

### 4. Development Workflow

- Frontend hot-reloads automatically on file changes
- Backend auto-restarts with nodemon
- Both support TypeScript with type checking

## Environment Variables

### Backend (.env in server/)

```bash
# Server Configuration
NODE_ENV=production                    # development | production | test
PORT=4000                              # API server port

# Database
DATABASE_URL=postgresql://user:pass@host:5432/dbname

# Redis
REDIS_URL=redis://localhost:6379

# Authentication
JWT_SECRET=your-super-secret-key       # CHANGE THIS IN PRODUCTION
JWT_EXPIRES_IN=7d                      # Token expiration time

# CORS
CORS_ORIGIN=http://localhost           # Allowed frontend origin

# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000            # Rate limit window (1 minute)
RATE_LIMIT_MAX_REQUESTS=100           # Max requests per window
```

### Frontend

The frontend uses environment variables from Vite. Create `.env` in `client/`:

```bash
VITE_API_URL=http://localhost:4000
VITE_WS_URL=ws://localhost:4000
```

## Database Setup

### Automatic (with Docker)

The database schema is automatically created when the backend starts.

### Manual Setup

If you need to manually run migrations:

```bash
cd server

# Run migrations
npm run migrate

# Or use psql directly
psql -U chatuser -d chatdb -f src/db/schema.sql
```

### Reset Database

```bash
# With Docker - removes all data
docker-compose down -v
docker-compose up -d

# Manual - drops and recreates
dropdb chatdb && createdb chatdb
npm run migrate
```

## Troubleshooting

### Port Already in Use

If port 80 is already in use:

```bash
# Edit docker-compose.yml
# Change nginx ports from "80:80" to "8080:80"

# Then access at http://localhost:8080
```

### Database Connection Failed

```bash
# Check if PostgreSQL is running
docker-compose ps

# View logs
docker-compose logs postgres

# Restart services
docker-compose restart postgres backend
```

### WebSocket Connection Failed

Check CORS settings in backend `.env`:
```bash
CORS_ORIGIN=http://localhost  # Must match your frontend URL
```

### Docker Build Fails

```bash
# Clean everything and rebuild
docker-compose down -v
docker system prune -a
docker-compose up --build
```

### Frontend Build Errors

```bash
cd client
rm -rf node_modules package-lock.json
npm install
npm run build
```

### Can't Login After Registration

1. Check backend logs: `docker-compose logs backend`
2. Verify database is running: `docker-compose ps postgres`
3. Check JWT_SECRET is set in backend environment
4. Clear browser cookies and try again

### Messages Not Appearing in Real-Time

1. Check WebSocket connection in browser DevTools → Network → WS
2. Verify Redis is running: `docker-compose ps redis`
3. Check backend logs for WebSocket errors
4. Ensure CORS_ORIGIN matches your frontend URL

## Development Tips

### Hot Reload Not Working

- **Frontend**: Check Vite is running on port 5173
- **Backend**: Verify nodemon is watching files with `--watch` flag

### Database Changes

After modifying schema:
```bash
# Export current schema
docker exec -it chat-postgres pg_dump -U chatuser -s chatdb > schema.sql

# Apply to other environments
psql -U chatuser -d chatdb -f schema.sql
```

### Viewing Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend
docker-compose logs -f frontend

# Last 100 lines
docker-compose logs --tail=100 backend
```

### Performance Testing

```bash
# Check resource usage
docker stats

# Monitor database connections
docker exec -it chat-postgres psql -U chatuser -d chatdb -c "SELECT count(*) FROM pg_stat_activity;"
```

## Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for production setup including:
- Environment security
- SSL/TLS configuration
- Database backups
- Monitoring and logging
- Scaling strategies

## Need Help?

- Check [README.md](../README.md) for feature overview
- See [API_TESTING.md](./API_TESTING.md) for API documentation
- Open an issue on GitHub
- Review Docker logs for error messages
