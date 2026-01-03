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
        // Manual Update
        const manualUpdateBtn = document.getElementById('btn-manual-update');
        if (manualUpdateBtn) {
            manualUpdateBtn.addEventListener('click', () => {
                this.triggerManualUpdate();
            });
        }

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

        // Update Market Status
        this.updateMarketStatus();
    },

    startRealTimeUpdates() {
        // Real-time polling removed in favor of scheduled/manual updates
        // this.refreshInterval = setInterval(() => {
        //     this.fetchAndUpdate();
        // }, 10000);
    },

    async triggerManualUpdate() {
        const btn = document.getElementById('btn-manual-update');
        const originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Updating...';

        try {
            // Trigger backend update
            await fetch('http://localhost:8000/api/manual-update', { method: 'POST' });

            // Wait a bit for backend to process (or we could poll status, but simple delay is fine for now)
            await new Promise(r => setTimeout(r, 2000));

            // Fetch new data
            await this.fetchAndUpdate();

            alert('Data updated successfully!');
        } catch (e) {
            console.error('Manual update failed:', e);
            alert('Failed to trigger update. Check console.');
        } finally {
            btn.disabled = false;
            btn.textContent = originalText;
        }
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
        document.getElementById('signal-badge').textContent = 'LOADING...';
        document.getElementById('signal-badge').className = 'signal-badge neutral';

        // Updated Detail View with History
        const prices = DataService.cache.prices;
        this.updateDetailView(symbol, prices);
    },

    async updateDetailView(symbol, prices) {
        const stockData = prices.find(p => (p.listing_symbol || p.ticker || p.symbol) === symbol);
        if (!stockData) return;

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

        // --- FETCH SIGNAL & TECHNICAL DATA ---
        try {
            // 1. Get Signal (Recycle logic from history fetch or fetch latest specific)
            // We use history endpoint to get list, take [0]
            const historyRes = await fetch(`http://localhost:8000/api/signals/${symbol}`);
            const historyData = await historyRes.json();

            if (historyData && historyData.length > 0) {
                const latest = historyData[0];

                // Update Badge
                const badge = document.getElementById('signal-badge');
                badge.className = `signal-badge ${latest.signal_type.toLowerCase()}`;
                badge.textContent = latest.signal_type;

                // Trust Score
                document.getElementById('trust-score-bar').style.width = `${latest.confidence}%`;
                document.getElementById('trust-score-value').textContent = `${latest.confidence}%`;

                // Trade Setup
                document.getElementById('rec-entry').textContent = latest.entry_range;
                document.getElementById('rec-target').textContent = latest.target_price;
                document.getElementById('rec-stoploss').textContent = latest.stop_loss;

                const noteEl = document.getElementById('target-note');
                if (noteEl) {
                    noteEl.textContent = `~${latest.target_days || '7'} days (${latest.target_note || ''})`;
                }
            } else {
                // No signal data
                document.getElementById('signal-badge').textContent = 'NO DATA';
            }

            // Render History Table (since we have data)
            this.renderSignalHistoryTable(historyData);

            // 2. Fetch Technical Indicators
            const techRes = await fetch(`http://localhost:8000/api/technical/${symbol}`);
            if (techRes.ok) {
                const indicators = await techRes.json();

                // ADX
                const adx = indicators.adx || 0;
                document.getElementById('ind-adx').textContent = adx.toFixed(1);

                let adxSub = "Weak Trend";
                let adxColor = "var(--text-muted)";
                if (adx > 25) { adxSub = "Trending"; adxColor = "var(--text-primary)"; }
                if (adx > 40) { adxSub = "Strong Trend"; adxColor = "var(--success-color)"; }
                if (adx < 15) { adxSub = "Choppy"; adxColor = "var(--danger-color)"; }

                const subEl = document.getElementById('ind-adx-sub');
                subEl.textContent = adxSub;
                subEl.style.color = adxColor;

                document.getElementById('ind-trend').textContent = (indicators.ma20 && price > indicators.ma20) ? 'UP' : 'DOWN';
                document.getElementById('ind-rsi').textContent = indicators.rsi ? indicators.rsi.toFixed(1) : '--';
                document.getElementById('ind-macd').textContent = indicators.macd ? indicators.macd.toFixed(2) : '--';
                document.getElementById('ind-ichimoku').textContent = indicators.ichimoku_signal || '--';

                const vol = stockData.match_match_vol || 0;
                const volAvg = indicators.vol_avg || 1;
                const volPct = ((vol / volAvg) * 100).toFixed(0);
                document.getElementById('ind-volume').textContent = volPct + '%';
            }

        } catch (e) {
            console.error("Error fetching details", e);
        }
    },

    // Extracted for reuse
    renderSignalHistoryTable(data) {
        const tbody = document.getElementById('signal-history-body');
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:10px; color: var(--text-secondary);">No history yet</td></tr>';
            return;
        }

        // Show last 30
        data.slice(0, 30).forEach(record => {
            // Backend sends naive datetime which is UTC. Append Z to force browser to treat as UTC, then convert to local.
            const dateStrRaw = record.date.endsWith('Z') ? record.date : record.date + 'Z';
            const dateObj = new Date(dateStrRaw);
            const dateStr = dateObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
            const timeStr = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';

            let signalClass = 'neutral';
            if (record.signal_type === 'BULLISH') signalClass = 'success-color';
            if (record.signal_type === 'BEARISH') signalClass = 'danger-color';

            const signalStyle = `color: var(--${signalClass}); font-weight: 600;`;

            tr.innerHTML = `
                <td style="padding: 8px;">${dateStr} <span style="font-size:0.7em; opacity:0.7">${timeStr}</span></td>
                <td style="padding: 8px; text-align: center;"><span style="${signalStyle}">${record.signal_type}</span></td>
                <td style="padding: 8px; text-align: center;">${record.confidence}%</td>
                <td style="padding: 8px; text-align: right;">${record.price_at_signal ? record.price_at_signal.toLocaleString() : '--'}</td>
                <td style="padding: 8px; text-align: right; font-size: 0.9em;">${record.entry_range || '--'}</td>
                <td style="padding: 8px; text-align: right; font-size: 0.9em; color: var(--success-color);">${record.target_price || '--'}</td>
            `;
            tbody.appendChild(tr);
        });
    },

    // Old function deprecated replaced by inline render in updateDetailView
    async updateSignalHistory_deprecated(symbol) {

        const tbody = document.getElementById('signal-history-body');
        // Clear previous content first to avoid duplicates or lag
        if (tbody.rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:10px;">Loading history...</td></tr>';
        }

        try {
            const res = await fetch(`http://localhost:8000/api/signals/${symbol}`);
            const data = await res.json();

            tbody.innerHTML = '';

            if (!data || data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:10px; color: var(--text-secondary);">No history yet</td></tr>';
                return;
            }

            // Show last 30
            data.slice(0, 30).forEach(record => {
                const dateObj = new Date(record.date);
                const dateStr = dateObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
                const timeStr = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

                const tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';

                let signalClass = 'neutral';
                if (record.signal_type === 'BULLISH') signalClass = 'success-color';
                if (record.signal_type === 'BEARISH') signalClass = 'danger-color';

                const signalStyle = `color: var(--${signalClass}); font-weight: 600;`;

                tr.innerHTML = `
                    <td style="padding: 8px;">${dateStr} <span style="font-size:0.7em; opacity:0.7">${timeStr}</span></td>
                    <td style="padding: 8px; text-align: center;"><span style="${signalStyle}">${record.signal_type}</span></td>
                    <td style="padding: 8px; text-align: center;">${record.confidence}%</td>
                    <td style="padding: 8px; text-align: right;">${record.price_at_signal ? record.price_at_signal.toLocaleString() : '--'}</td>
                    <td style="padding: 8px; text-align: right; font-size: 0.9em;">${record.entry_range || '--'}</td>
                    <td style="padding: 8px; text-align: right; font-size: 0.9em; color: var(--success-color);">${record.target_price || '--'}</td>
                `;
                tbody.appendChild(tr);
            });

        } catch (e) {
            console.error(e);
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:10px; color: var(--danger-color);">Error loading history</td></tr>';
        }
    },

    updateMarketStatus() {
        const now = new Date();
        const hour = now.getHours();
        const day = now.getDay(); // 0 is Sunday, 6 is Saturday

        const statusText = document.querySelector('.market-status span:last-child');
        const statusIndicator = document.querySelector('.status-indicator');

        // Simple logic: Open Mon-Fri 9:00 - 15:00
        const isOpen = day >= 1 && day <= 5 && hour >= 9 && hour < 15;

        if (isOpen) {
            statusText.textContent = "Market Open";
            statusIndicator.className = "status-indicator live";
            statusIndicator.style.background = "var(--success-color)";
            statusIndicator.style.boxShadow = "0 0 10px var(--success-color)";
        } else {
            statusText.textContent = "Market Closed";
            statusIndicator.className = "status-indicator closed";
            statusIndicator.style.background = "var(--danger-color)";
            statusIndicator.style.boxShadow = "0 0 10px var(--danger-color)";
        }
    },

    async updateMarketOverview(prices) {
        const grid = document.getElementById('top-signals-grid');
        grid.innerHTML = '<div class="loading-scan" style="grid-column: 1/-1; text-align:center; padding:40px;">Fetching latest signals...</div>';

        try {
            const res = await fetch('http://localhost:8000/api/signals/latest');
            const signals = await res.json();

            // Sort: Highest Trust Score (Confidence) first
            signals.sort((a, b) => {
                return b.confidence - a.confidence;
            });

            // displayed top 3
            const top3 = signals.slice(0, 3);

            grid.innerHTML = '';
            if (top3.length === 0) {
                grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; padding:40px;">No signals found. Try Manual Update.</p>';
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
                        <span class="signal-badge ${sig.signal_type.toLowerCase()}" style="font-size:0.8rem; padding:4px 8px;">${sig.signal_type}</span>
                    </div>
                    <div style="margin-bottom:8px; font-size:0.9rem;">
                        <span style="color:var(--text-secondary);">Confidence:</span> 
                        <span style="font-weight:600; color:${sig.signal_type === 'BULLISH' ? 'var(--success-color)' : 'var(--danger-color)'}">${sig.confidence}%</span>
                    </div>
                    <div style="font-size:0.9rem;">
                        <span style="color:var(--text-secondary);">Target:</span> 
                        <span style="font-weight:600;">${sig.target_price}</span>
                    </div>
                `;
                grid.appendChild(card);
            });

            // Update cache for filtering sidebar
            signals.forEach(s => {
                this.signalCache[s.symbol] = s.signal_type;
            });

        } catch (e) {
            console.error(e);
            grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--danger-color)">Error loading signals. Make sure backend is running.</div>';
        }
    },

    // --- BACKTEST LOGIC ---
    equityChart: null,  // Store chart instance

    async runBacktest(symbol) {
        const btn = document.getElementById('btn-run-backtest');
        const resultsDiv = document.getElementById('backtest-results');
        const loadingDiv = document.getElementById('backtest-loading');

        // Reset UI
        btn.disabled = true;
        resultsDiv.classList.add('hidden');
        loadingDiv.classList.remove('hidden');

        try {
            const res = await fetch(`http://localhost:8000/api/backtest/${symbol}`);
            const data = await res.json();

            if (data.error) {
                alert("Backtest Failed: " + data.error);
                return;
            }

            // Render Summary Stats
            document.getElementById('bt-winrate').innerText = `${data.win_rate}%`;
            document.getElementById('bt-return').innerText = `${data.total_return_pct}%`;
            document.getElementById('bt-return').style.color = data.total_return_pct >= 0 ? 'var(--success-color)' : 'var(--danger-color)';
            document.getElementById('bt-trades').innerText = data.total_trades;
            document.getElementById('bt-avgdays').innerText = data.avg_days_held;

            // Render Equity Curve Chart
            this.renderEquityChart(data.equity_curve);

            // Render Trades Table
            this.renderTradesTable(data.trades);

            resultsDiv.classList.remove('hidden');
        } catch (e) {
            console.error(e);
            alert("Backtest connection error");
        } finally {
            loadingDiv.classList.add('hidden');
            btn.disabled = false;
        }
    },

    renderEquityChart(equityCurve) {
        const ctx = document.getElementById('equity-chart').getContext('2d');

        // Destroy previous chart if exists
        if (this.equityChart) {
            this.equityChart.destroy();
        }

        const labels = equityCurve.map(e => e.date);
        const values = equityCurve.map(e => e.cumulative_pnl);

        // Determine line color based on final value
        const lineColor = values[values.length - 1] >= 0 ? 'rgb(16, 185, 129)' : 'rgb(239, 68, 68)';

        this.equityChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Cumulative Return %',
                    data: values,
                    borderColor: lineColor,
                    backgroundColor: lineColor.replace('rgb', 'rgba').replace(')', ', 0.1)'),
                    fill: true,
                    tension: 0.3,
                    pointRadius: 3,
                    pointHoverRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `Return: ${ctx.parsed.y.toFixed(1)}%`
                        }
                    }
                },
                scales: {
                    x: {
                        display: true,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: 'rgba(255,255,255,0.5)', font: { size: 9 }, maxTicksLimit: 6 }
                    },
                    y: {
                        display: true,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: {
                            color: 'rgba(255,255,255,0.5)',
                            font: { size: 9 },
                            callback: (v) => v + '%'
                        }
                    }
                }
            }
        });
    },

    renderTradesTable(trades) {
        const tbody = document.getElementById('bt-trades-body');
        tbody.innerHTML = '';

        trades.forEach((t, i) => {
            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';

            const pnlColor = t.pnl >= 0 ? 'var(--success-color)' : 'var(--danger-color)';
            const resultBg = t.result === 'WIN' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)';

            tr.innerHTML = `
                <td style="padding: 4px;">${i + 1}</td>
                <td style="padding: 4px;">${t.signal_date}</td>
                <td style="padding: 4px; text-align: right;">${t.entry_price}</td>
                <td style="padding: 4px; text-align: right;">${t.exit_price}</td>
                <td style="padding: 4px; text-align: right; color: ${pnlColor}; font-weight: 600;">${t.pnl_pct >= 0 ? '+' : ''}${t.pnl_pct}%</td>
                <td style="padding: 4px; text-align: center;"><span style="background: ${resultBg}; padding: 2px 6px; border-radius: 4px; font-size: 0.7rem;">${t.result}</span></td>
            `;
            tbody.appendChild(tr);
        });
    }
};

document.addEventListener('DOMContentLoaded', () => {
    App.init();

    // Wire up Backtest Button
    const btBtn = document.getElementById('btn-run-backtest');
    if (btBtn) {
        btBtn.addEventListener('click', () => {
            const symbol = document.getElementById('detail-symbol').innerText;
            if (symbol && symbol !== '--') {
                App.runBacktest(symbol);
            } else {
                alert("Please select a stock first");
            }
        });
    }
});
