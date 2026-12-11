// Fork-only. Loaded before the Feishin bundle inside the Android app.
// Feishin already drives navigator.mediaSession (metadata, playbackState, action handlers).
// This forwards those calls to a native media session, which runs an Android foreground
// service while playing: music keeps going with the screen off, with notification and
// lock-screen controls.
import { Capacitor } from '@capacitor/core';
import { MediaSession } from '@capgo/capacitor-media-session';

if (Capacitor.isNativePlatform()) {
    const ignore = () => {};

    if (typeof window.MediaMetadata === 'undefined') {
        window.MediaMetadata = class {
            constructor(init = {}) {
                Object.assign(this, { album: '', artist: '', artwork: [], title: '' }, init);
            }
        };
    }

    const session = navigator.mediaSession || {};
    if (!navigator.mediaSession) {
        Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session });
    }

    let metadata = null;
    let playbackState = 'none';

    Object.defineProperty(session, 'metadata', {
        configurable: true,
        get: () => metadata,
        set: (value) => {
            metadata = value;
            if (!value) return;
            MediaSession.setMetadata({
                album: value.album || '',
                artist: value.artist || '',
                artwork: (value.artwork || []).map(({ sizes, src, type }) => ({ sizes, src, type })),
                title: value.title || '',
            }).catch(ignore);
        },
    });

    Object.defineProperty(session, 'playbackState', {
        configurable: true,
        get: () => playbackState,
        set: (value) => {
            playbackState = value;
            MediaSession.setPlaybackState({ playbackState: value }).catch(ignore);
        },
    });

    session.setActionHandler = (action, handler) => {
        MediaSession.setActionHandler(
            { action },
            handler ? (details) => handler({ ...details, action }) : null,
        ).catch(ignore);
    };

    session.setPositionState = (state) => {
        if (state) MediaSession.setPositionState(state).catch(ignore);
    };

    // Safety net: start the foreground service as soon as any <audio> starts playing
    document.addEventListener(
        'play',
        () => {
            if (playbackState !== 'playing') session.playbackState = 'playing';
        },
        true,
    );
}
