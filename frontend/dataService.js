const DataService = {
    // API_BASE: For Docker, nginx proxies /api/ to backend:8000
    // For local dev, use 'http://localhost:8000/api'
    // When served via nginx in Docker, just use '/api'
    API_BASE: window.location.hostname === 'localhost' && window.location.port === '8080'
        ? '/api'  // Docker (nginx proxy)
        : 'http://localhost:8000/api', // Local dev

    // Cache to prevent over-fetching
    cache: {
        prices: [],
        history: {},
        lastFetch: 0
    },

    async fetchRealTimePrices() {
        try {
            const response = await fetch(`${this.API_BASE}/stocks`);
            if (!response.ok) throw new Error('Network response was not ok');
            const data = await response.json();
            this.cache.prices = data;
            this.cache.lastFetch = Date.now();
            return data;
        } catch (error) {
            console.error('Error fetching prices:', error);
            // Fallback for demo/error state
            return this.getMockPrices();
        }
    },

    async fetchHistory(symbol) {
        if (this.cache.history[symbol]) {
            // Simple cache invalidation could be added here
            return this.cache.history[symbol];
        }

        try {
            const response = await fetch(`${this.API_BASE}/history/${symbol}`);
            if (!response.ok) throw new Error('Network response was not ok');
            const data = await response.json();
            this.cache.history[symbol] = data;
            return data;
        } catch (error) {
            console.error(`Error fetching history for ${symbol}:`, error);
            return [];
        }
    },

    getMockPrices() {
        // Return some dummy data if backend fails
        return VN30Stocks.map(stock => ({
            ticker: stock.symbol,
            price: Math.floor(Math.random() * 50000) + 10000,
            change_percent: (Math.random() * 4 - 2).toFixed(2)
        }));
    }
};
