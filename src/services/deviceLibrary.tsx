import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { Song } from '../data/songs';
import {
  scanDeviceTracks,
  deviceTrackToSong,
  getAudioFolders,
  getSelectedFolder,
  setSelectedFolder,
  type AudioFolder,
} from './audioLibrary';

interface DeviceLibraryValue {
  songs: Song[];
  loading: boolean;
  scanning: boolean;
  folders: AudioFolder[];
  foldersLoading: boolean;
  selectedFolder: string | null;
  rescan: () => Promise<void>;
  refreshFolders: () => Promise<void>;
  selectFolder: (folder: string | null) => Promise<void>;
}

const DeviceLibraryContext = createContext<DeviceLibraryValue | null>(null);

export function DeviceLibraryProvider({ children }: { children: ReactNode }) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [folders, setFolders] = useState<AudioFolder[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [selectedFolder, setSelectedFolderState] = useState<string | null>(null);

  const selectedFolderRef = useRef<string | null>(null);
  const scanIdRef = useRef(0);

  const scan = useCallback(async (folder: string | null, manual = false) => {
    const scanId = ++scanIdRef.current;
    if (manual) {
      setScanning(true);
    }
    try {
      const tracks = await scanDeviceTracks(folder);
      // Ignore results from a scan that has been superseded.
      if (scanId !== scanIdRef.current) {
        return;
      }
      setSongs(tracks.map(deviceTrackToSong));
    } finally {
      if (scanId === scanIdRef.current) {
        setScanning(false);
        setLoading(false);
      }
    }
  }, []);

  const refreshFolders = useCallback(async () => {
    setFoldersLoading(true);
    try {
      setFolders(await getAudioFolders());
    } finally {
      setFoldersLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const stored = await getSelectedFolder();
      if (!mounted) {
        return;
      }
      selectedFolderRef.current = stored;
      setSelectedFolderState(stored);
      await scan(stored, false);
      if (mounted) {
        await refreshFolders();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [scan, refreshFolders]);

  const rescan = useCallback(async () => {
    await scan(selectedFolderRef.current, true);
  }, [scan]);

  const selectFolder = useCallback(
    async (folder: string | null) => {
      selectedFolderRef.current = folder;
      setSelectedFolderState(folder);
      await setSelectedFolder(folder);
      await scan(folder, true);
    },
    [scan],
  );

  const value = useMemo(
    () => ({
      songs,
      loading,
      scanning,
      folders,
      foldersLoading,
      selectedFolder,
      rescan,
      refreshFolders,
      selectFolder,
    }),
    [
      songs,
      loading,
      scanning,
      folders,
      foldersLoading,
      selectedFolder,
      rescan,
      refreshFolders,
      selectFolder,
    ],
  );

  return (
    <DeviceLibraryContext.Provider value={value}>
      {children}
    </DeviceLibraryContext.Provider>
  );
}

export function useDeviceLibrary() {
  const ctx = useContext(DeviceLibraryContext);
  if (!ctx) {
    throw new Error('useDeviceLibrary must be used within a DeviceLibraryProvider');
  }
  return ctx;
}
