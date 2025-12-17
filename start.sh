#!/bin/bash

# Chat Platform - Quick Start Script
# This script helps you get the application running quickly

set -e

echo "🚀 Chat Platform - Quick Start"
echo "================================"
echo ""

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    echo "   Visit: https://docs.docker.com/get-docker/"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    echo "   Visit: https://docs.docker.com/compose/install/"
    exit 1
fi

echo "✅ Docker is installed"
echo "✅ Docker Compose is installed"
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "📝 Creating .env file from .env.example..."
    cp .env.example .env
    echo "✅ .env file created"
    echo ""
    echo "⚠️  IMPORTANT: Please update the JWT_SECRET in .env file for production!"
    echo ""
else
    echo "✅ .env file already exists"
    echo ""
fi

# Ask user which mode to run
echo "Select mode to run:"
echo "1) Development (with hot-reload)"
echo "2) Production (Docker containers)"
echo ""
read -p "Enter choice [1-2]: " choice

case $choice in
    1)
        echo ""
        echo "🔧 Starting in Development mode..."
        echo ""
        
        # Start databases
        echo "📦 Starting PostgreSQL and Redis..."
        docker-compose up -d postgres redis
        
        echo "⏳ Waiting for databases to be ready..."
        sleep 10
        
        echo ""
        echo "✅ Databases are ready!"
        echo ""
        echo "To start the backend:"
        echo "  cd server && npm install && npm run dev"
        echo ""
        echo "To start the frontend:"
        echo "  cd client && npm install && npm run dev"
        echo ""
        echo "Backend will run on: http://localhost:4000"
        echo "Frontend will run on: http://localhost:3000"
        ;;
    2)
        echo ""
        echo "🐳 Starting in Production mode..."
        echo ""
        
        # Build and start all services
        echo "📦 Building Docker images..."
        docker-compose build
        
        echo ""
        echo "🚀 Starting all services..."
        docker-compose up -d
        
        echo ""
        echo "⏳ Waiting for services to be healthy..."
        sleep 15
        
        # Check if services are running
        echo ""
        echo "📊 Service Status:"
        docker-compose ps
        
        echo ""
        echo "✅ Application is running!"
        echo ""
        echo "🌐 Access the application:"
        echo "   Frontend: http://localhost"
        echo "   Backend API: http://localhost/api"
        echo "   Health Check: http://localhost/health"
        echo ""
        echo "📋 Useful commands:"
        echo "   View logs: docker-compose logs -f"
        echo "   Stop all: docker-compose down"
        echo "   Restart: docker-compose restart"
        echo ""
        ;;
    *)
        echo "Invalid choice. Exiting."
        exit 1
        ;;
esac

echo "================================"
echo "🎉 Setup complete!"
echo ""
echo "📚 Documentation:"
echo "   README.md - Getting started guide"
echo "   docs/ARCHITECTURE.md - System architecture"
echo "   docs/DEPLOYMENT.md - Deployment guide"
echo ""
echo "❓ Need help? Check the documentation or open an issue on GitHub"
echo ""
