// Prueba los recordatorios de functions/index.js con dobles de Firestore y de
// mensajería: no manda nada ni necesita credenciales. Desde la raíz:
//   node scripts/test-functions.js
const assert = require('assert');
const Module = require('module');
const path = require('path');

const sent = [];
let tokenDocs = [];
let item;

const tokensRef = {
    get: async () => ({ empty: !tokenDocs.length, docs: tokenDocs.map(t => ({ id: t.id, data: () => t })) }),
    doc: () => ({ delete: async () => {} }),
};
// Cualquier ruta llega a pushTokens (dispositivos) o a settings (sin datos).
const walk = () => ({
    collection: (name) => name === 'pushTokens' ? tokensRef : walk(),
    doc: () => walk(),
    get: async () => ({ exists: false, data: () => ({}) }),
});
const db = {
    collection: () => walk(),
    collectionGroup: () => ({ where: () => ({ get: async () => {
        const doc = { ref: { path: 'artifacts/x/users/u1/checklistItems/i1', update: async () => {} }, data: () => item };
        return { empty: false, forEach: fn => [doc].forEach(fn) };
    } }) }),
};

const fakes = {
    'firebase-admin/app': { initializeApp: () => {} },
    'firebase-admin/firestore': { getFirestore: () => db },
    'firebase-admin/messaging': { getMessaging: () => ({ sendEachForMulticast: async (message) => {
        sent.push(message);
        return { responses: message.tokens.map(() => ({ success: true })) };
    } }) },
    'firebase-functions/v2/scheduler': { onSchedule: (_schedule, handler) => handler },
    'firebase-functions': { logger: { warn: () => {} } },
};
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    return fakes[request] || originalLoad.call(this, request, ...rest);
};
const functions = require(path.resolve(__dirname, '../functions/index.js'));

const nowHHMM = () => new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(new Date());

async function run(tokens) {
    sent.length = 0;
    tokenDocs = tokens;
    item = { text: 'TEXTO-PRIVADO', completed: false, reminderTime: nowHHMM() };
    await functions.checklistReminders();
    return sent.map(m => ({ tokens: m.tokens, body: m.notification.body }));
}

(async () => {
    const generic = 'Tenés una tarea pendiente.';
    assert.deepStrictEqual(await run([{ id: 'viejo' }, { id: 'apagado', showDetail: false }]),
        [{ tokens: ['viejo', 'apagado'], body: generic }]);
    console.log('ok    sin preferencia o apagada: el texto de la tarea no sale del servidor');

    assert.deepStrictEqual(await run([{ id: 'apagado', showDetail: false }, { id: 'encendido', showDetail: true }]),
        [{ tokens: ['apagado'], body: generic }, { tokens: ['encendido'], body: 'TEXTO-PRIVADO' }]);
    console.log('ok    cada dispositivo recibe según su elección');

    assert.deepStrictEqual(await run([]), []);
    console.log('ok    sin dispositivos no se manda nada');
})().catch(error => { console.error('FALLA', error.message); process.exit(1); });
