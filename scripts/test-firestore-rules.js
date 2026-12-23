// Pruebas de firestore.rules contra el emulador, sin dependencias. Desde la raíz:
//   firebase emulators:exec --only firestore --project demo-neurokit "node scripts/test-firestore-rules.js"
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host) { console.error('Solo corre contra el emulador (ver comentario de arriba).'); process.exit(1); }

const PROJECT = 'demo-neurokit';
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = uid => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    sub: uid, user_id: uid, aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`,
    iat: 0, exp: 9999999999, firebase: { sign_in_provider: 'anonymous' }
})}.`;

const value = v => {
    if (v === null) return { nullValue: null };
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return { integerValue: String(v) };
    if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
    return { stringValue: v };
};
const fields = data => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, value(v)]));

// who: uid, 'owner' (salta las reglas, para preparar datos) o null (sin sesión).
async function request(who, method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (who) headers.Authorization = `Bearer ${who === 'owner' ? 'owner' : jwt(who)}`;
    const res = await fetch(`http://${host}/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
    return res.status;
}
const doc = (uid, path) => `${ROOT}/artifacts/app/users/${uid}/${path}`;
const get = (who, path) => request(who, 'GET', path);
const commit = (who, write) => request(who, 'POST', `${ROOT}:commit`, { writes: [write] });
const put = (who, path, data) => commit(who, { update: { name: path, fields: fields(data) } });
const patch = (who, path, data) => commit(who, { update: { name: path, fields: fields(data) }, updateMask: { fieldPaths: Object.keys(data) } });
const del = (who, path) => commit(who, { delete: path });

let failed = 0;
async function expect(name, allowed, promise) {
    const status = await promise;
    // 404 en una lectura significa que las reglas dejaron pasar y no existe.
    const ok = allowed ? [200, 404].includes(status) : [401, 403].includes(status);
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FALLA'} ${name} (HTTP ${status})`);
}

(async () => {
    const A = 'titular', B = 'otro';
    const entry = text => ({ text, timestamp: 't', mood: null, tags: [] });

    await expect('01 titular crea una entrada del diario', true, put(A, doc(A, 'journalEntries/e1'), entry('hola')));
    await expect('01 titular la lee', true, get(A, doc(A, 'journalEntries/e1')));
    await expect('02 otro UID no la lee', false, get(B, doc(A, 'journalEntries/e1')));
    await expect('02 sin sesión no la lee', false, get(null, doc(A, 'journalEntries/e1')));
    await expect('03 titular no la edita', false, patch(A, doc(A, 'journalEntries/e1'), entry('editada')));
    await expect('04 entrada de 20.000 caracteres', true, put(A, doc(A, 'journalEntries/e2'), entry('x'.repeat(20000))));
    await expect('04 entrada de 20.001 caracteres', false, put(A, doc(A, 'journalEntries/e3'), entry('x'.repeat(20001))));

    await put('owner', doc(A, 'checklistItems/vieja'), { text: 'a', completed: false, timestamp: 't' });
    await expect('05 actualizar tarea antigua sin isMIT ni position', true, patch(A, doc(A, 'checklistItems/vieja'), { completed: true }));
    await expect('06 crear tarea sin campos obligatorios', false, put(A, doc(A, 'checklistItems/n'), { text: 'a' }));

    const push = { createdAt: new Date(), userAgent: 'test' };
    await put('owner', doc(A, 'pushTokens/t1'), push);
    await expect('07 otro UID no borra el registro push', false, del(B, doc(A, 'pushTokens/t1')));
    await expect('07 titular borra su registro push', true, del(A, doc(A, 'pushTokens/t1')));

    await expect('10 registro push con showDetail', true, put(A, doc(A, 'pushTokens/t2'), { ...push, showDetail: true }));
    await expect('10 cambiar showDetail', true, patch(A, doc(A, 'pushTokens/t2'), { showDetail: false }));
    await expect('10 showDetail que no es booleano', false, patch(A, doc(A, 'pushTokens/t2'), { showDetail: 'si' }));
    await expect('10 campo desconocido en registro push', false, patch(A, doc(A, 'pushTokens/t2'), { otro: true }));
    await expect('10 otro UID no cambia showDetail', false, patch(B, doc(A, 'pushTokens/t2'), { showDetail: true }));

    for (const path of ['habits/h', 'ideas/i', 'checklistItems/c', 'trelloConfig/settings']) {
        await expect(`08 otro UID no lee ${path}`, false, get(B, doc(A, path)));
    }

    // Todo lo que borra "Limpiar Todos los Datos" (main.js).
    for (const path of ['journalEntries/e1', 'checklistItems/c', 'habits/h', 'ideas/i', 'pushTokens/t',
        'pomodoroSettings/current', 'trelloConfig/settings', 'settings/appSettings',
        'breathingSettings/current', 'points/current']) {
        await expect(`09 otro UID no borra ${path}`, false, del(B, doc(A, path)));
        await expect(`09 titular borra ${path}`, true, del(A, doc(A, path)));
    }

    console.log(failed ? `\n${failed} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
    process.exit(failed ? 1 : 0);
})();
