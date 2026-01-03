# VN30 Stock Sentiment Dashboard

Real-time stock dashboard for VN30 stocks with AI-driven trading signals.

## Features
- 📈 Real-time prices for VN30 stocks
- 🤖 AI-powered Bullish/Bearish signals
- 📊 Technical indicators (RSI, MACD, Ichimoku, MA)
- 🎯 Smart Entry Range with ATR-based strategy
- 🔍 Industry-grouped stock list
- 📱 Responsive glassmorphism UI

## Project Structure
```
├── backend/           # FastAPI + vnstock
│   ├── Dockerfile
│   ├── main.py
│   └── requirements.txt
├── frontend/          # Nginx + Static files
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── signals.js
│   ├── indicators.js
│   ├── dataService.js
│   └── vn30stocks.js
├── docker-compose.yml
└── .dockerignore
```

## Quick Start (Docker)

```bash
# Build and run
docker-compose up --build -d

# View logs
docker-compose logs -f

# Stop
docker-compose down
```

**Access:**
- Frontend: http://localhost:8080
- API Docs: http://localhost:8000/docs

## Local Development (Without Docker)

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000

# Frontend (separate terminal)
cd frontend
python3 -m http.server 8080
```

## Tech Stack
- **Backend**: Python, FastAPI, vnstock
- **Frontend**: Vanilla JS, CSS (Glassmorphism)
- **Server**: Nginx (Docker), uvicorn
- **Data Source**: VCI (via vnstock)
