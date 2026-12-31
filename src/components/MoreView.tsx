import React, { useState } from 'react';
import { Code2, Disc3, Download, Music, Play, Square, Trash2, Upload, X } from 'lucide-react';
import { CustomSample, JingleId, RecordingItem } from '../types/dj';

interface MoreViewProps {
  initialSection?: 'recordings' | 'samples' | 'android';
  recordings: RecordingItem[];
  customSamples: CustomSample[];
  jingleVolume: number;
  onDeleteRecording: (id: string) => void;
  onUploadCustomSample: (id: JingleId, file: File) => void;
  onRenameCustomSample: (id: JingleId, label: string) => void;
  onDeleteCustomSample: (id: JingleId) => void;
  onPreviewJingle: (id: JingleId) => void;
  onStopJingle: (id: JingleId) => void;
  onChangeJingleVolume: (vol: number) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ANDROID_MANIFEST_TEMPLATE = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Android 13+ (API 33+) granular media permissions -->
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <!-- Android 11-12 (API 30-32) scoped storage access -->
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:largeHeap="false"
        android:label="VDS.LEGA.DJ MOBILE PRO"
        android:theme="@style/Theme.AppCompat.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="sensorLandscape"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;

const BUILD_GRADLE_TEMPLATE = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.vdslega.djmobilepro"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.vdslega.djmobilepro"
        minSdk = 30 // Android 11+
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.media3:media3-exoplayer:1.4.1")
}`;

const MAIN_ACTIVITY_TEMPLATE = `package com.vdslega.djmobilepro

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.exoplayer.ExoPlayer

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private var deckAPlayer: ExoPlayer? = null
    private var deckBPlayer: ExoPlayer? = null
    private lateinit var audioManager: AudioManager
    private var focusRequest: AudioFocusRequest? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
        requestDjAudioFocus()
        enableImmersiveLandscape()

        deckAPlayer = ExoPlayer.Builder(this).build()
        deckBPlayer = ExoPlayer.Builder(this).build()

        webView = WebView(this).apply {
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = true
            settings.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
            settings.databaseEnabled = true
            webChromeClient = WebChromeClient()
            loadUrl("file:///android_asset/www/index.html")
        }
        setContentView(webView)
    }

    private fun enableImmersiveLandscape() {
        window.setDecorFitsSystemWindows(false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let { controller ->
                controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        }
    }

    private fun requestDjAudioFocus() {
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attrs)
            .setOnAudioFocusChangeListener { }
            .build()
        focusRequest = req
        audioManager.requestAudioFocus(req)
    }

    override fun onPause() {
        super.onPause()
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        enableImmersiveLandscape()
        webView.onResume()
    }

    override fun onDestroy() {
        focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
        deckAPlayer?.release()
        deckBPlayer?.release()
        webView.destroy()
        super.onDestroy()
    }
}`;

export const MoreView: React.FC<MoreViewProps> = ({
  initialSection = 'recordings',
  recordings,
  customSamples,
  jingleVolume,
  onDeleteRecording,
  onUploadCustomSample,
  onRenameCustomSample,
  onDeleteCustomSample,
  onPreviewJingle,
  onStopJingle,
  onChangeJingleVolume,
  onClose,
}) => {
  const [section, setSection] = useState<'recordings' | 'samples' | 'android'>(initialSection);

  return (
    <div
      className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-2 sm:p-3"
      onClick={onClose}
    >
      <div
        className="hardware-panel rounded-xl w-full max-w-4xl h-full max-h-full flex flex-col overflow-hidden border border-cyan-500/35"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-700/60 bg-[#080d18]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSection('recordings')}
              className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                section === 'recordings' ? 'btn-deck-b text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Recordings ({recordings.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('samples')}
              className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                section === 'samples' ? 'btn-deck-a text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Phone Jingles
            </button>
            <button
              type="button"
              onClick={() => setSection('android')}
              className={`px-3 py-1 rounded text-xs font-bold cursor-pointer flex items-center gap-1 ${
                section === 'android' ? 'bg-amber-500 text-black' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" /> Android Studio Files
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-[#050912]">
          {section === 'recordings' && (
            <div className="space-y-2.5">
              {recordings.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <Disc3 className="w-9 h-9 text-rose-400/60 mx-auto" />
                  <p className="text-sm font-semibold text-slate-200">No recorded mixes yet</p>
                  <p className="text-xs text-slate-400">
                    Press REC on the top bar or bottom Record panel to capture your live DJ mix directly to audio storage.
                  </p>
                </div>
              ) : (
                recordings.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#090f1d] border border-slate-700/60"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{rec.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {formatDuration(rec.duration)} · {formatSize(rec.size)}
                      </div>
                    </div>
                    <audio controls src={rec.url} className="h-8 max-w-[260px]" />
                    <div className="flex items-center gap-2">
                      <a
                        href={rec.url}
                        download={`${rec.name}.webm`}
                        className="btn-deck-a px-2.5 py-1.5 rounded text-xs font-bold text-white flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Save
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteRecording(rec.id)}
                        className="p-1.5 rounded bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                        aria-label="Delete recording"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'samples' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#090f1d] border border-amber-400/30">
                <div>
                  <div className="text-xs font-bold text-amber-300 uppercase tracking-wide">
                    My Phone Jingles (Saved Offline)
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Import MP3, WAV, M4A or OGG jingles from your phone. They stay saved on this device and trigger straight from the SAMPLER panel.
                  </p>
                </div>
                <div className="flex items-center gap-2 min-w-[180px]">
                  <span className="text-[11px] text-slate-300 whitespace-nowrap">Jingle Vol</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1.2}
                    step={0.05}
                    value={jingleVolume}
                    onChange={(e) => onChangeJingleVolume(parseFloat(e.target.value))}
                    className="flex-1 accent-amber-400 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[11px] text-amber-300 w-9 text-right">
                    {Math.round(jingleVolume * 100)}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customSamples.map((s, idx) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-lg bg-[#090f1d] border border-slate-700/60 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-md bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                        <Music className="w-4 h-4 text-amber-400" />
                      </div>
                      <input
                        type="text"
                        value={s.label}
                        onChange={(e) => onRenameCustomSample(s.id, e.target.value)}
                        maxLength={22}
                        aria-label={`Rename Jingle ${idx + 1}`}
                        className="flex-1 min-w-0 bg-[#04070e] border border-slate-700 rounded px-2 py-1 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {s.loaded
                          ? `${s.duration ? `${s.duration.toFixed(1)}s` : 'Ready'}${s.size ? ` · ${formatSize(s.size)}` : ''}`
                          : 'Empty slot — pick audio'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {s.loaded && (
                          <>
                            <button
                              type="button"
                              onClick={() => onPreviewJingle(s.id)}
                              className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              title="Play jingle"
                            >
                              <Play className="w-3 h-3 fill-black" /> Play
                            </button>
                            <button
                              type="button"
                              onClick={() => onStopJingle(s.id)}
                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                              title="Stop jingle"
                            >
                              <Square className="w-3 h-3 fill-current" />
                            </button>
                          </>
                        )}

                        <label className="btn-deck-a px-2.5 py-1 rounded text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" /> {s.loaded ? 'Change' : 'Load'}
                          <input
                            type="file"
                            accept="audio/*,.mp3,.wav,.ogg,.m4a"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onUploadCustomSample(s.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        {s.loaded && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomSample(s.id)}
                            className="p-1 rounded bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                            title="Delete jingle"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'android' && (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-400/40 text-xs text-amber-100 leading-relaxed">
                This live environment runs the real interactive web & offline PWA studio. Binary APK compilation requires Android Studio / Gradle locally. Download the lightweight <strong>Android 11+ (minSdk 30) / 4GB RAM</strong> Kotlin + Jetpack Media3 starter files below.
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadTextFile('AndroidManifest.xml', ANDROID_MANIFEST_TEMPLATE)}
                  className="btn-deck-a px-3 py-2 rounded-md text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> AndroidManifest.xml
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile('MainActivity.kt', MAIN_ACTIVITY_TEMPLATE)}
                  className="btn-deck-b px-3 py-2 rounded-md text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> MainActivity.kt (Media3)
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile('build.gradle.kts', BUILD_GRADLE_TEMPLATE)}
                  className="px-3 py-2 rounded-md text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/60 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> build.gradle.kts (Android 11+)
                </button>
              </div>

              <div className="p-3 rounded-lg bg-[#090f1d] border border-slate-700/60">
                <div className="text-xs font-bold text-white mb-1">Android 11+ Lightweight Packaging Steps</div>
                <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>Run <code className="font-mono text-sky-300">npm run build</code> and copy the <code className="font-mono text-sky-300">dist/</code> contents into <code className="font-mono text-sky-300">app/src/main/assets/www/</code>.</li>
                  <li>Use the downloaded <code className="font-mono text-emerald-300">build.gradle.kts</code> (configured for <strong>minSdk 30 / Android 11</strong>, R8 minify & shrink enabled for light RAM/APK size).</li>
                  <li>Drop in <code className="font-mono text-sky-300">AndroidManifest.xml</code> and <code className="font-mono text-sky-300">MainActivity.kt</code> for immersive landscape, audio focus, and low-RAM lifecycle handling.</li>
                  <li>Build the signed APK via <strong>Build → Build Bundle(s) / APK(s) → Build APK(s)</strong>.</li>
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
