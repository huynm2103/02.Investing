// VN30 Stocks organized by Industry Category
const VN30Stocks = [
    // Banking & Finance
    { symbol: 'ACB', name: 'Asia Commercial Bank', industry: 'Banking' },
    { symbol: 'BID', name: 'BIDV', industry: 'Banking' },
    { symbol: 'CTG', name: 'VietinBank', industry: 'Banking' },
    { symbol: 'HDB', name: 'HDBank', industry: 'Banking' },
    { symbol: 'MBB', name: 'MBBank', industry: 'Banking' },
    { symbol: 'SHB', name: 'SHB Bank', industry: 'Banking' },
    { symbol: 'SSB', name: 'SeABank', industry: 'Banking' },
    { symbol: 'STB', name: 'Sacombank', industry: 'Banking' },
    { symbol: 'TCB', name: 'Techcombank', industry: 'Banking' },
    { symbol: 'TPB', name: 'TPBank', industry: 'Banking' },
    { symbol: 'VCB', name: 'Vietcombank', industry: 'Banking' },
    { symbol: 'VIB', name: 'VIB Bank', industry: 'Banking' },
    { symbol: 'VPB', name: 'VPBank', industry: 'Banking' },

    // Insurance & Securities
    { symbol: 'BVH', name: 'Bao Viet Holdings', industry: 'Insurance' },
    { symbol: 'SSI', name: 'SSI Securities', industry: 'Securities' },

    // Real Estate
    { symbol: 'BCM', name: 'Investment and Industrial Development', industry: 'Real Estate' },
    { symbol: 'VHM', name: 'Vinhomes', industry: 'Real Estate' },
    { symbol: 'VIC', name: 'Vingroup', industry: 'Real Estate' },
    { symbol: 'VRE', name: 'Vincom Retail', industry: 'Real Estate' },

    // Technology
    { symbol: 'FPT', name: 'FPT Corporation', industry: 'Technology' },

    // Energy & Materials
    { symbol: 'GAS', name: 'PV GAS', industry: 'Energy' },
    { symbol: 'PLX', name: 'Petrolimex', industry: 'Energy' },
    { symbol: 'POW', name: 'PV Power', industry: 'Energy' },
    { symbol: 'GVR', name: 'Vietnam Rubber Group', industry: 'Materials' },
    { symbol: 'HPG', name: 'Hoa Phat Group', industry: 'Materials' },

    // Consumer & Retail
    { symbol: 'MSN', name: 'Masan Group', industry: 'Consumer' },
    { symbol: 'MWG', name: 'Mobile World Investment', industry: 'Retail' },
    { symbol: 'SAB', name: 'Sabeco', industry: 'Consumer' },
    { symbol: 'VNM', name: 'Vinamilk', industry: 'Consumer' },

    // Transportation
    { symbol: 'VJC', name: 'Vietjet Air', industry: 'Transportation' }
];

// Group by industry for sidebar
const IndustryGroups = {
    'Banking': VN30Stocks.filter(s => s.industry === 'Banking'),
    'Insurance & Securities': VN30Stocks.filter(s => s.industry === 'Insurance' || s.industry === 'Securities'),
    'Real Estate': VN30Stocks.filter(s => s.industry === 'Real Estate'),
    'Technology': VN30Stocks.filter(s => s.industry === 'Technology'),
    'Energy & Materials': VN30Stocks.filter(s => s.industry === 'Energy' || s.industry === 'Materials'),
    'Consumer & Retail': VN30Stocks.filter(s => s.industry === 'Consumer' || s.industry === 'Retail'),
    'Transportation': VN30Stocks.filter(s => s.industry === 'Transportation')
};
