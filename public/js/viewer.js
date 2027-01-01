'use strict';

const broadcastID = new URLSearchParams(window.location.search).get('id');
const username = new URLSearchParams(window.location.search).get('name');

console.log('Viewer', {
    username: username,
    roomId: broadcastID,
});

const body = document.querySelector('body');

const awaitingBroadcaster = document.getElementById('awaitingBroadcaster');
const viewerForm = document.getElementById('viewerForm');
const viewerFormHeader = document.getElementById('viewerFormHeader');
const viewerButtons = document.getElementById('viewerButtons');
const myName = document.getElementById('myName');
const sessionTime = document.getElementById('sessionTime');
const rtmpBadge = document.getElementById('rtmpBadge');
const video = document.getElementById('mainVideo');
const videoOff = document.getElementById('videoOff');

const enableAudio = document.getElementById('enableAudio');
const disableAudio = document.getElementById('disableAudio');
const videoBtn = document.getElementById('videoBtn');
const recordingStart = document.getElementById('recordingStart');
const recordingStop = document.getElementById('recordingStop');
const recordingLabel = document.getElementById('recordingLabel');
const recordingTime = document.getElementById('recordingTime');
const snapshot = document.getElementById('snapshot');
const fullScreenOn = document.getElementById('fullScreenOn');
const fullScreenOff = document.getElementById('fullScreenOff');
const togglePIP = document.getElementById('togglePIP');
const qualitySelect = document.getElementById('qualitySelect');
const leave = document.getElementById('leave');
const messagesBtn = document.getElementById('messagesBtn');
const messagesForm = document.getElementById('messagesForm');
const messagesCloseBtn = document.getElementById('messagesCloseBtn');
const viewerMessagesArea = document.getElementById('viewerMessagesArea');
const messageInput = document.getElementById('messageInput');
const messageEmoji = document.getElementById('messageEmoji');
const messageSend = document.getElementById('messageSend');
const messagesClean = document.getElementById('messagesClean');
const messagesSave = document.getElementById('messagesSave');

const settingsBtn = document.getElementById('settingsBtn');
const settingsForm = document.getElementById('settingsForm');
const settingsCloseBtn = document.getElementById('settingsCloseBtn');
const audioOutputSection = document.getElementById('audioOutputSection');
const audioOutputSelect = document.getElementById('audioOutputSelect');
const audioOutputTestBtn = document.getElementById('audioOutputTestBtn');

const userAgent = navigator.userAgent;
const parser = new UAParser(userAgent);
const result = parser.getResult();
const deviceType = result.device.type || 'desktop';
const isMobileDevice = deviceType === 'mobile';

const viewerVideo = document.getElementById('viewerVideo');
const viewerVideoOff = document.getElementById('viewerVideoOff');
const viewerVideoContainer = document.getElementById('viewerVideoContainer');

// =====================================================
// Body on Load
// =====================================================

body.onload = onBodyLoad;

function onBodyLoad() {
    loadViewerToolTip();
    setupEmojiPicker(messageEmoji, messageInput, dark ? 'dark' : 'light');
}

// =====================================================
// Handle theme
// =====================================================

const getMode = window.localStorage.mode || 'dark';
const dark = getMode === 'dark';
if (dark) body.classList.toggle('dark');

// =====================================================
// Handle ToolTips
// =====================================================

function loadViewerToolTip() {
    const viewerTooltips = [
        { element: enableAudio, text: 'Enable your audio', position: 'top' },
        { element: disableAudio, text: 'Disable your audio', position: 'top' },
        { element: videoBtn, text: 'Toggle your video', position: 'top' },
        { element: recordingStart, text: 'Start recording', position: 'top' },
        { element: recordingStop, text: 'Stop recording', position: 'top' },
        { element: snapshot, text: 'Take a snapshot', position: 'top' },
        { element: togglePIP, text: 'Toggle picture in picture', position: 'top' },
        { element: qualitySelect, text: 'Video quality', position: 'top' },
        { element: messagesBtn, text: 'Toggle messages', position: 'top' },
        { element: fullScreenOn, text: 'Enable full screen', position: 'top' },
        { element: fullScreenOff, text: 'Disable full screen', position: 'top' },
        { element: settingsBtn, text: 'Toggle settings', position: 'top' },
        { element: messagesSave, text: 'Save messages', position: 'bottom' },
        { element: messagesClean, text: 'Clear messages for you', position: 'bottom' },
        { element: messagesCloseBtn, text: 'Close messages', position: 'bottom' },
        { element: audioOutputTestBtn, text: 'Test speaker', position: 'top' },
        { element: messageEmoji, text: 'Emoji', position: 'top' },
        { element: messageSend, text: 'Send', position: 'top' },
        { element: myName.closest('.meta-item'), text: 'Your name', position: 'bottom' },
        { element: sessionTime.closest('.meta-item'), text: 'Time watching', position: 'bottom' },
    ];

    viewerTooltips.forEach(({ element, text, position }) => {
        setTippy(element, text, position);
    });
}

let messagesFormOpen = false;
let settingsFormOpen = false;
let allViewerMessages = [];
let recording = null;
let recordingTimer = null;
let sessionTimer = null;

myName.innerText = username;

// =====================================================
// Handle RTC Peer Connection
// =====================================================

let peerConnection;
let dataChannel;
let viewerStream;
let viewerMediaReady = Promise.resolve(); // settles once mic/camera acquisition is done (or failed)
let videoSender = null; // P2P: RTCRtpSender for the viewer's video track
let broadcastingMode = 'p2p'; // Will be set by server

// SFU mode state
let sfuDevice = null;
let sfuRecvTransport = null;
let sfuSendTransport = null;
let sfuConsumers = new Map(); // producerId -> consumer
let sfuConsumerPromises = new Map(); // producerId -> in-flight consume promise
let sfuProducers = new Map(); // kind -> producer
let sfuProducing = false; // guard to prevent concurrent viewer produce
let sfuJoined = false; // guard to prevent double SFU join
let sfuJoinPromise = null;
let isFirstConnect = true; // track first vs reconnect
let isBroadcasterConnected = false; // track if broadcaster is present
let isExternalSource = false;
let firstFrameTimer = null;

// P2P mode state
const P2P_RECOVERY_DELAY_MS = 5000; // a media path that drops can come back by itself
const P2P_CLOSED_DELAY_MS = 2000; // the broadcaster closes the connection also to replace it with a new one
let p2pWasConnected = false;
let p2pRecoveryTimer = null;
let myPeerId = null; // socket.id, which is undefined while offline

const reconnectingOverlay = document.getElementById('reconnectingOverlay');

// The session key is a secret: in P2P the server derives from it the same socket.id at each connection
const socket = io.connect(window.location.origin, { auth: { sessionKey: getUUID4() } });

socket.on('disconnect', () => {
    console.log('Socket disconnected, waiting for reconnect...');
    showReconnecting(reconnectingOverlay, p2pIsMediaAlive());
    if (broadcastingMode === 'p2p') return;
    // A new connection gets a new sender id, which no longer owns the messages sent so far
    viewerMessagesArea.querySelectorAll('.chat-message-delete').forEach((button) => button.remove());
});

// Server tells us which mode to use
socket.on('broadcastingMode', async (mode) => {
    hideReconnecting(reconnectingOverlay);
    broadcastingMode = mode;
    console.log('Broadcasting mode:', broadcastingMode);

    if (isFirstConnect) {
        isFirstConnect = false;
        // P2P can't add tracks after the offer/answer, so it waits for the devices; SFU joins right away
        viewerMediaReady = checkViewerAudioVideo().catch(handleError);
        if (broadcastingMode === 'p2p') await viewerMediaReady;
    }

    // SFU reconnect: if we already joined once, server restarted and all
    // mediasoup state is gone. Reset and re-join.
    if (broadcastingMode === 'sfu' && sfuJoined) {
        // Save current audio/video UI state before reset
        // (sfuResetState closes transports which stops tracks, so track.enabled is lost)
        const savedAudioEnabled = disableAudio.style.display !== 'none';
        const savedVideoEnabled = videoBtn.style.color !== 'red';

        sfuResetState();
        // Re-acquire viewer stream if tracks ended
        if (viewerStream) {
            const tracks = viewerStream.getTracks();
            const allEnded = tracks.length === 0 || tracks.every((t) => t.readyState === 'ended');
            if (allEnded) {
                viewerStream = await getStream();
                if (!viewerStream) hideViewerMediaButtons();
            }
        }

        // Restore track enabled state on the fresh stream to match UI
        if (viewerStream) {
            const audioTrack = viewerStream.getAudioTracks()[0];
            if (audioTrack) audioTrack.enabled = savedAudioEnabled;
            const videoTrack = viewerStream.getVideoTracks()[0];
            if (videoTrack) videoTrack.enabled = savedVideoEnabled;
            // Update the video element srcObject if video was on
            if (savedVideoEnabled && viewerVideoContainer.style.display !== 'none') {
                viewerVideo.srcObject = viewerStream;
            }
        }

        await sfuJoinBroadcast();
        return;
    }

    // Trigger SFU join here because 'connect' fires before this event arrives
    if (broadcastingMode === 'sfu' && !sfuJoined) {
        await sfuJoinBroadcast();
    } else if (broadcastingMode === 'p2p') {
        p2pJoinBroadcast();
    }
});

// =====================================================
// P2P Mode handlers (original mesh logic)
// =====================================================

// Nothing is queued while offline: reconnecting joins again
function p2pJoinBroadcast() {
    if (socket.connected) socket.emit('viewer', broadcastID, username, p2pIsMediaAlive());
}

// The broadcaster keeps a connection that is still alive on both sides, otherwise it sends a new offer
function p2pIsMediaAlive() {
    return peerConnection?.connectionState === 'connected' && ['connecting', 'open'].includes(dataChannel?.readyState);
}

function p2pHandleConnectionState(connectionState) {
    clearTimeout(p2pRecoveryTimer);
    if (connectionState === 'connected') p2pWasConnected = true;
    if (!p2pWasConnected) return;
    if (connectionState === 'failed') return p2pMediaLost();
    // Don't wait for the failure, it takes long
    if (connectionState === 'disconnected') p2pRecoveryTimer = setTimeout(p2pJoinBroadcast, P2P_RECOVERY_DELAY_MS);
    if (!socket.connected) showReconnecting(reconnectingOverlay, p2pIsMediaAlive());
}

// Back to waiting, without reloading: the server can be down
function p2pMediaLost() {
    clearTimeout(p2pRecoveryTimer);
    clearTimeout(firstFrameTimer);
    saveRecording();
    peerConnection.close();
    peerConnection = null;
    dataChannel = null;
    videoSender = null;
    video.srcObject = null;
    videoOff.style.visibility = 'hidden';
    awaitingBroadcaster.classList.remove('hidden');
    if (!socket.connected) showReconnecting(reconnectingOverlay, false);
    p2pJoinBroadcast();
}

socket.on('offer', async (id, description, iceServers) => {
    if (broadcastingMode !== 'p2p') return;

    // The broadcaster connects again when it changes source or reconnects
    peerConnection?.close();
    clearTimeout(p2pRecoveryTimer);
    p2pWasConnected = false;
    peerConnection = new RTCPeerConnection({ iceServers: iceServers });

    handleDataChannel();

    peerConnection.onconnectionstatechange = (event) => {
        console.log('RTCPeerConnection', {
            connectionStatus: event.currentTarget.connectionState,
            signalingState: event.currentTarget.signalingState,
        });
        if (event.currentTarget === peerConnection) p2pHandleConnectionState(peerConnection.connectionState);
    };

    if (viewerStream) {
        viewerStream.getTracks().forEach((track) => {
            const sender = peerConnection.addTrack(track, viewerStream);
            if (track.kind === 'video') videoSender = sender;
        });
    }

    peerConnection.ontrack = (event) => {
        saveRecording();
        attachStream(event.streams[0]);
        waitForFirstFrame(event.streams[0]);
    };

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('candidate', id, event.candidate);
        }
    };

    peerConnection
        .setRemoteDescription(description)
        .then(() => peerConnection.createAnswer())
        .then((sdp) => peerConnection.setLocalDescription(sdp))
        .then(() => socket.emit('answer', id, peerConnection.localDescription))
        .catch(handleError);
});

socket.on('candidate', (id, candidate) => {
    if (broadcastingMode !== 'p2p') return;
    peerConnection?.addIceCandidate(new RTCIceCandidate(candidate)).catch(handleError);
});

socket.on('connect', async () => {
    myPeerId = socket.id;
    hideReconnecting(reconnectingOverlay);
});

socket.on('broadcaster', async () => {
    isBroadcasterConnected = true;
    if (broadcastingMode === 'sfu') {
        await sfuJoinBroadcast();
        if (!sfuJoined) await sfuJoinBroadcast();
    } else {
        await viewerMediaReady;
        p2pJoinBroadcast();
    }
});

socket.on('broadcasterDisconnect', (connectionLost) => {
    isBroadcasterConnected = false;
    // The broadcaster did not leave, it is reconnecting: keep watching
    if (connectionLost && p2pIsMediaAlive()) return;
    location.reload();
});

socket.on('viewerDisconnect', () => {
    openURL(viewerSettings.options.disconnect_url);
});

function handleError(error) {
    console.error('Error', error);
}

// =====================================================
// SFU Mode: mediasoup client logic
// =====================================================

function sfuJoinBroadcast() {
    if (sfuJoinPromise) return sfuJoinPromise;
    if (sfuJoined) return Promise.resolve();

    const joinPromise = performSfuJoinBroadcast();
    sfuJoinPromise = joinPromise;
    joinPromise.finally(() => {
        if (sfuJoinPromise === joinPromise) sfuJoinPromise = null;
    });
    return joinPromise;
}

async function performSfuJoinBroadcast() {
    if (sfuJoined) return;
    sfuJoined = true;

    try {
        if (typeof mediasoupClient === 'undefined') {
            console.error('mediasoup-client library not loaded');
            return;
        }

        // Sent together to save round trips: the server handles them in order, so 'viewer' registers first
        const [, { rtpCapabilities, notLive }, { producers, sourceType, notLive: noRoom, ...transportParams }] =
            await Promise.all([
                sfuSocketRequest('viewer', broadcastID, username),
                sfuSocketRequest('sfu-getRtpCapabilities', broadcastID),
                sfuSocketRequest('sfu-createViewerTransport', { broadcastID, username }),
            ]);

        if (notLive || noRoom) {
            // Wait for the 'broadcaster' event to join
            sfuJoined = false;
            return;
        }

        sfuDevice = new mediasoupClient.Device();
        await sfuDevice.load({ routerRtpCapabilities: rtpCapabilities });
        console.log('SFU Device loaded', { loaded: sfuDevice.loaded });

        sfuRecvTransport = sfuDevice.createRecvTransport(transportParams);

        sfuRecvTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
            try {
                await sfuSocketRequest('sfu-connectViewerTransport', {
                    broadcastID,
                    dtlsParameters,
                });
                callback();
            } catch (error) {
                errback(error);
            }
        });

        sfuRecvTransport.on('connectionstatechange', (state) => {
            console.log('SFU Recv Transport state:', state);
        });

        // Consume the existing producers together and attach them once
        setExternalSourceMode(sourceType === 'rtmp');
        if (producers.length > 0) isBroadcasterConnected = true;
        await Promise.all(producers.map(({ producerId, kind }) => sfuConsumeProducer(producerId, kind)));
        sfuAttachConsumers();

        // If viewer has a send stream, produce it
        if (viewerStream) {
            await sfuProduceViewerStream();
            // Re-send current audio/video status to broadcaster (important after reconnect)
            sfuResendMediaStatus();
        }
    } catch (error) {
        console.error('SFU join error', error);
        sfuJoined = false; // allow retry on failure
    }
}

async function sfuConsumeProducer(producerId, kind) {
    if (sfuConsumers.has(producerId)) return;
    if (sfuConsumerPromises.has(producerId)) return sfuConsumerPromises.get(producerId);

    const consumePromise = (async () => {
        const response = await sfuSocketRequest('sfu-consume', {
            broadcastID,
            producerId,
            rtpCapabilities: sfuDevice.rtpCapabilities,
        });

        const { consumerId, rtpParameters, producerPaused, consumerType, spatialLayers } = response;

        const consumer = await sfuRecvTransport.consume({
            id: consumerId,
            producerId,
            kind,
            rtpParameters,
            /**
             * Shared streamId groups broadcaster audio+video into one remote
             * MediaStream so the browser can lip-sync them (needed with a large
             * jitter buffer).
             */
            streamId: `broadcaster-${broadcastID}`,
            appData: { consumerType, spatialLayers },
        });

        sfuConsumers.set(producerId, consumer);

        // Resume the consumer on the server
        await sfuSocketRequest('sfu-resumeConsumer', { broadcastID, consumerId });

        console.log('SFU consuming', { producerId, kind, consumerId });

        consumer.on('trackended', () => {
            console.log('Consumer track ended', { producerId });
        });

        consumer.on('transportclose', () => {
            sfuConsumers.delete(producerId);
        });
    })();

    sfuConsumerPromises.set(producerId, consumePromise);
    try {
        await consumePromise;
    } catch (error) {
        console.error('SFU consume error', error);
    } finally {
        sfuConsumerPromises.delete(producerId);
    }
}

// Play all active consumer tracks in one MediaStream
function sfuAttachConsumers() {
    const tracks = [...sfuConsumers.values()].filter((c) => c.track && !c.closed).map((c) => c.track);
    if (!tracks.length) return;

    // Already attached: swapping the stream again would restart the playback
    const current = video.srcObject ? video.srcObject.getTracks() : [];
    if (current.length === tracks.length && tracks.every((track) => current.includes(track))) return;

    const stream = new MediaStream(tracks);
    // Recording is bound to the previous stream: save it before swapping (same as P2P ontrack)
    saveRecording();
    attachStream(stream);
    waitForFirstFrame(stream);
    video.play().catch(() => {});
}

// Handle new producer from broadcaster (when broadcast starts or track changes)
socket.on('sfu-newProducer', async ({ producerId, kind, source }) => {
    if (broadcastingMode !== 'sfu') return;
    if (source === 'rtmp') setExternalSourceMode(true);
    // Announced while the join is still setting up the transport
    if (!sfuRecvTransport && sfuJoinPromise) await sfuJoinPromise;
    await sfuConsumeProducer(producerId, kind);
    sfuAttachConsumers();
});

// Handle producer closed
socket.on('sfu-producerClosed', ({ producerId }) => {
    if (broadcastingMode !== 'sfu') return;
    const consumer = sfuConsumers.get(producerId);
    if (consumer) {
        consumer.close();
        sfuConsumers.delete(producerId);
    }
});

// Handle producer replaced (e.g., screen share toggle)
socket.on('sfu-producerReplaced', async ({ oldProducerId, newProducerId, kind }) => {
    if (broadcastingMode !== 'sfu') return;

    // Close old consumer
    const oldConsumer = sfuConsumers.get(oldProducerId);
    if (oldConsumer) {
        oldConsumer.close();
        sfuConsumers.delete(oldProducerId);
    }

    // Remove old tracks from video
    if (video.srcObject) {
        const tracks = video.srcObject.getTracks().filter((t) => t.readyState === 'ended');
        tracks.forEach((t) => video.srcObject.removeTrack(t));
    }

    // Consume new producer
    await sfuConsumeProducer(newProducerId, kind);
    sfuAttachConsumers();
});

async function sfuProduceViewerStream() {
    if (sfuProducing) return;
    sfuProducing = true;
    try {
        if (!sfuSendTransport) {
            const transportParams = await sfuSocketRequest('sfu-createViewerSendTransport', {
                broadcastID,
            });

            sfuSendTransport = sfuDevice.createSendTransport(transportParams);

            sfuSendTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
                try {
                    await sfuSocketRequest('sfu-connectViewerSendTransport', {
                        broadcastID,
                        dtlsParameters,
                    });
                    callback();
                } catch (error) {
                    errback(error);
                }
            });

            sfuSendTransport.on('produce', async ({ kind, rtpParameters, appData }, callback, errback) => {
                try {
                    const { producerId } = await sfuSocketRequest('sfu-viewerProduce', {
                        broadcastID,
                        kind,
                        rtpParameters,
                        appData,
                    });
                    callback({ id: producerId });
                } catch (error) {
                    errback(error);
                }
            });
        }

        const audioTrack = viewerStream.getAudioTracks()[0];
        const videoTrack = viewerStream.getVideoTracks()[0];

        if (audioTrack && !sfuProducers.has('audio')) {
            const producer = await sfuSendTransport.produce({
                track: audioTrack,
                codecOptions: sfuTuning.audioCodecOptions,
            });
            sfuProducers.set('audio', producer);
        }
        if (videoTrack && !sfuProducers.has('video')) {
            // Viewer upstream is a webcam feed.
            applySfuContentHint(videoTrack, false);
            const producer = await sfuSendTransport.produce({ track: videoTrack });
            sfuProducers.set('video', producer);
            await applySfuDegradationPreference(producer);
        }
    } catch (error) {
        console.error('SFU viewer produce error', error);
    } finally {
        sfuProducing = false;
    }
}

// SFU data messages through socket.io
socket.on('sfu-dataMessage', (data) => {
    if (broadcastingMode !== 'sfu') return;
    handleDataChannelMessage(data);
});

// Helper: promisify socket.emit with callback
function sfuSocketRequest(event, data) {
    return new Promise((resolve, reject) => {
        const args = Array.prototype.slice.call(arguments, 1);
        const timeout = setTimeout(() => reject(new Error(`${event} request timed out`)), 10000);
        socket.emit(event, ...args, (response) => {
            clearTimeout(timeout);
            if (response && response.error) {
                reject(new Error(response.error));
            } else {
                resolve(response);
            }
        });
    });
}

function sfuResetState() {
    // Close old transports to stop stale WebRTC traffic.
    // Track ending is fine since fresh tracks are acquired on reconnect.
    try {
        if (sfuRecvTransport) sfuRecvTransport.close();
    } catch (e) {}
    try {
        if (sfuSendTransport) sfuSendTransport.close();
    } catch (e) {}
    sfuDevice = null;
    sfuRecvTransport = null;
    sfuSendTransport = null;
    sfuConsumers = new Map();
    sfuConsumerPromises = new Map();
    sfuProducers = new Map();
    sfuProducing = false;
    sfuJoined = false;
}

function sfuResendMediaStatus() {
    if (!viewerStream) return;

    // Check current audio state
    const audioTrack = viewerStream.getAudioTracks()[0];
    const audioEnabled = audioTrack ? audioTrack.enabled : false;
    // Pause new audio producer if audio is off (client + server)
    const audioProducer = sfuProducers.get('audio');
    if (audioProducer && !audioEnabled) {
        audioProducer.pause();
        sfuSocketRequest('sfu-pauseProducer', { broadcastID, producerId: audioProducer.id }).catch(() => {});
    }
    sendToBroadcasterDataChannel('audio', {
        id: socket.id,
        username: username,
        enabled: audioEnabled,
    });

    // Check current video state
    const videoTrack = viewerStream.getVideoTracks()[0];
    const videoEnabled = videoTrack ? videoTrack.enabled : false;
    // Pause new video producer if video is off (client + server)
    const videoProducer = sfuProducers.get('video');
    if (videoProducer && !videoEnabled) {
        videoProducer.pause();
        sfuSocketRequest('sfu-pauseProducer', { broadcastID, producerId: videoProducer.id }).catch(() => {});
    }
    sendToBroadcasterDataChannel('video', {
        id: socket.id,
        username: username,
        enabled: videoEnabled,
    });
}

// =====================================================
// Check Viewer Audio/Video
// =====================================================

async function checkViewerAudioVideo() {
    if (broadcastSettings.options.show_viewers && (viewerSettings.buttons.audio || viewerSettings.buttons.video)) {
        viewerStream = await getStream();
        applyViewerMediaButtons();
        if (viewerStream && viewerStream.getAudioTracks().length) disableAudio.click();
        if (viewerStream && viewerStream.getVideoTracks().length) videoBtn.click();
        // SFU join doesn't wait for the stream: produce it once the join is done
        if (broadcastingMode === 'sfu' && viewerStream) {
            if (sfuJoinPromise) await sfuJoinPromise.catch(() => {});
            if (sfuJoined) {
                await sfuProduceViewerStream();
                sfuResendMediaStatus();
            }
        }
    }
}

// =====================================================
// Handle RTC Data Channel
// =====================================================

function handleDataChannel() {
    const channel = peerConnection.createDataChannel('mt_bro_dc');
    dataChannel = channel;
    dataChannel.binaryType = 'arraybuffer'; // blob
    dataChannel.onopen = (event) => {
        console.log('DataChannel open', event);
    };
    dataChannel.onclose = (event) => {
        console.log('DataChannel close', event);
        // The broadcaster left, but while the server is down nobody else can tell
        setTimeout(() => {
            if (dataChannel === channel && p2pWasConnected) p2pMediaLost();
        }, P2P_CLOSED_DELAY_MS);
    };
    dataChannel.onerror = (event) => {
        console.log('DataChannel error', event);
    };
    peerConnection.ondatachannel = (event) => {
        event.channel.onmessage = (message) => {
            let data = {};
            try {
                data = JSON.parse(message.data);
                handleDataChannelMessage(data);
                console.log('Incoming dc data', data);
            } catch (err) {
                console.log('Datachannel error', err);
            }
        };
    };
}

function handleDataChannelMessage(data) {
    switch (data.method) {
        case 'message':
            appendViewerMessage(data.action);
            playSound('message');
            break;
        case 'deleteMessage':
            removeChatMessage(viewerMessagesArea, allViewerMessages, data.action);
            break;
        case 'clearMessages':
            if (allViewerMessages.length === 0) break;
            clearViewerMessages();
            popupMessage('toast', 'Broadcaster', 'Broadcaster cleared the messages', 'top');
            break;
        case 'mute':
            if (disableAudio.style.display !== 'none') {
                disableAudio.click();
                popupMessage('toast', 'Broadcaster', 'Broadcaster muted your microphone', 'top');
            }
            break;
        case 'hide':
            if (viewerStream && viewerStream.getVideoTracks().length && videoBtn.style.color !== 'red') {
                videoBtn.click();
                popupMessage('toast', 'Broadcaster', 'Broadcaster hide your camera', 'top');
            }
            break;
        case 'disconnect':
            openURL(viewerSettings.options.disconnect_url);
            break;
        case 'video':
            videoOff.style.visibility = data.action.visibility;
            break;
        case 'audio':
            popupMessage(
                'toast',
                'Broadcaster',
                `Broadcaster audio ${data.action.enable ? 'enabled' : 'disabled'}`,
                'top'
            );
            break;
        //...
        default:
            console.error('Data channel message not handled', data);
            break;
    }
}

// Returns false when the data could not be sent
function sendToBroadcasterDataChannel(method, action = {}) {
    if (broadcastingMode === 'sfu') {
        // SFU mode: send through socket.io
        socket.emit('sfu-dataMessage', {
            broadcastID,
            method,
            action,
        });
        return true;
    }

    // P2P mode: send through WebRTC data channel
    if (!peerConnection || !dataChannel) return false;

    if (dataChannel.readyState !== 'open') {
        console.warn('DataChannel is not open. Current state:', dataChannel.readyState);
        return false;
    }

    dataChannel.send(
        JSON.stringify({
            method: method,
            action: action,
        })
    );
    return true;
}

// =====================================================
// Handle element display
// =====================================================

elementDisplay(fullScreenOff, false);
// Mic/camera buttons stay hidden until we know which devices the viewer actually has (see applyViewerMediaButtons)
hideViewerMediaButtons();
elementDisplay(recordingLabel, false);
elementDisplay(recordingStop, false);
elementDisplay(snapshot, viewerSettings.buttons.snapshot);
elementDisplay(recordingStart, viewerSettings.buttons.recordingStart);
elementDisplay(fullScreenOn, viewerSettings.buttons.fullScreenOn && isFullScreenSupported());
elementDisplay(togglePIP, viewerSettings.buttons.pictureInPicture && isPIPSupported());
elementDisplay(qualitySelect, viewerSettings.buttons.qualitySelect);
elementDisplay(settingsBtn, viewerSettings.buttons.settings);
elementDisplay(leave, viewerSettings.buttons.close);

messageDisplay(viewerSettings.buttons.message);

function messageDisplay(display) {
    elementDisplay(messagesBtn, display);
}

function setExternalSourceMode(enabled) {
    if (!enabled || isExternalSource) return;
    isExternalSource = true;
    rtmpBadge.classList.add('active');
}

if (viewerSettings.options.start_full_screen) {
    viewerForm.classList.remove(...viewerForm.classList);
    viewerForm.classList.add('full-screen');
    elementDisplay(viewerFormHeader, false);
    elementDisplay(viewerButtons, false);
    messagesForm.classList.remove('panel-open');
    messagesFormOpen = false;
    settingsForm.classList.remove('panel-open');
    settingsFormOpen = false;
}

// =====================================================
// Handle session timer
// =====================================================

startSessionTime();

function startSessionTime() {
    let sessionElapsedTime = 0;
    sessionTimer = setInterval(function printTime() {
        sessionElapsedTime++;
        sessionTime.innerText = secondsToHms(sessionElapsedTime);
    }, 1000);
}

function stopSessionTime() {
    clearInterval(sessionTimer);
}

// if (!isMobileDevice) makeDraggable(viewerForm, viewerFormHeader);

// =====================================================
// Handle messages
// =====================================================

messagesBtn.addEventListener('click', toggleMessages);
messagesCloseBtn.addEventListener('click', toggleMessages);
messagesClean.addEventListener('click', cleanViewerMessages);
messagesSave.addEventListener('click', saveViewerMessages);

function toggleMessages() {
    if (settingsFormOpen) toggleSettings();
    messagesFormOpen = !messagesFormOpen;
    messagesForm.classList.toggle('panel-open', messagesFormOpen);
}

function saveViewerMessages() {
    if (allViewerMessages.length !== 0) {
        return saveAllMessages(allViewerMessages);
    }
    popupMessage('toast', 'Messages', "There isn't messages to save", 'top');
}

function cleanViewerMessages() {
    if (allViewerMessages.length !== 0) {
        return Swal.fire({
            position: 'top',
            title: 'Clear messages',
            text: 'Do you want to clear all the messages? They will be cleared only for you.',
            showDenyButton: true,
            confirmButtonText: 'Yes',
            denyButtonText: 'No',
            showClass: { popup: 'animate__animated animate__fadeInDown' },
            hideClass: { popup: 'animate__animated animate__fadeOutUp' },
        }).then((result) => {
            if (result.isConfirmed) {
                clearViewerMessages();
            }
        });
    }
    popupMessage('toast', 'Messages', "There isn't messages to delete", 'top');
}

function clearViewerMessages() {
    viewerMessagesArea.innerHTML = '';
    allViewerMessages = [];
}

function deleteViewerMessage(id, messageId) {
    if (id !== myPeerId || !sendToBroadcasterDataChannel('deleteMessage', { id, messageId })) {
        return popupMessage('toast', 'Messages', 'Unable to delete the message, connection lost', 'top');
    }
    removeChatMessage(viewerMessagesArea, allViewerMessages, { id, messageId });
}

// =====================================================
// Handle settings (audio output / speaker selection)
// =====================================================

settingsBtn.addEventListener('click', toggleSettings);
settingsCloseBtn.addEventListener('click', toggleSettings);

function toggleSettings() {
    // Only one side panel at a time, they share the same space
    if (messagesFormOpen) toggleMessages();
    settingsFormOpen = !settingsFormOpen;
    settingsForm.classList.toggle('panel-open', settingsFormOpen);
}

function supportsAudioOutputSelection() {
    return typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
}

function setMediaSink(mediaElement, sinkId) {
    if (!mediaElement || typeof mediaElement.setSinkId !== 'function') return;
    mediaElement.setSinkId(sinkId).catch((error) => {
        console.warn('Unable to set audio output device', error);
    });
}

function applyAudioOutput(sinkId) {
    if (!supportsAudioOutputSelection() || !sinkId) return;
    window.selectedAudioOutputId = sinkId;
    localStorage.audioOutputDeviceId = sinkId;
    // Route the broadcaster's stream audio (main video) to the selected speaker.
    // The viewer's own preview is muted, so it's intentionally skipped.
    setMediaSink(video, sinkId);
}

function gotAudioOutputDevices(deviceInfos) {
    if (!supportsAudioOutputSelection()) {
        elementDisplay(audioOutputSection, false);
        return;
    }

    audioOutputSelect.innerHTML = '';
    for (const deviceInfo of deviceInfos) {
        if (deviceInfo.kind !== 'audiooutput') continue;
        const option = document.createElement('option');
        option.value = deviceInfo.deviceId;
        option.text = deviceInfo.label || `Speaker ${audioOutputSelect.length + 1}`;
        audioOutputSelect.appendChild(option);
    }

    if (audioOutputSelect.options.length === 0) {
        elementDisplay(audioOutputSection, false);
        return;
    }

    if (localStorage.audioOutputDeviceId) {
        const savedId = localStorage.audioOutputDeviceId;
        const hasSaved = [...audioOutputSelect.options].some((option) => option.value === savedId);
        if (hasSaved) {
            audioOutputSelect.value = savedId;
            applyAudioOutput(savedId);
        }
    }
}

function initAudioOutputSelection() {
    if (!supportsAudioOutputSelection()) {
        elementDisplay(settingsBtn, false);
        elementDisplay(audioOutputSection, false);
        return;
    }

    audioOutputSelect.onchange = () => applyAudioOutput(audioOutputSelect.value);

    audioOutputTestBtn.onclick = () => {
        applyAudioOutput(audioOutputSelect.value);
        playSound('speaker');
    };

    navigator.mediaDevices
        .enumerateDevices()
        .then(gotAudioOutputDevices)
        .catch((error) => console.warn('Unable to enumerate audio output devices', error));

    if (navigator.mediaDevices && 'ondevicechange' in navigator.mediaDevices) {
        navigator.mediaDevices.addEventListener('devicechange', () => {
            navigator.mediaDevices
                .enumerateDevices()
                .then(gotAudioOutputDevices)
                .catch((error) => console.warn('Unable to enumerate audio output devices', error));
        });
    }
}

initAudioOutputSelection();

// =====================================================
// Handle audio stream
// =====================================================

enableAudio.addEventListener('click', () => toggleAudio(true));
disableAudio.addEventListener('click', () => toggleAudio(false));

function toggleAudio(enabled) {
    const audioTrack = viewerStream && viewerStream.getAudioTracks()[0];
    if (!audioTrack) return;

    audioTrack.enabled = !audioTrack.enabled;

    elementDisplay(enableAudio, !enabled);
    elementDisplay(disableAudio, enabled && viewerSettings.buttons.audio);

    // In SFU mode, pause/resume the audio producer (client + server)
    if (broadcastingMode === 'sfu') {
        const audioProducer = sfuProducers.get('audio');
        if (audioProducer) {
            if (enabled) {
                audioProducer.resume();
                sfuSocketRequest('sfu-resumeProducer', { broadcastID, producerId: audioProducer.id }).catch(() => {});
            } else {
                audioProducer.pause();
                sfuSocketRequest('sfu-pauseProducer', { broadcastID, producerId: audioProducer.id }).catch(() => {});
            }
        }
    }

    // Only send status to broadcaster after we've joined
    if (broadcastingMode === 'sfu' && !sfuJoined) return;

    sendToBroadcasterDataChannel('audio', {
        id: socket.id,
        username: username,
        enabled: enabled,
    });

    checkTrackAndPopup(viewerStream, 'audio');
}

// =====================================================
// Handle video stream
// =====================================================

videoBtn.addEventListener('click', toggleVideo);

function toggleVideo() {
    const videoTrack = viewerStream && viewerStream.getVideoTracks()[0];
    if (!videoTrack) return;

    videoTrack.enabled = !videoTrack.enabled;

    const color = getMode === 'dark' ? 'white' : 'black';
    const enabled = videoBtn.style.color !== 'red';
    videoBtn.style.color = enabled ? 'red' : color;

    // Show/hide viewer video
    if (videoTrack.enabled) {
        viewerVideo.srcObject = viewerStream;
        viewerVideoContainer.style.display = 'block';
    } else {
        viewerVideoContainer.style.display = 'none';
        viewerVideo.srcObject = null;
    }

    // In SFU mode, pause/resume the video producer (client + server)
    if (broadcastingMode === 'sfu') {
        const videoProducer = sfuProducers.get('video');
        if (videoProducer) {
            if (!enabled) {
                videoProducer.resume();
                sfuSocketRequest('sfu-resumeProducer', { broadcastID, producerId: videoProducer.id }).catch(() => {});
            } else {
                videoProducer.pause();
                sfuSocketRequest('sfu-pauseProducer', { broadcastID, producerId: videoProducer.id }).catch(() => {});
            }
        }
    }

    // In P2P mode, replace the outgoing video track with null when the camera is off
    if (broadcastingMode === 'p2p' && videoSender) {
        !enabled
            ? videoSender.replaceTrack(videoTrack).catch(handleError)
            : videoSender.replaceTrack(null).catch(handleError);
    }

    // Only send status to broadcaster after we've joined
    if (broadcastingMode === 'sfu' && !sfuJoined) return;

    sendToBroadcasterDataChannel('video', {
        id: socket.id,
        username: username,
        enabled: !enabled,
    });

    checkTrackAndPopup(viewerStream, 'video');
}

// =====================================================
// Handle video
// =====================================================

video.addEventListener('click', toggleFullScreen);
handleVideoZoom(video, viewerSettings.options.zoom_video);

function toggleFullScreen() {
    if (isMobileDevice) return;
    isFullScreen() ? goOutFullscreen(video) : goInFullscreen(video);
}

// =====================================================
// Handle stream
// =====================================================

function attachStream(stream) {
    video.srcObject = stream;
    video.playsInline = true;
    video.autoplay = true;
    video.controls = false;
    if (window.selectedAudioOutputId) {
        setMediaSink(video, window.selectedAudioOutputId);
    }
}

function isPermissionError(error) {
    return ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error && error.name);
}

// Returns a stream with whatever mic/camera is available, or null (viewer can still watch without sending media)
async function getStream() {
    const audio = !!viewerSettings.buttons.audio;
    const video = !!viewerSettings.buttons.video;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.warn('Media devices not available, joining as watch-only viewer');
        return null;
    }

    try {
        return await navigator.mediaDevices.getUserMedia({ audio, video });
    } catch (error) {
        console.warn('Failed to access media devices:', error.name, error.message);
        // Not requesting both kinds, nothing else to try
        if (!(audio && video)) {
            if (isPermissionError(error)) handleMediaStreamError(error);
            return null;
        }
    }

    // One of the devices is missing, busy or blocked: collect whichever kind is still available
    const stream = new MediaStream();
    let permissionError = null;
    for (const kind of ['audio', 'video']) {
        try {
            const kindStream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
            kindStream.getTracks().forEach((track) => stream.addTrack(track));
        } catch (error) {
            console.warn(`No ${kind} available:`, error.name, error.message);
            if (isPermissionError(error)) permissionError = error;
        }
    }
    // Only warn when nothing could be used at all
    if (!stream.getTracks().length && permissionError) handleMediaStreamError(permissionError);
    return stream.getTracks().length > 0 ? stream : null;
}

function hideViewerMediaButtons() {
    elementDisplay(disableAudio, false);
    elementDisplay(enableAudio, false);
    elementDisplay(videoBtn, false);
}

// Show only the controls for the tracks the viewer is actually sending
function applyViewerMediaButtons() {
    const canShow = broadcastSettings.options.show_viewers;
    const hasAudio = !!(viewerStream && viewerStream.getAudioTracks().length);
    const hasVideo = !!(viewerStream && viewerStream.getVideoTracks().length);
    elementDisplay(disableAudio, canShow && hasAudio && viewerSettings.buttons.audio);
    elementDisplay(enableAudio, false);
    elementDisplay(videoBtn, canShow && hasVideo && viewerSettings.buttons.video);
}

// Keep the waiting message until something is visible. The timeout covers broadcasts that never send
// a frame: audio only (short, video may be about to follow) or a stalled camera.
function waitForFirstFrame(stream) {
    clearTimeout(firstFrameTimer);
    firstFrameTimer = setTimeout(handleFirstFrame, stream.getVideoTracks().length ? 5000 : 2000);
}

function handleFirstFrame() {
    clearTimeout(firstFrameTimer);
    hideElement(awaitingBroadcaster);
    // Enlarge the playout buffer only now: set earlier, it would hold back the first frame
    for (const [, consumer] of sfuConsumers) applySfuJitterBuffer(consumer);
}

video.addEventListener('loadeddata', () => {
    if (video.videoWidth) handleFirstFrame();
    video.play().catch((error) => {
        console.error('Autoplay failed', error.message);
        popupEnableAutoPlay();
    });
});

// =====================================================
// Handle recording
// =====================================================

recordingStart.addEventListener('click', toggleRecording);
recordingStop.addEventListener('click', toggleRecording);

function toggleRecording() {
    recording && recording.isStreamRecording() ? stopRecording() : startRecording();
}

function startRecording() {
    if (!video.srcObject) {
        return popupMessage('toast', 'Video', "There isn't a video stream to recording", 'top');
    } else {
        recording = new Recording(video.srcObject, recordingLabel, recordingTime, recordingStop, recordingStart);
        recording.start();
    }
}
function stopRecording() {
    recording.stop();
}

function startRecordingTimer() {
    let recElapsedTime = 0;
    recordingTimer = setInterval(function printTime() {
        if (recording.isStreamRecording()) {
            recElapsedTime++;
            recordingTime.innerText = secondsToHms(recElapsedTime);
        }
    }, 1000);
}
function stopRecordingTimer() {
    clearInterval(recordingTimer);
}

function saveRecording() {
    if (recording && recording.isStreamRecording()) stopRecording();
}

// =====================================================
// Handle Snapshot
// =====================================================

snapshot.addEventListener('click', gotSnapshot);

function gotSnapshot() {
    if (!video.srcObject) {
        return popupMessage('toast', 'Video', "There isn't a video stream to capture", 'top');
    }
    playSound('snapshot');
    let context, canvas, width, height, dataURL;
    width = video.videoWidth;
    height = video.videoHeight;
    canvas = canvas || document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, width, height);
    dataURL = canvas.toDataURL('image/png'); // or image/jpeg
    saveDataToFile(dataURL, getDataTimeString() + '-snapshot.png');
}

// =====================================================
// Handle picture in picture
// =====================================================

togglePIP.addEventListener('click', handleVideoPIP);

handleVideoPIPonExit();

function handleVideoPIP() {
    if (!video.srcObject) {
        popupMessage('toast', 'Picture-in-Picture', 'There is no video for PIP', 'top');
    } else {
        togglePictureInPicture(video);
    }
}

// =====================================================
// Handle quality selector (SFU simulcast layer)
// =====================================================

qualitySelect.addEventListener('click', handleQualitySelect);

let selectedQualityLayer = '-1';

function handleQualitySelect() {
    if (broadcastingMode !== 'sfu') {
        popupMessage('toast', 'Quality', 'Quality selector is only available in SFU mode', 'top');
        return;
    }

    // Find the video consumer
    let videoConsumer = null;
    for (const [, c] of sfuConsumers) {
        if (c.kind === 'video' && !c.closed) {
            videoConsumer = c;
            break;
        }
    }

    if (!videoConsumer) {
        popupMessage('toast', 'Quality', 'No video stream available', 'top');
        return;
    }

    const spatialLayerCount = Number(videoConsumer.appData?.spatialLayers) || 1;
    if (spatialLayerCount <= 1) {
        popupMessage('toast', 'Quality', 'Quality selection is unavailable for this stream', 'top');
        return;
    }

    const threeLayerLabels = ['Low (1/4)', 'Medium (1/2)', 'High (Full)'];
    const layers = [{ label: 'Auto', spatial: -1 }];
    for (let spatial = 0; spatial < spatialLayerCount; spatial++) {
        layers.push({
            label: spatialLayerCount === 3 ? threeLayerLabels[spatial] : `Layer ${spatial + 1}`,
            spatial,
        });
    }

    const inputOptions = {};
    layers.forEach((l) => {
        inputOptions[l.spatial] = l.label;
    });

    Swal.fire({
        position: 'top',
        title: 'Video Quality',
        input: 'select',
        inputOptions: inputOptions,
        inputValue: selectedQualityLayer,
        showCancelButton: true,
        confirmButtonText: 'Apply',
        showClass: { popup: 'animate__animated animate__fadeInDown' },
        hideClass: { popup: 'animate__animated animate__fadeOutUp' },
    }).then(async (result) => {
        if (result.isConfirmed) {
            const spatialLayer = parseInt(result.value);
            selectedQualityLayer = result.value;
            try {
                if (spatialLayer === -1) {
                    // Auto: set to highest layer, let mediasoup adapt
                    await sfuSocketRequest('sfu-setPreferredLayers', {
                        broadcastID,
                        consumerId: videoConsumer.id,
                        spatialLayer: spatialLayerCount - 1,
                    });
                } else {
                    await sfuSocketRequest('sfu-setPreferredLayers', {
                        broadcastID,
                        consumerId: videoConsumer.id,
                        spatialLayer: spatialLayer,
                    });
                }
                const label = layers.find((l) => l.spatial === spatialLayer)?.label || 'Auto';
                popupMessage('toast', 'Quality', `Video quality set to: ${label}`, 'top');
            } catch (error) {
                console.error('Failed to set quality', error);
                popupMessage('toast', 'Quality', 'Failed to set video quality', 'top');
            }
        }
    });
}

// =====================================================
// Handle full screen mode
// =====================================================

fullScreenOn.addEventListener('click', toggleFullScreenDoc);
fullScreenOff.addEventListener('click', toggleFullScreenDoc);

function toggleFullScreenDoc() {
    const isDocFullScreen = isFullScreen();
    isDocFullScreen ? goOutFullscreen() : goInFullscreen(document.documentElement);
    elementDisplay(fullScreenOn, isDocFullScreen);
    elementDisplay(fullScreenOff, !isDocFullScreen);
}

// =====================================================
// Handle leave room
// =====================================================

leave.addEventListener('click', disconnectMe);

function disconnectMe() {
    stopSessionTime();
    openURL(viewerSettings.options.redirect_url);
}

// =====================================================
// Handle messages
// =====================================================

messageSend.addEventListener('click', sendMessage);

messageInput.onkeydown = (e) => {
    if (e.code === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        messageSend.click();
    }
};

messageInput.oninput = function () {
    const chatInputEmoji = {
        '<3': '❤️',
        '</3': '💔',
        ':D': '😀',
        ':)': '😃',
        ';)': '😉',
        ':(': '😒',
        ':p': '😛',
        ';p': '😜',
        ":'(": '😢',
        ':+1:': '👍',
        ':*': '😘',
        ':O': '😲',
        ':|': '😐',
        ':*(': '😭',
        XD: '😆',
        ':B': '😎',
        ':P': '😜',
        '<(': '👎',
        '>:(': '😡',
        ':S': '😟',
        ':X': '🤐',
        ';(': '😥',
        ':T': '😖',
        ':@': '😠',
        ':$': '🤑',
        ':&': '🤗',
        ':#': '🤔',
        ':!': '😵',
        ':W': '😷',
        ':%': '🤒',
        ':*!': '🤩',
        ':G': '😬',
        ':R': '😋',
        ':M': '🤮',
        ':L': '🥴',
        ':C': '🥺',
        ':F': '🥳',
        ':Z': '🤢',
        ':^': '🤓',
        ':K': '🤫',
        ':D!': '🤯',
        ':H': '🧐',
        ':U': '🤥',
        ':V': '🤪',
        ':N': '🥶',
        ':J': '🥴',
    };
    for (let i in chatInputEmoji) {
        let regex = new RegExp(escapeSpecialChars(i), 'gim');
        this.value = this.value.replace(regex, chatInputEmoji[i]);
    }
};

function sendMessage() {
    const canSend = broadcastingMode === 'sfu' ? sfuJoined && isBroadcasterConnected : !!peerConnection;
    if (canSend && messageInput.value != '') {
        const action = {
            id: myPeerId,
            messageId: getUUID4(),
            username: username,
            message: messageInput.value,
        };
        appendViewerMessage(action, true);
        sendToBroadcasterDataChannel('message', action);
    } else {
        popupMessage('toast', 'Video', 'There is no broadcast connected', 'top');
    }
    messageInput.value = '';
}

function appendViewerMessage({ id, messageId, username: from, message, isBroadcaster }, isSelf = false) {
    const timeNow = getTime();
    const msg = document.createElement('div');
    msg.className = 'viewer-msg';
    const time = document.createElement('div');
    time.className = 'viewer-msg-time';
    if (isBroadcaster) {
        const nameSpan = document.createElement('span');
        nameSpan.className = 'viewer-msg-broadcaster';
        nameSpan.innerText = from;
        time.innerText = `${timeNow} - `;
        time.appendChild(nameSpan);
    } else {
        time.innerText = isSelf ? timeNow : `${timeNow} - ${from}`;
    }
    const body = document.createElement('div');
    body.className = 'viewer-msg-text';
    body.innerText = message;
    msg.appendChild(time);
    msg.appendChild(body);
    if (isSelf && id) msg.appendChild(createDeleteMessageButton(() => deleteViewerMessage(id, messageId)));
    viewerMessagesArea.appendChild(msg);
    viewerMessagesArea.scrollTop = viewerMessagesArea.scrollHeight;
    const messageData = {
        time: timeNow,
        from: from,
        message: message,
    };
    allViewerMessages.push(messageData);
    trackChatMessage(msg, id, messageId, messageData);
}

// =====================================================
// Handle window exit
// =====================================================

// iOS Safari has no beforeunload, and a closed page would look like a lost connection
window.addEventListener('pagehide', (event) => {
    if (!event.persisted) socket.close();
});

window.onbeforeunload = () => {
    socket.close();
    if (broadcastingMode === 'sfu') {
        for (const [, consumer] of sfuConsumers) {
            consumer.close();
        }
        sfuConsumers.clear();
        for (const [, producer] of sfuProducers) {
            producer.close();
        }
        sfuProducers.clear();
        if (sfuRecvTransport) sfuRecvTransport.close();
        if (sfuSendTransport) sfuSendTransport.close();
    } else if (peerConnection) {
        peerConnection.close();
    }
    stopSessionTime();
    saveRecording();
    return undefined;
};
