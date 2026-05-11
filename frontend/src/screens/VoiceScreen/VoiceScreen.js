import React, {
  useEffect,
  useState
} from 'react';

import {
  ActivityIndicator,
  View,
  TextInput,
  Button,
  Text,
  PermissionsAndroid,
  Alert,
  Platform
} from 'react-native';

import axios from 'axios';

import {
  Call,
  Voice 
} from '@twilio/voice-react-native-sdk';

const voice = new Voice();

const API_BASE_URL =
 'http://10.49.211.1:3000';

const VoiceScreen = () => {

  const [identity, setIdentity] =
    useState('');

  const [callTo, setCallTo] =
    useState('+919770606527');

  const [token, setToken] =

    useState('');

  const [status, setStatus] =
    useState('Not registered');

  const [isRegistering, setIsRegistering] =
    useState(false);

  const [isCalling, setIsCalling] =
    useState(false);

  useEffect(
    () => {

      const handleCallInvite =
        (callInvite) => {

          console.log(
            'Incoming Call'
          );

          Alert.alert(
            'Incoming Call',
            'Accepting call automatically'
          );

          callInvite.accept();

        };

      const handleRegistered =
        () => {

          setStatus('Registered');

        };

      const handleError =
        (error) => {

          console.log(
            'VOICE ERROR:',
            error
          );

          setStatus(
            getErrorMessage(error)
          );

        };

      voice.on(
        Voice.Event.CallInvite,
        handleCallInvite
      );

      voice.on(
        Voice.Event.Registered,
        handleRegistered
      );

      voice.on(
        Voice.Event.Error,
        handleError
      );

      return () => {

        voice.removeListener(
          Voice.Event.CallInvite,
          handleCallInvite
        );

        voice.removeListener(
          Voice.Event.Registered,
          handleRegistered
        );

        voice.removeListener(
          Voice.Event.Error,
          handleError
        );

      };

    },
    []
  );

  // =========================
  // Request Microphone Permission
  // =========================

  const requestPermissions =
    async () => {

      try {

        if (Platform.OS !== 'android') {

          return true;

        }

        const microphoneGranted =
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            {
              title: 'Microphone Permission',
              message: 'Microphone access is required for voice calls.',
              buttonPositive: 'Allow',
              buttonNegative: 'Deny'
            }
          );

        console.log(
          'Permission:',
          microphoneGranted
        );

        if (microphoneGranted !== PermissionsAndroid.RESULTS.GRANTED) {

          return false;

        }

        if (
          Platform.Version >= 33 &&
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        ) {

          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );

        }

        return true;

      } catch (err) {

        console.log(
          'Permission Error:',
          err
        );

        return false;

      }

    };

  // =========================
  // Register User To Twilio
  // =========================

  const registerUser =
    async () => {

      try {

        if (!identity.trim()) {

          Alert.alert(
            'Identity required',
            'Enter your identity before registering.'
          );

          return;

        }

        setIsRegistering(true);
        setStatus('Requesting microphone permission');

        console.log('STEP 1');

        const hasPermission =
          await requestPermissions();

        if (!hasPermission) {

          setStatus('Microphone permission denied');

          Alert.alert(
            'Permission denied',
            'Please allow microphone access to use voice calls.'
          );

          return;

        }

        console.log('STEP 2');

        setStatus('Fetching Twilio token');

        const response =
          await axios.get(
            `${API_BASE_URL}/voice/token`,
            {
              params: {
                identity: identity.trim()
              },
              timeout: 10000
            }
          );

        console.log('STEP 3');

        const twilioToken =
          response.data.token;

        if (!twilioToken) {

          throw new Error(
            'Token endpoint did not return response.data.token'
          );

        }

        console.log(
          'TOKEN RECEIVED'
        );

        setToken(twilioToken);

        console.log('STEP 4');

        if (!response.data.hasPushCredential) {

          setStatus('Token ready for outgoing calls');

          console.log(
            'Push credential is not configured. Incoming call registration skipped.'
          );

          Alert.alert(
            'Ready to call',
            'Outgoing calls are ready. Incoming calls need a Twilio CR push credential later.'
          );

          return;

        }

        setStatus('Registering with Twilio');

        await voice.register(
          twilioToken
        );

        console.log(
          'REGISTER SUCCESS'
        );

        Alert.alert(
          'Success',
          'User Registered'
        );

      } catch (err) {

        console.log(
          'REGISTER ERROR'
        );

        console.log(err);

        const message =
          getErrorMessage(err);

        setStatus(message);

        Alert.alert(
          'Register failed',
          message
        );

      } finally {

        setIsRegistering(false);

      }

    };

  // =========================
  // Make Call
  // =========================

  const makeCall =
    async () => {

      try {

        if (!token) {

          Alert.alert(
            'Register first',
            'Register with Twilio before making a call.'
          );

          return;

        }

        if (!callTo.trim()) {

          Alert.alert(
            'Call target required',
            'Enter the identity or number to call.'
          );

          return;

        }

        setIsCalling(true);
        setStatus('Starting call');

        console.log(
          'CALL STARTING'
        );

        const call =
          await voice.connect(
            token,
            {
              params: {
                To: callTo.trim()
              }
            }
          );

        call.on(
          Call.Event.Connected,
          () => setStatus('Call connected')
        );

        call.on(
          Call.Event.Disconnected,
          () => setStatus('Call disconnected')
        );

        console.log(
          'CALL CONNECTED'
        );

      } catch (err) {

        console.log(
          'CALL ERROR'
        );

        console.log(err);

        const message =
          getErrorMessage(err);

        setStatus(message);

        Alert.alert(
          'Call failed',
          message
        );

      } finally {

        setIsCalling(false);

      }

    };

  return (

    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20
      }}
    >

      <Text
        style={{
          fontSize: 22,
          marginBottom: 30
        }}
      >
        Twilio Voice Test
      </Text>

      <Text
        style={{
          width: '100%',
          marginBottom: 20,
          textAlign: 'center'
        }}
      >
        {status}
      </Text>

      {/* =========================
          Your Identity
      ========================= */}

      <TextInput
        placeholder="Your Identity"
        value={identity}
        onChangeText={setIdentity}
        style={{
          borderWidth: 1,
          width: '100%',
          marginBottom: 20,
          padding: 12,
          borderRadius: 10
        }}
      />

      <Button
        title={isRegistering ? 'Registering...' : 'Register'}
        onPress={registerUser}
        disabled={isRegistering}
      />

      {
        isRegistering ? (
          <ActivityIndicator
            style={{
              marginTop: 12
            }}
          />
        ) : null
      }

      {/* =========================
          Call To
      ========================= */}

      <TextInput
        placeholder="Call To"
        value={callTo}
        onChangeText={setCallTo}
        style={{
          borderWidth: 1,
          width: '100%',
          marginTop: 30,
          marginBottom: 20,
          padding: 12,
          borderRadius: 10
        }}
      />

      <Button
        title={isCalling ? 'Calling...' : 'Make Call'}
        onPress={makeCall}
        disabled={isCalling}
      />

    </View>

  );

};

const getErrorMessage =
  (error) => {

    if (!error) {

      return 'Unknown error';

    }

    if (error.response?.data?.message) {

      return error.response.data.message;

    }

    if (error.response?.data?.error) {

      return error.response.data.error;

    }

    if (error.message) {

      return error.message;

    }

    return String(error);

  };

export default VoiceScreen;
