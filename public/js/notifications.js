// =================================================================================
// PERMISO DE NOTIFICACIONES DEL NAVEGADOR (usado por Pomodoro)
// =================================================================================
let granted = false;

export async function requestNotificationPermission() {
    if (!("Notification" in window)) return;
    if (Notification.permission === 'granted') {
        granted = true;
    } else if (Notification.permission !== 'denied') {
        const permission = await Notification.requestPermission();
        granted = permission === 'granted';
    }
}

export function isNotificationPermissionGranted() {
    return granted;
}

// Si los avisos de tareas muestran el texto. Apagado por defecto; se guarda por
// usuario en este dispositivo, así otra cuenta no hereda la elección.
const detailKey = (uid) => `notifyDetail:${uid}`;

export function isTaskDetailEnabled(uid) {
    return localStorage.getItem(detailKey(uid)) === 'true';
}

export function setTaskDetailEnabled(uid, enabled) {
    localStorage.setItem(detailKey(uid), String(enabled));
}
