import React, { useMemo, useState } from 'react';
import { FolderPlus, Music, Plus, Search, Trash2, Upload, Video, X } from 'lucide-react';
import { DeckId, MediaTrack, Playlist } from '../types/dj';

interface LibraryViewProps {
  mode: 'music' | 'videos' | 'playlist';
  tracks: MediaTrack[];
  playlists: Playlist[];
  activeDeckATrackId: string | null;
  activeDeckBTrackId: string | null;
  onImportFiles: (files: FileList | null, expectedKind: 'audio' | 'video') => void;
  onLoadToDeck: (deckId: DeckId, track: MediaTrack) => void;
  onDeleteTrack: (trackId: string) => void;
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  mode,
  tracks,
  playlists,
  activeDeckATrackId,
  activeDeckBTrackId,
  onImportFiles,
  onLoadToDeck,
  onDeleteTrack,
  onCreatePlaylist,
  onDeletePlaylist,
  onToggleTrackInPlaylist,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    playlists[0]?.id ?? null
  );
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [assigningTrackId, setAssigningTrackId] = useState<string | null>(null);

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null;

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (mode === 'music' && t.kind !== 'audio') return false;
      if (mode === 'videos' && t.kind !== 'video') return false;
      if (mode === 'playlist') {
        if (!selectedPlaylist) return false;
        if (!selectedPlaylist.trackIds.includes(t.id)) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        String(Math.round(t.bpm)).includes(q)
      );
    });
  }, [tracks, mode, search, selectedPlaylist]);

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewPlaylistName('');
  };

  const title =
    mode === 'music' ? 'Music Library' : mode === 'videos' ? 'Video Library' : 'Playlists';

  return (
    <div
      className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-2 sm:p-3"
      onClick={onClose}
    >
      <div
        className="hardware-panel rounded-xl w-full max-w-5xl h-full max-h-full flex flex-col overflow-hidden border border-cyan-500/35"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-700/60 bg-[#080d18]">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'music' && <Music className="w-4 h-4 text-sky-400 shrink-0" />}
            {mode === 'videos' && <Video className="w-4 h-4 text-rose-400 shrink-0" />}
            {mode === 'playlist' && <FolderPlus className="w-4 h-4 text-amber-400 shrink-0" />}
            <h2 className="font-display font-extrabold text-lg tracking-wide text-white uppercase whitespace-nowrap">
              {title}
            </h2>
            <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
              {filteredTracks.length} items
            </span>
          </div>

          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, artist, or BPM..."
                className="w-full bg-[#04070e] border border-slate-700 rounded-md pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            {mode !== 'playlist' && (
              <label className="btn-deck-a px-3 py-1.5 rounded-md text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                {mode === 'music' ? 'Import Audio' : 'Import Video'}
                <input
                  type="file"
                  multiple
                  accept={mode === 'music' ? 'audio/*,.mp3,.wav,.ogg,.m4a,.flac' : 'video/*,.mp4,.webm,.mov'}
                  className="hidden"
                  onChange={(e) => {
                    onImportFiles(e.target.files, mode === 'music' ? 'audio' : 'video');
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            aria-label="Close library"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Playlists Sidebar */}
          {mode === 'playlist' && (
            <aside className="w-56 shrink-0 border-r border-slate-700/60 bg-[#060a14] flex flex-col p-3 gap-3">
              <form onSubmit={handleCreatePlaylist} className="flex gap-1.5">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="New playlist..."
                  className="flex-1 min-w-0 bg-[#04070e] border border-slate-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs cursor-pointer"
                  aria-label="Create playlist"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="flex-1 overflow-y-auto space-y-1">
                {playlists.length === 0 ? (
                  <p className="text-xs text-slate-500 p-2">Create a playlist to organize your set.</p>
                ) : (
                  playlists.map((pl) => {
                    const active = pl.id === selectedPlaylist?.id;
                    return (
                      <div
                        key={pl.id}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-md cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-600/25 border border-sky-400/50 text-white'
                            : 'hover:bg-slate-800/70 text-slate-300 border border-transparent'
                        }`}
                        onClick={() => setSelectedPlaylistId(pl.id)}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{pl.name}</div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            {pl.trackIds.length} tracks
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePlaylist(pl.id);
                            if (selectedPlaylistId === pl.id) {
                              setSelectedPlaylistId(playlists.find((x) => x.id !== pl.id)?.id ?? null);
                            }
                          }}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          aria-label={`Delete playlist ${pl.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* Track List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70 bg-[#050912]">
            {filteredTracks.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center gap-3">
                {mode === 'videos' ? (
                  <Video className="w-10 h-10 text-rose-400/60" />
                ) : (
                  <Music className="w-10 h-10 text-sky-400/60" />
                )}
                <p className="text-sm font-semibold text-slate-200">
                  {mode === 'videos'
                    ? 'No video files imported yet'
                    : mode === 'playlist'
                      ? 'This playlist has no tracks yet'
                      : 'No matching tracks found'}
                </p>
                <p className="text-xs text-slate-400 max-w-sm">
                  {mode === 'videos'
                    ? 'Import MP4, WebM, or MOV videos from your device storage to mix live inside the central HD preview.'
                    : mode === 'playlist'
                      ? 'Open Music or Videos and click "+PL" on any track to add it to this playlist.'
                      : 'Import MP3, WAV, OGG, or M4A audio files directly from your device for offline DJ mixing.'}
                </p>
              </div>
            ) : (
              filteredTracks.map((track) => {
                const onA = activeDeckATrackId === track.id;
                const onB = activeDeckBTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-900/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 border ${
                          track.kind === 'video'
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                            : 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        }`}
                      >
                        {track.kind === 'video' ? (
                          <Video className="w-4 h-4" />
                        ) : (
                          <Music className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-white truncate">
                          {track.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate flex items-center gap-2">
                          <span>{track.artist}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-sky-300">
                            {track.bpm.toFixed(1)} BPM
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDuration(track.duration)}
                          </span>
                          {track.source === 'builtin' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-300">Built-in Offline</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {mode !== 'playlist' && playlists.length > 0 && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setAssigningTrackId(assigningTrackId === track.id ? null : track.id)
                            }
                            className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-[10px] font-bold text-slate-200 cursor-pointer"
                          >
                            +PL
                          </button>
                          {assigningTrackId === track.id && (
                            <div className="absolute right-0 top-full mt-1 z-20 w-44 hardware-panel rounded-md p-1.5 border border-slate-600 shadow-2xl">
                              {playlists.map((pl) => {
                                const inside = pl.trackIds.includes(track.id);
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => {
                                      onToggleTrackInPlaylist(pl.id, track.id);
                                      setAssigningTrackId(null);
                                    }}
                                    className="w-full text-left px-2 py-1.5 rounded text-[11px] hover:bg-slate-800 flex items-center justify-between text-slate-200 cursor-pointer"
                                  >
                                    <span className="truncate">{pl.name}</span>
                                    <span className={inside ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                                      {inside ? '✓' : '+'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          onLoadToDeck('A', track);
                          onClose();
                        }}
                        className={`px-2.5 py-1.5 rounded text-[11px] font-extrabold tracking-wide text-white cursor-pointer ${
                          onA ? 'btn-deck-a ring-2 ring-sky-200' : 'bg-sky-700 hover:bg-sky-600'
                        }`}
                      >
                        LOAD A
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadToDeck('B', track);
                          onClose();
                        }}
                        className={`px-2.5 py-1.5 rounded text-[11px] font-extrabold tracking-wide text-white cursor-pointer ${
                          onB ? 'btn-deck-b ring-2 ring-rose-200' : 'bg-rose-700 hover:bg-rose-600'
                        }`}
                      >
                        LOAD B
                      </button>

                      {mode === 'playlist' && selectedPlaylist ? (
                        <button
                          type="button"
                          onClick={() => onToggleTrackInPlaylist(selectedPlaylist.id, track.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Remove from playlist"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : track.source === 'local' ? (
                        <button
                          type="button"
                          onClick={() => onDeleteTrack(track.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Remove imported file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
