import React from 'react';

import firebase from '@react-native-firebase/app';

import { Provider } from 'react-redux';

import { store } from './redux/store';

import MainApp from './MainApp';

console.log(firebase.app());

function App() {

  return (

    <Provider store={store}>

      <MainApp />

    </Provider>
  );
}

export default App;