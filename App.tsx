
import React, { useState, useRef } from 'react';
import { GeminiService } from './geminiService';
import { FashionItem, AppState } from './types';

const App: React.FC = () => {
  const [state, setState] = useState<AppState>({
    items: [],
    targetPersonImage: null,
    customPromptInstruction: "",
    globalStatus: {
      isAnalyzingAll: false,
      isThumbnailingAll: false,
      isTryingOnAll: false,
    }
  });

  const [showPromptRef, setShowPromptRef] = useState(false);
  const gemini = useRef(new GeminiService());

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 10) as File[];
    if (files.length === 0) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        const newItem: FashionItem = {
          id: Math.random().toString(36).substr(2, 9),
          sourceImage: base64,
          analysis: null,
          thumbnailUrl: null,
          tryOnUrl: null,
          isProcessing: false,
          error: null,
        };
        setState(prev => ({ ...prev, items: [...prev.items, newItem].slice(0, 10) }));
      };
      reader.readAsDataURL(file);
    });
  };

  const handleTargetUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setState(prev => ({ ...prev, targetPersonImage: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const analyzeSingle = async (id: string) => {
    const item = state.items.find(i => i.id === id);
    if (!item || !item.sourceImage) return;

    updateItem(id, { isProcessing: true, error: null });
    try {
      const analysis = await gemini.current.analyzeFashion(
        item.sourceImage, 
        state.customPromptInstruction
      );
      updateItem(id, { analysis, isProcessing: false });
    } catch (err) {
      updateItem(id, { error: 'Analysis failed', isProcessing: false });
    }
  };

  const thumbnailSingle = async (id: string) => {
    const item = state.items.find(i => i.id === id);
    if (!item || !item.analysis || !item.sourceImage) return;

    updateItem(id, { isProcessing: true, error: null });
    try {
      const url = await gemini.current.generateThumbnail(
        item.analysis.clothesDescription,
        item.analysis.backgroundPrompt,
        item.sourceImage
      );
      updateItem(id, { thumbnailUrl: url, isProcessing: false });
    } catch (err) {
      updateItem(id, { error: 'Thumbnail failed', isProcessing: false });
    }
  };

  const tryOnSingle = async (id: string) => {
    const item = state.items.find(i => i.id === id);
    if (!item || !item.analysis || !state.targetPersonImage) return;

    updateItem(id, { isProcessing: true, error: null });
    try {
      const url = await gemini.current.generateTryOn(item.analysis.mergedPrompt, state.targetPersonImage);
      updateItem(id, { tryOnUrl: url, isProcessing: false });
    } catch (err) {
      updateItem(id, { error: 'Try-on failed', isProcessing: false });
    }
  };

  const analyzeAll = async () => {
    setState(prev => ({ ...prev, globalStatus: { ...prev.globalStatus, isAnalyzingAll: true } }));
    for (const item of state.items) {
      if (!item.analysis) await analyzeSingle(item.id);
    }
    setState(prev => ({ ...prev, globalStatus: { ...prev.globalStatus, isAnalyzingAll: false } }));
  };

  const generateAllThumbnails = async () => {
    setState(prev => ({ ...prev, globalStatus: { ...prev.globalStatus, isThumbnailingAll: true } }));
    for (const item of state.items) {
      if (item.analysis && !item.thumbnailUrl) await thumbnailSingle(item.id);
    }
    setState(prev => ({ ...prev, globalStatus: { ...prev.globalStatus, isThumbnailingAll: false } }));
  };

  const runAllTryOns = async () => {
    if (!state.targetPersonImage) return;
    setState(prev => ({ ...prev, globalStatus: { ...prev.globalStatus, isTryingOnAll: true } }));
    for (const item of state.items) {
      if (item.analysis && !item.tryOnUrl) await tryOnSingle(item.id);
    }
    setState(prev => ({ ...prev, globalStatus: { ...prev.globalStatus, isTryingOnAll: false } }));
  };

  const updateItem = (id: string, updates: Partial<FashionItem>) => {
    setState(prev => ({
      ...prev,
      items: prev.items.map(item => item.id === id ? { ...item, ...updates } : item)
    }));
  };

  const removeItem = (id: string) => {
    setState(prev => ({
      ...prev,
      items: prev.items.filter(item => item.id !== id)
    }));
  };

  const clearImage = (id: string) => {
    updateItem(id, { sourceImage: "", analysis: null, thumbnailUrl: null, tryOnUrl: null });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="min-h-screen coffee-gradient p-4 md:p-8">
      {/* Prompt Reference Modal */}
      {showPromptRef && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-md">
          <div className="bg-white rounded-[2.5rem] p-10 max-w-2xl w-full shadow-2xl animate-in zoom-in-95 border border-stone-100">
            <h3 className="text-2xl font-bold text-stone-800 mb-2">MASTER PROMPT REFERENCE</h3>
            <p className="text-sm text-stone-500 mb-6 font-medium">Paste your ideal prompt here. The AI will strictly mimic this style and format.</p>
            <textarea 
              className="w-full h-80 p-6 rounded-3xl bg-stone-50 border border-stone-200 text-sm font-mono focus:ring-2 focus:ring-stone-400 outline-none transition-all shadow-inner"
              placeholder="Paste your example prompt format here..."
              value={state.customPromptInstruction}
              onChange={(e) => setState(prev => ({ ...prev, customPromptInstruction: e.target.value }))}
            />
            <div className="flex justify-end mt-8">
              <button onClick={() => setShowPromptRef(false)} className="px-10 py-4 bg-stone-800 text-white rounded-full font-bold hover:bg-stone-900 transition-all shadow-lg hover:shadow-xl">Save & Close Reference</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="max-w-[1400px] mx-auto mb-12 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="text-center md:text-left">
          <h1 className="text-4xl md:text-5xl font-extrabold text-stone-800 tracking-tighter uppercase">VOGUE<span className="text-stone-400">AI</span> <span className="text-xl font-medium text-stone-400 lowercase tracking-normal italic">studio</span></h1>
          <p className="text-stone-500 font-bold text-xs tracking-widest uppercase mt-1 opacity-60">High-End Prompt Engineering Suite</p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button 
            onClick={() => setShowPromptRef(true)}
            className="bg-white text-stone-800 px-6 py-3.5 rounded-full font-bold hover:bg-stone-50 transition-all border border-stone-200 shadow-sm flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
            Edit Format Reference
          </button>
          <button 
            onClick={analyzeAll}
            disabled={state.items.length === 0 || state.globalStatus.isAnalyzingAll}
            className="bg-stone-800 text-white px-8 py-3.5 rounded-full font-bold hover:bg-stone-900 disabled:bg-stone-300 transition-all shadow-lg active:scale-95"
          >
            {state.globalStatus.isAnalyzingAll ? 'Processing...' : 'Analyze All'}
          </button>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto space-y-12 pb-24">
        
        {/* Try-On Target Section */}
        <section className="glass-card rounded-[3rem] p-8 shadow-2xl border border-white/60 flex flex-col lg:flex-row items-center gap-10">
          <div className="flex-1 text-center lg:text-left">
            <h2 className="text-2xl font-bold text-stone-800">Virtual Try-On Target</h2>
            <p className="text-stone-500 text-sm font-medium mt-1">Identify your model/person for visualization</p>
          </div>
          <div className="flex items-center gap-6">
            <div className="w-32 h-32 rounded-[2rem] bg-stone-100 overflow-hidden border-2 border-dashed border-stone-300 relative group flex items-center justify-center transition-all hover:border-stone-500">
              {state.targetPersonImage ? (
                <>
                  <img src={state.targetPersonImage} className="w-full h-full object-cover" />
                  <button 
                    onClick={() => setState(prev => ({ ...prev, targetPersonImage: null }))}
                    className="absolute top-2 right-2 bg-white/95 rounded-full p-1.5 shadow-md hover:bg-red-500 hover:text-white transition-all scale-0 group-hover:scale-100"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </>
              ) : (
                <div className="text-stone-300 text-center p-2">
                  <svg className="w-8 h-8 mx-auto mb-1 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                  <span className="text-[10px] font-bold tracking-widest">UPLOAD TARGET</span>
                </div>
              )}
              {!state.targetPersonImage && <input type="file" accept="image/*" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleTargetUpload} />}
            </div>
            <button 
              onClick={runAllTryOns}
              disabled={!state.targetPersonImage || state.items.length === 0 || state.globalStatus.isTryingOnAll}
              className="px-10 py-4 bg-stone-800 text-white rounded-full font-bold hover:bg-stone-900 disabled:bg-stone-100 shadow-xl active:scale-95 transition-all"
            >
              {state.globalStatus.isTryingOnAll ? 'Fitting Queue...' : 'Run All Fit-Checks'}
            </button>
          </div>
        </section>

        {/* Workflow Items List */}
        <div className="space-y-16">
          {state.items.map((item, index) => (
            <div key={item.id} className="glass-card rounded-[3rem] overflow-hidden shadow-2xl border border-white/50 relative transition-all hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.15)]">
              <div className="p-3 bg-stone-800 text-white/40 text-[10px] font-extrabold tracking-widest px-10 flex justify-between items-center">
                <span className="flex items-center gap-2"><div className="w-1 h-1 bg-white/40 rounded-full"></div> PROJECT UNIT 00{index + 1}</span>
                <div className="flex gap-6 items-center">
                  <button onClick={() => analyzeSingle(item.id)} className="text-white hover:text-stone-300 font-black tracking-widest">RE-SCAN</button>
                  <button onClick={() => removeItem(item.id)} className="hover:text-red-400 transition-colors uppercase font-black tracking-widest">Delete</button>
                </div>
              </div>
              
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 p-10">
                
                {/* Source column */}
                <div className="lg:col-span-3 space-y-4">
                  <span className="text-[10px] font-black text-stone-400 uppercase tracking-[0.2em] block">01. Source Vision</span>
                  <div className="aspect-[3/4] rounded-[2rem] bg-stone-50 overflow-hidden border border-stone-100 shadow-inner relative group/img transition-all hover:ring-4 hover:ring-stone-100">
                    {item.sourceImage ? (
                      <>
                        <img src={item.sourceImage} className="w-full h-full object-cover" />
                        <button 
                          onClick={() => clearImage(item.id)}
                          className="absolute top-4 right-4 bg-white/95 rounded-full p-2 shadow-lg opacity-0 group-hover/img:opacity-100 transition-all hover:bg-red-500 hover:text-white"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-stone-300 p-8 text-center">
                         <svg className="w-12 h-12 mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
                         <p className="text-[10px] font-black uppercase opacity-50">Awaiting Upload</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Analysis/Prompts column */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black text-stone-400 uppercase tracking-[0.2em]">02. Prompt Engine</span>
                    {!item.analysis && !item.isProcessing && (
                      <button 
                        onClick={() => analyzeSingle(item.id)}
                        className="text-stone-800 text-[10px] font-black border-b-2 border-stone-800 hover:opacity-50 transition-all uppercase"
                      >
                        Start Analysis
                      </button>
                    )}
                  </div>
                  
                  {item.isProcessing && (
                    <div className="h-[400px] flex items-center justify-center border-2 border-stone-50 rounded-[2rem]">
                      <div className="text-center space-y-3 animate-pulse">
                        <div className="w-10 h-10 border-4 border-stone-800 border-t-transparent rounded-full animate-spin mx-auto opacity-20"></div>
                        <p className="text-[10px] font-black text-stone-300 uppercase tracking-widest">Synthesizing...</p>
                      </div>
                    </div>
                  )}

                  {!item.isProcessing && item.analysis && (
                    <div className="space-y-5">
                      <div className="space-y-2">
                         <div className="flex justify-between text-[10px] font-black text-stone-300 uppercase tracking-widest">
                            <span>Clothes-Only</span>
                            <button onClick={() => copyToClipboard(item.analysis!.clothesPrompt)} className="hover:text-stone-800">Copy</button>
                         </div>
                         <div className="bg-stone-50/50 p-4 rounded-3xl border border-stone-100 text-xs text-stone-600 max-h-32 overflow-y-auto whitespace-pre-wrap leading-relaxed shadow-sm">
                           {item.analysis.clothesPrompt}
                         </div>
                      </div>
                      
                      <div className="space-y-2">
                         <div className="flex justify-between text-[10px] font-black text-stone-300 uppercase tracking-widest">
                            <span>Environment</span>
                            <button onClick={() => copyToClipboard(item.analysis!.backgroundPrompt)} className="hover:text-stone-800">Copy</button>
                         </div>
                         <div className="bg-stone-50/50 p-4 rounded-3xl border border-stone-100 text-xs text-stone-600 max-h-32 overflow-y-auto whitespace-pre-wrap leading-relaxed shadow-sm">
                           {item.analysis.backgroundPrompt}
                         </div>
                      </div>

                      <div className="space-y-2">
                         <div className="flex justify-between text-[10px] font-black text-stone-800 uppercase tracking-widest">
                            <span>Master Merged (Recommended)</span>
                            <button onClick={() => copyToClipboard(item.analysis!.mergedPrompt)} className="font-black underline">Copy Master</button>
                         </div>
                         <div className="bg-stone-800 p-5 rounded-[2rem] text-xs text-stone-100 max-h-44 overflow-y-auto whitespace-pre-wrap leading-relaxed shadow-xl scrollbar-hide">
                           {item.analysis.mergedPrompt}
                         </div>
                      </div>
                    </div>
                  )}

                  {!item.isProcessing && !item.analysis && (
                    <div className="h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-stone-100 rounded-[2rem] bg-stone-50/20">
                       <p className="text-stone-300 text-xs font-bold uppercase tracking-widest mb-6 opacity-40">Awaiting Signal</p>
                       <button 
                        onClick={() => analyzeSingle(item.id)}
                        className="bg-white border border-stone-200 text-stone-800 px-8 py-3 rounded-full text-xs font-black shadow-sm hover:shadow-md transition-all active:scale-95"
                      >
                        RUN TEST ANALYSIS
                      </button>
                    </div>
                  )}
                </div>

                {/* Previews column */}
                <div className="lg:col-span-4 grid grid-cols-2 gap-6">
                  {/* Thumbnail Row */}
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-black text-stone-400 uppercase tracking-[0.2em]">03. Product</span>
                      {item.analysis && !item.isProcessing && (
                         <button onClick={() => thumbnailSingle(item.id)} className="text-[9px] font-black text-stone-800 underline">GENERATE</button>
                      )}
                    </div>
                    <div className="aspect-[9/16] rounded-[2rem] bg-stone-50 overflow-hidden border border-stone-100 flex items-center justify-center group/prev relative shadow-inner">
                      {item.thumbnailUrl ? (
                        <>
                          <img src={item.thumbnailUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover/prev:scale-110" />
                          <div className="absolute inset-0 bg-stone-900/60 opacity-0 group-hover/prev:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 backdrop-blur-sm">
                             <button onClick={() => {
                               const a = document.createElement('a'); a.href = item.thumbnailUrl!; a.download = `product-unit-${index}.png`; a.click();
                             }} className="bg-white text-stone-800 px-5 py-2.5 rounded-full text-[10px] font-black shadow-lg">Download</button>
                             <button onClick={() => thumbnailSingle(item.id)} className="text-[10px] text-white/70 hover:text-white font-bold transition-colors">Re-Generate</button>
                          </div>
                        </>
                      ) : (
                        <div className="text-center p-6 transition-all group-hover/prev:scale-105">
                           {item.analysis ? (
                             <button onClick={() => thumbnailSingle(item.id)} className="text-stone-400 hover:text-stone-800">
                               <svg className="w-10 h-10 mx-auto mb-2 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                               <p className="text-[10px] font-black uppercase opacity-60">Generate Vision</p>
                             </button>
                           ) : (
                             <p className="text-[9px] font-black uppercase text-stone-200">Wait for Analysis</p>
                           )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Try-On Row */}
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-black text-stone-400 uppercase tracking-[0.2em]">04. Visualization</span>
                      {item.analysis && !item.isProcessing && state.targetPersonImage && (
                         <button onClick={() => tryOnSingle(item.id)} className="text-[9px] font-black text-stone-800 underline">FITTING</button>
                      )}
                    </div>
                    <div className="aspect-[9/16] rounded-[2rem] bg-stone-50 overflow-hidden border border-stone-100 flex items-center justify-center group/prev relative shadow-inner">
                      {item.tryOnUrl ? (
                        <>
                          <img src={item.tryOnUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover/prev:scale-110" />
                          <div className="absolute inset-0 bg-stone-900/60 opacity-0 group-hover/prev:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 backdrop-blur-sm">
                             <button onClick={() => {
                               const a = document.createElement('a'); a.href = item.tryOnUrl!; a.download = `fitting-unit-${index}.png`; a.click();
                             }} className="bg-white text-stone-800 px-5 py-2.5 rounded-full text-[10px] font-black shadow-lg">Download</button>
                             <button onClick={() => tryOnSingle(item.id)} className="text-[10px] text-white/70 hover:text-white font-bold transition-colors">Re-Fitting</button>
                          </div>
                        </>
                      ) : (
                        <div className="text-center p-6 transition-all group-hover/prev:scale-105">
                           {item.analysis ? (
                             state.targetPersonImage ? (
                               <button onClick={() => tryOnSingle(item.id)} className="text-stone-400 hover:text-stone-800">
                                 <svg className="w-10 h-10 mx-auto mb-2 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
                                 <p className="text-[10px] font-black uppercase opacity-60">Apply Fitting</p>
                               </button>
                             ) : (
                               <p className="text-[9px] font-black uppercase text-stone-200">No Target Found</p>
                             )
                           ) : (
                             <p className="text-[9px] font-black uppercase text-stone-200">Wait for Analysis</p>
                           )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>
              
              {item.error && (
                <div className="bg-red-50 p-4 text-center text-[10px] text-red-600 font-black uppercase tracking-widest border-t border-red-100">
                  CRITICAL: {item.error}
                </div>
              )}
            </div>
          ))}

          {/* Luxury Add Button */}
          <label className="block glass-card rounded-[3rem] p-20 border-2 border-dashed border-stone-200 cursor-pointer hover:bg-white transition-all text-center group active:scale-[0.99] shadow-inner">
            <div className="flex flex-col items-center gap-6">
               <div className="w-20 h-20 bg-stone-800 border border-stone-700 rounded-full flex items-center justify-center shadow-2xl group-hover:scale-110 transition-all">
                  <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
               </div>
               <div>
                  <h3 className="text-xl font-bold text-stone-800 tracking-tight">Expand Collection</h3>
                  <p className="text-stone-400 text-sm font-medium opacity-60">Inject new source imagery into the engine</p>
               </div>
            </div>
            <input type="file" multiple accept="image/*" className="hidden" onChange={handleUpload} />
          </label>
        </div>
      </main>

      <footer className="max-w-7xl mx-auto mt-20 text-center text-stone-400 text-[10px] pb-12 tracking-[0.5em] uppercase font-black opacity-30">
        VogueAI Professional Engine &bull; Strictly Proprietary &bull; Build 02.25
      </footer>
    </div>
  );
};

export default App;
