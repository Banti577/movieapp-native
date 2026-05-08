import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";


import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import auth from '@react-native-firebase/auth';
import { setUser, clearUser } from './redux/slices/authSlice';

import SearchPage from './src/screens/SearchPage/SearchPage';
import Login from './src/screens/auth/Login';
import Register from './src/screens/auth/Register';
import HomeScreen from "./HomeScreen";

const Stack = createNativeStackNavigator();

function MainApp() {

    const dispatch = useDispatch();

    const user =
        useSelector(
            (store: any) => store.auth.user
        );

    console.log('got user in condition is', user)

    useEffect(() => {

        const unsubscribe =
            auth().onAuthStateChanged(
                async user => {

                    if (user) {

                        const token =
                            await user.getIdToken();

                        dispatch(setUser({

                            uid: user.uid,

                            email: user.email,

                            name: user.displayName,

                            token,

                        }));

                    } else {

                        dispatch(clearUser());
                    }
                });

        return unsubscribe;

    }, []);



    return (

        <NavigationContainer>

            <Stack.Navigator
                screenOptions={{
                    headerShown: false
                }}
            >

                {
                    user.isAuthenticated ? (

                        <>
                            <Stack.Screen
                                name="Home"
                                component={HomeScreen}
                            />

                            <Stack.Screen
                                name="SearchPage"
                                component={SearchPage}
                            />
                        </>

                    ) : (

                        <>
                            <Stack.Screen
                                name="Login"
                                component={Login}
                            />

                            <Stack.Screen
                                name="Register"
                                component={Register}
                            />
                        </>
                    )
                }

            </Stack.Navigator>

        </NavigationContainer>
    );
}

export default MainApp;