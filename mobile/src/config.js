// Where the app finds the API. Nobody using the app ever sees this.
//  1. EXPO_PUBLIC_API_URL, if set (for a deployed server, e.g. https://portal.yourschool.edu)
//  2. Otherwise the same computer that is running Expo, on port 3000. This is automatic:
//     `npm start` at the project root runs the API and Expo on the same computer.
import Constants from 'expo-constants';

const devHost = (Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '').split(':')[0];
export const SERVER_URL = process.env.EXPO_PUBLIC_API_URL || (devHost ? `http://${devHost}:3000` : 'http://localhost:3000');
