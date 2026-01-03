// Main App Configuration
const App = {
    selectedSymbol: null,
    refreshInterval: null,
    isScanning: false,
    signalCache: {}, // {symbol: 'BULLISH' | 'BEARISH' | 'NEUTRAL'}
    currentFilter: 'all',

    init() {
        this.renderStockList();
        this.startRealTimeUpdates();
        this.setupEventListeners();

        // Initial fetch
        this.fetchAndUpdate();
    },

    setupEventListeners() {
        // Market Overview Navigation
        document.getElementById('btn-market-overview').addEventListener('click', () => {
            this.selectedSymbol = null;
            document.getElementById('stock-detail-view').classList.add('hidden');
            document.getElementById('market-overview').classList.remove('hidden');

            // Clear active state of stock list
            document.querySelectorAll('.stock-item').forEach(el => el.classList.remove('active'));

            // Refresh overview
            this.updateMarketOverview(DataService.cache.prices);
        });

        // Search
        const searchInput = document.getElementById('stock-search');
        searchInput.addEventListener('input', (e) => {
            this.filterStockList(e.target.value);
        });

        // Filter Buttons
        const filterBtns = document.querySelectorAll('.filter-btn[data-filter]');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                // Remove active class from all filter buttons (not nav buttons)
                filterBtns.forEach(b => b.classList.remove('active'));
                // Add to clicked
                e.target.classList.add('active');

                // Apply filter
                const filterType = e.target.dataset.filter;
                this.currentFilter = filterType;
                this.applySignalFilter(filterType);
            });
        });
    },

    applySignalFilter(filterType) {
        const stockItems = document.querySelectorAll('.stock-item');

        // Check if we have any cached signals
        const hasCachedSignals = Object.keys(this.signalCache).length > 0;

        if (!hasCachedSignals && filterType !== 'all') {
            // No signals cached yet - show alert and trigger scan
            alert('Please wait for the Market Overview scan to complete first, or click "Market Overview" to start scanning.');
            // Reset filter to all
            document.querySelector('.filter-btn[data-filter="all"]').click();
            return;
        }

        stockItems.forEach(item => {
            const symbol = item.dataset.symbol;
            const signalType = this.signalCache[symbol];

            if (filterType === 'all') {
                item.style.display = 'flex';
            } else if (filterType === 'bullish') {
                // Show if BULLISH or no data yet (to be safe)
                item.style.display = (signalType === 'BULLISH') ? 'flex' : 'none';
            } else if (filterType === 'bearish') {
                item.style.display = (signalType === 'BEARISH') ? 'flex' : 'none';
            }
        });

        // Also hide/show industry headers if all their stocks are hidden
        const industryHeaders = document.querySelectorAll('.industry-header');
        industryHeaders.forEach(header => {
            let nextEl = header.nextElementSibling;
            let hasVisibleStocks = false;

            while (nextEl && !nextEl.classList.contains('industry-header')) {
                if (nextEl.classList.contains('stock-item') && nextEl.style.display !== 'none') {
                    hasVisibleStocks = true;
                    break;
                }
                nextEl = nextEl.nextElementSibling;
            }

            header.style.display = hasVisibleStocks ? 'block' : 'none';
        });
    },

    async fetchAndUpdate() {
        // 1. Fetch Prices
        const prices = await DataService.fetchRealTimePrices();
        this.updateStockListPrices(prices);

        // 2. Update Details if symbol selected
        if (this.selectedSymbol) {
            // For auto-refresh, we might not want to re-fetch history every 10s as it doesn't change fast
            // But for simplicity let's rely on cache or just update price part.
            // Here we just pass price list, updateDetailView handles history fetch/cache.

            // To avoid flashing/lag, we don't await history here on every tick if already loaded
            this.updateDetailView(this.selectedSymbol, prices);
        } else {
            this.updateMarketOverview(prices);
        }

        // Update Timestamp
        document.getElementById('last-update-time').textContent = new Date().toLocaleTimeString();
    },

    startRealTimeUpdates() {
        // Poll every 10 seconds
        this.refreshInterval = setInterval(() => {
            this.fetchAndUpdate();
        }, 10000);
    },

    renderStockList() {
        const listEl = document.getElementById('stock-list');
        listEl.innerHTML = '';

        // Render by industry groups
        Object.keys(IndustryGroups).forEach(industry => {
            // Industry Header
            const header = document.createElement('li');
            header.className = 'industry-header';
            header.style.cssText = 'font-size: 0.75rem; color: var(--accent-color); text-transform: uppercase; padding: 12px 10px 4px; font-weight: 600; border-top: 1px solid var(--glass-border); margin-top: 8px;';
            header.textContent = industry;
            listEl.appendChild(header);

            // Stocks in this industry
            IndustryGroups[industry].forEach(stock => {
                const li = document.createElement('li');
                li.className = 'stock-item';
                li.dataset.symbol = stock.symbol;
                li.onclick = () => this.selectStock(stock.symbol);

                li.innerHTML = `
                    <div class="symbol">${stock.symbol}</div>
                    <div class="price-info">
                        <div id="price-${stock.symbol}">--</div>
                        <div id="change-${stock.symbol}" class="ref">--%</div>
                    </div>
                `;
                listEl.appendChild(li);
            });
        });
    },

    filterStockList(query) {
        const items = document.querySelectorAll('.stock-item');
        const q = query.toUpperCase();

        items.forEach(item => {
            const initial = item.querySelector('.symbol').textContent;
            if (initial.includes(q)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    },

    updateStockListPrices(prices) {
        prices.forEach(data => {
            // Data format mapping
            const symbol = data.listing_symbol || data.ticker || data.symbol;
            if (!symbol) return;

            const price = data.match_match_price || data.price || data.lastPrice || data.close;
            const refPrice = data.match_reference_price || data.listing_ref_price;

            let change = 0;
            if (price && refPrice) {
                change = ((price - refPrice) / refPrice) * 100;
            } else {
                change = data.change_percent || 0;
            }

            const priceEl = document.getElementById(`price-${symbol}`);
            const changeEl = document.getElementById(`change-${symbol}`);

            if (priceEl && changeEl) {
                priceEl.textContent = price ? price.toLocaleString() : '--';

                let changeStr = change ? change.toFixed(2) + '%' : '0.00%';
                if (change > 0) {
                    changeEl.className = 'price-info up';
                    changeStr = '+' + changeStr;
                } else if (change < 0) {
                    changeEl.className = 'price-info down';
                } else {
                    changeEl.className = 'price-info ref';
                }
                changeEl.textContent = changeStr;
            }
        });
    },

    async selectStock(symbol) {
        this.selectedSymbol = symbol;

        // UI Updates
        document.querySelectorAll('.stock-item').forEach(el => el.classList.remove('active'));
        const activeItem = document.querySelector(`.stock-item[data-symbol="${symbol}"]`);
        if (activeItem) activeItem.classList.add('active');

        // Show Detail View
        document.getElementById('stock-detail-view').classList.remove('hidden');
        document.getElementById('market-overview').classList.add('hidden');

        // Set basic info
        document.getElementById('detail-symbol').textContent = symbol;
        const stockInfo = VN30Stocks.find(s => s.symbol === symbol);
        document.getElementById('detail-name').textContent = stockInfo ? stockInfo.name : symbol;

        // Clean old signals while loading
        document.getElementById('signal-badge').textContent = 'ANALYZING...';
        document.getElementById('signal-badge').className = 'signal-badge neutral';

        // Fetch History for Indicators
        const history = await DataService.fetchHistory(symbol);

        // Updated Detail View with History
        const prices = DataService.cache.prices;
        this.updateDetailView(symbol, prices, history);
    },

    async updateDetailView(symbol, prices, history) {
        const stockData = prices.find(p => (p.listing_symbol || p.ticker || p.symbol) === symbol);
        if (!stockData) return;

        // If history not passed (auto-refresh loop), try from cache
        if (!history) {
            history = DataService.cache.history[symbol];
        }

        const price = stockData.match_match_price || stockData.price;
        const refPrice = stockData.match_reference_price || stockData.listing_ref_price;
        let change = 0;
        if (price && refPrice) {
            change = ((price - refPrice) / refPrice) * 100;
        }

        document.getElementById('detail-price').textContent = price ? price.toLocaleString() : '--';
        const changeEl = document.getElementById('detail-change');
        const changeStr = change.toFixed(2);

        if (change > 0) {
            changeEl.textContent = `+${changeStr}%`;
            changeEl.style.color = 'var(--success-color)';
            changeEl.style.background = 'rgba(16, 185, 129, 0.1)';
        } else if (change < 0) {
            changeEl.textContent = `${changeStr}%`;
            changeEl.style.color = 'var(--danger-color)';
            changeEl.style.background = 'rgba(239, 68, 68, 0.1)';
        } else {
            changeEl.textContent = `${changeStr}%`;
            changeEl.style.color = 'var(--neutral-color)';
            changeEl.style.background = 'rgba(255, 255, 255, 0.05)';
        }

        // Calculate Signals
        const indicators = {};

        if (history && history.length > 50) {
            indicators.rsi = Indicators.calculateRSI(history);
            indicators.macd = Indicators.calculateMACD(history);
            indicators.ma20 = Indicators.calculateMA(history, 20);
            indicators.ma50 = Indicators.calculateMA(history, 50);
            indicators.ichimoku = Indicators.getIchimoku(history);
            indicators.volAvg = Indicators.calculateVol(history, 20);

            // Log for debugging
            // console.log('Ind:', indicators);
        }

        const normalizedData = {
            price: price,
            high: stockData.match_highest,
            low: stockData.match_lowest,
            volume: stockData.match_match_vol
        };

        const signal = SignalGenerator.generate(normalizedData, indicators);

        // Update Signal Card
        const badge = document.getElementById('signal-badge');
        badge.className = `signal-badge ${signal.type.toLowerCase()}`;
        badge.textContent = signal.type;

        document.getElementById('trust-score-bar').style.width = `${signal.confidence}%`;
        document.getElementById('trust-score-value').textContent = `${signal.confidence}%`;

        document.getElementById('rec-entry').textContent = signal.entry; // Alrdy formatted
        document.getElementById('rec-target').textContent = signal.target;
        document.getElementById('rec-stoploss').textContent = signal.stopLoss;

        // New Fields
        const noteEl = document.getElementById('target-note');
        if (noteEl && signal.targetDays) {
            noteEl.textContent = `~${signal.targetDays} days (${signal.targetNote})`;
        }

        // Update Indicators UI
        document.getElementById('ind-trend').textContent = (indicators.ma20 && price > indicators.ma20) ? 'UP' : 'DOWN';
        document.getElementById('ind-rsi').textContent = indicators.rsi ? indicators.rsi.toFixed(1) : '--';
        document.getElementById('ind-macd').textContent = indicators.macd ? indicators.macd.macd.toFixed(2) : '--';
        document.getElementById('ind-ichimoku').textContent = indicators.ichimoku ? indicators.ichimoku.signal : '--';

        const vol = stockData.match_match_vol || 0;
        const volAvg = indicators.volAvg || 1;
        const volPct = ((vol / volAvg) * 100).toFixed(0);
        document.getElementById('ind-volume').textContent = volPct + '%';
    },

    async updateMarketOverview(prices) {
        const grid = document.getElementById('top-signals-grid');

        // Check if already scanning (prevent duplicate calls)
        if (this.isScanning) return;
        this.isScanning = true;

        grid.innerHTML = '<div class="loading-scan" style="grid-column: 1/-1; text-align:center; padding:40px;">Scanning VN30 for Top 5 Trust Scores... (10-20s)</div>';

        const signals = [];

        // Process in smaller batches with delay to avoid Rate Limits (VCI)
        const batchSize = 3;

        // Randomize stocks to scan different ones if we hit limits
        const shuffled = [...VN30Stocks].sort(() => 0.5 - Math.random());

        // Only scan first 12 to save resources instantly, or scan all slowly
        const scanList = shuffled;

        for (let i = 0; i < scanList.length; i += batchSize) {
            const batch = scanList.slice(i, i + batchSize);

            // Add delay between batches (2000ms)
            if (i > 0) await new Promise(r => setTimeout(r, 2000));

            await Promise.all(batch.map(async (stock) => {
                try {
                    const priceData = prices.find(p => (p.listing_symbol || p.ticker || p.symbol) === stock.symbol);
                    if (!priceData) return;

                    // Fetch history
                    const history = await DataService.fetchHistory(stock.symbol);

                    const indicators = {};
                    if (history && history.length > 50) {
                        indicators.rsi = Indicators.calculateRSI(history);
                        indicators.macd = Indicators.calculateMACD(history);
                        indicators.ma20 = Indicators.calculateMA(history, 20);
                        indicators.ma50 = Indicators.calculateMA(history, 50);
                        indicators.ichimoku = Indicators.getIchimoku(history);
                        indicators.volAvg = Indicators.calculateVol(history, 20);
                        indicators.atr = Indicators.calculateATR(history, 14); // NEW: ATR Calculation
                    } else {
                        return; // Not enough data
                    }

                    const normalizedData = {
                        price: priceData.match_match_price || priceData.price,
                        high: priceData.match_highest,
                        low: priceData.match_lowest,
                        volume: priceData.match_match_vol
                    };

                    const result = SignalGenerator.generate(normalizedData, indicators);
                    signals.push({ symbol: stock.symbol, ...result });

                    // Cache signal type for filtering
                    this.signalCache[stock.symbol] = result.type;

                } catch (e) {
                    console.error('Error scanning', stock.symbol, e);
                }
            }));
        }

        // Sort: Highest Trust Score (Confidence) first
        signals.sort((a, b) => {
            return b.confidence - a.confidence;
        });

        // displayed top 3
        const top3 = signals.slice(0, 3);

        grid.innerHTML = '';
        if (top3.length === 0) {
            grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; padding:40px;">No strong signals found. Refresh or wait for scan to complete.</p>';
            this.isScanning = false;
            return;
        }

        top3.forEach(sig => {
            const card = document.createElement('div');
            card.className = 'signal-summary-card';
            card.style.background = 'var(--bg-card)';
            card.style.border = '1px solid var(--glass-border)';
            card.style.padding = '16px';
            card.style.borderRadius = 'var(--radius-md)';
            card.style.cursor = 'pointer';
            card.onclick = () => this.selectStock(sig.symbol);

            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; margin-bottom:12px;">
                    <span style="font-weight:700; font-size:1.1rem;">${sig.symbol}</span>
                    <span class="signal-badge ${sig.type.toLowerCase()}" style="font-size:0.8rem; padding:4px 8px;">${sig.type}</span>
                </div>
                <div style="margin-bottom:8px; font-size:0.9rem;">
                    <span style="color:var(--text-secondary);">Confidence:</span> 
                    <span style="font-weight:600; color:${sig.type === 'BULLISH' ? 'var(--success-color)' : 'var(--danger-color)'}">${sig.confidence}%</span>
                </div>
                <div style="font-size:0.9rem;">
                    <span style="color:var(--text-secondary);">Target:</span> 
                    <span style="font-weight:600;">${parseInt(sig.target).toLocaleString()}</span>
                </div>
            `;
            grid.appendChild(card);
        });

        this.isScanning = false; // Reset flag
    }
};

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
