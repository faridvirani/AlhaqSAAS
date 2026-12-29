import {getApp,getApps,initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {getFirestore} from 'firebase/firestore';
import {getDatabase} from 'firebase/database';
import {getAnalytics,isSupported} from 'firebase/analytics';
import {getStorage} from 'firebase/storage';
import {getFunctions} from 'firebase/functions';

export const firebaseConfig={
 apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
 authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
 databaseURL:process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
 projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
 storageBucket:process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
 messagingSenderId:process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
 appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured=Boolean(firebaseConfig.apiKey&&firebaseConfig.projectId&&firebaseConfig.appId);
export const firebaseApp=isFirebaseConfigured?(getApps().length?getApp():initializeApp(firebaseConfig)):null;
export const auth=firebaseApp?getAuth(firebaseApp):null;
export const db=firebaseApp?getFirestore(firebaseApp):null;
export const realtimeDb=firebaseApp?getDatabase(firebaseApp):null;
export const storage=firebaseApp?getStorage(firebaseApp):null;
export const functions=firebaseApp?getFunctions(firebaseApp):null;
export const analyticsPromise=firebaseApp&&typeof window!=='undefined'
 ? isSupported().then(supported=>supported?getAnalytics(firebaseApp):null)
 : Promise.resolve(null);
