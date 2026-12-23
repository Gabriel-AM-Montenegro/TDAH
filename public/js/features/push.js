// =================================================================================
// NOTIFICACIONES PUSH REALES: recordatorios de Checklist y "Pomodoro terminado"
// que llegan aunque la app esté cerrada (las Cloud Functions en functions/
// son las que efectivamente los mandan; acá solo se registra el dispositivo).
// =================================================================================
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getToken, deleteToken } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging.js";
import { messaging, publicDataDocId } from '../firebase.js';
import { isTaskDetailEnabled, setTaskDetailEnabled } from '../notifications.js';
import { showTempMessage } from '../ui.js';

// Clave pública VAPID del proyecto (Firebase Console → Project Settings →
// Cloud Messaging → Web Push certificates). No es un secreto — identifica
// al proyecto, no autoriza nada por sí sola — mismo criterio que el resto
// de las claves públicas ya en el código (Google/Microsoft Client ID).
const VAPID_KEY = 'BC8amjDsCr3SOKUxSzLBnVPeWxEnb6MJYVqKid3tHV1odzmDl2wxz_RAmehz73o4sVAzWat9xB07eiYe63ab80Y';

const PUSH_TOKEN_KEY = 'pushTokenId';
const UNLINK_TIMEOUT_MS = 3000;
// Se activa al cerrar sesión: un registro que quedó a mitad de camino no debe
// volver a asociar el dispositivo a la cuenta que está saliendo.
let unlinking = false;

const withTimeout = (promise) => Promise.race([
    promise,
    new Promise(resolve => setTimeout(resolve, UNLINK_TIMEOUT_MS))
]);

// Sin red igual se puede salir: la suscripción local se anula de todos modos,
// así que el dispositivo deja de recibir aunque quede el documento en el server.
export async function unlinkPushDevice(db, userId) {
    unlinking = true;
    document.getElementById('enable-push-btn')?.remove();
    if (!messaging || !userId || !('serviceWorker' in navigator)) return;
    try {
        const token = localStorage.getItem(PUSH_TOKEN_KEY);
        if (token) {
            await withTimeout(deleteDoc(doc(db, 'artifacts', publicDataDocId, 'users', userId, 'pushTokens', token)));
            localStorage.removeItem(PUSH_TOKEN_KEY);
        }
        await withTimeout(deleteToken(messaging).catch(error => console.warn('Push: deleteToken falló:', error)));
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) await withTimeout(subscription.unsubscribe());
    } catch (error) {
        console.warn('Push: no se pudo desvincular el dispositivo:', error);
    }
}

async function registerToken(db, userId) {
    try {
        const registration = await navigator.serviceWorker.ready;
        const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
        if (!token) {
            console.warn('Push: getToken() devolvió vacío.');
            return;
        }
        if (unlinking) return;
        localStorage.setItem(PUSH_TOKEN_KEY, token);

        const tokenRef = doc(db, 'artifacts', publicDataDocId, 'users', userId, 'pushTokens', token);
        await setDoc(tokenRef, {
            createdAt: serverTimestamp(),
            userAgent: navigator.userAgent,
            showDetail: isTaskDetailEnabled(userId)
        }, { merge: true });

        const settingsRef = doc(db, 'artifacts', publicDataDocId, 'users', userId, 'settings', 'appSettings');
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await setDoc(settingsRef, { timezone }, { merge: true });
    } catch (error) {
        // No es crítico para el resto de la app — solo significa que esta
        // sesión no va a recibir push reales, sigue funcionando todo igual.
        console.warn('Push: error al registrar token:', error?.code || error?.message || error);
    }
}

// Safari (incluida la PWA standalone de iOS) solo muestra el diálogo nativo
// de permiso de notificaciones si Notification.requestPermission() se llama
// DENTRO del handler de un tap/click real del usuario — llamado desde
// initPush() (disparado por onAuthStateChanged, varios pasos async después
// de cualquier tap) la promesa se resuelve sola sin mostrar nada, dejando el
// permiso en "default" para siempre. Por eso hace falta este botón visible.
function showEnablePushButton(db, userId) {
    if (document.getElementById('enable-push-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'enable-push-btn';
    btn.type = 'button';
    btn.textContent = '🔔 Activar notificaciones';
    btn.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:99998;background:#4F46E5;color:white;border:none;padding:12px 20px;border-radius:999px;font-weight:600;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,0.3);';
    btn.onclick = async () => {
        btn.remove();
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
            await registerToken(db, userId);
        }
    };
    document.body.appendChild(btn);
}

// La elección viaja en el registro del dispositivo: Functions necesita saberla
// para no mandar el texto a quien no lo pidió.
function wireDetailToggle(db, userId) {
    const toggle = document.getElementById('notify-detail-toggle');
    if (!toggle) return;
    toggle.checked = isTaskDetailEnabled(userId);
    toggle.onchange = async () => {
        setTaskDetailEnabled(userId, toggle.checked);
        const token = localStorage.getItem(PUSH_TOKEN_KEY);
        if (!token) return; // sin push en este dispositivo: solo aplica a los avisos locales
        try {
            const tokenRef = doc(db, 'artifacts', publicDataDocId, 'users', userId, 'pushTokens', token);
            await updateDoc(tokenRef, { showDetail: toggle.checked });
        } catch (error) {
            console.warn('Push: no se pudo guardar la preferencia:', error);
            showTempMessage('No se pudo guardar la preferencia. Probá de nuevo.', 'error');
        }
    };
}

export async function initPush(db, userId) {
    wireDetailToggle(db, userId);
    if (!messaging) {
        console.warn('Push: "messaging" no inicializado (ver consola al cargar la app, buscar "getMessaging").');
        return;
    }
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        console.warn('Push: este navegador no tiene Notification API o Service Worker.');
        return;
    }

    if (Notification.permission === 'granted') {
        await registerToken(db, userId);
        return;
    }
    if (Notification.permission === 'denied') {
        console.warn('Push: permiso de notificaciones denegado anteriormente (no se puede volver a pedir solo).');
        return;
    }

    // 'default': mostrar el botón, no pedir el permiso automáticamente.
    showEnablePushButton(db, userId);
}
