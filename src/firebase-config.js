// Configuración web del proyecto de Firebase (Consola > Configuración del
// proyecto > Tus apps > Web). Estos valores no son secretos: la seguridad la
// dan las reglas de Firestore (firestore.rules). Con `null`, la app guarda
// solo en este navegador.
export const firebaseConfig = {
  apiKey: 'AIzaSyB66gP81gEbC4oInuTGsUVI3Cl2Df2um3E',
  authDomain: 'liga-commander-xzhe6.firebaseapp.com',
  projectId: 'liga-commander-xzhe6',
  storageBucket: 'liga-commander-xzhe6.firebasestorage.app',
  messagingSenderId: '749971741961',
  appId: '1:749971741961:web:b3e58303e490ece264c7d8',
};

// Espacio compartido de la liga dentro de Firestore.
export const SPACE_ID = 'principal';
