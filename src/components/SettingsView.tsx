import React from 'react';
import { Download, Headphones, Settings, Volume2, X, Zap } from 'lucide-react';
import { AudioFxState, DjSettings } from '../types/dj';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsViewProps {
  settings: DjSettings;
  fxState: AudioFxState;
  onUpdateSettings: (patch: Partial<DjSettings>) => void;
  onUpdateFx: (patch: Partial<AudioFxState>) => void;
  onClose: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  fxState,
  onUpdateSettings,
  onUpdateFx,
  onClose,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  return (
    <div
      className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-2 sm:p-3"
      onClick={onClose}
    >
      <div
        className="hardware-panel rounded-xl w-full max-w-3xl max-h-full flex flex-col overflow-hidden border border-cyan-500/35"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-700/60 bg-[#080d18]">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-sky-400" />
            <h2 className="font-display font-extrabold text-lg tracking-wide text-white uppercase">
              Audio & Controller Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#050912]">
          {/* Master & Audio */}
          <div className="space-y-3 p-3 rounded-lg bg-[#090f1d] border border-slate-700/50">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
              <Volume2 className="w-3.5 h-3.5" /> Master Output
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Master Volume</span>
                <span className="font-mono tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={settings.masterVolume}
                onChange={(e) => onUpdateSettings({ masterVolume: parseFloat(e.target.value) })}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>FX Wet Mix</span>
                <span className="font-mono tabular-nums">{Math.round(fxState.wetMix * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.9}
                step={0.01}
                value={fxState.wetMix}
                onChange={(e) => onUpdateFx({ wetMix: parseFloat(e.target.value) })}
                className="w-full accent-purple-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Filter Cutoff Sweep</span>
                <span className="font-mono tabular-nums">{Math.round(fxState.filterFreq * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={fxState.filterFreq}
                onChange={(e) => onUpdateFx({ filterFreq: parseFloat(e.target.value) })}
                className="w-full accent-rose-500 cursor-pointer"
              />
            </div>

            <div className="pt-1 border-t border-slate-800/80">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Video Box DJ Logo Name
              </label>
              <input
                type="text"
                maxLength={22}
                value={settings.djLogoName}
                onChange={(e) => onUpdateSettings({ djLogoName: e.target.value })}
                placeholder="VDS.LEGA.DJ"
                className="w-full bg-[#04070e] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-bold text-white uppercase tracking-wide focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-300 font-semibold">Controller Skin</span>
              <div className="flex rounded-md overflow-hidden border border-slate-700">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ skin: 'hardware' })}
                  className={`px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                    settings.skin === 'hardware' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Hardware
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ skin: 'djay' })}
                  className={`px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                    settings.skin === 'djay' ? 'bg-cyan-500 text-black' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  djay Neon
                </button>
              </div>
            </div>
          </div>

          {/* Mixer & Jog Behavior */}
          <div className="space-y-3 p-3 rounded-lg bg-[#090f1d] border border-slate-700/50">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
              <Headphones className="w-3.5 h-3.5" /> Hardware Feel
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Scratch Sensitivity</span>
                <span className="font-mono tabular-nums">{settings.scratchSensitivity.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={settings.scratchSensitivity}
                onChange={(e) => onUpdateSettings({ scratchSensitivity: parseFloat(e.target.value) })}
                className="w-full accent-rose-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Scratch Feel</span>
              <div className="flex rounded-md overflow-hidden border border-slate-700">
                {(['tight', 'balanced', 'loose'] as const).map((feel) => (
                  <button
                    key={feel}
                    type="button"
                    onClick={() => onUpdateSettings({ scratchFeel: feel })}
                    className={`px-2 py-1 text-[10px] font-bold capitalize cursor-pointer ${
                      settings.scratchFeel === feel ? 'bg-amber-500 text-black' : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {feel}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Jingles & Sampler Volume</span>
                <span className="font-mono tabular-nums">{Math.round(settings.jingleVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1.2}
                step={0.05}
                value={settings.jingleVolume}
                onChange={(e) => onUpdateSettings({ jingleVolume: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Crossfader Curve</span>
              <div className="flex rounded-md overflow-hidden border border-slate-700">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ crossfaderCurve: 'smooth' })}
                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    settings.crossfaderCurve === 'smooth' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Smooth
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ crossfaderCurve: 'sharp' })}
                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    settings.crossfaderCurve === 'sharp' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Scratch
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Waveform Style</span>
              <div className="flex rounded-md overflow-hidden border border-slate-700">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ waveformStyle: 'mirror' })}
                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    settings.waveformStyle === 'mirror' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Mirror
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ waveformStyle: 'bars' })}
                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    settings.waveformStyle === 'bars' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Bars
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
              <span>Auto Beat-Sync on Load</span>
              <input
                type="checkbox"
                checked={settings.autoSyncOnLoad}
                onChange={(e) => onUpdateSettings({ autoSyncOnLoad: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>
          </div>

          {/* Android 11+ / 4GB RAM Lightweight Performance */}
          <div className="sm:col-span-2 p-3 rounded-lg bg-[#090f1d] border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 uppercase tracking-wide">
                <Zap className="w-3.5 h-3.5" /> Lite Mode (Android 11+ / 4GB RAM)
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Lowers canvas resolution, trims heavy glows/blurs, and reduces GPU usage so mixing stays smooth on 4GB RAM phones.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex rounded-md overflow-hidden border border-slate-700">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ audioLatencyMode: 'interactive' })}
                  className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                    settings.audioLatencyMode === 'interactive' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Low Latency
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ audioLatencyMode: 'balanced' })}
                  className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                    settings.audioLatencyMode === 'balanced' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  Balanced
                </button>
              </div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.liteMode}
                  onChange={(e) => onUpdateSettings({ liteMode: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500"
                />
                {settings.liteMode ? 'ON' : 'OFF'}
              </label>
            </div>
          </div>

          {/* Install Offline Fullscreen App */}
          <div className="sm:col-span-2 p-3 rounded-lg bg-[#090f1d] border border-slate-700/50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white uppercase tracking-wide">
                Android Landscape Fullscreen Mode
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isInstalled
                  ? 'Running in installed full-screen offline mode.'
                  : 'Install VDS.LEGA.DJ MOBILE PRO to your Android home screen for full-screen landscape offline playback.'}
              </p>
            </div>
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="btn-deck-a px-3 py-1.5 rounded-md text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Install App
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
