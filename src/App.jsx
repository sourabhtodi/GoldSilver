import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Coins, 
  DollarSign, 
  Flame, 
  RefreshCw, 
  Mail, 
  WifiOff, 
  CheckCircle2, 
  AlertCircle, 
  X,
  ExternalLink,
  MessageSquare
} from 'lucide-react';

export default function App() {
  const [priceData, setPriceData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showGST, setShowGST] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);
  const [feedbackError, setFeedbackError] = useState(null);
  
  // Feedback Form State
  const [feedbackForm, setFeedbackForm] = useState({
    name: '',
    email: '',
    message: ''
  });
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Monitor network connection status
  useEffect(() => {
    const handleOnline = () => {
      setIsOfflineMode(false);
      fetchPrices();
    };
    const handleOffline = () => {
      setIsOfflineMode(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    if (!navigator.onLine) {
      setIsOfflineMode(true);
    }

    fetchPrices();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const fetchPrices = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Fetch prices from our Vercel Serverless Function Proxy
      const response = await fetch('/api/prices');
      if (!response.ok) {
        throw new Error(`Server returned code ${response.status}`);
      }
      const data = await response.json();
      setPriceData(data);
      
      // If server returns cache source and we are offline, show offline state
      setIsOfflineMode(data.source === 'cache' && !navigator.onLine);

      // Save successful response in cache storage for offline recovery
      if ('caches' in window) {
        try {
          const cache = await caches.open('gold-silver-cache-v1');
          await cache.put('/api/prices', new Response(JSON.stringify(data), {
            headers: { 'Content-Type': 'application/json' }
          }));
        } catch (cacheErr) {
          console.warn('Failed to cache response in cache storage:', cacheErr);
        }
      }
    } catch (err) {
      console.error('Fetch error:', err);
      // Fallback to cache storage if network fetch fails
      if ('caches' in window) {
        try {
          const cache = await caches.open('gold-silver-cache-v1');
          const cachedResponse = await cache.match('/api/prices');
          if (cachedResponse) {
            const cachedData = await cachedResponse.json();
            // Enrich with fallback marker
            setPriceData({
              ...cachedData,
              fallbackTimestamp: cachedData.timestamp
            });
            setIsOfflineMode(true);
          } else {
            setError('Could not fetch rates and no cached data is available offline.');
          }
        } catch (cacheErr) {
          setError('Failed to retrieve offline cache: ' + cacheErr.message);
        }
      } else {
        setError('Network offline and Cache Storage is not supported by your browser.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleFeedbackChange = (e) => {
    setFeedbackForm({
      ...feedbackForm,
      [e.target.name]: e.target.value
    });
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    setIsSubmittingFeedback(true);
    setFeedbackSuccess(false);
    setFeedbackError(null);

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(feedbackForm)
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to submit feedback');
      }

      setFeedbackSuccess(true);
      setFeedbackForm({ name: '', email: '', message: '' });
      setTimeout(() => {
        setIsModalOpen(false);
        setFeedbackSuccess(false);
      }, 2000);
    } catch (err) {
      setFeedbackError(err.message);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  // GST Calculation Helper
  const applyGST = (value) => {
    if (!showGST) return value;
    return parseFloat((value * 1.03).toFixed(2));
  };

  // Calculate percentage change relative to opening price
  const calculateChange = (current, opening) => {
    if (!opening) return { percent: 0, isPositive: true };
    const diff = current - opening;
    const percent = (diff / opening) * 100;
    return {
      percent: parseFloat(percent.toFixed(2)),
      isPositive: diff >= 0
    };
  };

  // Date formatter
  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-950 text-slate-100 font-sans pb-[60px]">
      
      {/* Global Header */}
      <header className="sticky top-0 z-40 border-b border-slate-900 bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-gold-500 text-slate-950 p-2 rounded-xl shadow-lg shadow-gold-500/20 font-extrabold animate-pulse-gold">
              <Coins className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-gold-300 via-gold-500 to-amber-600 bg-clip-text text-transparent font-display">
                IndicRate
              </h1>
              <p className="text-[10px] text-slate-400 font-medium tracking-widest uppercase">Commodity Tracker</p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {/* Show Prices Switch */}
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-full p-1 shadow-inner">
              <span className="text-xs font-semibold px-3 text-slate-400">GST Toggle:</span>
              <button 
                onClick={() => setShowGST(!showGST)}
                className={`relative inline-flex h-6 w-28 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  showGST ? 'bg-gold-500' : 'bg-slate-700'
                }`}
              >
                <span className={`pointer-events-none absolute inset-0 flex items-center justify-center text-[9px] font-bold uppercase transition-opacity duration-200 ${
                  showGST ? 'text-slate-950' : 'text-slate-300'
                }`}>
                  {showGST ? 'Incl. 3% GST' : 'Excl. Tax'}
                </span>
                <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  showGST ? 'translate-x-[90px]' : 'translate-x-0'
                }`} />
              </button>
            </div>

            {/* Refresh Button */}
            <button
              onClick={fetchPrices}
              disabled={isLoading}
              className="p-2.5 rounded-full bg-slate-900 border border-slate-800 hover:border-gold-500 text-slate-400 hover:text-gold-400 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed group"
              title="Refresh Prices"
            >
              <RefreshCw className={`h-5 w-5 ${isLoading ? 'animate-spin text-gold-500' : 'group-hover:rotate-45 transition-transform'}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Offline Banner */}
        {isOfflineMode && (
          <div className="mb-6 bg-amber-500/10 border-2 border-amber-500/30 text-amber-300 px-5 py-4 rounded-2xl flex items-center space-x-3 shadow-xl backdrop-blur-md animate-pulse">
            <WifiOff className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-bold text-sm">⚠️ Offline Mode</p>
              <p className="text-xs text-amber-400/90 font-medium">
                Showing prices cached at {formatDate(priceData?.fallbackTimestamp || priceData?.timestamp)}. Please restore internet connection for real-time rates.
              </p>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="mb-6 bg-rose-500/10 border-2 border-rose-500/30 text-rose-300 px-5 py-4 rounded-2xl flex items-center justify-between shadow-xl backdrop-blur-md">
            <div className="flex items-center space-x-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-bold text-sm">Failed to Sync Data</p>
                <p className="text-xs text-rose-400/90 font-medium">{error}</p>
              </div>
            </div>
            <button 
              onClick={fetchPrices}
              className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-slate-100 rounded-lg text-xs font-bold transition-all duration-200"
            >
              Retry
            </button>
          </div>
        )}

        {/* Dashboard Grid Container */}
        {isLoading && !priceData ? (
          // Shimmer loading UI
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="glass-card rounded-2xl p-6 border border-slate-900">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl shimmer"></div>
                  <div className="w-20 h-5 rounded shimmer"></div>
                </div>
                <div className="w-32 h-8 rounded mb-2 shimmer"></div>
                <div className="w-24 h-4 rounded shimmer"></div>
              </div>
            ))}
          </div>
        ) : priceData ? (
          <div>
            {/* Timestamp of data update */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8 gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-100 font-display">Indian Markets Snapshot</h2>
                <p className="text-xs text-slate-400 mt-1 font-medium">
                  Reference base calculated using standard Indian market conversions.
                </p>
              </div>
              <div className="flex items-center space-x-2 text-xs font-semibold px-4 py-2 bg-slate-900 border border-slate-800 rounded-xl w-fit self-start">
                <span className={`w-2.5 h-2.5 rounded-full ${isOfflineMode ? 'bg-amber-500' : 'bg-emerald-500 animate-ping'}`} />
                <span className="text-slate-400">
                  Last Synced: <span className="text-slate-200">{formatDate(priceData.timestamp)}</span>
                </span>
              </div>
            </div>

            {/* Dashboard grid cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              
              {/* Card 1: Gold 24K */}
              <div className="glass-card rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="bg-gold-500/10 border border-gold-500/20 text-gold-400 p-3 rounded-xl shadow-inner">
                      <Coins className="h-6 w-6" />
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-2 py-1 bg-slate-900 rounded-lg border border-slate-800">
                      per 10g (Base)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-400">Gold 24K Rate</h3>
                  <div className="flex items-baseline space-x-1.5 mt-2">
                    <span className="text-3xl font-extrabold tracking-tight text-gold-400 font-display">
                      ₹{applyGST(priceData.prices.gold24k).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                
                <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-400">Today's Opening:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-slate-200">
                      ₹{applyGST(priceData.opening.gold24k).toLocaleString('en-IN')}
                    </span>
                    {(() => {
                      const change = calculateChange(priceData.prices.gold24k, priceData.opening.gold24k);
                      return (
                        <span className={`flex items-center font-bold px-2 py-0.5 rounded-full ${
                          change.isPositive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                        }`}>
                          {change.isPositive ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingDown className="h-3 w-3 mr-0.5" />}
                          {change.isPositive ? '+' : ''}{change.percent}%
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Card 2: Gold 22K */}
              <div className="glass-card rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 p-3 rounded-xl shadow-inner">
                      <Coins className="h-6 w-6" />
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-2 py-1 bg-slate-900 rounded-lg border border-slate-800">
                      per 10g (91.6% Purity)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-400">Gold 22K Rate</h3>
                  <div className="flex items-baseline space-x-1.5 mt-2">
                    <span className="text-3xl font-extrabold tracking-tight text-amber-400 font-display">
                      ₹{applyGST(priceData.prices.gold22k).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                
                <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-400">Today's Opening:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-slate-200">
                      ₹{applyGST(priceData.opening.gold22k).toLocaleString('en-IN')}
                    </span>
                    {(() => {
                      const change = calculateChange(priceData.prices.gold22k, priceData.opening.gold22k);
                      return (
                        <span className={`flex items-center font-bold px-2 py-0.5 rounded-full ${
                          change.isPositive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                        }`}>
                          {change.isPositive ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingDown className="h-3 w-3 mr-0.5" />}
                          {change.isPositive ? '+' : ''}{change.percent}%
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Card 3: Silver */}
              <div className="glass-card rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="bg-slate-500/10 border border-slate-500/20 text-slate-300 p-3 rounded-xl shadow-inner">
                      <Coins className="h-6 w-6" />
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-2 py-1 bg-slate-900 rounded-lg border border-slate-800">
                      per 1kg (Standard)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-400">Silver Rate</h3>
                  <div className="flex items-baseline space-x-1.5 mt-2">
                    <span className="text-3xl font-extrabold tracking-tight text-slate-200 font-display">
                      ₹{applyGST(priceData.prices.silver).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                
                <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-400">Today's Opening:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-slate-200">
                      ₹{applyGST(priceData.opening.silver).toLocaleString('en-IN')}
                    </span>
                    {(() => {
                      const change = calculateChange(priceData.prices.silver, priceData.opening.silver);
                      return (
                        <span className={`flex items-center font-bold px-2 py-0.5 rounded-full ${
                          change.isPositive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                        }`}>
                          {change.isPositive ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingDown className="h-3 w-3 mr-0.5" />}
                          {change.isPositive ? '+' : ''}{change.percent}%
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Card 4: USD to INR Exchange Rate */}
              <div className="glass-card rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-3 rounded-xl shadow-inner">
                      <DollarSign className="h-6 w-6" />
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-2 py-1 bg-slate-900 rounded-lg border border-slate-800">
                      Spot Rate
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-400">USD to INR</h3>
                  <div className="flex items-baseline space-x-1.5 mt-2">
                    <span className="text-3xl font-extrabold tracking-tight text-emerald-400 font-display">
                      ₹{priceData.prices.usdinr.toFixed(4)}
                    </span>
                  </div>
                </div>
                
                <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-400">Today's Opening:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-slate-200">
                      ₹{priceData.opening.usdinr.toFixed(4)}
                    </span>
                    {(() => {
                      const change = calculateChange(priceData.prices.usdinr, priceData.opening.usdinr);
                      return (
                        <span className={`flex items-center font-bold px-2 py-0.5 rounded-full ${
                          change.isPositive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                        }`}>
                          {change.isPositive ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingDown className="h-3 w-3 mr-0.5" />}
                          {change.isPositive ? '+' : ''}{change.percent}%
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Card 5: WTI Crude Oil Price */}
              <div className="glass-card rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="bg-sky-500/10 border border-sky-500/20 text-sky-400 p-3 rounded-xl shadow-inner">
                      <Flame className="h-6 w-6" />
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-2 py-1 bg-slate-900 rounded-lg border border-slate-800">
                      per Barrel (WTI)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-400">Crude Oil</h3>
                  <div className="flex flex-col mt-2">
                    <span className="text-3xl font-extrabold tracking-tight text-sky-400 font-display">
                      ${priceData.prices.crudeoil.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-400 mt-1 font-semibold">
                      ≈ ₹{priceData.prices.crudeoil_inr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                
                <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-400">Today's Opening:</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-slate-200">
                      ${priceData.opening.crudeoil.toFixed(2)}
                    </span>
                    {(() => {
                      const change = calculateChange(priceData.prices.crudeoil, priceData.opening.crudeoil);
                      return (
                        <span className={`flex items-center font-bold px-2 py-0.5 rounded-full ${
                          change.isPositive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                        }`}>
                          {change.isPositive ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingDown className="h-3 w-3 mr-0.5" />}
                          {change.isPositive ? '+' : ''}{change.percent}%
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

            </div>

            {/* Telegram Alerts Info Block */}
            <div className="mt-12 bg-slate-900/40 border border-slate-900 rounded-3xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="max-w-xl">
                <h3 className="text-lg font-bold text-slate-200 mb-2 font-display">Subscribe to Telegram Price Alerts</h3>
                <p className="text-sm text-slate-400 leading-relaxed font-medium">
                  Get instant notifications in Telegram if Gold, Silver, USD/INR, or Crude Oil prices fluctuate by more than 2% in a single day. Free, offline-resilient alerts straight to your phone.
                </p>
              </div>
              <a 
                href="https://t.me/your_telegram_bot" 
                target="_blank" 
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-2 px-6 py-3.5 bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-400 hover:to-sky-500 text-slate-950 font-extrabold rounded-2xl shadow-lg shadow-sky-500/10 hover:shadow-sky-500/25 transition-all duration-200 hover:-translate-y-0.5"
              >
                <span>Launch Alert Bot</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>

            {/* Floating Actions (Feedback Form launcher) */}
            <div className="mt-12 flex justify-center">
              <button
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center space-x-2.5 px-6 py-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-gold-500/50 rounded-2xl shadow-lg text-slate-300 hover:text-gold-400 font-bold transition-all duration-200"
              >
                <MessageSquare className="h-5 w-5" />
                <span>Submit Feedback & Requests</span>
              </button>
            </div>
          </div>
        ) : null}
      </main>

      {/* Modal Feedback Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-slate-900/90 shadow-2xl animate-slide-up">
            
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-slate-500 hover:text-slate-300 rounded-full hover:bg-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-xl font-bold font-display text-slate-200 mb-2">Send Feedback</h3>
            <p className="text-xs text-slate-400 mb-6 font-medium">Your request will be recorded and processed immediately by our service pipeline.</p>

            {feedbackSuccess ? (
              <div className="flex flex-col items-center justify-center py-8 text-emerald-400 space-y-4">
                <CheckCircle2 className="h-16 w-16 animate-bounce" />
                <p className="font-extrabold text-lg text-slate-200">Feedback Submitted!</p>
                <p className="text-sm text-slate-400 font-medium">Thank you for sharing your feedback.</p>
              </div>
            ) : (
              <form onSubmit={submitFeedback} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Name</label>
                  <input
                    type="text"
                    name="name"
                    required
                    value={feedbackForm.name}
                    onChange={handleFeedbackChange}
                    className="w-full premium-input"
                    placeholder="Enter your name"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Email Address</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={feedbackForm.email}
                    onChange={handleFeedbackChange}
                    className="w-full premium-input"
                    placeholder="name@example.com"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Message</label>
                  <textarea
                    name="message"
                    required
                    rows="4"
                    value={feedbackForm.message}
                    onChange={handleFeedbackChange}
                    className="w-full premium-input resize-none"
                    placeholder="What feature requests or feedback do you have?"
                  ></textarea>
                </div>

                {feedbackError && (
                  <div className="flex items-center space-x-2 text-rose-400 text-xs font-semibold py-1">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{feedbackError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingFeedback}
                  className="w-full py-3.5 mt-2 bg-gradient-to-r from-gold-400 to-gold-500 hover:from-gold-300 hover:to-gold-400 disabled:opacity-50 text-slate-950 font-extrabold rounded-xl transition-all duration-200 flex items-center justify-center"
                >
                  {isSubmittingFeedback ? (
                    <RefreshCw className="h-5 w-5 animate-spin mr-2" />
                  ) : (
                    <Mail className="h-5 w-5 mr-2" />
                  )}
                  <span>{isSubmittingFeedback ? 'Sending...' : 'Send Message'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Google AdSense Layout-Stable Placeholder Footer */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 bg-slate-900 border-t border-slate-800 flex items-center justify-center" style={{ minHeight: '50px', height: '50px' }}>
        <div className="w-full h-full max-w-7xl mx-auto flex items-center justify-center px-4 relative overflow-hidden">
          {/* Layout-stable label inside placeholder, zero layout shift (CLS = 0) */}
          <div className="flex items-center space-x-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            <span className="px-1.5 py-0.5 border border-slate-700 rounded text-[9px]">Ad</span>
            <span>Google AdSense Premium Placeholder Banner</span>
          </div>
          {/* Subtle gold line on top of ad */}
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-gold-500/30 to-transparent" />
        </div>
      </footer>

    </div>
  );
}
