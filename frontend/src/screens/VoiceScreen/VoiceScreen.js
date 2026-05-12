/**
 * VoiceScreen.jsx — Twilio Voice React Native
 * Fixed: No hook ordering issues, all hooks at top level
 *
 * Install:
 *   npm install @twilio/voice-react-native-sdk axios
 *   npm install @react-native-firebase/app @react-native-firebase/messaging
 */

import React, {
    useState,
    useEffect,
    useRef,
    useCallback,
} from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    PermissionsAndroid,
    Platform,
    Alert,
    ScrollView,
    AppState,
} from 'react-native';
import axios from 'axios';
import { Voice } from '@twilio/voice-react-native-sdk';
import messaging from '@react-native-firebase/messaging';

// ── Change this to your server IP ─────────────────────────────
const API_URL = 'http://192.168.0.99:3000';
// ──────────────────────────────────────────────────────────────

const voice = new Voice();

// =============================================================
const VoiceScreen = () => {

    // ── 1. ALL useState — sabse pehle ──────────────────────────
    const [identity, setIdentity] = useState('');
    const [callTo, setCallTo] = useState('');
    const [status, setStatus] = useState('idle');
    const [logs, setLogs] = useState([]);
    const [isMuted, setIsMuted] = useState(false);
    const [isSpeaker, setIsSpeaker] = useState(true);
    const [callerName, setCallerName] = useState('');

    // ── 2. ALL useRef ───────────────────────────────────────────
    const activeCallRef = useRef(null);
    const callInviteRef = useRef(null);
    const tokenRef = useRef('');
    const statusRef = useRef('idle');
    const appStateRef = useRef(AppState.currentState);

    // ── 3. ALL useCallback ─────────────────────────────────────

    const log = useCallback((msg) => {
        console.log('[Voice]', msg);
        setLogs(prev => [
            `[${new Date().toLocaleTimeString()}] ${msg}`,
            ...prev.slice(0, 49),
        ]);
    }, []);

    const updateStatus = useCallback((s) => {
        statusRef.current = s;
        setStatus(s);
    }, []);

    const resetCallState = useCallback(() => {
        activeCallRef.current = null;
        callInviteRef.current = null;
        setIsMuted(false);
        setCallerName('');
        statusRef.current = 'registered';
        setStatus('registered');
    }, []);

    const attachCallListeners = useCallback((call) => {
        call.on('connected', () => {
            updateStatus('connected');
            log('✅ Call connected!');
        });
        call.on('reconnecting', () => log('🔄 Reconnecting...'));
        call.on('reconnected', () => log('✅ Reconnected'));
        call.on('disconnected', () => {
            log('🔴 Call ended');
            resetCallState();
        });
        call.on('failed', (err) => {
            log('❌ Call failed: ' + (err?.message || String(err)));
            resetCallState();
        });
    }, [log, updateStatus, resetCallState]);

    const requestPermissions = useCallback(async () => {
        if (Platform.OS !== 'android') {
            const auth = await messaging().requestPermission();
            const ok =
                auth === messaging.AuthorizationStatus.AUTHORIZED ||
                auth === messaging.AuthorizationStatus.PROVISIONAL;
            log(ok ? '✅ Notification permission granted' : '❌ Notification denied');
            return ok;
        }
        try {
            const perms = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
            if (Platform.Version >= 31) perms.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
            if (Platform.Version >= 33) perms.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
            const results = await PermissionsAndroid.requestMultiple(perms);
            const micOk = results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === 'granted';
            log(micOk ? '✅ Mic granted' : '❌ Mic denied');
            if (!micOk) return false;
            await messaging().requestPermission();
            return true;
        } catch (e) {
            log('❌ Permission error: ' + e.message);
            return false;
        }
    }, [log]);

    const register = useCallback(async () => {
        if (!identity.trim()) {
            Alert.alert('Error', 'Identity daalo pehle');
            return;
        }
        try {
            updateStatus('registering');
            log('🔄 Register start...');

            const ok = await requestPermissions();
            if (!ok) { updateStatus('idle'); return; }

            // FCM token
            let fcmToken = null;
            try {
                fcmToken = await messaging().getToken();
                log('✅ FCM token: ' + fcmToken.substring(0, 20) + '...');
            } catch (e) {
                log('⚠️ FCM token error: ' + e.message);
            }

            // Twilio token from server
            log('🌐 Fetching Twilio token...');
            const res = await axios.get(
                `${API_URL}/voice/token?identity=${encodeURIComponent(identity.trim())}`
            );
            const twilioToken = res.data.token;
            if (!twilioToken) throw new Error('Server ne token nahi diya');
            tokenRef.current = twilioToken;
            log('✅ Twilio token mila');

            // Register — ONE call only
            if (fcmToken) {
                await voice.register(twilioToken, { fcmToken });
                log('✅ Registered with FCM push 🔔');
            } else {
                await voice.register(twilioToken);
                log('✅ Registered (no push)');
            }

            updateStatus('registered');
            log('🎉 Ready! Incoming calls aa sakti hain');

        } catch (err) {
            updateStatus('idle');
            const msg = err?.response?.data?.error || err.message || 'Unknown error';
            log('❌ Register error: ' + msg);
            Alert.alert('Register Failed', msg);
        }
    }, [identity, log, updateStatus, requestPermissions]);

    const acceptCall = useCallback(async () => {
        if (!callInviteRef.current) { log('❌ No incoming call'); return; }
        try {
            log('📞 Accepting call...');
            updateStatus('connected');
            const call = await callInviteRef.current.accept();
            activeCallRef.current = call;
            callInviteRef.current = null;
            setIsMuted(false);
            try { await call.setSpeaker(true); setIsSpeaker(true); } catch (_) { }
            attachCallListeners(call);
            log('✅ Call accepted!');
        } catch (e) {
            log('❌ Accept error: ' + e.message);
            updateStatus('registered');
        }
    }, [log, updateStatus, attachCallListeners]);

    const rejectCall = useCallback(() => {
        try { callInviteRef.current?.reject(); } catch (_) { }
        callInviteRef.current = null;
        setCallerName('');
        updateStatus('registered');
        log('❌ Call rejected');
    }, [log, updateStatus]);

    const makeCall = useCallback(async () => {
        if (!callTo.trim()) { Alert.alert('Error', 'Kisko call karna hai?'); return; }
        if (!tokenRef.current) { Alert.alert('Error', 'Pehle Register karo'); return; }
        try {
            updateStatus('calling');
            setIsMuted(false);
            log('📞 Calling: ' + callTo.trim());
            const call = await voice.connect(tokenRef.current, {
                params: { To: callTo.trim() },
            });
            activeCallRef.current = call;
            log('🔄 Ringing...');
            try { await call.setSpeaker(true); setIsSpeaker(true); } catch (_) { }
            attachCallListeners(call);
        } catch (err) {
            updateStatus('registered');
            log('❌ makeCall error: ' + err.message);
            Alert.alert('Call Error', err.message);
        }
    }, [callTo, log, updateStatus, attachCallListeners]);

    const toggleMute = useCallback(async () => {
        if (!activeCallRef.current) return;
        try {
            const next = !isMuted;
            await activeCallRef.current.mute(next);
            setIsMuted(next);
            log(next ? '🔇 Muted' : '🎤 Unmuted');
        } catch (e) { log('❌ Mute error: ' + e.message); }
    }, [isMuted, log]);

    const toggleSpeaker = useCallback(async () => {
        if (!activeCallRef.current) return;
        try {
            const next = !isSpeaker;
            await activeCallRef.current.setSpeaker(next);
            setIsSpeaker(next);
            log(next ? '🔊 Speaker ON' : '🔈 Earpiece');
        } catch (e) { log('❌ Speaker error: ' + e.message); }
    }, [isSpeaker, log]);

    const hangUp = useCallback(() => {
        try { activeCallRef.current?.disconnect(); } catch (_) { }
        resetCallState();
        log('📵 Call ended');
    }, [log, resetCallState]);

    const unregister = useCallback(async () => {
        if (!tokenRef.current) return;
        try {
            await voice.unregister(tokenRef.current);
            tokenRef.current = '';
            updateStatus('idle');
            log('👋 Unregistered');
        } catch (e) { log('❌ Unregister error: ' + e.message); }
    }, [log, updateStatus]);

    // ── 4. useEffect — ALWAYS last hook, after all useCallback ─
    useEffect(() => {
        voice.on('callInvite', (callInvite) => {
            const from = callInvite.from || 'Unknown';
            log('📲 Incoming from: ' + from);
            setCallerName(from);
            callInviteRef.current = callInvite;
            statusRef.current = 'incoming';
            setStatus('incoming');
        });

        voice.on('cancelledCallInvite', () => {
            log('📵 Caller cancelled');
            callInviteRef.current = null;
            setCallerName('');
            if (statusRef.current === 'incoming') {
                statusRef.current = 'registered';
                setStatus('registered');
            }
        });

        const unsubFCM = messaging().onMessage(async () => {
            log('🔔 FCM message (foreground)');
        });

        const appStateSub = AppState.addEventListener('change', (next) => {
            appStateRef.current = next;
        });

        return () => {
            voice.removeAllListeners();
            unsubFCM();
            appStateSub.remove();
            try { activeCallRef.current?.disconnect(); } catch (_) { }
        };
    }, [log]);

    // ── 5. Derived values — NO hooks below this line ───────────
    const statusColor = {
        idle: '#888',
        registering: '#f59e0b',
        registered: '#22c55e',
        calling: '#3b82f6',
        connected: '#22c55e',
        incoming: '#a855f7',
    }[status] ?? '#888';

    const isInCall = status === 'calling' || status === 'connected';
    const isIncoming = status === 'incoming';
    const isIdle = status === 'idle';
    const isRegistering = status === 'registering';
    const isRegistered = status === 'registered';

    // ── 6. RENDER ──────────────────────────────────────────────
    return (
        <View style={styles.container}>

            <Text style={styles.title}>🎤 Twilio Voice</Text>

            {/* Status Badge */}
            <View style={[
                styles.statusBadge,
                { backgroundColor: statusColor + '22', borderColor: statusColor },
            ]}>
                <Text style={[styles.statusText, { color: statusColor }]}>
                    {status.toUpperCase()}
                </Text>
            </View>

            {/* ── INCOMING CALL ── */}
            {isIncoming && (
                <View style={styles.incomingBox}>
                    <Text style={styles.bigIcon}>📲</Text>
                    <Text style={styles.incomingTitle}>Incoming Call</Text>
                    <Text style={styles.incomingCaller}>{callerName || 'Unknown'}</Text>
                    <View style={styles.row}>
                        <TouchableOpacity style={[styles.roundBtn, styles.btnReject]} onPress={rejectCall}>
                            <Text style={styles.roundIcon}>📵</Text>
                            <Text style={styles.roundLabel}>Reject</Text>
                        </TouchableOpacity>
                        <View style={{ width: 40 }} />
                        <TouchableOpacity style={[styles.roundBtn, styles.btnAccept]} onPress={acceptCall}>
                            <Text style={styles.roundIcon}>📞</Text>
                            <Text style={styles.roundLabel}>Accept</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* ── ACTIVE CALL ── */}
            {isInCall && (
                <View style={styles.activeBox}>
                    <Text style={styles.bigIcon}>{status === 'calling' ? '🔄' : '✅'}</Text>
                    <Text style={styles.activeTitle}>
                        {status === 'calling' ? 'Calling...' : 'Connected'}
                    </Text>
                    <Text style={styles.activeName}>{callTo || callerName}</Text>
                    <View style={styles.row}>
                        <TouchableOpacity
                            style={[styles.roundBtn, isMuted ? styles.btnPurple : null]}
                            onPress={toggleMute}
                        >
                            <Text style={styles.roundIcon}>{isMuted ? '🔇' : '🎤'}</Text>
                            <Text style={styles.roundLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={[styles.roundBtn, styles.btnReject]} onPress={hangUp}>
                            <Text style={styles.roundIcon}>📵</Text>
                            <Text style={styles.roundLabel}>End</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.roundBtn, isSpeaker ? styles.btnPurple : null]}
                            onPress={toggleSpeaker}
                        >
                            <Text style={styles.roundIcon}>{isSpeaker ? '🔊' : '🔈'}</Text>
                            <Text style={styles.roundLabel}>{isSpeaker ? 'Speaker' : 'Ear'}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* ── REGISTER / DIAL FORM ── */}
            {(isIdle || isRegistering || isRegistered) && (
                <View>
                    <Text style={styles.label}>Meri Identity</Text>
                    <TextInput
                        style={[styles.input, !isIdle && { opacity: 0.5 }]}
                        placeholder="e.g. alice"
                        placeholderTextColor="#555"
                        value={identity}
                        onChangeText={setIdentity}
                        editable={isIdle}
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    {isIdle && (
                        <TouchableOpacity style={[styles.btn, styles.btnBlue]} onPress={register}>
                            <Text style={styles.btnText}>📡 Register</Text>
                        </TouchableOpacity>
                    )}

                    {isRegistering && (
                        <View style={[styles.btn, styles.btnGray]}>
                            <Text style={styles.btnText}>⏳ Registering...</Text>
                        </View>
                    )}

                    {isRegistered && (
                        <>
                            <Text style={styles.label}>Call Kisko Karna Hai</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. bob  or  +919876543210"
                                placeholderTextColor="#555"
                                value={callTo}
                                onChangeText={setCallTo}
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                            <TouchableOpacity style={[styles.btn, styles.btnGreen]} onPress={makeCall}>
                                <Text style={styles.btnText}>📞 Call {callTo || '...'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.btn, styles.btnGray]} onPress={unregister}>
                                <Text style={[styles.btnText, { fontSize: 13 }]}>👋 Unregister</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </View>
            )}

            {/* ── LOGS ── */}
            <Text style={styles.logTitle}>📋 Logs</Text>
            <ScrollView style={styles.logBox}>
                {logs.length === 0
                    ? <Text style={styles.logLine}>Register karo shuru karne ke liye...</Text>
                    : logs.map((l, i) => <Text key={i} style={styles.logLine}>{l}</Text>)
                }
            </ScrollView>

        </View>
    );
};

export default VoiceScreen;

// ── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f0f1a',
        padding: 20,
        paddingTop: 50,
    },
    title: {
        fontSize: 26,
        fontWeight: 'bold',
        color: '#fff',
        textAlign: 'center',
        marginBottom: 16,
    },
    statusBadge: {
        alignSelf: 'center',
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 6,
        marginBottom: 20,
    },
    statusText: { fontWeight: 'bold', fontSize: 13, letterSpacing: 1 },
    label: { color: '#aaa', fontSize: 13, marginBottom: 6, marginTop: 8 },
    input: {
        backgroundColor: '#1e1e2e',
        color: '#fff',
        borderRadius: 10,
        padding: 12,
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#333',
        marginBottom: 12,
    },
    btn: { borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 10 },
    btnBlue: { backgroundColor: '#3b82f6' },
    btnGreen: { backgroundColor: '#22c55e' },
    btnGray: { backgroundColor: '#333' },
    btnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },

    incomingBox: {
        backgroundColor: '#1a1a2e',
        borderRadius: 20,
        padding: 28,
        alignItems: 'center',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#a855f7',
    },
    bigIcon: { fontSize: 56, marginBottom: 8 },
    incomingTitle: { color: '#a855f7', fontSize: 16, fontWeight: 'bold', marginBottom: 6 },
    incomingCaller: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 28 },

    activeBox: {
        backgroundColor: '#1a2e1a',
        borderRadius: 20,
        padding: 28,
        alignItems: 'center',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#22c55e',
    },
    activeTitle: { color: '#22c55e', fontSize: 16, fontWeight: 'bold', marginBottom: 6 },
    activeName: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 28 },

    roundBtn: {
        width: 70,
        height: 70,
        borderRadius: 35,
        backgroundColor: '#2a2a3e',
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnAccept: { backgroundColor: '#22c55e' },
    btnReject: { backgroundColor: '#ef4444' },
    btnPurple: { backgroundColor: '#7c3aed' },
    roundIcon: { fontSize: 26 },
    roundLabel: { color: '#aaa', fontSize: 9, marginTop: 2 },

    logTitle: { color: '#aaa', fontSize: 13, marginTop: 8, marginBottom: 6 },
    logBox: {
        flex: 1,
        backgroundColor: '#1e1e2e',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#333',
    },
    logLine: {
        color: '#7DF9AA',
        fontSize: 11,
        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
        marginBottom: 3,
    },
});