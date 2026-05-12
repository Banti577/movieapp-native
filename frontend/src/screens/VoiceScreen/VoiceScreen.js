import React, {
  useState
} from 'react';

import {
  View,
  TextInput,
  Button,
  PermissionsAndroid
} from 'react-native';

import axios from 'axios';

import {
  Voice
} from '@twilio/voice-react-native-sdk';

const voice = new Voice();

// ===================================
// CHANGE THIS IP IF NEEDED
// ===================================

const API_URL =
  'http://10.49.211.1:3000';

const VoiceScreen = () => {

  const [identity, setIdentity] =
    useState('');

  const [callTo, setCallTo] =
    useState('');

  const [token, setToken] =
    useState('');

  // ===================================
  // MICROPHONE PERMISSION
  // ===================================

  const requestPermission =
    async () => {

      try {

        const granted =
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
          );

        console.log(
          'MIC PERMISSION:',
          granted
        );

      } catch (err) {

        console.log(
          'PERMISSION ERROR'
        );

        console.log(err);

      }

    };

  // ===================================
  // REGISTER USER
  // ===================================

  const register =
    async () => {

      try {

        console.log(
          'REGISTER START'
        );

        await requestPermission();

        // ===================================
        // INCOMING CALL LISTENER
        // ===================================

        voice.on(
          'callInvite',
          async (callInvite) => {

            console.log(
              'INCOMING CALL'
            );

            const call =
              await callInvite.accept();

            console.log(
              'CALL ACCEPTED'
            );

            call.on(
              'connected',
              () => {

                console.log(
                  'CALL CONNECTED'
                );

              }
            );

          }
        );

        console.log(
          'REQUESTING TOKEN'
        );

        const response =
          await axios.get(
            `${API_URL}/voice/token?identity=${identity}`
          );

        console.log(
          'TOKEN RECEIVED'
        );

        const twilioToken =
          response.data.token;

        setToken(twilioToken);

        console.log(
          'REGISTERING USER'
        );

        await voice.register(
          twilioToken
        );

        console.log(
          'REGISTER SUCCESS'
        );

      } catch (err) {

        console.log(
          'REGISTER ERROR'
        );

        console.log(err);

      }

    };

  // ===================================
  // MAKE CALL
  // ===================================

  const makeCall =
    async () => {

      try {

        console.log(
          'CALL START'
        );

        console.log(
          'CALL TO:',
          callTo
        );

        const call =
          await voice.connect(
            token,
            {
              To: callTo
            }
          );

        console.log(
          'CALLING...'
        );

        call.on(
          'connected',
          () => {

            console.log(
              'OUTGOING CONNECTED'
            );

          }
        );

      } catch (err) {

        console.log(
          'CALL ERROR'
        );

        console.log(err);

      }

    };

  return (

    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        padding: 20
      }}
    >

      <TextInput
        placeholder="Identity"
        value={identity}
        onChangeText={setIdentity}
        style={{
          borderWidth: 1,
          marginBottom: 20,
          padding: 10,
          borderRadius: 10
        }}
      />

      <Button
        title="Register"
        onPress={register}
      />

      <TextInput
        placeholder="Call To"
        value={callTo}
        onChangeText={setCallTo}
        style={{
          borderWidth: 1,
          marginTop: 20,
          marginBottom: 20,
          padding: 10,
          borderRadius: 10
        }}
      />

      <Button
        title="Make Call"
        onPress={makeCall}
      />

    </View>

  );

};

export default VoiceScreen;